// leaks.js
// Pure functions over Preflop Drill decision history (rows shaped like the
// hand_results table): accuracy breakdowns for the Leak Report, and spot
// selection for the Leak Drill. No React or Supabase here so it is easy
// to unit test.

import { POSITIONS, HAND_TYPES, distanceFromCutoff } from './ranges.js';

// Only the last few attempts at a spot count toward its "leak" score, so a
// spot you used to miss but now get right fades out of the Leak Drill.
export const RECENT_WINDOW = 6;

export function spotKey(position, stack, hand) {
  return `${position}|${stack}|${hand}`;
}

function accuracyOf(hands, correct) {
  return hands ? correct / hands : null;
}

function filterResults(results, { stack, position } = {}) {
  return results.filter(
    (r) => (!stack || r.stack === stack) && (!position || r.position === position)
  );
}

// [{ position, hands, correct, accuracy }] for every RFI position, in table order.
export function accuracyByPosition(results, opts = {}) {
  const rows = filterResults(results, { stack: opts.stack });
  return POSITIONS.map((p) => {
    const mine = rows.filter((r) => r.position === p.key);
    const correct = mine.filter((r) => r.is_correct).length;
    return { position: p.key, hands: mine.length, correct, accuracy: accuracyOf(mine.length, correct) };
  });
}

// Map of hand label -> { hand, hands, correct, accuracy }, optionally
// narrowed to one position and/or stack depth.
export function accuracyByHand(results, opts = {}) {
  const map = new Map();
  for (const r of filterResults(results, opts)) {
    const cur = map.get(r.hand) || { hand: r.hand, hands: 0, correct: 0 };
    cur.hands += 1;
    if (r.is_correct) cur.correct += 1;
    map.set(r.hand, cur);
  }
  for (const v of map.values()) v.accuracy = accuracyOf(v.hands, v.correct);
  return map;
}

// Per-spot (position + stack + hand) stats, with a recency-limited miss count.
export function spotStats(results) {
  const map = new Map();
  for (const r of results) {
    const key = spotKey(r.position, r.stack, r.hand);
    const cur = map.get(key) || {
      key, position: r.position, stack: r.stack, hand: r.hand,
      hands: 0, correct: 0, recent: [],
    };
    cur.hands += 1;
    if (r.is_correct) cur.correct += 1;
    cur.recent.push(!!r.is_correct);
    if (cur.recent.length > RECENT_WINDOW) cur.recent.shift();
    cur.correctAction = r.correct_action;
    map.set(key, cur);
  }
  for (const v of map.values()) {
    v.recentMisses = v.recent.filter((ok) => !ok).length;
    v.accuracy = accuracyOf(v.hands, v.correct);
  }
  return map;
}

// Spots that have been missed recently, worst first.
export function worstSpots(results, { stack, limit = 10 } = {}) {
  return [...spotStats(filterResults(results, { stack })).values()]
    .filter((s) => s.recentMisses > 0)
    .map((s) => ({ ...s, missRate: s.recentMisses / (s.recent.length + 1) }))
    .sort((a, b) => b.missRate - a.missRate || b.recentMisses - a.recentMisses || b.hands - a.hands)
    .slice(0, limit);
}

// Weights for every position x hand at one stack depth:
//   - leak:       recently missed spots get by far the most weight
//   - borderline: hands near the open/fold cutoff (where leaks usually are)
//   - explore:    a small floor so every spot can still show up
// Positions you miss more overall get an extra boost.
const LEAK_WEIGHT = 30;
const BORDER_WEIGHT = 1;
const BORDER_SPREAD = 5;
const EXPLORE_WEIGHT = 0.03;

export function leakWeights(results, stack, positionKeys = POSITIONS.map((p) => p.key)) {
  const atStack = filterResults(results, { stack });
  const spots = spotStats(atStack);
  const posAcc = new Map(accuracyByPosition(atStack).map((p) => [p.position, p]));
  const out = [];
  for (const position of positionKeys) {
    const pa = posAcc.get(position);
    const posMiss = pa && pa.hands >= 5 ? 1 - pa.accuracy : 0;
    const posBoost = 1 + 2 * posMiss;
    for (const h of HAND_TYPES) {
      const s = spots.get(spotKey(position, stack, h.label));
      const leak = s ? s.recentMisses / (s.recent.length + 1) : 0;
      const dist = distanceFromCutoff(position, stack, h.label);
      const border = Math.exp(-dist / BORDER_SPREAD);
      const parts = {
        leak: LEAK_WEIGHT * leak,
        border: BORDER_WEIGHT * border,
        explore: EXPLORE_WEIGHT,
      };
      const weight = (parts.leak + parts.border + parts.explore) * posBoost;
      const reason = parts.leak > parts.border ? 'leak' : parts.border > 0.2 ? 'borderline' : 'explore';
      out.push({ position, hand: h.label, weight, reason, stats: s || null });
    }
  }
  return out;
}

// Weighted random pick. Returns { position, hand, reason, stats }.
export function pickLeakSpot(results, stack, { positionKeys, rng = Math.random, avoid } = {}) {
  let weights = leakWeights(results, stack, positionKeys);
  if (avoid) {
    const filtered = weights.filter((w) => !(w.position === avoid.position && w.hand === avoid.hand));
    if (filtered.length) weights = filtered;
  }
  const total = weights.reduce((s, w) => s + w.weight, 0);
  let x = rng() * total;
  for (const w of weights) {
    x -= w.weight;
    if (x <= 0) return w;
  }
  return weights[weights.length - 1];
}
