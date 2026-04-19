const { getPubMedPublications } = require('./pubmedService');
const { getOpenAlexPublications } = require('./openAlexService');
const { getClinicalTrials } = require('./clinicalTrialsService');
const { rankPublications, rankTrials } = require('./rankingService');
const { generateResponse } = require('./llmService');
const { expandQuery, parseNaturalQuery } = require('../utils/queryExpansion');
const NodeCache = require('node-cache');

// In-memory cache: TTL from env or 1 hour default
const cache = new NodeCache({ stdTTL: parseInt(process.env.CACHE_TTL) || 3600 });

/**
 * Master Research Orchestrator
 *
 * Pipeline:
 *   1. Query expansion (disease + intent → multi-variant queries)
 *   2. Parallel retrieval (PubMed + OpenAlex + ClinicalTrials.gov)
 *   3. Merge and de-duplicate candidate pool
 *   4. Intelligent re-ranking
 *   5. LLM synthesis with full context
 *   6. Structured response assembly
 */
async function processResearchQuery(params) {
  const startTime = Date.now();
  const {
    userQuery,
    disease: rawDisease,
    intent: rawIntent,
    location = '',
    patientName = '',
    conversationHistory = [],
    sessionContext = {},
  } = params;

  // ─── Step 1: Parse & Expand Query ────────────────────────────────────────
  let disease = rawDisease || '';
  let intent = rawIntent || '';

  // If disease not explicitly given, parse from natural query
  if (!disease && userQuery) {
    const parsed = parseNaturalQuery(userQuery);
    disease = parsed.disease;
    intent = parsed.intent || intent;
  }

  // If conversation has prior disease context, inherit it
  if (!disease && sessionContext?.disease) {
    disease = sessionContext.disease;
  }

  // Merge session context for follow-up queries
  const effectiveDisease = disease || sessionContext?.disease || userQuery;
  const effectiveIntent = intent || (disease ? userQuery.replace(disease, '').trim() : userQuery);

  const queryExpansion = expandQuery(effectiveDisease, effectiveIntent, patientName);
  console.log(`\n[Orchestrator] Query expansion:`);
  console.log(`  Disease: "${effectiveDisease}"`);
  console.log(`  Intent: "${effectiveIntent}"`);
  console.log(`  PubMed query: "${queryExpansion.pubmedQuery}"`);
  console.log(`  OpenAlex query: "${queryExpansion.openAlexQuery}"`);

  // ─── Step 2: Cache Check ──────────────────────────────────────────────────
  const cacheKey = `research_${queryExpansion.pubmedQuery}_${location}`.slice(0, 100);
  const cached = cache.get(cacheKey);

  let rawPublications = [];
  let rawTrials = [];

  if (cached) {
    console.log('[Orchestrator] Cache hit - skipping API calls');
    rawPublications = cached.publications;
    rawTrials = cached.trials;
  } else {
    // ─── Step 3: Parallel Retrieval ──────────────────────────────────────────
    console.log('[Orchestrator] Starting parallel retrieval...');

    const [pubmedResults, openAlexResults, trialResults] = await Promise.allSettled([
      getPubMedPublications(queryExpansion.pubmedQuery, 80),
      getOpenAlexPublications(queryExpansion.openAlexQuery, 100),
      getClinicalTrials(
        queryExpansion.clinicalTrialsQuery.condition,
        queryExpansion.clinicalTrialsQuery.term,
        location,
        60
      ),
    ]);

    // Collect results safely
    const pubmedPubs = pubmedResults.status === 'fulfilled' ? pubmedResults.value : [];
    const openAlexPubs = openAlexResults.status === 'fulfilled' ? openAlexResults.value : [];
    rawTrials = trialResults.status === 'fulfilled' ? trialResults.value : [];

    // Log retrieval stats
    console.log(`[Orchestrator] Retrieval pool:`);
    console.log(`  PubMed: ${pubmedPubs.length} articles`);
    console.log(`  OpenAlex: ${openAlexPubs.length} works`);
    console.log(`  Clinical Trials: ${rawTrials.length} trials`);

    // ─── Step 4: Merge Publications ─────────────────────────────────────────
    rawPublications = mergePublications(pubmedPubs, openAlexPubs);
    console.log(`[Orchestrator] Merged pool: ${rawPublications.length} unique publications`);

    // Cache raw results
    cache.set(cacheKey, { publications: rawPublications, trials: rawTrials });
  }

  // ─── Step 5: Re-Rank ─────────────────────────────────────────────────────
  const rankedPublications = rankPublications(
    rawPublications,
    effectiveDisease,
    queryExpansion.coreQuery,
    8  // top N publications
  );

  const rankedTrials = rankTrials(
    rawTrials,
    effectiveDisease,
    queryExpansion.coreQuery,
    location,
    6  // top N trials
  );

  console.log(`[Orchestrator] After ranking: ${rankedPublications.length} publications, ${rankedTrials.length} trials`);

  // ─── Step 6: LLM Synthesis ────────────────────────────────────────────────
  const userContext = {
    patientName,
    disease: effectiveDisease,
    location,
    additionalContext: sessionContext?.additionalContext || '',
  };

  const llmResult = await generateResponse({
    userQuery,
    disease: effectiveDisease,
    intent: effectiveIntent,
    publications: rankedPublications,
    trials: rankedTrials,
    conversationHistory,
    userContext,
  });

  const processingTime = Date.now() - startTime;

  // ─── Step 7: Assemble Structured Response ────────────────────────────────
  return {
    success: true,
    query: {
      original: userQuery,
      disease: effectiveDisease,
      intent: effectiveIntent,
      expanded: queryExpansion.coreQuery,
      expansionSummary: queryExpansion.expansionSummary,
    },
    response: {
      text: llmResult.text,
      llmSource: llmResult.source,
    },
    research: {
      publications: rankedPublications,
      trials: rankedTrials,
      stats: {
        publicationPool: rawPublications.length,
        trialPool: rawTrials.length,
        publicationsShown: rankedPublications.length,
        trialsShown: rankedTrials.length,
      },
    },
    metadata: {
      processingTimeMs: processingTime,
      cacheHit: !!cached,
      sessionContext: {
        disease: effectiveDisease,
        location,
      },
    },
  };
}

/**
 * Merge PubMed and OpenAlex publications, preferring PubMed for duplicates.
 */
function mergePublications(pubmedPubs, openAlexPubs) {
  const merged = [...pubmedPubs];
  const pubmedTitles = new Set(
    pubmedPubs.map((p) => normalizeTitle(p.title))
  );

  for (const work of openAlexPubs) {
    const normalized = normalizeTitle(work.title);
    // Only add if not already present from PubMed (PubMed is more authoritative)
    if (!pubmedTitles.has(normalized)) {
      merged.push(work);
      pubmedTitles.add(normalized);
    }
  }

  return merged;
}

function normalizeTitle(title) {
  return (title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 50);
}

module.exports = { processResearchQuery };
