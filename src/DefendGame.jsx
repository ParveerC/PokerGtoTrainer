// DefendGame.jsx
// "Facing a Raise" drill: someone opens 2.5bb in front of you and you pick
// fold, call or 3-bet. Grading uses the same facing-an-open rule the NPCs
// play by (see facingOpenAction in lib/npcEngine.js): continue only with
// hands inside your seat's own range (BB borrows BTN's), 3-bet the strongest
// slice, call the rest, fold everything else.

import { useState, useEffect, useCallback, useMemo } from 'react';
import { STACK_DEPTHS, handTypeLabel } from './lib/ranges.js';
import { dealHand } from './lib/deck.js';
import { loadJSON, saveJSON } from './lib/storage.js';
import {
  ROLE_ORDER,
  facingOpenAction,
  getDefendRange,
  continueRangeSource,
  raiseTargetBb,
} from './lib/npcEngine.js';
import { Card, TableSeats } from './components/Table.jsx';

const RANK_ORDER = ['A','K','Q','J','T','9','8','7','6','5','4','3','2'];
const LIFETIME_KEY = 'rangeFirst:lifetimeDefendStats';
const OPENERS = ['UTG', 'HJ', 'CO', 'BTN', 'SB'];
const HERO_SEATS = ['HJ', 'CO', 'BTN', 'SB', 'BB'];
const OPEN_SIZE = raiseTargetBb(0, 1, 100); // 2.5bb
const ACTION_LABEL = { fold: 'Fold', call: 'Call', raise: '3-bet' };

