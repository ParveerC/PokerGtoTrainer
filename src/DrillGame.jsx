import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { POSITIONS, STACK_DEPTHS, getRange, handTypeLabel } from './lib/ranges.js';
import { dealHand, randomPosition, cardsForHandType } from './lib/deck.js';
import { loadJSON, saveJSON } from './lib/storage.js';
import { fetchDrillStats, upsertDrillStats } from './lib/drillStats.js';
import {
  loadLocalResults, appendLocalResult, fetchHandResults, insertHandResult, insertHandResults,
} from './lib/handResults.js';
import { pickLeakSpot } from './lib/leaks.js';
import LeakReport from './components/LeakReport.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { Card, TableSeats } from './components/Table.jsx';

const RANK_ORDER = ['A','K','Q','J','T','9','8','7','6','5','4','3','2'];
const LIFETIME_KEY = 'rangeFirst:lifetimeDrillStats';

const POSITION_HELP = [
  {
    key: 'UTG',
    name: 'Under the Gun (UTG)',
    summary: 'First to act preflop — the tightest opening range.',
    detail: 'Five players still have a chance to wake up behind you, so you need stronger hands to open from here.',
  },
  {
    key: 'HJ',
    name: 'Hijack (HJ)',
    summary: 'Two seats left of the button.',
    detail: 'A middle position: wider than UTG, but still several players left to act, so stay disciplined.',
  },
  {
    key: 'CO',
    name: 'Cutoff (CO)',
    summary: 'One seat left of the button.',
    detail: 'Only the button and blinds remain — you can open noticeably wider and steal more often.',
  },
  {
    key: 'BTN',
    name: 'Button (BTN)',
    summary: 'The dealer seat — best position at the table.',
    detail: 'You act last on every postflop street, so this spot has the widest opening range in 6-max.',
  },
  {
    key: 'SB',
    name: 'Small Blind (SB)',
    summary: 'Posts half a big blind, acts near the end preflop.',
    detail: 'You will be out of position postflop versus the button, so opens here are tighter than on the button!',
  },
  {
    key: 'BB',
    name: 'Big Blind (BB)',
    summary: 'Posts the full big blind — not an RFI spot in this drill.',
    detail: 'When everyone folds to you, you already have money in the pot. This trainer focuses on raise-first-in spots from UTG through SB.',
  },
];

