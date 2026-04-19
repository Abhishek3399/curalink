import React, { useState } from 'react';
import '../styles/LandingPage.css';

const SAMPLE_QUERIES = [
  { disease: "Parkinson's disease", intent: 'Deep Brain Stimulation', location: 'Toronto, Canada' },
  { disease: 'Lung cancer', intent: 'Latest immunotherapy treatments', location: '' },
  { disease: 'Diabetes', intent: 'Clinical trials Type 2', location: '' },
  { disease: "Alzheimer's disease", intent: 'Early detection biomarkers', location: '' },
];

export default function LandingPage({ onStart }) {
  const [mode, setMode] = useState('structured');
  const [form, setForm] = useState({ patientName: '', disease: '', intent: '', location: '' });
  const [naturalQuery, setNaturalQuery] = useState('');
  const [errors, setErrors] = useState({});

  const handleChange = (e) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
    if (errors[e.target.name]) setErrors(prev => ({ ...prev, [e.target.name]: '' }));
  };

  const validate = () => {
    if (mode === 'structured' && !form.disease.trim()) {
      setErrors({ disease: 'Disease or condition is required.' });
      return false;
    }
    if (mode === 'natural' && !naturalQuery.trim()) {
      setErrors({ natural: 'Please enter a research question.' });
      return false;
    }
    return true;
  };

  const handleSubmit = () => {
    if (!validate()) return;
    if (mode === 'structured') {
      onStart({ ...form, message: `${form.intent || 'Research overview'} — ${form.disease}` });
    } else {
      onStart({ message: naturalQuery, disease: '', intent: '', patientName: '', location: '' });
    }
  };

  const handleSample = (sample) => {
    setForm({ patientName: '', ...sample });
    setMode('structured');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(); }
  };

  return (
    <div className="landing">
      <div className="landing__grid" />

      <div className="landing__container">
        {/* Header */}
        <header className="landing__header">
          <div className="landing__logo">
            <div className="landing__logo-mark">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M10 2v16M2 10h16" stroke="#00d4aa" strokeWidth="2" strokeLinecap="round"/>
                <circle cx="10" cy="10" r="3" fill="#00d4aa" fillOpacity="0.3" stroke="#00d4aa" strokeWidth="1.5"/>
              </svg>
            </div>
            <span className="landing__logo-text">Cura<span>link</span></span>
          </div>
          <div className="landing__header-right">
            <span className="badge badge-teal">PubMed</span>
            <span className="badge badge-blue">OpenAlex</span>
            <span className="badge badge-purple">ClinicalTrials.gov</span>
            <span className="badge badge-grey">Llama 3.2</span>
          </div>
        </header>

        {/* Hero */}
        <section className="landing__hero">
          <div className="landing__eyebrow">
            <span className="landing__eyebrow-dot" />
            AI Medical Research Assistant
          </div>
          <h1 className="landing__title">
            Evidence-Based Answers
            <span className="landing__title-line2">Powered by Real Research</span>
          </h1>
          <p className="landing__subtitle">
            Curalink retrieves and ranks hundreds of peer-reviewed publications and active
            clinical trials, then uses an open-source LLM to synthesize structured,
            source-attributed insights — personalized to your condition.
          </p>
        </section>

        {/* Stats */}
        <div className="landing__stats">
          {[
            { icon: '📄', value: '50M+', label: 'Publications Indexed' },
            { icon: '🧪', value: '500K+', label: 'Clinical Trials' },
            { icon: '🔍', value: '150–300', label: 'Candidates per Query' },
            { icon: '🤖', value: 'Llama 3.2', label: 'LLM Engine' },
          ].map(s => (
            <div className="landing__stat" key={s.label}>
              <span className="landing__stat-icon">{s.icon}</span>
              <span className="landing__stat-value">{s.value}</span>
              <span className="landing__stat-label">{s.label}</span>
            </div>
          ))}
        </div>

        {/* Form */}
        <div className="landing__form-card glow-border">
          <div className="landing__mode-toggle">
            <button className={`landing__mode-btn ${mode === 'structured' ? 'active' : ''}`} onClick={() => setMode('structured')}>
              <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
                <rect x="1" y="1" width="4.5" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.4"/>
                <rect x="7.5" y="1" width="4.5" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.4"/>
                <rect x="1" y="7.5" width="4.5" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.4"/>
                <rect x="7.5" y="7.5" width="4.5" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.4"/>
              </svg>
              Structured Input
            </button>
            <button className={`landing__mode-btn ${mode === 'natural' ? 'active' : ''}`} onClick={() => setMode('natural')}>
              <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
                <path d="M1.5 3.5h10M1.5 6.5h7M1.5 9.5h5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
              </svg>
              Natural Language
            </button>
          </div>

          {mode === 'structured' ? (
            <div className="landing__form stagger">
              <div className="landing__form-row">
                <div className="landing__form-field animate-fade-up">
                  <label className="input-label">Patient Name <span style={{color:'var(--text-muted)',fontWeight:400}}>(optional)</span></label>
                  <input className="input-field" name="patientName" value={form.patientName} onChange={handleChange} placeholder="e.g. John Smith" />
                </div>
                <div className="landing__form-field animate-fade-up">
                  <label className="input-label">Disease / Condition <span style={{color:'var(--red)'}}>*</span></label>
                  <input className={`input-field ${errors.disease ? 'input-error' : ''}`} name="disease" value={form.disease} onChange={handleChange} onKeyDown={handleKeyDown} placeholder="e.g. Parkinson's disease" />
                  {errors.disease && <span className="input-error-text">{errors.disease}</span>}
                </div>
              </div>
              <div className="landing__form-row">
                <div className="landing__form-field animate-fade-up">
                  <label className="input-label">Research Query / Intent</label>
                  <input className="input-field" name="intent" value={form.intent} onChange={handleChange} onKeyDown={handleKeyDown} placeholder="e.g. Deep Brain Stimulation, latest treatments" />
                </div>
                <div className="landing__form-field animate-fade-up">
                  <label className="input-label">Location <span style={{color:'var(--text-muted)',fontWeight:400}}>(for trial proximity)</span></label>
                  <input className="input-field" name="location" value={form.location} onChange={handleChange} onKeyDown={handleKeyDown} placeholder="e.g. Toronto, Canada" />
                </div>
              </div>
            </div>
          ) : (
            <div className="landing__natural animate-fade-in">
              <label className="input-label">Research Question</label>
              <textarea className={`input-field landing__textarea ${errors.natural ? 'input-error' : ''}`} value={naturalQuery} onChange={e => { setNaturalQuery(e.target.value); setErrors({}); }} onKeyDown={handleKeyDown} placeholder="e.g. What are the latest treatments for lung cancer? Are there any clinical trials I can join?" rows={4} />
              {errors.natural && <span className="input-error-text">{errors.natural}</span>}
            </div>
          )}

          <div className="landing__form-footer">
            <button className="btn btn-primary landing__submit-btn" onClick={handleSubmit}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              Start Research
            </button>
            <span className="landing__disclaimer">
              For research and informational purposes only — not a substitute for professional medical advice.
            </span>
          </div>
        </div>

        {/* Samples */}
        <div className="landing__samples">
          <p className="landing__samples-label">Try a sample query</p>
          <div className="landing__samples-grid">
            {SAMPLE_QUERIES.map((s, i) => (
              <button key={i} className="landing__sample-btn" onClick={() => handleSample(s)}>
                <span className="landing__sample-disease">{s.disease}</span>
                <span className="landing__sample-intent">{s.intent}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Pipeline */}
        <div className="landing__pipeline">
          {[
            { step: '01', label: 'Query Expansion', desc: 'Synonyms + Boolean terms' },
            { step: '02', label: 'Deep Retrieval', desc: '150–300 candidates' },
            { step: '03', label: 'Re-Ranking', desc: 'TF-IDF + recency + citations' },
            { step: '04', label: 'LLM Synthesis', desc: 'Llama 3.2 via Ollama' },
          ].map((p, i) => (
            <div className="landing__pipeline-step" key={i}>
              <span className="landing__pipeline-num">{p.step}</span>
              <div>
                <div className="landing__pipeline-label">{p.label}</div>
                <div className="landing__pipeline-desc">{p.desc}</div>
              </div>
              {i < 3 && <div className="landing__pipeline-arrow">→</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
