/**
 * Query Expansion & Intent Analysis
 *
 * Intelligently expands user queries by:
 * 1. Combining disease context with specific intent
 * 2. Adding medical synonyms and related terms
 * 3. Generating multiple query variants for broader retrieval
 */

// Medical synonyms and expansions
const MEDICAL_SYNONYMS = {
  // Diseases
  'parkinson': ["parkinson's disease", 'parkinsonian', 'PD', 'parkinsonism'],
  'alzheimer': ["alzheimer's disease", 'AD', 'dementia', 'cognitive decline'],
  'diabetes': ['diabetes mellitus', 'T2DM', 'T1DM', 'insulin resistance', 'hyperglycemia'],
  'cancer': ['carcinoma', 'malignancy', 'tumor', 'oncology', 'neoplasm'],
  'lung cancer': ['NSCLC', 'non-small cell lung cancer', 'SCLC', 'pulmonary carcinoma'],
  'heart disease': ['cardiovascular disease', 'coronary artery disease', 'CAD', 'cardiac'],
  'depression': ['major depressive disorder', 'MDD', 'clinical depression'],
  'hypertension': ['high blood pressure', 'HTN', 'arterial hypertension'],
  'multiple sclerosis': ['MS', 'demyelinating disease'],
  'arthritis': ['rheumatoid arthritis', 'osteoarthritis', 'RA'],
  'stroke': ['cerebrovascular accident', 'CVA', 'ischemic stroke', 'hemorrhagic stroke'],
  'asthma': ['bronchial asthma', 'reactive airway disease'],
  'copd': ['chronic obstructive pulmonary disease', 'emphysema', 'chronic bronchitis'],

  // Treatments / Interventions
  'deep brain stimulation': ['DBS', 'neural stimulation', 'neuromodulation'],
  'immunotherapy': ['immune checkpoint', 'checkpoint inhibitor', 'CAR-T', 'biologic therapy'],
  'gene therapy': ['genetic therapy', 'gene editing', 'CRISPR therapy'],
  'stem cell': ['stem cell transplant', 'bone marrow transplant', 'cell therapy'],
  'chemotherapy': ['chemo', 'cytotoxic therapy', 'adjuvant chemotherapy'],
};

// Intent categories and their query modifiers
const INTENT_MODIFIERS = {
  treatment: ['treatment', 'therapy', 'intervention', 'management', 'clinical outcomes'],
  diagnosis: ['diagnosis', 'diagnostic', 'biomarker', 'detection', 'screening'],
  prevention: ['prevention', 'risk reduction', 'prophylaxis'],
  research: ['research', 'study', 'systematic review', 'meta-analysis', 'randomized controlled trial'],
  trials: ['clinical trial', 'phase II', 'phase III', 'randomized', 'controlled study'],
  symptoms: ['symptoms', 'manifestation', 'clinical presentation', 'prognosis'],
  mechanism: ['mechanism', 'pathophysiology', 'molecular', 'pathway'],
  drug: ['drug', 'medication', 'pharmacology', 'pharmacotherapy', 'efficacy'],
  surgery: ['surgical', 'operation', 'procedure', 'invasive'],
  nutrition: ['nutrition', 'diet', 'supplement', 'vitamin', 'nutritional intervention'],
};

/**
 * Expand query intelligently.
 * @param {string} disease - Primary disease context
 * @param {string} intent - User's specific question/topic
 * @param {string} patientContext - Optional additional context
 * @returns {Object} Expanded queries for different APIs
 */
function expandQuery(disease, intent, patientContext = '') {
  const diseaseLower = (disease || '').toLowerCase().trim();
  const intentLower = (intent || '').toLowerCase().trim();

  // Core combined query (primary)
  const coreQuery = buildCoreQuery(diseaseLower, intentLower);

  // Detect intent category
  const intentCategory = detectIntentCategory(intentLower);

  // Get disease synonyms
  const diseaseSynonyms = getDiseaseSynonyms(diseaseLower);

  // Build expanded query variants
  const expandedVariants = buildQueryVariants(diseaseLower, intentLower, diseaseSynonyms, intentCategory);

  // Build specific queries for each API
  const pubmedQuery = buildPubMedQuery(diseaseLower, intentLower, diseaseSynonyms, intentCategory);
  const openAlexQuery = buildOpenAlexQuery(diseaseLower, intentLower, intentCategory);
  const clinicalTrialsQuery = buildClinicalTrialsQuery(diseaseLower, intentLower);

  return {
    coreQuery,
    pubmedQuery,
    openAlexQuery,
    clinicalTrialsQuery,
    expandedVariants,
    intentCategory,
    diseaseSynonyms,
    // Human-readable description of what was expanded
    expansionSummary: `"${intent || disease}" → expanded to include synonyms, related terms, and ${intentCategory || 'general'} context`,
  };
}

