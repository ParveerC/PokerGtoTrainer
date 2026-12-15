import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { handTypeLabel } from './lib/ranges.js';
import { shuffledDeck, SUIT_SYMBOL } from './lib/deck.js';
import { npcDecide, raiseTargetBb, roleForSeat, ROLE_ORDER } from './lib/npcEngine.js';
import { bestHand, compareScore, CATEGORY_LABEL } from './lib/handEval.js';
import { buildPots, awardPots } from './lib/pots.js';
import { Card, TABLE_SEATS } from './components/Table.jsx';

const NPC_NAMES = ['Nova', 'Ravi', 'Ida', 'Wolf', 'Coop'];
const SEATS = [0, 1, 2, 3, 4, 5];

const NPC_HELP = [
  {
    key: 'TABLE',
    name: 'Table & blinds',
    detail: 'A 6-max table (you + 5 NPCs). The button rotates one seat every hand, so you’ll play every position over time. SB posts 0.5bb, BB posts 1bb.',
  },
  {
    key: 'BETTING',
    name: 'Betting',
    detail: 'One preflop betting round only: open (2.5bb) → 3-bet (3x) → jam (all-in), capped there — no further raising past a jam.',
  },
  {
    key: 'SHOWDOWN',
    name: 'Showdown',
    detail: 'If 2+ players are still in once betting closes, the board runs straight out to a 5-card showdown — there’s no postflop betting. If someone is all-in for less, side pots are split out and each goes to the best hand that’s in it.',
  },
  {
    key: 'NPCS',
    name: 'How NPCs decide',
    detail: 'NPCs open and continue (call / 3-bet / fold) using the same positional range data as the Preflop Drill, split by hand strength — a simplification, not solver output.',
  },
  {
    key: 'STACKS',
    name: 'Stacks',
    detail: 'Any seat (you included) tops back up to 100bb if it would start a hand below 1bb, so the table never gets stuck.',
  },
  {
    key: 'KEYS',
    name: 'Shortcuts',
    detail: 'F to fold, C to call, R to raise / 3-bet / jam. N or Space deals the next hand once one ends.',
  },
];

function seatName(seat) {
  return seat === 0 ? 'You' : NPC_NAMES[seat - 1];
}

function seatDisplayName(seat, roles) {
  return `${seatName(seat)} (${roles[seat]})`;
}

function labelForHole([a, b]) {
  return handTypeLabel(a.rank, b.rank, a.suit === b.suit);
}

function seatsAfter(seat, actionOrder, filterFn) {
  const idx = actionOrder.indexOf(seat);
  const rotated = [...actionOrder.slice(idx + 1), ...actionOrder.slice(0, idx + 1)];
  return rotated.filter((s) => s !== seat && filterFn(s));
}

function startHand(prevStacks, buttonSeat, handNum, deckRef) {
  // Anyone who'd start a hand below 1bb (hero included) tops back up to
  // 100bb — this is a practice table, not a bankroll tracker.
  const stacks = prevStacks.map((s) => (s < 1 ? 100 : s));
  const deck = shuffledDeck();
  const holeCards = SEATS.map(() => [deck.pop(), deck.pop()]);
  deckRef.current = deck;

  const roles = SEATS.map((s) => roleForSeat(s, buttonSeat));
  const actionOrder = ROLE_ORDER.map((r) => roles.indexOf(r));
  const contributed = Array(6).fill(0);
  const folded = Array(6).fill(false);
  const allIn = Array(6).fill(false);

  const sbSeat = roles.indexOf('SB');
  const bbSeat = roles.indexOf('BB');
  const sbPost = Math.min(0.5, stacks[sbSeat]);
  const bbPost = Math.min(1, stacks[bbSeat]);
  stacks[sbSeat] -= sbPost;
  contributed[sbSeat] = sbPost;
  stacks[bbSeat] -= bbPost;
  contributed[bbSeat] = bbPost;
  if (stacks[sbSeat] <= 0.001) { stacks[sbSeat] = 0; allIn[sbSeat] = true; }
  if (stacks[bbSeat] <= 0.001) { stacks[bbSeat] = 0; allIn[bbSeat] = true; }

  const pending = actionOrder.slice(0, 5).filter((s) => !allIn[s]); // UTG..SB; BB only enters if raised on

  const log = [
    `Hand ${handNum} — ${seatDisplayName(buttonSeat, roles)} has the button`,
    `${seatDisplayName(sbSeat, roles)} posts 0.5bb`,
    `${seatDisplayName(bbSeat, roles)} posts 1bb`,
  ];

  return {
    buttonSeat, handNum, roles, actionOrder, holeCards, board: [],
    stacks, contributed, folded, allIn,
    currentBet: bbPost, raiseCount: 0, pending,
    stage: 'betting', log, winners: [], potFinal: 0, handCategories: {},
  };
}

