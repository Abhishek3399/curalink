import React, { useState } from 'react';
import '../../styles/ResearchCards.css';

const STATUS_CONFIG = {
  RECRUITING:               { label: 'Recruiting',          color: 'badge-green' },
  ACTIVE_NOT_RECRUITING:    { label: 'Active',              color: 'badge-teal'  },
  COMPLETED:                { label: 'Completed',           color: 'badge-blue'  },
  NOT_YET_RECRUITING:       { label: 'Not Yet Recruiting',  color: 'badge-amber' },
  ENROLLING_BY_INVITATION:  { label: 'By Invitation',       color: 'badge-purple'},
  TERMINATED:               { label: 'Terminated',          color: 'badge-red'   },
  SUSPENDED:                { label: 'Suspended',           color: 'badge-red'   },
  WITHDRAWN:                { label: 'Withdrawn',           color: 'badge-red'   },
};

export default function TrialCard({ trial, index }) {
  const [expanded, setExpanded] = useState(false);

  const statusConfig = STATUS_CONFIG[trial.status] || { label: trial.status || 'Unknown', color: 'badge-grey' };
  const relevancePct = Math.round((trial.relevanceScore || 0) * 100);
  const relevanceColor =
    relevancePct >= 70 ? 'var(--green-400)' :
    relevancePct >= 45 ? 'var(--amber-400)' : 'var(--text-muted)';

  const primaryLocation = trial.locations?.[0];
  const locationText = primaryLocation
    ? [primaryLocation.city, primaryLocation.state, primaryLocation.country].filter(Boolean).join(', ')
    : 'Location not specified';

  return (
    <div className="research-card research-card--trial animate-fade-up" style={{ animationDelay: `${index * 50}ms` }}>
      {/* Header */}
      <div className="research-card__header">
        <div className="research-card__badges">
          <span className={`badge ${statusConfig.color}`}>
            {statusConfig.color === 'badge-green' && <span className="trial-dot" />}
            {statusConfig.label}
          </span>
          {trial.phase && trial.phase !== 'N/A' && (
            <span className="badge badge-purple">{trial.phase}</span>
          )}
          <span className="badge badge-grey" style={{ fontFamily: 'var(--font-mono)', fontSize: '10px' }}>
            {trial.nctId}
          </span>
        </div>
        <div className="research-card__relevance">
          <div className="research-card__rel-bar">
            <div
              className="research-card__rel-fill"
              style={{ width: `${relevancePct}%`, background: relevanceColor }}
            />
          </div>
          <span className="research-card__rel-pct" style={{ color: relevanceColor }}>
            {relevancePct}%
          </span>
        </div>
      </div>

      {/* Title */}
      <h3 className="research-card__title">
        <a href={trial.url} target="_blank" rel="noopener noreferrer">
          {trial.title}
        </a>
      </h3>

      {/* Sponsor + Location */}
      <div className="research-card__meta">
        {trial.sponsor && (
          <>
            <span className="research-card__authors">{trial.sponsor}</span>
            <span className="research-card__sep">·</span>
          </>
        )}
        <span className="research-card__journal">
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" style={{ display: 'inline', marginRight: 3 }}>
            <circle cx="5" cy="4" r="2.5" stroke="currentColor" strokeWidth="1.2"/>
            <path d="M5 6.5c-2 0-4 1-4 2h8c0-1-2-2-4-2z" fill="currentColor" fillOpacity=".4"/>
          </svg>
          {locationText}
          {trial.locations?.length > 1 && ` +${trial.locations.length - 1} more`}
        </span>
      </div>

      {/* Summary (collapsible) */}
      {trial.summary && (
        <div className={`research-card__abstract ${expanded ? 'expanded' : ''}`}>
          <p>{expanded ? trial.summary : trial.summary.slice(0, 200) + (trial.summary.length > 200 ? '...' : '')}</p>
        </div>
      )}

      {/* Expandable details */}
      {expanded && (
        <div className="trial-details animate-fade-in">
          {/* Eligibility */}
          {(trial.eligibility?.minAge || trial.eligibility?.maxAge || trial.eligibility?.gender) && (
            <div className="trial-details__row">
              <span className="trial-details__label">Eligibility</span>
              <span className="trial-details__value">
                {trial.eligibility.gender !== 'All' ? trial.eligibility.gender + ' · ' : ''}
                Ages {trial.eligibility.minAge || 'Any'} – {trial.eligibility.maxAge || 'Any'}
              </span>
            </div>
          )}

          {/* Conditions */}
          {trial.conditions?.length > 0 && (
            <div className="trial-details__row">
              <span className="trial-details__label">Conditions</span>
              <span className="trial-details__value">{trial.conditions.slice(0, 3).join(', ')}</span>
            </div>
          )}

          {/* Interventions */}
          {trial.interventions?.length > 0 && (
            <div className="trial-details__row">
              <span className="trial-details__label">Interventions</span>
              <span className="trial-details__value">{trial.interventions.join(', ')}</span>
            </div>
          )}

          {/* Enrollment */}
          {trial.enrollment && (
            <div className="trial-details__row">
              <span className="trial-details__label">Enrollment</span>
              <span className="trial-details__value">{trial.enrollment.toLocaleString()} participants</span>
            </div>
          )}

          {/* Dates */}
          {(trial.startDate || trial.completionDate) && (
            <div className="trial-details__row">
              <span className="trial-details__label">Dates</span>
              <span className="trial-details__value">
                {trial.startDate && `Start: ${trial.startDate}`}
                {trial.startDate && trial.completionDate && ' · '}
                {trial.completionDate && `End: ${trial.completionDate}`}
              </span>
            </div>
          )}

          {/* Contact */}
          {trial.contact?.name && (
            <div className="trial-details__row">
              <span className="trial-details__label">Contact</span>
              <span className="trial-details__value">
                {trial.contact.name}
                {trial.contact.email && (
                  <> · <a href={`mailto:${trial.contact.email}`} className="trial-contact-link">{trial.contact.email}</a></>
                )}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="research-card__footer">
        <button
          className="research-card__toggle"
          onClick={() => setExpanded(e => !e)}
        >
          {expanded ? 'Show less ↑' : 'View details ↓'}
        </button>
        <a
          href={trial.url}
          target="_blank"
          rel="noopener noreferrer"
          className="research-card__link"
        >
          ClinicalTrials.gov →
        </a>
      </div>
    </div>
  );
}
