// ranges.js
// Builds simplified preflop RFI (raise-first-in) ranges for 6-max play.
//
// NOTE ON ACCURACY: This is NOT licensed solver output. It uses the Chen
// formula (a well-known hand-strength heuristic) to rank all 169 starting
// hand types, then takes the top N% of combos for each position, where N
// is set from commonly-cited 100bb 6-max GTO open-raise frequencies. This
// gives realistic, well-shaped ranges for drilling purposes, but the exact
// borderline hands will differ from a true solver. Swap this module out for
// real solver exports later without touching the rest of the app.

const RANKS = ['2','3','4','5','6','7','8','9','T','J','Q','K','A'];
const RANK_VALUE = Object.fromEntries(RANKS.map((r, i) => [r, i + 2]));

// Target % of combos (card-weighted) each position opens at 100bb.
export const POSITIONS = [
  { key: 'UTG', label: 'UTG', basePct: 15 },
  { key: 'HJ', label: 'Hijack', basePct: 19 },
  { key: 'CO', label: 'Cutoff', basePct: 27 },
  { key: 'BTN', label: 'Button', basePct: 45 },
  { key: 'SB', label: 'Small Blind', basePct: 35 },
];

export const STACK_DEPTHS = [
  { key: '20', label: '20bb', multiplier: 0.55 },
  { key: '40', label: '40bb', multiplier: 0.8 },
  { key: '100', label: '100bb', multiplier: 1.0 },
];

function cardPoints(rank) {
  const v = RANK_VALUE[rank];
  if (v === 14) return 10;
  if (v === 13) return 8;
  if (v === 12) return 7;
  if (v === 11) return 6;
  return v / 2;
}

// Chen formula score for a hand type (higher = stronger).
function chenScore(hi, lo, suited, isPair) {
  if (isPair) {
    return Math.max(cardPoints(hi) * 2, 5);
  }
  let score = cardPoints(hi);
  if (suited) score += 2;

  const gap = RANK_VALUE[hi] - RANK_VALUE[lo] - 1;
  if (gap === 0) score += 1;
  else if (gap === 1) score -= 1;
  else if (gap === 2) score -= 2;
  else if (gap === 3) score -= 4;
  else if (gap >= 4) score -= 5;

  // Both cards below Q with a tight gap: extra straight-making potential.
  if (gap <= 1 && RANK_VALUE[hi] <= 12) score += 1;

  return Math.ceil(score);
}

// Build all 169 hand types with combo counts and Chen score.
function buildHandTypes() {
  const types = [];
  for (let i = 0; i < RANKS.length; i++) {
    for (let j = i; j < RANKS.length; j++) {
      const lo = RANKS[i];
      const hi = RANKS[j];
      if (i === j) {
        types.push({
          label: `${hi}${hi}`,
          hi, lo: hi, suited: false, pair: true,
          combos: 6,
          score: chenScore(hi, hi, false, true),
        });
      } else {
        types.push({
          label: `${hi}${lo}s`,
          hi, lo, suited: true, pair: false,
          combos: 4,
          score: chenScore(hi, lo, true, false),
        });
        types.push({
          label: `${hi}${lo}o`,
          hi, lo, suited: false, pair: false,
          combos: 12,
          score: chenScore(hi, lo, false, false),
        });
      }
    }
  }
  return types;
}

export const HAND_TYPES = buildHandTypes();
const TOTAL_COMBOS = HAND_TYPES.reduce((s, h) => s + h.combos, 0); // 1326

// Returns a Set of hand-type labels ("AKs", "77", "T9o", ...) included in
// the range for a given target percent of combos.
function topPercentRange(targetPct) {
  const sorted = [...HAND_TYPES].sort((a, b) => b.score - a.score);
  const targetCombos = (targetPct / 100) * TOTAL_COMBOS;
  let running = 0;
  const set = new Set();
  for (const h of sorted) {
    if (running >= targetCombos) break;
    set.add(h.label);
    running += h.combos;
  }
  return set;
}

const rangeCache = new Map();

export function getRange(positionKey, stackKey) {
  const cacheKey = `${positionKey}-${stackKey}`;
  if (rangeCache.has(cacheKey)) return rangeCache.get(cacheKey);

  const pos = POSITIONS.find((p) => p.key === positionKey);
  const stack = STACK_DEPTHS.find((s) => s.key === stackKey);
  const pct = Math.min(100, pos.basePct * stack.multiplier);
  const set = topPercentRange(pct);

  rangeCache.set(cacheKey, { set, pct });
  return { set, pct };
}

export function handTypeLabel(rankHi, rankLo, suited) {
  const hiVal = RANK_VALUE[rankHi];
  const loVal = RANK_VALUE[rankLo];
  const [a, b] = hiVal >= loVal ? [rankHi, rankLo] : [rankLo, rankHi];
  if (a === b) return `${a}${a}`;
  return `${a}${b}${suited ? 's' : 'o'}`;
}

export { RANKS };
