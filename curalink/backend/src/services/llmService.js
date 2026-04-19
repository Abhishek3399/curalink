const axios = require('axios');

const OLLAMA_BASE = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.2';
const HF_TOKEN = process.env.HF_API_TOKEN || '';

/**
 * Curalink LLM Service
 *
 * Primary: Ollama (local open-source models - llama3.2, mistral, etc.)
 * Fallback: HuggingFace Inference API
 * Final fallback: Deterministic template-based synthesis
 *
 * The LLM is responsible for:
 * 1. Reasoning over retrieved publications and trials
 * 2. Generating structured, non-hallucinated responses
 * 3. Maintaining conversational context
 */

/**
 * Generate a structured medical research response.
 */
async function generateResponse(params) {
  const {
    userQuery,
    disease,
    intent,
    publications,
    trials,
    conversationHistory,
    userContext,
  } = params;

  const systemPrompt = buildSystemPrompt();
  const userMessage = buildUserMessage({
    userQuery,
    disease,
    intent,
    publications,
    trials,
    conversationHistory,
    userContext,
  });

  // Try Ollama first
  try {
    const result = await callOllama(systemPrompt, userMessage, conversationHistory);
    return { text: result, source: 'ollama' };
  } catch (ollamaErr) {
    console.warn('[LLM] Ollama unavailable:', ollamaErr.message);
  }

  // Try HuggingFace fallback
  if (HF_TOKEN) {
    try {
      const result = await callHuggingFace(systemPrompt + '\n\n' + userMessage);
      return { text: result, source: 'huggingface' };
    } catch (hfErr) {
      console.warn('[LLM] HuggingFace unavailable:', hfErr.message);
    }
  }

  // Deterministic fallback — structured template synthesis
  console.log('[LLM] Using deterministic template fallback');
  const result = generateTemplateFallback({
    userQuery,
    disease,
    intent,
    publications,
    trials,
    userContext,
  });
  return { text: result, source: 'template' };
}

// ─── Ollama Integration ───────────────────────────────────────────────────────

async function callOllama(systemPrompt, userMessage, history = []) {
  // Check if Ollama is available
  await axios.get(`${OLLAMA_BASE}/api/tags`, { timeout: 3000 });

  // Build messages for chat API
  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-6).map((m) => ({ role: m.role, content: m.content })), // last 3 turns
    { role: 'user', content: userMessage },
  ];

  const response = await axios.post(
    `${OLLAMA_BASE}/api/chat`,
    {
      model: OLLAMA_MODEL,
      messages,
      stream: false,
      options: {
        temperature: 0.2, // Low temperature for factual medical content
        top_p: 0.9,
        num_ctx: 4096,
      },
    },
    { timeout: 120000 } // 2 min timeout for local inference
  );

  return response.data?.message?.content || '';
}

// ─── HuggingFace Fallback ─────────────────────────────────────────────────────

async function callHuggingFace(prompt) {
  // Use a medical/general model from HF Inference API
  const model = 'mistralai/Mistral-7B-Instruct-v0.2';

  const response = await axios.post(
    `https://api-inference.huggingface.co/models/${model}`,
    {
      inputs: prompt,
      parameters: {
        max_new_tokens: 1000,
        temperature: 0.2,
        top_p: 0.9,
        return_full_text: false,
      },
    },
    {
      headers: { Authorization: `Bearer ${HF_TOKEN}` },
      timeout: 60000,
    }
  );

  const result = response.data;
  if (Array.isArray(result)) return result[0]?.generated_text || '';
  return result?.generated_text || '';
}

// ─── Prompt Engineering ──────────────────────────────────────────────────────

