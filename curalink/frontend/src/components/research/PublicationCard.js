import React, { useState } from 'react';
import '../../styles/ResearchCards.css';

const SOURCE_COLORS = {
  PubMed:   'badge-teal',
  OpenAlex: 'badge-blue',
};

export default function PublicationCard({ publication: pub, index }) {
  const [expanded, setExpanded] = useState(false);

  const relevancePct = Math.round((pub.relevanceScore || 0) * 100);
  const relevanceColor =
    relevancePct >= 70 ? 'var(--green-400)' :
    relevancePct >= 45 ? 'var(--amber-400)' : 'var(--text-muted)';

  const authorsDisplay = pub.authors?.length > 0
    ? (pub.authors.slice(0, 3).join(', ') + (pub.authors.length > 3 ? ` +${pub.authors.length - 3}` : ''))
    : 'Authors unavailable';

  return (
    <div className="research-card animate-fade-up" style={{ animationDelay: `${index * 50}ms` }}>
      {/* Header row */}
      <div className="research-card__header">
        <div className="research-card__badges">
          <span className={`badge ${SOURCE_COLORS[pub.source] || 'badge-grey'}`}>
            {pub.source}
          </span>
          {pub.year && (
            <span className="badge badge-grey">{pub.year}</span>
          )}
        </div>
        <div className="research-card__relevance" title={`Relevance score: ${relevancePct}%`}>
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
        {pub.url ? (
          <a href={pub.url} target="_blank" rel="noopener noreferrer">
            {pub.title}
          </a>
        ) : pub.title}
      </h3>

      {/* Authors & Journal */}
      <div className="research-card__meta">
        <span className="research-card__authors">{authorsDisplay}</span>
        {pub.journal && (
          <>
            <span className="research-card__sep">·</span>
            <span className="research-card__journal">{pub.journal}</span>
          </>
        )}
      </div>

      {/* Abstract (collapsible) */}
      {pub.abstract && (
        <div className={`research-card__abstract ${expanded ? 'expanded' : ''}`}>
          <p>{expanded ? pub.abstract : pub.abstract.slice(0, 180) + (pub.abstract.length > 180 ? '...' : '')}</p>
          {pub.abstract.length > 180 && (
            <button
              className="research-card__toggle"
              onClick={() => setExpanded(e => !e)}
            >
              {expanded ? 'Show less ↑' : 'Read more ↓'}
            </button>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="research-card__footer">
        {pub.citedByCount > 0 && (
          <span className="research-card__citations">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M3 2h6M3 6h4M3 10h5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round"/>
            </svg>
            {pub.citedByCount.toLocaleString()} citations
          </span>
        )}
        {pub.url && (
          <a
            href={pub.url}
            target="_blank"
            rel="noopener noreferrer"
            className="research-card__link"
          >
            View paper →
          </a>
        )}
      </div>
    </div>
  );
}
