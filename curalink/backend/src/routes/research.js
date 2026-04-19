const express = require('express');
const router = express.Router();
const { getPubMedPublications } = require('../services/pubmedService');
const { getOpenAlexPublications } = require('../services/openAlexService');
const { getClinicalTrials } = require('../services/clinicalTrialsService');
const { rankPublications, rankTrials } = require('../services/rankingService');

// Direct research endpoint (no LLM, just data)
router.get('/publications', async (req, res) => {
  try {
    const { query, disease, source = 'all', limit = 8 } = req.query;
    if (!query && !disease) return res.status(400).json({ error: 'query or disease required' });

    const searchQuery = query || disease;
    let publications = [];

    if (source === 'pubmed' || source === 'all') {
      const pm = await getPubMedPublications(searchQuery, 40);
      publications = [...publications, ...pm];
    }
    if (source === 'openalex' || source === 'all') {
      const oa = await getOpenAlexPublications(searchQuery, 50);
      publications = [...publications, ...oa];
    }

    const ranked = rankPublications(publications, disease || searchQuery, searchQuery, parseInt(limit));
    res.json({ publications: ranked, total: publications.length, shown: ranked.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/trials', async (req, res) => {
  try {
    const { disease, intent, location, limit = 6 } = req.query;
    if (!disease) return res.status(400).json({ error: 'disease required' });

    const trials = await getClinicalTrials(disease, intent || '', location || '', 60);
    const ranked = rankTrials(trials, disease, `${intent || ''} ${disease}`.trim(), location, parseInt(limit));
    res.json({ trials: ranked, total: trials.length, shown: ranked.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