function buildSystemPrompt() {
  return `You are Curalink, an expert AI Medical Research Assistant. Your purpose is to synthesize peer-reviewed medical research and clinical trial data into structured, accurate, and clinically relevant insights.

CORE PRINCIPLES:
1. BASE ALL RESPONSES strictly on the provided research context. Do not hallucinate or invent studies.
2. Clearly distinguish between established findings and emerging/preliminary evidence.
3. Always remind users that your responses are for research/informational purposes and not a substitute for professional medical advice.
4. Use precise, professional medical language while remaining accessible to patients and caregivers.
5. When prior conversation context exists, integrate it naturally into your response.

RESPONSE STRUCTURE (always follow this format):
## Condition Overview
Brief, accurate overview of the condition in the context of the query.

## Key Research Insights
Synthesized analysis from the provided publications — organized by theme, not by listing each paper individually. Reference authors/years naturally (e.g., "Smith et al., 2023 demonstrated...").

## Clinical Trial Landscape  
Summary of relevant ongoing and completed trials, highlighting recruiting status and what they're testing.

## Personalized Relevance
Connect the research to the user's specific context (disease, location, demographics if provided).

## Important Caveats
Safety note about seeking professional medical advice.

Tone: Authoritative yet compassionate. Evidence-based. Never speculative.`;
}

function buildUserMessage({ userQuery, disease, intent, publications, trials, conversationHistory, userContext }) {
  const parts = [];

  // User context
  if (userContext?.patientName || userContext?.disease) {
    parts.push(`PATIENT CONTEXT:`);
    if (userContext.patientName) parts.push(`- Patient: ${userContext.patientName}`);
    if (userContext.disease) parts.push(`- Primary condition: ${userContext.disease}`);
    if (userContext.location) parts.push(`- Location: ${userContext.location}`);
    if (userContext.additionalContext) parts.push(`- Additional context: ${userContext.additionalContext}`);
    parts.push('');
  }

  // Current query
  parts.push(`USER QUERY: "${userQuery}"`);
  if (disease !== userQuery) parts.push(`DISEASE FOCUS: ${disease}`);
  if (intent) parts.push(`SPECIFIC INTENT: ${intent}`);
  parts.push('');

  // Retrieved publications
  if (publications && publications.length > 0) {
    parts.push(`RETRIEVED PUBLICATIONS (${publications.length} papers, ranked by relevance):`);
    publications.slice(0, 6).forEach((pub, i) => {
      parts.push(`\n[${i + 1}] ${pub.title} (${pub.year || 'N/A'})`);
      parts.push(`Authors: ${(pub.authors || []).slice(0, 3).join(', ') || 'N/A'}`);
      parts.push(`Source: ${pub.source} | Relevance: ${(pub.relevanceScore * 100).toFixed(0)}%`);
      if (pub.abstract) {
        parts.push(`Abstract: ${pub.abstract.slice(0, 400)}...`);
      }
    });
    parts.push('');
  }

  // Retrieved clinical trials
  if (trials && trials.length > 0) {
    parts.push(`RELEVANT CLINICAL TRIALS (${trials.length} trials):`);
    trials.slice(0, 5).forEach((trial, i) => {
      parts.push(`\n[T${i + 1}] ${trial.title}`);
      parts.push(`Status: ${trial.status} | Phase: ${trial.phase || 'N/A'}`);
      if (trial.summary) parts.push(`Summary: ${trial.summary.slice(0, 300)}...`);
      if (trial.locations?.length > 0) {
        const loc = trial.locations[0];
        parts.push(`Location: ${[loc.city, loc.state, loc.country].filter(Boolean).join(', ')}`);
      }
    });
    parts.push('');
  }

  if (!publications?.length && !trials?.length) {
    parts.push(`NOTE: Limited research data retrieved for this query. Provide what general knowledge you have while clearly noting the limitation.`);
  }

  parts.push(`\nPlease generate a structured, research-backed response following the format specified in your instructions.`);

  return parts.join('\n');
}

// ─── Deterministic Template Fallback ────────────────────────────────────────