function HelpModal({ open, onClose }) {
  useEffect(() => {
    if (!open) return;
    function onKey(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="help-modal" role="dialog" aria-modal="true" aria-labelledby="drill-help-title">
      <button type="button" className="help-modal__backdrop" aria-label="Close help" onClick={onClose} />
      <div className="help-modal__panel">
        <div className="help-modal__header">
          <h2 id="drill-help-title">6-max positions</h2>
          <button
            type="button"
            className="help-modal__close"
            onClick={onClose}
            aria-label="Close"
            data-glow
            data-glow-color="red"
          >
            ×
          </button>
        </div>
        <p className="help-modal__intro">
          In 6-max, seats are named by how far you are from the button (dealer). Later positions can
          open wider because fewer players remain to act.
        </p>
        <ul className="help-modal__list">
          {POSITION_HELP.map((item) => (
            <li key={item.key} className="help-modal__item">
              <div className="help-modal__item-head">
                <span className="help-modal__badge">{item.key}</span>
                <span className="help-modal__name">{item.name}</span>
              </div>
              <p className="help-modal__summary">{item.summary}</p>
              <p className="help-modal__detail">{item.detail}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function RangeMatrix({ rangeSet, heroLabel, revealed }) {
  return (
    <div className={`matrix-wrap ${revealed ? 'matrix-wrap--revealed' : 'matrix-wrap--hidden'}`}>
      <div className={`matrix ${revealed ? 'matrix--revealed' : 'matrix--hidden'}`}>
      {RANK_ORDER.map((r1) =>
        RANK_ORDER.map((r2) => {
          const i = RANK_ORDER.indexOf(r1);
          const j = RANK_ORDER.indexOf(r2);
          let label;
          if (i === j) label = `${r1}${r1}`;
          else if (i < j) label = `${r1}${r2}s`;
          else label = `${r2}${r1}o`;
          const inRange = rangeSet.has(label);
          const isHero = revealed && label === heroLabel;
          return (
            <div
              key={label}
              className={[
                'matrix__cell',
                inRange ? 'matrix__cell--in' : 'matrix__cell--out',
                isHero ? 'matrix__cell--hero' : '',
              ].join(' ')}
              title={revealed ? label : undefined}
            >
              {revealed ? label : ''}
            </div>
          );
        })
      )}
      </div>
      {!revealed && <div className="matrix-wrap__veil" aria-hidden="true" />}
    </div>
  );
}

export default function DrillGame() {
  const [posMode, setPosMode] = useState('ANY'); // 'ANY' | 'LEAK' | a position key
  const [stackKey, setStackKey] = useState('100');
  const [position, setPosition] = useState(POSITIONS[0]);
  const [holeCards, setHoleCards] = useState(() => dealHand());
  const [decision, setDecision] = useState(null); // 'fold' | 'raise'
  const [answered, setAnswered] = useState(false);
  const [stats, setStats] = useState({ hands: 0, correct: 0, streak: 0, bestStreak: 0 });
  const [lifetime, setLifetime] = useState(() => loadJSON(LIFETIME_KEY, { hands: 0, correct: 0 }));
  const [history, setHistory] = useState([]);
  const [helpOpen, setHelpOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  // Every decision (hand_results rows), oldest first. Account rows when
  // signed in, this browser's rows otherwise.
  const [results, setResults] = useState(() => loadLocalResults());
  const [saveError, setSaveError] = useState('');
  const [leakSpot, setLeakSpot] = useState(null); // why the Leak Drill dealt this hand

  const { user } = useAuth();
  const lifetimeRef = useRef(lifetime);
  useEffect(() => { lifetimeRef.current = lifetime; }, [lifetime]);

  const resultsRef = useRef(results);
  useEffect(() => { resultsRef.current = results; }, [results]);

  // Load per-hand history from the account (or this browser when signed
  // out). The first time an account has no rows, upload this browser's
  // history so earlier practice still counts toward the leak drill.
  useEffect(() => {
    if (!user) {
      setResults(loadLocalResults());
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        let remote = await fetchHandResults(user.id);
        if (!remote.length) {
          const local = loadLocalResults();
          if (local.length) {
            await insertHandResults(user.id, local);
            remote = local;
          }
        }
        if (!cancelled) {
          setResults(remote);
          setSaveError('');
        }
      } catch (err) {
        console.error('Failed to load hand history:', err);
        if (!cancelled) setSaveError('Could not load your hand history from your account.');
      }
    })();
    return () => { cancelled = true; };
  }, [user]);

  const syncedUserIdRef = useRef(null);
  useEffect(() => {
    if (!user) {
      syncedUserIdRef.current = null;
      return;
    }
    if (syncedUserIdRef.current === user.id) return;
    syncedUserIdRef.current = user.id;

    let cancelled = false;
    (async () => {
      try {
        const remote = await fetchDrillStats(user.id);
        if (cancelled) return;
        if (remote) {
          setLifetime(remote);
          saveJSON(LIFETIME_KEY, remote);
        } else {
          await upsertDrillStats(user.id, lifetimeRef.current);
        }
      } catch (err) {
        console.error('Failed to sync lifetime drill stats:', err);
      }
    })();

    return () => { cancelled = true; };
  }, [user]);

  const lastSpotRef = useRef(null);
  const dealNew = useCallback(() => {
    if (posMode === 'LEAK') {
      const spot = pickLeakSpot(resultsRef.current, stackKey, { avoid: lastSpotRef.current });
      lastSpotRef.current = spot;
      setLeakSpot(spot);
      setPosition(POSITIONS.find((p) => p.key === spot.position));
      setHoleCards(cardsForHandType(spot.hand));
    } else {
      setLeakSpot(null);
      setPosition(posMode === 'ANY' ? randomPosition(POSITIONS) : POSITIONS.find((p) => p.key === posMode));
      setHoleCards(dealHand());
    }
    setDecision(null);
    setAnswered(false);
  }, [posMode, stackKey]);

  useEffect(() => { dealNew(); /* eslint-disable-next-line */ }, [posMode]);
  // Leak Drill spots are picked per stack depth, so re-deal when it changes.
  useEffect(() => { if (posMode === 'LEAK') dealNew(); /* eslint-disable-next-line */ }, [stackKey]);

  const { set: rangeSet, pct: rangePct } = useMemo(
    () => getRange(position.key, stackKey),
    [position, stackKey]
  );

  const heroLabel = useMemo(() => {
    const [a, b] = holeCards;
    const suited = a.suit === b.suit;
    return handTypeLabel(a.rank, b.rank, suited);
  }, [holeCards]);

  const correctAction = rangeSet.has(heroLabel) ? 'raise' : 'fold';

  const submit = useCallback((action) => {
    if (answered) return;
    setDecision(action);
    setAnswered(true);
    const isCorrect = action === correctAction;
    setStats((s) => {
      const streak = isCorrect ? s.streak + 1 : 0;
      return {
        hands: s.hands + 1,
        correct: s.correct + (isCorrect ? 1 : 0),
        streak,
        bestStreak: Math.max(s.bestStreak, streak),
      };
    });
    setLifetime((l) => {
      const next = { hands: l.hands + 1, correct: l.correct + (isCorrect ? 1 : 0) };
      saveJSON(LIFETIME_KEY, next);
      if (user) {
        upsertDrillStats(user.id, next).catch((err) => {
          console.error('Failed to save lifetime drill stats:', err);
        });
      }
      return next;
    });
    setHistory((h) => [
      { hand: heroLabel, position: position.label, action, correctAction, isCorrect },
      ...h,
    ].slice(0, 12));

    const row = {
      created_at: new Date().toISOString(),
      mode: posMode === 'LEAK' ? 'leak' : 'drill',
      position: position.key,
      stack: stackKey,
      hand: heroLabel,
      cards: holeCards.map((c) => `${c.rank}${c.suit}`).join(''),
      action,
      correct_action: correctAction,
      is_correct: isCorrect,
    };
    setResults((r) => [...r, row]);
    if (user) {
      insertHandResult(user.id, row)
        .then(() => setSaveError(''))
        .catch((err) => {
          console.error('Failed to save hand result:', err);
          setSaveError('Last hand was not saved to your account.');
        });
    } else {
      appendLocalResult(row);
    }
  }, [answered, correctAction, heroLabel, position, user, posMode, stackKey, holeCards]);

  useEffect(() => {
    function onKey(e) {
      const k = e.key.toLowerCase();
      if (!answered) {
        if (k === 'f') submit('fold');
        if (k === 'r') submit('raise');
      } else if (k === 'n' || k === ' ') {
        e.preventDefault();
        dealNew();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answered, submit, dealNew]);

  const accuracy = stats.hands ? Math.round((stats.correct / stats.hands) * 100) : 0;
  const wrongSession = stats.hands - stats.correct;
  const wrongLifetime = lifetime.hands - lifetime.correct;
  const lifetimeAccuracy = lifetime.hands ? Math.round((lifetime.correct / lifetime.hands) * 100) : 0;

  return (
    <>
      <div className="mode-toolbar">
        <button
          type="button"
          className="btn-help"
          onClick={() => setHelpOpen(true)}
          aria-haspopup="dialog"
          data-glow
          data-glow-color="purple"
        >
          ? Help
        </button>
        <button
          type="button"
          className="btn-help"
          onClick={() => setReportOpen(true)}
          aria-haspopup="dialog"
          data-glow
          data-glow-color="purple"
        >
          Leak Report
        </button>
        <div className="stat-line">
          <div className="stat-line__item">
            <span className="stat-line__value stat-line__value--good">{stats.correct}</span>
            <span className="stat-line__label">right</span>
          </div>
          <div className="stat-line__item">
            <span className="stat-line__value stat-line__value--bad">{wrongSession}</span>
            <span className="stat-line__label">wrong</span>
          </div>
          <div className="stat-line__item">
            <span className="stat-line__value">{accuracy}%</span>
            <span className="stat-line__label">accuracy</span>
          </div>
          <div className="stat-line__item">
            <span className="stat-line__value">{stats.streak}</span>
            <span className="stat-line__label">streak</span>
          </div>
        </div>
      </div>

      <div className="controls">
        <div className="control-group">
          <span className="control-group__label">Position</span>
          <div className="chip-row">
            <button
              className={`chip ${posMode === 'ANY' ? 'chip--active' : ''}`}
              onClick={() => setPosMode('ANY')}
              data-glow
              data-glow-color="blue"
            >Mixed</button>
            <button
              className={`chip chip--leak ${posMode === 'LEAK' ? 'chip--active' : ''}`}
              onClick={() => setPosMode('LEAK')}
              title="Deals the spots you miss most often, plus borderline hands"
              data-glow
              data-glow-color="red"
            >Leak drill</button>
            {POSITIONS.map((p) => (
              <button
                key={p.key}
                className={`chip ${posMode === p.key ? 'chip--active' : ''}`}
                onClick={() => setPosMode(p.key)}
                data-glow
                data-glow-color="blue"
              >{p.key}</button>
            ))}
          </div>
        </div>
        <div className="control-group">
          <span className="control-group__label">Effective stack</span>
          <div className="chip-row">
            {STACK_DEPTHS.map((s) => (
              <button
                key={s.key}
                className={`chip ${stackKey === s.key ? 'chip--active' : ''}`}
                onClick={() => setStackKey(s.key)}
                data-glow
                data-glow-color="blue"
              >{s.label}</button>
            ))}
          </div>
        </div>
      </div>

      <main className="table-area">
        <div className="table-col">
          <div className="felt__position-tag">{position.label} &middot; opens {rangePct.toFixed(0)}% of hands</div>
          {leakSpot && (
            <div className={`leak-tag leak-tag--${leakSpot.reason}`}>
              {leakSpot.reason === 'leak' && leakSpot.stats
                ? `Leak drill · missed ${leakSpot.stats.recentMisses} of your last ${leakSpot.stats.recent.length} here`
                : leakSpot.reason === 'borderline'
                  ? 'Leak drill · borderline spot'
                  : 'Leak drill · random check'}
            </div>
          )}
          <div className="felt shine-border">
          <TableSeats heroKey={position.key} />
          <div className="felt__center">
            <div className="hole-cards">
              <Card card={holeCards[0]} />
              <Card card={holeCards[1]} />
            </div>

          {!answered ? (
            <div className="actions">
              <button
                className="btn btn--fold"
                onClick={() => submit('fold')}
                data-glow
                data-glow-color="red"
              >
                Fold <kbd>F</kbd>
              </button>
              <button
                className="btn btn--raise"
                onClick={() => submit('raise')}
                data-glow
                data-glow-color="green"
              >
                Raise 2.5bb <kbd>R</kbd>
              </button>
            </div>
          ) : (
            <div className={`feedback ${decision === correctAction ? 'feedback--good' : 'feedback--bad'}`}>
              <p className="feedback__headline">
                {decision === correctAction ? 'Correct' : 'Leak'} — {heroLabel} from {position.key}
              </p>
              <p className="feedback__detail">
                {correctAction === 'raise'
                  ? `${heroLabel} is inside the ${position.key} opening range.`
                  : `${heroLabel} is outside the ${position.key} opening range — this is a fold.`}
              </p>
              <button
                className="btn btn--next"
                onClick={dealNew}
                data-glow
                data-glow-color="gold"
              >
                Next hand <kbd>N</kbd>
              </button>
            </div>
          )}
          </div>
          </div>
        </div>

        <aside className="side-panel shine-border">
          <div className="side-panel__header">
            <h2>{position.key} opening range</h2>
            <span className="side-panel__pct">{rangePct.toFixed(0)}%</span>
          </div>
          <RangeMatrix rangeSet={rangeSet} heroLabel={heroLabel} revealed={answered} />
          <p className="side-panel__hint">
            {answered ? 'Gold cells are in the opening range.' : 'Fold or raise to reveal the range.'}
          </p>

          <div className="lifetime-panel">
            <h3>{user ? 'Lifetime (your account)' : 'Lifetime (this browser)'}</h3>
            <div className="stat-line stat-line--compact">
              <div className="stat-line__item">
                <span className="stat-line__value stat-line__value--good">{lifetime.correct}</span>
                <span className="stat-line__label">right</span>
              </div>
              <div className="stat-line__item">
                <span className="stat-line__value stat-line__value--bad">{wrongLifetime}</span>
                <span className="stat-line__label">wrong</span>
              </div>
              <div className="stat-line__item">
                <span className="stat-line__value">{lifetimeAccuracy}%</span>
                <span className="stat-line__label">accuracy</span>
              </div>
            </div>
          </div>

          <div className="history">
            <h3>Recent hands</h3>
            <ul>
              {history.length === 0 && <li className="history__empty">No hands played yet.</li>}
              {history.map((h, idx) => (
                <li key={idx} className={h.isCorrect ? 'history__ok' : 'history__miss'}>
                  <span>{h.hand}</span>
                  <span>{h.position}</span>
                  <span>{h.action}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </main>

      <footer className="app__footer">
        Ranges are hand-curated to match commonly-published solver-style charts, not licensed solver
        output — treat as a training model, not exact GTO. Best streak this session: {stats.bestStreak}.
        {' '}{user ? 'Signed in — every hand is saved to your account.' : 'Sign in to save every hand to an account instead of just this browser.'}
        {saveError && <span className="save-error"> {saveError}</span>}
      </footer>

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      <LeakReport
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        results={results}
        signedIn={!!user}
        onDrill={() => { setReportOpen(false); setPosMode('LEAK'); }}
      />
    </>
  );
}