function buildCoreQuery(disease, intent) {
  if (disease && intent) {
    return `${intent} ${disease}`.trim();
  }
  return disease || intent;
}

function detectIntentCategory(intent) {
  for (const [category, keywords] of Object.entries(INTENT_MODIFIERS)) {
    if (keywords.some((kw) => intent.includes(kw.split(' ')[0]))) {
      return category;
    }
  }
  return 'general';
}

function getDiseaseSynonyms(disease) {
  for (const [key, synonyms] of Object.entries(MEDICAL_SYNONYMS)) {
    if (disease.includes(key) || key.includes(disease)) {
      return synonyms;
    }
  }
  return [];
}

function buildQueryVariants(disease, intent, synonyms, intentCategory) {
  const variants = new Set();

  // Base variant
  variants.add(`${intent} ${disease}`.trim());

  // With synonyms
  synonyms.slice(0, 2).forEach((syn) => {
    variants.add(`${intent} ${syn}`.trim());
  });

  // Intent modifiers
  if (intentCategory && INTENT_MODIFIERS[intentCategory]) {
    INTENT_MODIFIERS[intentCategory].slice(0, 2).forEach((mod) => {
      variants.add(`${disease} ${mod}`.trim());
    });
  }

  return Array.from(variants).filter(Boolean);
}

function buildPubMedQuery(disease, intent, synonyms, intentCategory) {
  // PubMed supports Boolean operators and MeSH terms
  let terms = [];

  // Disease component
  if (synonyms.length > 0) {
    // Use OR for synonyms, wrapped in parentheses
    const diseaseTerms = [disease, ...synonyms.slice(0, 2)]
      .map((t) => `"${t}"`)
      .join(' OR ');
    terms.push(`(${diseaseTerms})`);
  } else {
    terms.push(`"${disease}"`);
  }

  // Intent component
  if (intent) {
    terms.push(`"${intent}"`);
  } else if (intentCategory && intentCategory !== 'general') {
    const modifiers = INTENT_MODIFIERS[intentCategory];
    if (modifiers) {
      terms.push(`"${modifiers[0]}"`);
    }
  }

  // Limit to human studies and add filter for clinical relevance
  return terms.join(' AND ');
}

function buildOpenAlexQuery(disease, intent, intentCategory) {
  // OpenAlex free-text search works best with natural language
  if (intent) {
    return `${intent} ${disease}`.trim();
  }
  if (intentCategory && intentCategory !== 'general') {
    const modifier = INTENT_MODIFIERS[intentCategory]?.[0] || '';
    return `${disease} ${modifier}`.trim();
  }
  return disease;
}

function buildClinicalTrialsQuery(disease, intent) {
  return { condition: disease, term: intent || '' };
}

/**
 * Parse a natural language query to extract disease and intent.
 * Used when structured input is not provided.
 */
function parseNaturalQuery(query) {
  const queryLower = query.toLowerCase();

  // Try to match known diseases
  let extractedDisease = '';
  let extractedIntent = query;

  for (const [key] of Object.entries(MEDICAL_SYNONYMS)) {
    if (queryLower.includes(key)) {
      extractedDisease = key;
      // Remove disease from intent to get clean intent
      extractedIntent = queryLower.replace(key, '').trim();
      break;
    }
  }

  // Common disease patterns
  const diseasePatterns = [
    /(?:for|about|on|treating?|with)\s+([a-z\s]+(?:disease|disorder|syndrome|cancer|diabetes|condition))/i,
    /([a-z]+(?:'s)?\s+disease)/i,
    /([a-z]+\s+cancer)/i,
  ];

  if (!extractedDisease) {
    for (const pattern of diseasePatterns) {
      const match = query.match(pattern);
      if (match) {
        extractedDisease = match[1].trim().toLowerCase();
        break;
      }
    }
  }

  return {
    disease: extractedDisease || query,
    intent: extractedDisease ? extractedIntent.replace(/^(for|about|on|of)\s+/i, '').trim() : '',
  };
}

module.exports = { expandQuery, parseNaturalQuery, INTENT_MODIFIERS };