function applyAction(game, seat, action) {
  const stacks = [...game.stacks];
  const contributed = [...game.contributed];
  const folded = [...game.folded];
  const allIn = [...game.allIn];
  let currentBet = game.currentBet;
  let raiseCount = game.raiseCount;
  let pending = [...game.pending];
  const log = [...game.log];
  const label = seatDisplayName(seat, game.roles);

  if (action === 'fold') {
    folded[seat] = true;
    pending.shift();
    log.push(`${label} folds`);
  } else if (action === 'call') {
    const toCall = Math.min(currentBet - contributed[seat], stacks[seat]);
    stacks[seat] -= toCall;
    contributed[seat] += toCall;
    if (stacks[seat] <= 0.001) { stacks[seat] = 0; allIn[seat] = true; }
    pending.shift();
    log.push(`${label} calls${allIn[seat] ? ' (all-in)' : ''} — ${contributed[seat].toFixed(1)}bb total`);
  } else if (action === 'raise') {
    const seatTotal = stacks[seat] + contributed[seat];
    const target = raiseTargetBb(raiseCount, currentBet, seatTotal);
    const add = Math.min(target - contributed[seat], stacks[seat]);
    stacks[seat] -= add;
    contributed[seat] += add;
    currentBet = Math.max(currentBet, contributed[seat]);
    raiseCount += 1;
    if (stacks[seat] <= 0.001) { stacks[seat] = 0; allIn[seat] = true; }
    pending = seatsAfter(seat, game.actionOrder, (s) => !folded[s] && !allIn[s]);
    log.push(`${label} raises to ${currentBet.toFixed(1)}bb${allIn[seat] ? ' (all-in)' : ''}`);
  }

  return { ...game, stacks, contributed, folded, allIn, currentBet, raiseCount, pending, log };
}