function generateTemplateFallback({ userQuery, disease, intent, publications, trials, userContext }) {
  const sections = [];
  const diseaseLabel = disease || 'this condition';

  // Header
  sections.push(`## Condition Overview\n`);
  sections.push(
    `This research summary addresses **${intent || userQuery}** in the context of **${diseaseLabel}**. ` +
    `The following insights are synthesized from ${publications?.length || 0} peer-reviewed publications ` +
    `and ${trials?.length || 0} relevant clinical trials retrieved from PubMed, OpenAlex, and ClinicalTrials.gov.`
  );

  // Publications section
  if (publications?.length > 0) {
    sections.push(`\n\n## Key Research Insights\n`);
    const topPubs = publications.slice(0, 6);

    // Group by year for narrative flow
    const recentPubs = topPubs.filter((p) => p.year && p.year >= 2020);
    const olderPubs = topPubs.filter((p) => !p.year || p.year < 2020);

    if (recentPubs.length > 0) {
      sections.push(`**Recent Evidence (2020–present)**\n`);
      recentPubs.forEach((pub) => {
        const authors = pub.authors?.slice(0, 2).join(', ') || 'Authors not available';
        const snippet = pub.abstract
          ? pub.abstract.slice(0, 250).replace(/\n/g, ' ') + '...'
          : 'Abstract not available.';
        sections.push(
          `- **${pub.title}** (${authors}, ${pub.year}) — ${snippet} ` +
          `[${pub.source}](${pub.url || '#'})`
        );
      });
    }

    if (olderPubs.length > 0) {
      sections.push(`\n**Foundational Research**\n`);
      olderPubs.forEach((pub) => {
        const authors = pub.authors?.slice(0, 2).join(', ') || 'N/A';
        sections.push(
          `- **${pub.title}** (${authors}, ${pub.year || 'N/A'}) [${pub.source}](${pub.url || '#'})`
        );
      });
    }
  } else {
    sections.push(`\n\n## Key Research Insights\n`);
    sections.push(
      `Research data for "${userQuery}" is currently limited in the retrieved pool. ` +
      `This may indicate an emerging topic or a highly specialized query. ` +
      `Consider broadening the search terms or consulting clinical databases directly.`
    );
  }

  // Trials section
  if (trials?.length > 0) {
    sections.push(`\n\n## Clinical Trial Landscape\n`);
    const recruiting = trials.filter((t) => t.status === 'RECRUITING' || t.status === 'ACTIVE_NOT_RECRUITING');
    const completed = trials.filter((t) => t.status === 'COMPLETED');

    if (recruiting.length > 0) {
      sections.push(`**Currently Recruiting (${recruiting.length} trial${recruiting.length > 1 ? 's' : ''})**\n`);
      recruiting.slice(0, 4).forEach((trial) => {
        const locText =
          trial.locations?.length > 0
            ? trial.locations
                .slice(0, 2)
                .map((l) => [l.city, l.country].filter(Boolean).join(', '))
                .join(' | ')
            : 'Multiple locations';
        sections.push(
          `- **[${trial.nctId}]** ${trial.title}\n` +
          `  Phase: ${trial.phase || 'N/A'} | Locations: ${locText} | ` +
          `[View on ClinicalTrials.gov](${trial.url})`
        );
        if (trial.eligibility?.minAge || trial.eligibility?.maxAge) {
          sections.push(`  Eligibility: Ages ${trial.eligibility.minAge || 'any'} – ${trial.eligibility.maxAge || 'any'}`);
        }
      });
    }

    if (completed.length > 0) {
      sections.push(`\n**Recently Completed (${completed.length} trial${completed.length > 1 ? 's' : ''})**\n`);
      completed.slice(0, 3).forEach((trial) => {
        sections.push(
          `- **[${trial.nctId}]** ${trial.title} ` +
          `[View Results](${trial.url})`
        );
      });
    }
  } else {
    sections.push(`\n\n## Clinical Trial Landscape\n`);
    sections.push(
      `No active clinical trials were found matching this specific query and disease combination at this time. ` +
      `Check ClinicalTrials.gov directly using expanded search terms for the most current listings.`
    );
  }

  // Personalized relevance
  sections.push(`\n\n## Personalized Relevance\n`);
  if (userContext?.patientName) {
    sections.push(`For **${userContext.patientName}** (${diseaseLabel}${userContext.location ? ', ' + userContext.location : ''}): `);
  }
  sections.push(
    `The research retrieved is specifically filtered and ranked for relevance to ${diseaseLabel} and the query topic "${intent || userQuery}". ` +
    `${userContext?.location ? `Clinical trials with locations in or near ${userContext.location} have been prioritized where applicable.` : ''}`
  );

  // Caveats
  sections.push(`\n\n## Important Caveats\n`);
  sections.push(
    `⚠️ This information is synthesized from peer-reviewed research for **informational and educational purposes only**. ` +
    `It does not constitute medical advice, diagnosis, or treatment recommendations. ` +
    `Always consult a qualified healthcare professional before making any medical decisions.`
  );

  return sections.join('\n');
}

module.exports = { generateResponse };
