import React from 'react';
import '../../styles/ResearchCards.css';

export default function ResearchStats({ stats, processingTime }) {
  if (!stats) return null;

  const items = [
    { label: 'Pool', value: stats.publicationPool + stats.trialPool, icon: '🔍', title: 'Total retrieved before ranking' },
    { label: 'Papers', value: `${stats.publicationsShown}/${stats.publicationPool}`, icon: '📄', title: 'Publications shown / retrieved' },
    { label: 'Trials', value: `${stats.trialsShown}/${stats.trialPool}`, icon: '🧪', title: 'Trials shown / retrieved' },
    processingTime && { label: 'Time', value: `${(processingTime / 1000).toFixed(1)}s`, icon: '⚡', title: 'Total pipeline time' },
  ].filter(Boolean);

  return (
    <div className="research-stats">
      {items.map((item) => (
        <div key={item.label} className="research-stats__item" title={item.title}>
          <span className="research-stats__icon">{item.icon}</span>
          <span className="research-stats__value">{item.value}</span>
          <span className="research-stats__label">{item.label}</span>
        </div>
      ))}
    </div>
  );
}
