// ranges.js
// Builds simplified preflop RFI (raise-first-in) ranges for 6-max play.
//
// NOTE ON ACCURACY: This is NOT licensed solver output. CURATED_ORDER below
// hand-ranks all 169 starting hand types from strongest to weakest, shaped
// to match commonly-published 100bb 6-max GTO opening charts (pairs and
// suited aces prioritized, suited connectors valued above similar-equity
// offsuit hands, etc). Each position opens the top N% of combos off that
// order, where N is set from commonly-cited 100bb 6-max open frequencies.
// Stack depth doesn't just shrink the range — speculationPenalty reorders it, so
// shorter stacks favor raw high-card/pair strength over hands that need
// implied odds (small pairs, suited connectors) to pay off. This gives
// realistic, well-shaped ranges for drilling purposes, but exact borderline
// hands will differ from a true solver. Swap this module out for real
// solver exports later without touching the rest of the app.

const RANKS = ['2','3','4','5','6','7','8','9','T','J','Q','K','A'];
const RANK_VALUE = Object.fromEntries(RANKS.map((r, i) => [r, i + 2]));

// Target % of combos (card-weighted) each position opens at 100bb.
export const POSITIONS = [
  { key: 'UTG', label: 'UTG', basePct: 17 },
  { key: 'HJ', label: 'Hijack', basePct: 21 },
  { key: 'CO', label: 'Cutoff', basePct: 28 },
  { key: 'BTN', label: 'Button', basePct: 44 },
  { key: 'SB', label: 'Small Blind', basePct: 36 },
];

export const STACK_DEPTHS = [
  { key: '20', label: '20bb', multiplier: 0.55 },
  { key: '40', label: '40bb', multiplier: 0.8 },
  { key: '100', label: '100bb', multiplier: 1.0 },
];

// Hand-curated strength order, strongest to weakest. This is the backbone
// of every range: positions differ only in how deep into this list they
// reach (see POSITIONS basePct) and stacks reorder it (see speculationPenalty).
const CURATED_ORDER = [
  'AA','KK','QQ','AKs','JJ','AQs','TT','AKo',
  'AJs','KQs','99','ATs','AQo','KJs','88',
  'A9s','KTs','QJs','AJo','77','KQo','A8s','QTs','JTs',
  'A7s','66','A6s','K9s','ATo','A9o','A5s','Q9s','KJo','55',
  'A4s','J9s','QJo','A8o','A3s','JTo','44','A2s','T9s','K8s','QTo','A7o',
  '33','Q8s','K7s','98s','22','KTo','J8s','A6o','87s','K6s','Q7s','T8s',
  'A5o','76s','K5s','J7s','65s','Q6s','T7s','A4o','K4s','97s','54s','J6s',
  'K3s','86s','Q5s','T6s','A3o','K2s','75s','J5s','43s','96s','Q4s','T5s',
  'A2o','64s','J4s','85s','Q3s','K9o','T9o','J9o','98o','Q9o','76o','87o',
];

const CURATED_RANK = new Map(CURATED_ORDER.map((label, i) => [label, i]));

function cardPoints(rank) {
  const v = RANK_VALUE[rank];
  if (v === 14) return 10;
  if (v === 13) return 8;
  if (v === 12) return 7;
  if (v === 11) return 6;
  return v / 2;
}

// Fallback score for the long tail of hands nobody opens from any position
// in this trainer (used only so every hand type has a deterministic place
// in line — it never actually affects what gets included).
function fallbackScore(hi, lo, suited, isPair) {
  if (isPair) return cardPoints(hi) * 2;
  let score = cardPoints(hi) + cardPoints(lo);
  if (suited) score += 2;
  const gap = RANK_VALUE[hi] - RANK_VALUE[lo] - 1;
  score -= gap;
  return score;
}

// Stack depth reshapes ranges, not just shrinks them: implied-odds hands
// (small pairs, low suited connectors, weak suited aces) drop out fastest
// as stacks get shorter, while raw high-card strength (big pairs, offsuit
// broadways, strong suited aces) holds its place or even moves up.
function speculationPenalty(h) {
  if (h.pair) {
    if (RANK_VALUE[h.hi] >= RANK_VALUE['T']) return -2; // TT+ plays fine short
    if (RANK_VALUE[h.hi] >= RANK_VALUE['7']) return 0; // 77-99
    return 4; // 22-66 need set value / implied odds
  }
  if (h.suited) {
    if (h.hi === 'A') {
      return RANK_VALUE[h.lo] >= RANK_VALUE['9'] ? -1 : 2; // A9s+ vs A2s-A8s
    }
    const gap = RANK_VALUE[h.hi] - RANK_VALUE[h.lo] - 1;
    const connectorish = gap <= 1 && RANK_VALUE[h.lo] <= RANK_VALUE['9'];
    return connectorish ? 4 : 1; // low suited connectors vs other suited
  }
  // offsuit
  if (h.hi === 'A' || RANK_VALUE[h.hi] >= RANK_VALUE['J']) return -2; // broadway-ish offsuit
  return 1;
}