function randomOf(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// Pick an opener that acts before hero (and a hero that acts after someone).
function pickSpot(heroMode) {
  const hero = heroMode === 'ANY' ? randomOf(HERO_SEATS) : heroMode;
  const heroIdx = ROLE_ORDER.indexOf(hero);
  const opener = randomOf(OPENERS.filter((o) => ROLE_ORDER.indexOf(o) < heroIdx));
  return { hero, opener };
}

function blindPosted(role) {
  if (role === 'SB') return 0.5;
  if (role === 'BB') return 1;
  return 0;
}

function DefendMatrix({ threeBet, call, heroLabel, revealed }) {
  return (
    <div className={`matrix-wrap ${revealed ? 'matrix-wrap--revealed' : 'matrix-wrap--hidden'}`}>
      <div className={`matrix ${revealed ? 'matrix--revealed' : 'matrix--hidden'}`}>
        {RANK_ORDER.map((r1, i) =>
          RANK_ORDER.map((r2, j) => {
            let label;
            if (i === j) label = `${r1}${r1}`;
            else if (i < j) label = `${r1}${r2}s`;
            else label = `${r2}${r1}o`;
            const kind = threeBet.has(label) ? '3bet' : call.has(label) ? 'call' : 'out';
            const isHero = revealed && label === heroLabel;
            return (
              <div
                key={label}
                className={[
                  'matrix__cell',
                  `matrix__cell--${kind}`,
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

export default function DefendGame() {
  const [heroMode, setHeroMode] = useState('ANY');
  const [stackKey, setStackKey] = useState('100');
  const [spot, setSpot] = useState(() => pickSpot('ANY'));
  const [holeCards, setHoleCards] = useState(() => dealHand());
  const [decision, setDecision] = useState(null);
  const [answered, setAnswered] = useState(false);
  const [stats, setStats] = useState({ hands: 0, correct: 0, streak: 0, bestStreak: 0 });
  const [lifetime, setLifetime] = useState(() => loadJSON(LIFETIME_KEY, { hands: 0, correct: 0 }));
  const [history, setHistory] = useState([]);

  const dealNew = useCallback(() => {
    setSpot(pickSpot(heroMode));
    setHoleCards(dealHand());
    setDecision(null);
    setAnswered(false);
  }, [heroMode]);

  useEffect(() => { dealNew(); /* eslint-disable-next-line */ }, [heroMode]);

  const heroLabel = useMemo(() => {
    const [a, b] = holeCards;
    return handTypeLabel(a.rank, b.rank, a.suit === b.suit);
  }, [holeCards]);

  const defend = useMemo(() => getDefendRange(spot.hero, stackKey), [spot.hero, stackKey]);
  const correctAction = facingOpenAction(spot.hero, heroLabel, stackKey);

  const stackBb = Number(stackKey);
  const threeBetTo = raiseTargetBb(1, OPEN_SIZE, stackBb);
  const callCost = OPEN_SIZE - blindPosted(spot.hero);

  // Table picture: seats between opener and hero have folded; blinds show posts.
  const { foldedKeys, bets } = useMemo(() => {
    const openerIdx = ROLE_ORDER.indexOf(spot.opener);
    const heroIdx = ROLE_ORDER.indexOf(spot.hero);
    const folded = ROLE_ORDER.filter((r, idx) => idx < openerIdx || (idx > openerIdx && idx < heroIdx));
    const b = { [spot.opener]: `raises ${OPEN_SIZE}bb` };
    for (const blind of ['SB', 'BB']) {
      if (blind !== spot.opener && blind !== spot.hero && !folded.includes(blind)) {
        b[blind] = `${blindPosted(blind)}bb`;
      }
    }
    if (blindPosted(spot.hero)) b[spot.hero] = `${blindPosted(spot.hero)}bb in`;
    return { foldedKeys: folded, bets: b };
  }, [spot]);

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
      return next;
    });
    setHistory((h) => [
      { hand: heroLabel, spot: `${spot.hero} vs ${spot.opener}`, action, isCorrect },
      ...h,
    ].slice(0, 12));
  }, [answered, correctAction, heroLabel, spot]);

  useEffect(() => {
    function onKey(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
      const k = e.key.toLowerCase();
      if (!answered) {
        if (k === 'f') submit('fold');
        if (k === 'c') submit('call');
        if (k === 'r' || k === '3') submit('raise');
      } else if (k === 'n' || k === ' ') {
        e.preventDefault();
        dealNew();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answered, submit, dealNew]);

  const accuracy = stats.hands ? Math.round((stats.correct / stats.hands) * 100) : 0;
  const lifetimeAccuracy = lifetime.hands ? Math.round((lifetime.correct / lifetime.hands) * 100) : 0;
  const continuePct = defend.threeBetPct + defend.callPct;
  const source = continueRangeSource(spot.hero);

  function explain() {
    const rangeNote = source === spot.hero
      ? `the ${spot.hero} opening range`
      : `the ${spot.hero} defend range (built from ${source}'s opening range)`;
    if (correctAction === 'fold') return `${heroLabel} is outside ${rangeNote}, so it folds.`;
    if (correctAction === 'raise') return `${heroLabel} is in the strongest slice of ${rangeNote}, so it 3-bets.`;
    return `${heroLabel} is inside ${rangeNote} but not strong enough to 3-bet, so it calls.`;
  }

  return (
    <>
      <div className="mode-toolbar">
        <div className="stat-line">
          <div className="stat-line__item">
            <span className="stat-line__value stat-line__value--good">{stats.correct}</span>
            <span className="stat-line__label">right</span>
          </div>
          <div className="stat-line__item">
            <span className="stat-line__value stat-line__value--bad">{stats.hands - stats.correct}</span>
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
          <span className="control-group__label">Your seat</span>
          <div className="chip-row">
            <button
              className={`chip ${heroMode === 'ANY' ? 'chip--active' : ''}`}
              onClick={() => setHeroMode('ANY')}
              data-glow
              data-glow-color="blue"
            >Mixed</button>
            {HERO_SEATS.map((k) => (
              <button
                key={k}
                className={`chip ${heroMode === k ? 'chip--active' : ''}`}
                onClick={() => setHeroMode(k)}
                data-glow
                data-glow-color="blue"
              >{k}</button>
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
          <div className="felt__position-tag">
            {spot.opener} opens {OPEN_SIZE}bb &middot; you are {spot.hero}
          </div>
          <div className="felt shine-border">
            <TableSeats heroKey={spot.hero} foldedKeys={foldedKeys} bets={bets} />
            <div className="felt__center">
              <div className="hole-cards">
                <Card card={holeCards[0]} />
                <Card card={holeCards[1]} />
              </div>

              {!answered ? (
                <div className="actions">
                  <button className="btn btn--fold" onClick={() => submit('fold')} data-glow data-glow-color="red">
                    Fold <kbd>F</kbd>
                  </button>
                  <button className="btn btn--call" onClick={() => submit('call')} data-glow data-glow-color="blue">
                    Call {callCost}bb <kbd>C</kbd>
                  </button>
                  <button className="btn btn--raise" onClick={() => submit('raise')} data-glow data-glow-color="green">
                    3-bet {threeBetTo}bb <kbd>R</kbd>
                  </button>
                </div>
              ) : (
                <div className={`feedback ${decision === correctAction ? 'feedback--good' : 'feedback--bad'}`}>
                  <p className="feedback__headline">
                    {decision === correctAction ? 'Correct' : `Leak: ${ACTION_LABEL[correctAction]}`}
                    {' '}— {heroLabel} in {spot.hero} vs {spot.opener}
                  </p>
                  <p className="feedback__detail">{explain()}</p>
                  <button className="btn btn--next" onClick={dealNew} data-glow data-glow-color="gold">
                    Next hand <kbd>N</kbd>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <aside className="side-panel shine-border">
          <div className="side-panel__header">
            <h2>{spot.hero} vs open</h2>
            <span className="side-panel__pct">{continuePct.toFixed(0)}%</span>
          </div>
          <DefendMatrix
            threeBet={defend.threeBet}
            call={defend.call}
            heroLabel={heroLabel}
            revealed={answered}
          />
          <p className="side-panel__hint">
            {answered ? (
              <>
                <span className="legend legend--3bet" /> 3-bet {defend.threeBetPct.toFixed(0)}%
                {'  '}<span className="legend legend--call" /> Call {defend.callPct.toFixed(0)}%
              </>
            ) : 'Pick an action to reveal the defend range.'}
          </p>

          <div className="lifetime-panel">
            <h3>Lifetime (this browser)</h3>
            <div className="stat-line stat-line--compact">
              <div className="stat-line__item">
                <span className="stat-line__value stat-line__value--good">{lifetime.correct}</span>
                <span className="stat-line__label">right</span>
              </div>
              <div className="stat-line__item">
                <span className="stat-line__value stat-line__value--bad">{lifetime.hands - lifetime.correct}</span>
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
                  <span>{h.spot}</span>
                  <span>{ACTION_LABEL[h.action]}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </main>

      <footer className="app__footer">
        Defend ranges reuse the NPC rule: continue with hands in your own seat&apos;s range (BB uses
        BTN&apos;s), 3-bet the strongest slice, call the rest. They don&apos;t yet change with the
        opener&apos;s position. Best streak this session: {stats.bestStreak}.
      </footer>
    </>
  );
}
