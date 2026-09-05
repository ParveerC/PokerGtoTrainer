import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { POSITIONS, STACK_DEPTHS, HAND_TYPES, getRange, handTypeLabel } from './lib/ranges.js';
import { dealHand, randomPosition, SUIT_SYMBOL, SUIT_COLOR } from './lib/deck.js';
import { useSpotlightEffect } from './hooks/useSpotlightEffect.js';
import './App.css';

const RANK_ORDER = ['A','K','Q','J','T','9','8','7','6','5','4','3','2'];

function Card({ card }) {
  return (
    <div className={`card card--${SUIT_COLOR[card.suit]}`}>
      <span className="card__rank">{card.rank}</span>
      <span className="card__suit">{SUIT_SYMBOL[card.suit]}</span>
    </div>
  );
}

// Fixed 6-max seat map (clockwise from the button: BTN → SB → BB → UTG → HJ → CO).
const TABLE_SEATS = [
  { key: 'UTG', label: 'UTG', full: 'Under the Gun', className: 'seat--utg' },
  { key: 'HJ', label: 'HJ', full: 'Hijack', className: 'seat--hj' },
  { key: 'CO', label: 'CO', full: 'Cutoff', className: 'seat--co' },
  { key: 'BTN', label: 'BTN', full: 'Button', className: 'seat--btn', dealer: true },
  { key: 'SB', label: 'SB', full: 'Small Blind', className: 'seat--sb' },
  { key: 'BB', label: 'BB', full: 'Big Blind', className: 'seat--bb' },
];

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

function TableSeats({ heroKey }) {
  return (
    <div className="table-seats" aria-label="6-max table layout">
      {TABLE_SEATS.map((seat) => {
        const isHero = seat.key === heroKey;
        return (
          <div
            key={seat.key}
            className={[
              'seat',
              seat.className,
              isHero ? 'seat--hero' : 'seat--villain',
              seat.key === 'BB' ? 'seat--observe' : '',
            ].join(' ')}
            title={seat.full}
          >
            {seat.dealer && <span className="seat__dealer" aria-label="Dealer button">D</span>}
            <div className="seat__player">
              <span className="seat__avatar" aria-hidden="true">
                {isHero ? '★' : '●'}
              </span>
              <span className="seat__label">{seat.label}</span>
              {isHero && <span className="seat__you">You</span>}
            </div>
          </div>
        );
      })}
      <div className="table-seats__pot" aria-hidden="true">Pot</div>
    </div>
  );
}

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
    <div className="help-modal" role="dialog" aria-modal="true" aria-labelledby="help-title">
      <button type="button" className="help-modal__backdrop" aria-label="Close help" onClick={onClose} />
      <div className="help-modal__panel">
        <div className="help-modal__header">
          <h2 id="help-title">6-max positions</h2>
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

export default function App() {
  const [posMode, setPosMode] = useState('ANY'); // 'ANY' or a position key
  const [stackKey, setStackKey] = useState('100');
  const [position, setPosition] = useState(POSITIONS[0]);
  const [holeCards, setHoleCards] = useState(() => dealHand());
  const [decision, setDecision] = useState(null); // 'fold' | 'raise'
  const [answered, setAnswered] = useState(false);
  const [stats, setStats] = useState({ hands: 0, correct: 0, streak: 0, bestStreak: 0 });
  const [history, setHistory] = useState([]);
  const [helpOpen, setHelpOpen] = useState(false);
  const containerRef = useRef(null);

  useSpotlightEffect();

  const dealNew = useCallback(() => {
    const pos = posMode === 'ANY' ? randomPosition(POSITIONS) : POSITIONS.find((p) => p.key === posMode);
    setPosition(pos);
    setHoleCards(dealHand());
    setDecision(null);
    setAnswered(false);
  }, [posMode]);

  useEffect(() => { dealNew(); /* eslint-disable-next-line */ }, [posMode]);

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
    setHistory((h) => [
      { hand: heroLabel, position: position.label, action, correctAction, isCorrect },
      ...h,
    ].slice(0, 12));
  }, [answered, correctAction, heroLabel, position]);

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

  return (
    <div className="app" ref={containerRef}>
      <header className="app__header">
        <div className="brand">
          <span className="brand__mark">♠</span>
          <div>
            <h1>Range&nbsp;First</h1>
            <p className="brand__sub">Preflop RFI drill &middot; 6-max</p>
          </div>
        </div>
        <div className="stat-line">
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
          <div className="stat-line__item">
            <span className="stat-line__value">{accuracy}%</span>
            <span className="stat-line__label">accuracy</span>
          </div>
          <div className="stat-line__item">
            <span className="stat-line__value">{stats.hands}</span>
            <span className="stat-line__label">hands</span>
          </div>
          <div className="stat-line__item">
            <span className="stat-line__value">{stats.streak}</span>
            <span className="stat-line__label">streak</span>
          </div>
        </div>
      </header>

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
        <div className="felt">
          <TableSeats heroKey={position.key} />
          <div className="felt__position-tag">{position.label} &middot; opens {rangePct.toFixed(0)}% of hands</div>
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

        <aside className="side-panel">
          <div className="side-panel__header">
            <h2>{position.key} opening range</h2>
            <span className="side-panel__pct">{rangePct.toFixed(0)}%</span>
          </div>
          <RangeMatrix rangeSet={rangeSet} heroLabel={heroLabel} revealed={answered} />
          <p className="side-panel__hint">
            {answered ? 'Gold cells are in the opening range.' : 'Fold or raise to reveal the range.'}
          </p>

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
        Ranges are approximated with the Chen heuristic, not licensed solver output — treat as a
        training model, not exact GTO. Best streak this session: {stats.bestStreak}.
      </footer>

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