// Build all 169 hand types with combo counts and ranking metadata.
function buildHandTypes() {
  const types = [];
  for (let i = 0; i < RANKS.length; i++) {
    for (let j = i; j < RANKS.length; j++) {
      const lo = RANKS[i];
      const hi = RANKS[j];
      if (i === j) {
        types.push({ label: `${hi}${hi}`, hi, lo: hi, suited: false, pair: true, combos: 6 });
      } else {
        types.push({ label: `${hi}${lo}s`, hi, lo, suited: true, pair: false, combos: 4 });
        types.push({ label: `${hi}${lo}o`, hi, lo, suited: false, pair: false, combos: 12 });
      }
    }
  }
  for (const h of types) {
    h.curatedRank = CURATED_RANK.has(h.label)
      ? CURATED_RANK.get(h.label)
      : CURATED_ORDER.length + (1000 - fallbackScore(h.hi, h.lo, h.suited, h.pair));
    h.specPenalty = speculationPenalty(h);
  }
  return types;
}

export const HAND_TYPES = buildHandTypes();
const TOTAL_COMBOS = HAND_TYPES.reduce((s, h) => s + h.combos, 0); // 1326

// Returns a Set of hand-type labels ("AKs", "77", "T9o", ...) included in
// the range for a given target percent of combos at a given stack depth.
// shortness (0 = 100bb, up to ~0.45 at 20bb) reorders the curated list so
// shallower stacks reach for high-card strength instead of speculation.
function sortedForShortness(shortness) {
  const REORDER_WEIGHT = 12;
  return [...HAND_TYPES].sort((a, b) => {
    const scoreA = a.curatedRank + a.specPenalty * shortness * REORDER_WEIGHT;
    const scoreB = b.curatedRank + b.specPenalty * shortness * REORDER_WEIGHT;
    return scoreA - scoreB;
  });
}

function topPercentRange(targetPct, shortness) {
  const sorted = sortedForShortness(shortness);
  const targetCombos = (targetPct / 100) * TOTAL_COMBOS;
  let running = 0;
  const set = new Set();
  for (const h of sorted) {
    if (running >= targetCombos) break;
    set.add(h.label);
    running += h.combos;
  }
  return { set, order: sorted.map((h) => h.label), cutoff: set.size };
}

const rangeCache = new Map();

export function getRange(positionKey, stackKey) {
  const cacheKey = `${positionKey}-${stackKey}`;
  if (rangeCache.has(cacheKey)) return rangeCache.get(cacheKey);

  const pos = POSITIONS.find((p) => p.key === positionKey);
  const stack = STACK_DEPTHS.find((s) => s.key === stackKey);
  const pct = Math.min(100, pos.basePct * stack.multiplier);
  const shortness = 1 - stack.multiplier;
  const { set, order, cutoff } = topPercentRange(pct, shortness);

  // order: all 169 hand types strongest-first for this stack depth;
  // cutoff: index of the first hand that is NOT opened. Hands near the
  // cutoff are the borderline (hardest) decisions.
  const range = { set, pct, order, cutoff };
  rangeCache.set(cacheKey, range);
  return range;
}

// How many hand types away from the open/fold boundary a hand sits
// (0 = the last hand in or the first hand out).
export function distanceFromCutoff(positionKey, stackKey, label) {
  const { order, cutoff } = getRange(positionKey, stackKey);
  const idx = order.indexOf(label);
  return idx < cutoff ? cutoff - 1 - idx : idx - cutoff;
}

export function handTypeLabel(rankHi, rankLo, suited) {
  const hiVal = RANK_VALUE[rankHi];
  const loVal = RANK_VALUE[rankLo];
  const [a, b] = hiVal >= loVal ? [rankHi, rankLo] : [rankLo, rankHi];
  if (a === b) return `${a}${a}`;
  return `${a}${b}${suited ? 's' : 'o'}`;
}

export { RANKS };
