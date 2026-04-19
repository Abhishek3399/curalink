import React, { useState, useCallback } from 'react';
import ChatInterface from './components/chat/ChatInterface';
import LandingPage from './pages/LandingPage';
import './App.css';

function App() {
  const [activeSession, setActiveSession] = useState(null);
  const [showLanding, setShowLanding] = useState(true);

  const handleStartSession = useCallback((sessionConfig) => {
    setActiveSession(sessionConfig);
    setShowLanding(false);
  }, []);

  const handleNewSession = useCallback(() => {
    setActiveSession(null);
    setShowLanding(true);
  }, []);

  return (
    <div className="app-root">
      {showLanding ? (
        <LandingPage onStart={handleStartSession} />
      ) : (
        <ChatInterface
          initialSession={activeSession}
          onNewSession={handleNewSession}
        />
      )}
    </div>
  );
}

export default App;
