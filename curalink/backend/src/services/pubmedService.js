const axios = require('axios');
const xml2js = require('xml2js');

const PUBMED_BASE = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils';
const API_KEY = process.env.NCBI_API_KEY || '';

/**
 * Search PubMed for IDs matching a query.
 * Returns up to `retmax` IDs.
 */
async function searchPubMed(query, retmax = 80) {
  const url = `${PUBMED_BASE}/esearch.fcgi`;
  const params = {
    db: 'pubmed',
    term: query,
    retmax,
    sort: 'pub date',
    retmode: 'json',
    ...(API_KEY && { api_key: API_KEY }),
  };

  const response = await axios.get(url, { params, timeout: 15000 });
  const ids = response.data?.esearchresult?.idlist || [];
  return ids;
}

/**
 * Fetch full article details for a list of PubMed IDs.
 * Returns parsed article objects.
 */
async function fetchPubMedDetails(ids) {
  if (!ids || ids.length === 0) return [];

  // Process in batches of 20 to stay within NCBI limits
  const batchSize = 20;
  const allArticles = [];

  for (let i = 0; i < ids.length; i += batchSize) {
    const batch = ids.slice(i, i + batchSize);
    const url = `${PUBMED_BASE}/efetch.fcgi`;
    const params = {
      db: 'pubmed',
      id: batch.join(','),
      retmode: 'xml',
      ...(API_KEY && { api_key: API_KEY }),
    };

    try {
      const response = await axios.get(url, { params, timeout: 20000 });
      const parsed = await xml2js.parseStringPromise(response.data, {
        explicitArray: false,
        ignoreAttrs: false,
      });

      const articles = parsed?.PubmedArticleSet?.PubmedArticle;
      if (!articles) continue;

      const articleList = Array.isArray(articles) ? articles : [articles];

      for (const article of articleList) {
        try {
          const medline = article.MedlineCitation;
          const articleData = medline?.Article;
          if (!articleData) continue;

          // Extract title
          const title =
            typeof articleData.ArticleTitle === 'string'
              ? articleData.ArticleTitle
              : articleData.ArticleTitle?._ || 'Untitled';

          // Extract abstract
          let abstract = '';
          const abstractObj = articleData.Abstract?.AbstractText;
          if (typeof abstractObj === 'string') {
            abstract = abstractObj;
          } else if (Array.isArray(abstractObj)) {
            abstract = abstractObj
              .map((a) => (typeof a === 'string' ? a : a._ || ''))
              .join(' ');
          } else if (abstractObj?._) {
            abstract = abstractObj._;
          }

          // Extract authors
          const authorList = articleData.AuthorList?.Author;
          let authors = [];
          if (authorList) {
            const authorArr = Array.isArray(authorList) ? authorList : [authorList];
            authors = authorArr.slice(0, 5).map((a) => {
              const lastName = a.LastName || '';
              const foreName = a.ForeName || a.Initials || '';
              return `${lastName}${foreName ? ', ' + foreName : ''}`;
            });
          }

          // Extract year
          const pubDate = articleData.Journal?.JournalIssue?.PubDate;
          const year = pubDate?.Year || pubDate?.MedlineDate?.slice(0, 4) || '';

          // Extract PMID
          const pmid = medline.PMID?._ || medline.PMID || '';

          // Extract DOI / journal
          const journal = articleData.Journal?.Title || '';

          allArticles.push({
            id: `pubmed_${pmid}`,
            pmid,
            title: title.trim(),
            abstract: abstract.trim(),
            authors,
            year: parseInt(year) || null,
            journal,
            source: 'PubMed',
            url: pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : null,
            relevanceScore: 0, // will be set by ranking service
          });
        } catch (parseErr) {
          // Skip malformed articles
        }
      }

      // Respect NCBI rate limit (3 requests/second without key, 10 with)
      if (i + batchSize < ids.length) {
        await sleep(API_KEY ? 120 : 400);
      }
    } catch (batchErr) {
      console.error(`[PubMed] Batch fetch error:`, batchErr.message);
    }
  }

  return allArticles;
}

/**
 * Main export: search + fetch combined
 */
async function getPubMedPublications(query, maxResults = 80) {
  try {
    console.log(`[PubMed] Searching: "${query}" (max ${maxResults})`);
    const ids = await searchPubMed(query, maxResults);
    console.log(`[PubMed] Found ${ids.length} IDs`);

    if (ids.length === 0) return [];

    const articles = await fetchPubMedDetails(ids);
    console.log(`[PubMed] Fetched ${articles.length} articles`);
    return articles;
  } catch (err) {
    console.error('[PubMed] Error:', err.message);
    return [];
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = { getPubMedPublications };
