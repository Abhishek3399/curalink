const axios = require('axios');

const CT_BASE = 'https://clinicaltrials.gov/api/v2';

/**
 * Fetch clinical trials from ClinicalTrials.gov v2 API.
 * Retrieves a broad pool then returns raw results for ranking.
 */
async function getClinicalTrials(disease, intent = '', location = '', maxResults = 60) {
  const allTrials = [];

  // Build query - combine disease and intent for better specificity
  const condQuery = disease;
  const termQuery = intent ? `${disease} ${intent}` : disease;

  // Fetch both RECRUITING and COMPLETED trials
  const statusSets = ['RECRUITING,ACTIVE_NOT_RECRUITING', 'COMPLETED'];

  for (const statusFilter of statusSets) {
    try {
      const targetCount = Math.floor(maxResults / statusSets.length);

      const params = {
        'query.cond': condQuery,
        'query.term': intent || undefined,
        'filter.overallStatus': statusFilter,
        pageSize: Math.min(targetCount, 50),
        format: 'json',
        fields: [
          'NCTId',
          'BriefTitle',
          'OfficialTitle',
          'BriefSummary',
          'DetailedDescription',
          'OverallStatus',
          'Phase',
          'StartDate',
          'PrimaryCompletionDate',
          'CompletionDate',
          'EnrollmentCount',
          'Condition',
          'InterventionName',
          'EligibilityCriteria',
          'Gender',
          'MinimumAge',
          'MaximumAge',
          'LocationFacility',
          'LocationCity',
          'LocationState',
          'LocationCountry',
          'CentralContactName',
          'CentralContactPhone',
          'CentralContactEMail',
          'LeadSponsorName',
          'StudyType',
          'LastUpdatePostDate',
        ].join('|'),
      };

      // Add location filter if provided
      if (location) {
        params['query.locn'] = location;
      }

      const response = await axios.get(`${CT_BASE}/studies`, {
        params,
        timeout: 15000,
      });

      const studies = response.data?.studies || [];

      for (const study of studies) {
        const parsed = parseTrial(study);
        if (parsed) allTrials.push(parsed);
      }

      await sleep(300);
    } catch (err) {
      console.error(`[ClinicalTrials] Status ${statusFilter} error:`, err.message);
    }
  }

  console.log(`[ClinicalTrials] Fetched ${allTrials.length} trials`);
  return allTrials;
}

/**
 * Parse a single ClinicalTrials.gov study into standard format.
 */
function parseTrial(study) {
  try {
    const proto = study.protocolSection || {};
    const id = proto.identificationModule || {};
    const status = proto.statusModule || {};
    const desc = proto.descriptionModule || {};
    const eligibility = proto.eligibilityModule || {};
    const contacts = proto.contactsLocationsModule || {};
    const interventions = proto.armsInterventionsModule?.interventionList?.intervention || [];
    const conditions = proto.conditionsModule?.conditionList?.condition || [];
    const sponsor = proto.sponsorCollaboratorsModule?.leadSponsor || {};

    const nctId = id.nctId || '';
    if (!nctId) return null;

    // Extract locations
    const locationList = contacts.locationList?.location || [];
    const locationArr = Array.isArray(locationList) ? locationList : [locationList];
    const locations = locationArr.slice(0, 5).map((loc) => ({
      facility: loc.facility || '',
      city: loc.city || '',
      state: loc.state || '',
      country: loc.country || '',
    }));

    // Extract contact info
    const centralContacts = contacts.centralContactList?.centralContact || [];
    const contactArr = Array.isArray(centralContacts) ? centralContacts : [centralContacts];
    const contact = contactArr[0] || {};

    // Extract interventions
    const interventionNames = (Array.isArray(interventions) ? interventions : [interventions])
      .slice(0, 3)
      .map((i) => i.interventionName || '')
      .filter(Boolean);

    // Determine phase
    const phases = status.phases || proto.designModule?.phases || [];
    const phase = Array.isArray(phases) ? phases.join(', ') : phases || 'N/A';

    return {
      id: `ct_${nctId}`,
      nctId,
      title: id.briefTitle || id.officialTitle || 'Untitled Trial',
      officialTitle: id.officialTitle || '',
      summary: desc.briefSummary || '',
      status: status.overallStatus || 'Unknown',
      phase,
      startDate: status.startDateStruct?.date || '',
      completionDate: status.completionDateStruct?.date || status.primaryCompletionDateStruct?.date || '',
      enrollment: proto.designModule?.enrollmentInfo?.count || null,
      conditions: Array.isArray(conditions) ? conditions : [conditions].filter(Boolean),
      interventions: interventionNames,
      eligibility: {
        criteria: eligibility.eligibilityCriteria || '',
        gender: eligibility.sex || 'All',
        minAge: eligibility.minimumAge || '',
        maxAge: eligibility.maximumAge || '',
        healthyVolunteers: eligibility.healthyVolunteers || '',
      },
      locations,
      contact: {
        name: contact.centralContactName || '',
        phone: contact.centralContactPhone || '',
        email: contact.centralContactEMail || '',
      },
      sponsor: sponsor.leadSponsorName || '',
      studyType: proto.designModule?.studyType || '',
      lastUpdated: status.lastUpdatePostDateStruct?.date || '',
      url: `https://clinicaltrials.gov/study/${nctId}`,
      source: 'ClinicalTrials.gov',
      relevanceScore: 0,
    };
  } catch (err) {
    return null;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = { getClinicalTrials };
