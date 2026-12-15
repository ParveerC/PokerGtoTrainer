import { useState } from 'react';
import DrillGame from './DrillGame.jsx';
import NpcGame from './NpcGame.jsx';
import DefendGame from './DefendGame.jsx';
import AccountWidget from './components/AccountWidget.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { useSpotlightEffect } from './hooks/useSpotlightEffect.js';
import './App.css';

export default function App() {
  const [mode, setMode] = useState('drill'); // 'drill' | 'defend' | 'npc'

  useSpotlightEffect();

  return (
    <AuthProvider>
      <div className="app">
        <header className="app__header">
          <div className="brand">
            <span className="brand__mark">♠</span>
            <div>
              <h1>Range&nbsp;First</h1>
              <p className="brand__sub">6-max preflop training</p>
            </div>
          </div>
          <nav className="mode-nav" aria-label="Game mode">
            <button
              type="button"
              className={`mode-nav__btn ${mode === 'drill' ? 'mode-nav__btn--active' : ''}`}
              onClick={() => setMode('drill')}
              data-glow
              data-glow-color="gold"
            >
              Preflop Drill
            </button>
            <button
              type="button"
              className={`mode-nav__btn ${mode === 'defend' ? 'mode-nav__btn--active' : ''}`}
              onClick={() => setMode('defend')}
              data-glow
              data-glow-color="gold"
            >
              Facing a Raise
            </button>
            <button
              type="button"
              className={`mode-nav__btn ${mode === 'npc' ? 'mode-nav__btn--active' : ''}`}
              onClick={() => setMode('npc')}
              data-glow
              data-glow-color="gold"
            >
              vs NPCs
            </button>
          </nav>
          <div className="header-account">
            <AccountWidget />
          </div>
        </header>

        {mode === 'drill' && <DrillGame />}
        {mode === 'defend' && <DefendGame />}
        {mode === 'npc' && <NpcGame />}
      </div>
    </AuthProvider>
  );
}
