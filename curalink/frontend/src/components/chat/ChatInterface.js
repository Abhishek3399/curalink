import React, { useState, useRef, useEffect, useCallback } from 'react';
import { v4 as uuidv4 } from 'uuid';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import PublicationCard from '../research/PublicationCard';
import TrialCard from '../research/TrialCard';
import ResearchStats from '../research/ResearchStats';
import '../../styles/ChatInterface.css';

const API_BASE = process.env.REACT_APP_API_URL || '';

export default function ChatInterface({ initialSession, onNewSession }) {
  const [messages, setMessages]           = useState([]);
  const [inputValue, setInputValue]       = useState('');
  const [isLoading, setIsLoading]         = useState(false);
  const [sessionId]                       = useState(() => uuidv4());
  const [activePanel, setActivePanel]     = useState(null);
  const [latestResearch, setLatestResearch] = useState(null);
  const [sidebarOpen, setSidebarOpen]     = useState(false);
  const [sessionList, setSessionList]     = useState([]);

  const messagesEndRef = useRef(null);
  const inputRef       = useRef(null);
  const hasSentInitial = useRef(false);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, isLoading]);

  useEffect(() => {
    if (initialSession && !hasSentInitial.current) {
      hasSentInitial.current = true;
      const { patientName, disease, intent, location } = initialSession;
      sendMessage(initialSession.message || `${intent || 'Research overview'} — ${disease}`, { patientName, disease, intent, location });
    }
  }, [initialSession]);

  useEffect(() => {
    fetch(`${API_BASE}/api/chat/sessions`)
      .then(r => r.ok ? r.json() : null)
      .then(d => d && setSessionList(d.sessions || []))
      .catch(() => {});
  }, []);

  const sendMessage = useCallback(async (text, structuredContext = {}) => {
    if (!text?.trim() && !structuredContext.disease) return;

    setMessages(prev => [...prev, { id: uuidv4(), role: 'user', content: text, timestamp: new Date() }]);
    setInputValue('');
    setIsLoading(true);

    try {
      const res = await fetch(`${API_BASE}/api/chat/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, sessionId, ...structuredContext }),
      });

      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || `Server error ${res.status}`);
      }

      const data = await res.json();

      setMessages(prev => [...prev, {
        id: uuidv4(), role: 'assistant',
        content: data.response?.text || 'No response generated.',
        timestamp: new Date(),
        research: data.research, query: data.query, metadata: data.metadata,
        llmSource: data.response?.llmSource,
      }]);

      setLatestResearch(data.research);
      if (data.research?.publications?.length > 0 || data.research?.trials?.length > 0) {
        setActivePanel('publications');
      }
    } catch (err) {
      setMessages(prev => [...prev, {
        id: uuidv4(), role: 'error',
        content: `Request failed: ${err.message}. Please ensure the backend server is running on port 5000.`,
        timestamp: new Date(),
      }]);
    } finally {
      setIsLoading(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [sessionId]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(inputValue); }
  };

  const pubs   = latestResearch?.publications || [];
  const trials = latestResearch?.trials       || [];

  return (
    <div className="chat-layout">
      {/* Sidebar */}
      <aside className={`chat-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="chat-sidebar__header">
          <div className="chat-sidebar__logo">
            <div className="chat-sidebar__logo-mark">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M7 1v12M1 7h12" stroke="#00d4aa" strokeWidth="1.8" strokeLinecap="round"/>
              </svg>
            </div>
            <span className="chat-sidebar__logo-text">Cura<span>link</span></span>
          </div>
          <button className="btn btn-ghost chat-sidebar__new-btn" onClick={onNewSession}>
            <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
              <path d="M5.5 1v9M1 5.5h9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
            </svg>
            New
          </button>
        </div>

        <div className="chat-sidebar__section-label">Research Pipeline</div>
        <div className="chat-sidebar__pipeline">
          {[
            { icon: '📄', name: 'PubMed', desc: 'NCBI publications', cls: 'teal' },
            { icon: '📚', name: 'OpenAlex', desc: 'Open research', cls: 'blue' },
            { icon: '🧪', name: 'ClinicalTrials', desc: 'Active studies', cls: 'green' },
            { icon: '🤖', name: 'Llama 3.2', desc: 'LLM synthesis', cls: 'purple' },
          ].map(item => (
            <div className="chat-sidebar__pipeline-item" key={item.name}>
              <div className={`chat-sidebar__pipeline-icon ${item.cls}`}>{item.icon}</div>
              <div>
                <div className="chat-sidebar__pipeline-name">{item.name}</div>
                <div className="chat-sidebar__pipeline-desc">{item.desc}</div>
              </div>
            </div>
          ))}
        </div>

        {sessionList.length > 0 && (
          <>
            <div className="chat-sidebar__section-label">Recent Sessions</div>
            <div className="chat-sidebar__sessions">
              {sessionList.slice(0, 8).map(s => (
                <div key={s.sessionId} className="chat-sidebar__session">
                  <div className="chat-sidebar__session-title">{s.title}</div>
                  {s.disease && <span className="badge badge-teal" style={{fontSize:'9px'}}>{s.disease}</span>}
                </div>
              ))}
            </div>
          </>
        )}
      </aside>

      {/* Main */}
      <main className="chat-main">
        <div className="chat-topbar">
          <button className="btn btn-ghost chat-topbar__menu" onClick={() => setSidebarOpen(o => !o)}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </button>

          <div className="chat-topbar__context">
            {initialSession?.disease    && <span className="badge badge-teal">{initialSession.disease}</span>}
            {initialSession?.patientName && <span className="badge badge-grey">{initialSession.patientName}</span>}
            {initialSession?.location   && <span className="badge badge-blue">{initialSession.location}</span>}
          </div>

          <div className="chat-topbar__actions">
            {latestResearch && (
              <>
                <button className={`btn btn-ghost chat-topbar__panel-btn ${activePanel === 'publications' ? 'active' : ''}`} onClick={() => setActivePanel(p => p === 'publications' ? null : 'publications')}>
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <rect x="1" y="1" width="12" height="3" rx="1" stroke="currentColor" strokeWidth="1.2"/>
                    <rect x="1" y="6" width="12" height="3" rx="1" stroke="currentColor" strokeWidth="1.2"/>
                    <rect x="1" y="11" width="8"  height="2" rx="1" stroke="currentColor" strokeWidth="1.2"/>
                  </svg>
                  Papers {pubs.length > 0 && <span className="chat-topbar__count">{pubs.length}</span>}
                </button>
                <button className={`btn btn-ghost chat-topbar__panel-btn ${activePanel === 'trials' ? 'active' : ''}`} onClick={() => setActivePanel(p => p === 'trials' ? null : 'trials')}>
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path d="M5 1v4L2 10a1 1 0 001 1h8a1 1 0 001-1L9 5V1" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
                    <path d="M4 1h6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
                  </svg>
                  Trials {trials.length > 0 && <span className="chat-topbar__count">{trials.length}</span>}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="chat-body">
          <div className="chat-messages">
            {messages.length === 0 && !isLoading && (
              <div className="chat-empty">
                <div className="chat-empty__icon">
                  <svg width="44" height="44" viewBox="0 0 36 36" fill="none">
                    <circle cx="18" cy="18" r="17" stroke="#00d4aa" strokeWidth="1.5" strokeOpacity="0.3"/>
                    <path d="M18 8v20M8 18h20" stroke="#00d4aa" strokeWidth="2" strokeLinecap="round" strokeOpacity="0.3"/>
                    <circle cx="18" cy="18" r="4" fill="#00d4aa" fillOpacity="0.1" stroke="#00d4aa" strokeWidth="1.5" strokeOpacity="0.3"/>
                  </svg>
                </div>
                <div className="chat-empty__title">Running research pipeline…</div>
                <div className="chat-empty__sub">Fetching publications and trials across 3 sources</div>
              </div>
            )}

            <div className="stagger">
              {messages.map(msg => <MessageBubble key={msg.id} message={msg} />)}
            </div>

            {isLoading && <ThinkingIndicator />}
            <div ref={messagesEndRef} />
          </div>

          <div className="chat-input-area">
            {latestResearch && (
              <ResearchStats stats={latestResearch.stats} processingTime={messages.slice(-1)[0]?.metadata?.processingTimeMs} />
            )}
            <div className="chat-input-row">
              <textarea ref={inputRef} className="chat-input" value={inputValue} onChange={e => setInputValue(e.target.value)} onKeyDown={handleKeyDown} placeholder="Ask a follow-up question, or start a new research query…" rows={1} disabled={isLoading} />
              <button className="chat-send-btn" onClick={() => sendMessage(inputValue)} disabled={isLoading || !inputValue.trim()}>
                {isLoading
                  ? <span className="spinner" style={{width:16,height:16}} />
                  : <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M14 8L2 2l2.5 6L2 14l12-6z" fill="currentColor"/></svg>
                }
              </button>
            </div>
            <div className="chat-input-hint">
              Press <kbd>Enter</kbd> to send · <kbd>Shift+Enter</kbd> for new line · Follow-ups maintain context
            </div>
          </div>
        </div>
      </main>

      {/* Research Panel */}
      {activePanel && latestResearch && (
        <aside className="research-panel">
          <div className="research-panel__header">
            <div className="research-panel__tabs">
              <button className={`research-panel__tab ${activePanel === 'publications' ? 'active' : ''}`} onClick={() => setActivePanel('publications')}>
                Publications ({pubs.length})
              </button>
              <button className={`research-panel__tab ${activePanel === 'trials' ? 'active' : ''}`} onClick={() => setActivePanel('trials')}>
                Trials ({trials.length})
              </button>
            </div>
            <button className="btn btn-ghost research-panel__close" onClick={() => setActivePanel(null)}>
              <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
                <path d="M1 1l11 11M12 1L1 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
              </svg>
            </button>
          </div>

          <div className="research-panel__body stagger">
            {activePanel === 'publications' && (
              pubs.length > 0
                ? pubs.map((pub, i) => <PublicationCard key={pub.id || i} publication={pub} index={i} />)
                : <div className="research-panel__empty">No publications retrieved for this query.</div>
            )}
            {activePanel === 'trials' && (
              trials.length > 0
                ? trials.map((trial, i) => <TrialCard key={trial.id || i} trial={trial} index={i} />)
                : <div className="research-panel__empty">No clinical trials found for this query.</div>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}

function MessageBubble({ message }) {
  const isUser  = message.role === 'user';
  const isError = message.role === 'error';

  return (
    <div className={`message message--${message.role} animate-fade-up`}>
      {!isUser && (
        <div className="message__avatar">
          {isError ? '⚠' : (
            <svg width="15" height="15" viewBox="0 0 36 36" fill="none">
              <circle cx="18" cy="18" r="17" stroke="#00d4aa" strokeWidth="2"/>
              <path d="M18 8v20M8 18h20" stroke="#00d4aa" strokeWidth="2" strokeLinecap="round"/>
            </svg>
          )}
        </div>
      )}
      {isUser && (
        <div className="message__avatar">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <circle cx="7" cy="5" r="3" stroke="#3b9eff" strokeWidth="1.5"/>
            <path d="M1 13c0-3 2.5-5 6-5s6 2 6 5" stroke="#3b9eff" strokeWidth="1.5" strokeLinecap="round"/>
          </svg>
        </div>
      )}
      <div className="message__body">
        {isUser ? (
          <p className="message__text">{message.content}</p>
        ) : isError ? (
          <p className="message__error">{message.content}</p>
        ) : (
          <div className="markdown-body">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
          </div>
        )}

        {message.query?.expanded && !isUser && !isError && (
          <div className="message__query-info">
            <span className="message__query-label">expanded</span>
            <span className="message__query-value">{message.query.expanded}</span>
          </div>
        )}

        <div className="message__footer">
          <span className="message__time">
            {message.timestamp?.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          {message.metadata?.processingTimeMs && (
            <span className="message__perf">· {(message.metadata.processingTimeMs / 1000).toFixed(1)}s</span>
          )}
          {message.llmSource && (
            <span className="badge badge-teal" style={{fontSize:'9px',padding:'2px 7px'}}>{message.llmSource}</span>
          )}
        </div>
      </div>
    </div>
  );
}

function ThinkingIndicator() {
  return (
    <div className="message message--assistant animate-fade-in">
      <div className="message__avatar">
        <svg width="15" height="15" viewBox="0 0 36 36" fill="none">
          <circle cx="18" cy="18" r="17" stroke="#00d4aa" strokeWidth="2"/>
          <path d="M18 8v20M8 18h20" stroke="#00d4aa" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      </div>
      <div className="message__body">
        <div className="thinking">
          <div className="thinking__steps">
            {['Expanding query with synonyms','Retrieving PubMed publications','Fetching OpenAlex works','Pulling ClinicalTrials data','Re-ranking by relevance + recency','Synthesizing with Llama 3.2'].map((step, i) => (
              <div key={step} className="thinking__step" style={{animationDelay:`${i*0.45}s`}}>
                <span className="thinking__dot" style={{animationDelay:`${i*0.2}s`}} />
                <span>{step}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
