/**
 * Intelligent Retrieval & Re-Ranking Service
 *
 * Implements a hybrid scoring pipeline:
 *   1. TF-IDF-style keyword relevance
 *   2. Recency scoring (exponential decay)
 *   3. Source credibility weights
 *   4. Citation impact (for OpenAlex)
 *   5. Abstract quality / completeness
 *   6. Query-term density in title vs abstract
 */

// Source credibility weights
const SOURCE_WEIGHTS = {
  PubMed: 1.0,
  OpenAlex: 0.85,
};

// Status weights for clinical trials
const TRIAL_STATUS_WEIGHTS = {
  RECRUITING: 1.0,
  ACTIVE_NOT_RECRUITING: 0.9,
  COMPLETED: 0.75,
  ENROLLING_BY_INVITATION: 0.85,
  NOT_YET_RECRUITING: 0.7,
  TERMINATED: 0.3,
  WITHDRAWN: 0.1,
  SUSPENDED: 0.3,
  UNKNOWN: 0.2,
};

/**
 * Rank and filter publications.
 * @param {Array} publications - Raw publications from PubMed + OpenAlex
 * @param {string} disease - Primary disease context
 * @param {string} query - Full expanded query
 * @param {number} topN - Number of top results to return
 * @returns {Array} Ranked and filtered publications
 */
function rankPublications(publications, disease, query, topN = 8) {
  if (!publications || publications.length === 0) return [];

  const queryTerms = extractTerms(query);
  const diseaseTerms = extractTerms(disease);
  const currentYear = new Date().getFullYear();

  const scored = publications
    .filter((pub) => pub && pub.title) // sanity filter
    .map((pub) => {
      const score = scorePublication(pub, queryTerms, diseaseTerms, currentYear);
      return { ...pub, relevanceScore: parseFloat(score.toFixed(4)) };
    });

  // Sort descending by relevance score
  scored.sort((a, b) => b.relevanceScore - a.relevanceScore);

  // De-duplicate by title similarity (fuzzy)
  const deduped = deduplicateByTitle(scored);

  return deduped.slice(0, topN);
}

/**
 * Rank and filter clinical trials.
 */
function rankTrials(trials, disease, query, location = '', topN = 6) {
  if (!trials || trials.length === 0) return [];

  const queryTerms = extractTerms(query);
  const diseaseTerms = extractTerms(disease);
  const locationTerms = location ? extractTerms(location) : [];

  const scored = trials
    .filter((t) => t && t.title)
    .map((trial) => {
      const score = scoreTrial(trial, queryTerms, diseaseTerms, locationTerms);
      return { ...trial, relevanceScore: parseFloat(score.toFixed(4)) };
    });

  scored.sort((a, b) => b.relevanceScore - a.relevanceScore);

  return scored.slice(0, topN);
}

// ─── Scoring Functions ──────────────────────────────────────────────────────

function scorePublication(pub, queryTerms, diseaseTerms, currentYear) {
  let score = 0;

  const titleLower = (pub.title || '').toLowerCase();
  const abstractLower = (pub.abstract || '').toLowerCase();
  const fullText = `${titleLower} ${abstractLower}`;

  // 1. Title keyword density (high weight — 35%)
  const titleMatches = countTermMatches(titleLower, queryTerms);
  const titleDiseaseMatches = countTermMatches(titleLower, diseaseTerms);
  score += (titleMatches / Math.max(queryTerms.length, 1)) * 0.25;
  score += (titleDiseaseMatches / Math.max(diseaseTerms.length, 1)) * 0.10;

  // 2. Abstract keyword density (20%)
  const abstractMatches = countTermMatches(abstractLower, queryTerms);
  score += (abstractMatches / Math.max(queryTerms.length, 1)) * 0.15;
  score += (countTermMatches(abstractLower, diseaseTerms) / Math.max(diseaseTerms.length, 1)) * 0.05;

  // 3. Recency score (25%) — exponential decay
  if (pub.year) {
    const age = Math.max(0, currentYear - pub.year);
    const recencyScore = Math.exp(-0.15 * age); // half-life ~4.6 years
    score += recencyScore * 0.25;
  }

  // 4. Abstract quality — penalize empty/short abstracts (10%)
  const abstractLength = (pub.abstract || '').length;
  const abstractQuality = Math.min(1, abstractLength / 500);
  score += abstractQuality * 0.10;

  // 5. Source credibility (5%)
  score += (SOURCE_WEIGHTS[pub.source] || 0.7) * 0.05;

  // 6. Citation count for OpenAlex (5%) — log-normalized
  if (pub.source === 'OpenAlex' && pub.citedByCount > 0) {
    const citationScore = Math.min(1, Math.log10(pub.citedByCount + 1) / 4);
    score += citationScore * 0.05;
  }

  // 7. Exact phrase bonus — full disease name in title (+0.1 bonus)
  const diseasePhrase = diseaseTerms.join(' ');
  if (titleLower.includes(diseasePhrase)) {
    score += 0.10;
  }

  return Math.min(score, 1.0); // cap at 1.0
}

function scoreTrial(trial, queryTerms, diseaseTerms, locationTerms) {
  let score = 0;

  const titleLower = (trial.title || '').toLowerCase();
  const summaryLower = (trial.summary || '').toLowerCase();
  const conditionsText = (trial.conditions || []).join(' ').toLowerCase();

  // 1. Disease match in conditions (30%)
  const conditionDiseaseMatch = countTermMatches(conditionsText, diseaseTerms);
  score += (conditionDiseaseMatch / Math.max(diseaseTerms.length, 1)) * 0.30;

  // 2. Query match in title (25%)
  const titleMatches = countTermMatches(titleLower, queryTerms);
  score += (titleMatches / Math.max(queryTerms.length, 1)) * 0.25;

  // 3. Recruitment status (20%)
  const statusScore = TRIAL_STATUS_WEIGHTS[trial.status] || 0.3;
  score += statusScore * 0.20;

  // 4. Location match (10%)
  if (locationTerms.length > 0) {
    const trialLocationText = trial.locations
      .map((l) => `${l.city} ${l.state} ${l.country}`)
      .join(' ')
      .toLowerCase();
    const locationMatch = countTermMatches(trialLocationText, locationTerms);
    score += (locationMatch / Math.max(locationTerms.length, 1)) * 0.10;
  }

  // 5. Summary depth (10%)
  const summaryQuality = Math.min(1, (trial.summary || '').length / 300);
  score += summaryQuality * 0.10;

  // 6. Has eligibility criteria (+0.05 bonus)
  if (trial.eligibility?.criteria?.length > 50) {
    score += 0.05;
  }

  return Math.min(score, 1.0);
}

// ─── Utilities ───────────────────────────────────────────────────────────────

function extractTerms(text) {
  if (!text) return [];
  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'in', 'of', 'for', 'to', 'with', 'on',
    'at', 'by', 'from', 'is', 'was', 'are', 'were', 'be', 'been', 'has',
    'have', 'had', 'its', 'it', 'this', 'that', 'these', 'those', 'as',
    'not', 'but', 'if', 'do', 'did', 'does', 'can', 'could', 'would', 'should',
  ]);
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !stopWords.has(t));
}

function countTermMatches(text, terms) {
  if (!text || terms.length === 0) return 0;
  let matches = 0;
  for (const term of terms) {
    if (text.includes(term)) matches++;
  }
  return matches;
}

function deduplicateByTitle(items) {
  const seen = new Set();
  return items.filter((item) => {
    const normalized = item.title
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 60);
    if (seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });
}

module.exports = { rankPublications, rankTrials, extractTerms };
