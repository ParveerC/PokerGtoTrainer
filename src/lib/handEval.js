// handEval.js
// Standard best-5-of-N poker hand evaluator, used to resolve NPC-game
// showdowns (7 cards: 2 hole + 5 board).

const RANK_VALUE = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, 'T': 10, 'J': 11, 'Q': 12, 'K': 13, 'A': 14 };

export const CATEGORY = {
  HIGH_CARD: 0,
  PAIR: 1,
  TWO_PAIR: 2,
  TRIPS: 3,
  STRAIGHT: 4,
  FLUSH: 5,
  FULL_HOUSE: 6,
  QUADS: 7,
  STRAIGHT_FLUSH: 8,
};

export const CATEGORY_LABEL = [
  'High Card', 'Pair', 'Two Pair', 'Three of a Kind', 'Straight',
  'Flush', 'Full House', 'Four of a Kind', 'Straight Flush',
];

function combinations(arr, k) {
  const results = [];
  const combo = [];
  (function go(start) {
    if (combo.length === k) {
      results.push([...combo]);
      return;
    }
    for (let i = start; i < arr.length; i++) {
      combo.push(arr[i]);
      go(i + 1);
      combo.pop();
    }
  })(0);
  return results;
}

function evaluate5(cards) {
  const values = cards.map((c) => RANK_VALUE[c.rank]).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);
  const isFlush = suits.every((s) => s === suits[0]);

  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
  const uniqueValues = [...counts.keys()].sort((a, b) => b - a);

  let straightHigh = null;
  if (uniqueValues.length === 5) {
    if (uniqueValues[0] - uniqueValues[4] === 4) straightHigh = uniqueValues[0];
    else if (uniqueValues.join(',') === '14,5,4,3,2') straightHigh = 5; // wheel
  }

  const groups = [...counts.entries()].sort((a, b) => (b[1] - a[1]) || (b[0] - a[0]));

  if (straightHigh && isFlush) return { category: CATEGORY.STRAIGHT_FLUSH, tiebreak: [straightHigh] };
  if (groups[0][1] === 4) {
    const kicker = groups.find((g) => g[1] === 1)[0];
    return { category: CATEGORY.QUADS, tiebreak: [groups[0][0], kicker] };
  }
  if (groups[0][1] === 3 && groups[1][1] === 2) {
    return { category: CATEGORY.FULL_HOUSE, tiebreak: [groups[0][0], groups[1][0]] };
  }
  if (isFlush) return { category: CATEGORY.FLUSH, tiebreak: values };
  if (straightHigh) return { category: CATEGORY.STRAIGHT, tiebreak: [straightHigh] };
  if (groups[0][1] === 3) {
    const kickers = groups.filter((g) => g[1] === 1).map((g) => g[0]).sort((a, b) => b - a);
    return { category: CATEGORY.TRIPS, tiebreak: [groups[0][0], ...kickers] };
  }
  if (groups[0][1] === 2 && groups[1][1] === 2) {
    const pairs = [groups[0][0], groups[1][0]].sort((a, b) => b - a);
    const kicker = groups.find((g) => g[1] === 1)[0];
    return { category: CATEGORY.TWO_PAIR, tiebreak: [...pairs, kicker] };
  }
  if (groups[0][1] === 2) {
    const kickers = groups.filter((g) => g[1] === 1).map((g) => g[0]).sort((a, b) => b - a);
    return { category: CATEGORY.PAIR, tiebreak: [groups[0][0], ...kickers] };
  }
  return { category: CATEGORY.HIGH_CARD, tiebreak: values };
}

export function compareScore(a, b) {
  if (a.category !== b.category) return a.category - b.category;
  const len = Math.max(a.tiebreak.length, b.tiebreak.length);
  for (let i = 0; i < len; i++) {
    const av = a.tiebreak[i] ?? 0;
    const bv = b.tiebreak[i] ?? 0;
    if (av !== bv) return av - bv;
  }
  return 0;
}

// cards: 5, 6, or 7 {rank, suit} objects — returns the best 5-card score.
export function bestHand(cards) {
  if (cards.length <= 5) return evaluate5(cards);
  let best = null;
  for (const combo of combinations(cards, 5)) {
    const score = evaluate5(combo);
    if (!best || compareScore(score, best) > 0) best = score;
  }
  return best;
}
