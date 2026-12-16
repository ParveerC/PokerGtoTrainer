// pots.js
// Splits a hand's chips into a main pot and side pots, then awards each pot
// to the best hand among the players eligible for it. Needed in the NPC
// game whenever a short stack is all-in for less than someone else bet.
//
// contributed: bb each seat put in this hand (index = seat).
// folded:      true for seats that folded (their chips stay in the pots,
//              but they can't win any of them).

const EPS = 1e-9;

// Returns [{ amount, eligible: [seat, ...] }, ...], main pot first.
// A pot with exactly one eligible seat is an uncalled bet that just goes
// back to that seat.
export function buildPots(contributed, folded) {
  const live = contributed
    .map((c, seat) => ({ c, seat }))
    .filter(({ c, seat }) => !folded[seat] && c > EPS);
  const levels = [...new Set(live.map(({ c }) => c))].sort((a, b) => a - b);

  const pots = [];
  let prev = 0;
  for (const level of levels) {
    let amount = 0;
    for (const c of contributed) amount += Math.max(0, Math.min(c, level) - prev);
    const eligible = live.filter(({ c }) => c >= level - EPS).map(({ seat }) => seat);
    const last = pots[pots.length - 1];
    if (last && last.eligible.length === eligible.length) last.amount += amount;
    else if (amount > EPS) pots.push({ amount, eligible });
    prev = level;
  }

  // Chips a folded seat put in above every live seat's total (rare, but
  // possible) have nobody left to contest them: give them to the last pot.
  const leftover = contributed.reduce((s, c) => s + Math.max(0, c - prev), 0);
  if (leftover > EPS && pots.length) pots[pots.length - 1].amount += leftover;

  return pots;
}

// scores: { [seat]: score } for every seat still in the hand.
// compare(a, b): > 0 when a beats b (handEval's compareScore).
// Returns { payouts: { [seat]: bb }, results: [{ amount, eligible, winners, uncalled }] }.
export function awardPots(pots, scores, compare) {
  const payouts = {};
  const results = pots.map((pot) => {
    let best = null;
    for (const seat of pot.eligible) {
      if (best === null || compare(scores[seat], scores[best]) > 0) best = seat;
    }
    const winners = pot.eligible.filter((seat) => compare(scores[seat], scores[best]) === 0);
    const share = pot.amount / winners.length;
    for (const w of winners) payouts[w] = (payouts[w] || 0) + share;
    return { ...pot, winners, uncalled: pot.eligible.length === 1 };
  });
  return { payouts, results };
}
