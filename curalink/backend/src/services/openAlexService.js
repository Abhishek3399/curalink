const axios = require('axios');

const OPENALEX_BASE = 'https://api.openalex.org';

// Polite pool email (improves rate limits per OpenAlex docs)
const MAILTO = 'curalink@research.ai';

/**
 * Fetch publications from OpenAlex.
 * Retrieves a broad candidate pool via pagination, then returns raw results.
 */
async function getOpenAlexPublications(query, maxResults = 100) {
  const allWorks = [];
  const perPage = 50; // max efficient page size
  const pages = Math.ceil(maxResults / perPage);

  console.log(`[OpenAlex] Searching: "${query}" (max ${maxResults})`);

  for (let page = 1; page <= pages; page++) {
    try {
      const params = {
        search: query,
        'per-page': perPage,
        page,
        'sort': 'relevance_score:desc',
        mailto: MAILTO,
        // Filter to last 8 years for recency, but keep it broad
        filter: `from_publication_date:2016-01-01`,
        select: 'id,title,abstract_inverted_index,authorships,publication_year,primary_location,doi,cited_by_count,type',
      };

      const response = await axios.get(`${OPENALEX_BASE}/works`, {
        params,
        timeout: 15000,
      });

      const results = response.data?.results || [];
      if (results.length === 0) break;

      for (const work of results) {
        const publication = parseOpenAlexWork(work);
        if (publication && publication.title) {
          allWorks.push(publication);
        }
      }

      // Respect polite pool rate limit
      if (page < pages) await sleep(200);
    } catch (err) {
      console.error(`[OpenAlex] Page ${page} error:`, err.message);
      break;
    }
  }

  console.log(`[OpenAlex] Fetched ${allWorks.length} works`);
  return allWorks;
}

/**
 * Parse a single OpenAlex work object into our standard format.
 */
function parseOpenAlexWork(work) {
  if (!work || !work.title) return null;

  // Reconstruct abstract from inverted index
  let abstract = '';
  if (work.abstract_inverted_index) {
    try {
      const wordMap = {};
      for (const [word, positions] of Object.entries(work.abstract_inverted_index)) {
        for (const pos of positions) {
          wordMap[pos] = word;
        }
      }
      const maxPos = Math.max(...Object.keys(wordMap).map(Number));
      abstract = Array.from({ length: maxPos + 1 }, (_, i) => wordMap[i] || '')
        .join(' ')
        .trim();
    } catch {
      abstract = '';
    }
  }

  // Extract authors
  const authors = (work.authorships || [])
    .slice(0, 5)
    .map((a) => a?.author?.display_name || '')
    .filter(Boolean);

  // Extract source/journal
  const journal =
    work.primary_location?.source?.display_name ||
    work.primary_location?.source?.host_organization_name ||
    '';

  // Build URL
  const doi = work.doi || '';
  const url = doi
    ? `https://doi.org/${doi.replace('https://doi.org/', '')}`
    : work.id?.replace('https://openalex.org/', 'https://openalex.org/works/') || '';

  return {
    id: `openalex_${work.id?.split('/').pop() || Math.random()}`,
    openAlexId: work.id,
    title: work.title.trim(),
    abstract: abstract.slice(0, 2000), // cap for response size
    authors,
    year: work.publication_year || null,
    journal,
    source: 'OpenAlex',
    doi: doi || null,
    url,
    citedByCount: work.cited_by_count || 0,
    type: work.type || 'article',
    relevanceScore: 0,
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = { getOpenAlexPublications };