function NpcHelpModal({ open, onClose }) {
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
    <div className="help-modal" role="dialog" aria-modal="true" aria-labelledby="npc-help-title">
      <button type="button" className="help-modal__backdrop" aria-label="Close help" onClick={onClose} />
      <div className="help-modal__panel">
        <div className="help-modal__header">
          <h2 id="npc-help-title">Playing vs NPCs</h2>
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
          A practice table against 5 range-based bots. Here's how a hand plays out and what's simplified.
        </p>
        <ul className="help-modal__list">
          {NPC_HELP.map((item) => (
            <li key={item.key} className="help-modal__item">
              <div className="help-modal__item-head">
                <span className="help-modal__badge">{item.key}</span>
                <span className="help-modal__name">{item.name}</span>
              </div>
              <p className="help-modal__detail">{item.detail}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function NpcGame() {
  const [game, setGame] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const deckRef = useRef([]);

  useEffect(() => {
    setGame((prev) => prev ?? startHand(Array(6).fill(100), 0, 1, deckRef));
  }, []);

  const handleNextHand = useCallback(() => {
    setGame((prev) => {
      const prevStacks = prev ? prev.stacks : Array(6).fill(100);
      const nextButton = prev ? (prev.buttonSeat + 1) % 6 : 0;
      const nextHandNum = prev ? prev.handNum + 1 : 1;
      return startHand(prevStacks, nextButton, nextHandNum, deckRef);
    });
  }, []);

  const doNpcAction = useCallback((seat) => {
    setGame((prev) => {
      if (!prev || prev.stage !== 'betting' || prev.pending[0] !== seat) return prev;
      const role = prev.roles[seat];
      const decision = npcDecide({
        role,
        handLabel: labelForHole(prev.holeCards[seat]),
        stackBb: prev.stacks[seat] + prev.contributed[seat],
        raiseCount: prev.raiseCount,
      });
      return applyAction(prev, seat, decision.action);
    });
  }, []);

  const heroAct = useCallback((action) => {
    setGame((prev) => {
      if (!prev || prev.stage !== 'betting' || prev.pending[0] !== 0) return prev;
      return applyAction(prev, 0, action);
    });
  }, []);

  const resolveHandEnd = useCallback(() => {
    setGame((prev) => {
      if (!prev || prev.stage !== 'betting') return prev;
      const winner = prev.folded.findIndex((f) => !f);
      const pot = prev.contributed.reduce((a, b) => a + b, 0);
      const stacks = [...prev.stacks];
      stacks[winner] += pot;
      const log = [...prev.log, `${seatDisplayName(winner, prev.roles)} wins ${pot.toFixed(1)}bb — everyone else folded`];
      return { ...prev, stacks, stage: 'over', winners: [winner], wonAmount: { [winner]: pot }, potFinal: pot, log };
    });
  }, []);

  const resolveShowdown = useCallback(() => {
    setGame((prev) => {
      if (!prev || prev.stage !== 'betting') return prev;
      const deck = deckRef.current;
      const board = deck.splice(0, 5);
      const activeSeats = SEATS.filter((s) => !prev.folded[s]);
      const scored = activeSeats.map((s) => ({ seat: s, score: bestHand([...prev.holeCards[s], ...board]) }));
      const scores = Object.fromEntries(scored.map((sc) => [sc.seat, sc.score]));
      const pots = buildPots(prev.contributed, prev.folded);
      const { payouts, results } = awardPots(pots, scores, compareScore);
      const pot = prev.contributed.reduce((a, b) => a + b, 0);
      const stacks = [...prev.stacks];
      for (const [seat, amt] of Object.entries(payouts)) stacks[seat] += amt;
      // "Winners" are seats that took a contested pot; an uncalled bet
      // handed back to its owner doesn't count as winning anything.
      const contested = results.filter((r) => !r.uncalled);
      const winners = [...new Set(contested.flatMap((r) => r.winners))];
      const wonAmount = {};
      for (const r of contested) {
        for (const w of r.winners) wonAmount[w] = (wonAmount[w] || 0) + r.amount / r.winners.length;
      }
      const boardStr = board.map((c) => `${c.rank}${SUIT_SYMBOL[c.suit]}`).join(' ');
      const handCategories = Object.fromEntries(scored.map((sc) => [sc.seat, sc.score.category]));
      const showLines = scored.map((sc) => `${seatDisplayName(sc.seat, prev.roles)} shows ${labelForHole(prev.holeCards[sc.seat])} — ${CATEGORY_LABEL[sc.score.category]}`);
      const potLines = results.map((r, i) => {
        const who = r.winners.map((w) => seatDisplayName(w, prev.roles)).join(' & ');
        if (r.uncalled) return `${who} gets ${r.amount.toFixed(1)}bb back (uncalled)`;
        const potName = contested.length === 1 ? 'the pot' : i === 0 ? 'the main pot' : `side pot ${i}`;
        const cat = CATEGORY_LABEL[scores[r.winners[0]].category];
        return `${who} win${r.winners.length > 1 ? '' : 's'} ${potName} (${r.amount.toFixed(1)}bb) with ${cat}`;
      });
      const log = [...prev.log, `Board: ${boardStr}`, ...showLines, ...potLines];
      // Hero folded but the board still ran out (others played to showdown) —
      // work out what hero would have made, purely for their own information.
      if (prev.folded[0]) {
        const heroScore = bestHand([...prev.holeCards[0], ...board]);
        handCategories[0] = heroScore.category;
        log.push(`You folded ${labelForHole(prev.holeCards[0])} — would have made ${CATEGORY_LABEL[heroScore.category]}`);
      }
      return { ...prev, board, stacks, stage: 'over', winners, wonAmount, potFinal: pot, log, handCategories };
    });
  }, []);

  useEffect(() => {
    if (!game || game.stage !== 'betting') return undefined;
    const activeCount = game.folded.filter((f) => !f).length;
    if (activeCount <= 1) {
      resolveHandEnd();
      return undefined;
    }
    if (game.pending.length === 0) {
      resolveShowdown();
      return undefined;
    }
    const seat = game.pending[0];
    if (seat === 0) return undefined;
    const timer = setTimeout(() => doNpcAction(seat), 700);
    return () => clearTimeout(timer);
  }, [game, resolveHandEnd, resolveShowdown, doNpcAction]);

  const heroTurn = !!game && game.stage === 'betting' && game.pending[0] === 0;

  const heroOptions = useMemo(() => {
    if (!heroTurn) return [];
    if (game.raiseCount === 0) return ['fold', 'raise'];
    if (game.raiseCount <= 2) return ['fold', 'call', 'raise'];
    return ['fold', 'call'];
  }, [heroTurn, game]);

  const raiseTarget = useMemo(() => {
    if (!game) return 0;
    const seatTotal = game.stacks[0] + game.contributed[0];
    return raiseTargetBb(game.raiseCount, game.currentBet, seatTotal);
  }, [game]);

  const raiseLabel = !game ? '' : game.raiseCount === 0
    ? `Raise to ${raiseTarget.toFixed(1)}bb`
    : game.raiseCount === 1
      ? `3-Bet to ${raiseTarget.toFixed(1)}bb`
      : `Jam ${raiseTarget.toFixed(1)}bb`;

  const callAmount = !game ? 0 : Math.min(game.currentBet - game.contributed[0], game.stacks[0]);

  useEffect(() => {
    function onKey(e) {
      if (!heroTurn) return;
      const k = e.key.toLowerCase();
      if (k === 'f' && heroOptions.includes('fold')) heroAct('fold');
      if (k === 'c' && heroOptions.includes('call')) heroAct('call');
      if (k === 'r' && heroOptions.includes('raise')) heroAct('raise');
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [heroTurn, heroOptions, heroAct]);

  useEffect(() => {
    function onKey(e) {
      if (game && game.stage === 'over' && (e.key.toLowerCase() === 'n' || e.key === ' ')) {
        e.preventDefault();
        handleNextHand();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game, handleNextHand]);

  if (!game) {
    return <div className="npc-loading">Shuffling up&hellip;</div>;
  }

  const heroWon = game.stage === 'over' && game.winners.includes(0);
  const heroWouldHave = game.folded[0] && game.handCategories[0] !== undefined
    ? CATEGORY_LABEL[game.handCategories[0]]
    : null;
  const headline = game.stage !== 'over'
    ? ''
    : game.folded[0]
      ? (heroWouldHave ? `You folded — you would've made ${heroWouldHave}.` : 'You folded this hand.')
      : heroWon
        ? `You win ${(game.wonAmount?.[0] ?? game.potFinal).toFixed(1)}bb!`
        : `${game.winners.map((w) => seatName(w)).join(' & ')} took it — you lose this one.`;

  const pot = game.stage === 'over' ? game.potFinal : game.contributed.reduce((a, b) => a + b, 0);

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
        <span className="npc-handnum">Hand #{game.handNum}</span>
      </div>

      <main className="table-area">
        <div className="table-col">
          <div className="felt__position-tag">You are {game.roles[0]}</div>
          <div className="felt shine-border">
            <div className="table-seats" aria-label="6-max poker table">
              {SEATS.map((seat) => {
                const role = game.roles[seat];
                const seatMeta = TABLE_SEATS.find((t) => t.key === role);
                const isHero = seat === 0;
                const isToAct = game.stage === 'betting' && game.pending[0] === seat;
                const isFolded = game.folded[seat];
                const isAllIn = game.allIn[seat];
                const isWinner = game.stage === 'over' && game.winners.includes(seat);
                const showCards = isHero || (game.stage === 'over' && !isFolded);
                return (
                  <div
                    key={seat}
                    className={[
                      'seat', seatMeta.className,
                      isHero ? 'seat--hero' : 'seat--villain',
                      isFolded && !isHero ? 'seat--folded' : '',
                      isToAct ? 'seat--toact' : '',
                      isWinner ? 'seat--winner' : '',
                    ].join(' ')}
                    title={seatMeta.full}
                  >
                    {seatMeta.dealer && <span className="seat__dealer" aria-label="Dealer button">D</span>}
                    <div className="seat__player">
                      {(!isFolded || isHero) && (
                        <div className="seat__cards">
                          <Card card={game.holeCards[seat][0]} faceDown={!showCards} />
                          <Card card={game.holeCards[seat][1]} faceDown={!showCards} />
                        </div>
                      )}
                      {game.handCategories[seat] !== undefined && (
                        <span className={`seat__handtype ${isFolded ? 'seat__handtype--ghost' : ''}`}>
                          {isFolded ? 'Would’ve had ' : ''}{CATEGORY_LABEL[game.handCategories[seat]]}
                        </span>
                      )}
                      <div className="seat__identity">
                        <span className="seat__avatar" aria-hidden="true">{isHero ? '★' : '●'}</span>
                        <span className="seat__label">{seatName(seat)} &middot; {seatMeta.label}</span>
                      </div>
                      <div className="seat__meta">
                        <span className="seat__stack">{game.stacks[seat].toFixed(1)}bb</span>
                        {game.stage === 'betting' && game.contributed[seat] > 0 && (
                          <span className="seat__bet">bet {game.contributed[seat].toFixed(1)}bb</span>
                        )}
                        {isFolded && <span className="seat__folded-tag">Folded</span>}
                        {isAllIn && !isFolded && <span className="seat__allin-tag">All-in</span>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="felt__center">
              <div className="pot-display">Pot {pot.toFixed(1)}bb</div>
              {game.board.length > 0 && (
                <div className="board-cards">
                  {game.board.map((c, i) => <Card key={i} card={c} />)}
                </div>
              )}
              <div className="hole-cards">
                <Card card={game.holeCards[0][0]} />
                <Card card={game.holeCards[0][1]} />
              </div>

              {game.stage === 'betting' ? (
                heroTurn ? (
                  <div className="actions">
                    <button className="btn btn--fold" onClick={() => heroAct('fold')} data-glow data-glow-color="red">
                      Fold <kbd>F</kbd>
                    </button>
                    {heroOptions.includes('call') && (
                      <button className="btn btn--call" onClick={() => heroAct('call')} data-glow data-glow-color="blue">
                        Call {callAmount.toFixed(1)}bb <kbd>C</kbd>
                      </button>
                    )}
                    {heroOptions.includes('raise') && (
                      <button className="btn btn--raise" onClick={() => heroAct('raise')} data-glow data-glow-color="green">
                        {raiseLabel} <kbd>R</kbd>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="waiting-note">Waiting for {seatDisplayName(game.pending[0], game.roles)}&hellip;</div>
                )
              ) : (
                <div className={`feedback ${heroWon ? 'feedback--good' : 'feedback--bad'}`}>
                  <p className="feedback__headline">{headline}</p>
                  <button className="btn btn--next" onClick={handleNextHand} data-glow data-glow-color="gold">
                    Next hand <kbd>N</kbd>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <aside className="side-panel shine-border">
          <div className="side-panel__header">
            <h2>Table</h2>
            <span className="side-panel__pct">6-max</span>
          </div>
          <ul className="stack-list">
            {SEATS.map((seat) => (
              <li key={seat} className={seat === 0 ? 'stack-list__hero' : ''}>
                <span>{seatName(seat)}</span>
                <span>{game.roles[seat]}</span>
                <span>{game.stacks[seat].toFixed(1)}bb</span>
              </li>
            ))}
          </ul>

          <div className="history">
            <h3>Hand log</h3>
            <ul className="log-list">
              {[...game.log].reverse().slice(0, 24).map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>
        </aside>
      </main>

      <footer className="app__footer">
        NPCs open with their position's range from the drill and continue (call/3-bet/fold) using that
        same range, split by hand strength — a simplification, not solver output. One preflop betting
        round only (open &rarr; 3-bet &rarr; jam); if action goes past that, the board runs straight to
        showdown with no further betting (side pots are split out when someone is all-in for less). Stacks top back up to 100bb if
        they'd start a hand below 1bb.
      </footer>

      <NpcHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  );
}
