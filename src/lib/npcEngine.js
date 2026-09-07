// npcEngine.js
// Decision logic for NPC opponents in the "vs NPCs" game mode, built
// entirely from the same range data that drives the preflop drill — no
// separate range table for facing-a-raise spots.
//
// NPC opens use their position's RFI range from ranges.js directly. Facing
// a raise, an NPC "continues" (calls or 3-bets) only with hands inside that
// same positional range — i.e. hands it would have opened itself — split by
// curated hand strength: the top slice re-raises, the rest calls, anything
// outside the range folds. Facing a 3-bet, only a tight top slice continues
// (by jamming — see raiseTargetBb), everything else folds. This is a
// simplification (real continuing ranges account for the raiser's position,
// stack, and sizing too), but it reuses real data instead of inventing a
// second range table.
//
// BB has no RFI entry in POSITIONS (it never opens in this app), but it
// does need a "continuing range" when facing a raise. Real BB defense is
// typically even wider than a late-position open (great pot odds, closes
// the action), so BB borrows BTN's range as its continuing-range baseline.

import { POSITIONS, STACK_DEPTHS, HAND_TYPES, getRange } from './ranges.js';

export const ROLE_ORDER = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const BTN_SLOT = ROLE_ORDER.indexOf('BTN');

export function roleForSeat(seatIndex, buttonSeat) {
  const offset = (seatIndex - buttonSeat + BTN_SLOT + ROLE_ORDER.length) % ROLE_ORDER.length;
  return ROLE_ORDER[offset];
}

const HAND_RANK = new Map(HAND_TYPES.map((h) => [h.label, h.curatedRank]));

function nearestStackKey(stackBb) {
  if (stackBb >= 70) return '100';
  if (stackBb >= 30) return '40';
  return '20';
}

function rangeForRole(role, stackKey) {
  const lookupRole = role === 'BB' ? 'BTN' : role;
  return getRange(lookupRole, stackKey).set;
}

// Curated-order cutoffs (lower index = stronger hand) that shape how deep
// an NPC continues betting. See CURATED_ORDER in ranges.js for the order.
const THREEBET_CUTOFF = 12;      // opens a 3-bet with roughly TT+/AQs+/AK
const JAM_VS_3BET_CUTOFF = 6;    // continues a 3-bet by jamming only with premiums
const CALL_3BET_CUTOFF = 14;     // otherwise flats a 3-bet a little deeper
const CALL_JAM_CUTOFF = 6;       // facing a jam, only premiums continue

export function npcDecide({ role, handLabel, stackBb, raiseCount }) {
  const stackKey = nearestStackKey(stackBb);
  const range = rangeForRole(role, stackKey);
  const rank = HAND_RANK.get(handLabel) ?? 999;

  if (raiseCount === 0) {
    return range.has(handLabel) ? { action: 'raise' } : { action: 'fold' };
  }
  if (!range.has(handLabel)) return { action: 'fold' };

  if (raiseCount === 1) {
    return rank < THREEBET_CUTOFF ? { action: 'raise' } : { action: 'call' };
  }
  if (raiseCount === 2) {
    if (rank < JAM_VS_3BET_CUTOFF) return { action: 'raise' };
    if (rank < CALL_3BET_CUTOFF) return { action: 'call' };
    return { action: 'fold' };
  }
  // raiseCount >= 3: facing a jam, no further raising allowed.
  return rank < CALL_JAM_CUTOFF ? { action: 'call' } : { action: 'fold' };
}

// Target TOTAL bb a raise puts the raiser to (not the incremental add).
// raiseCount is the count BEFORE this raise: 0 -> open, 1 -> 3-bet,
// 2+ -> jam. Capped at the raiser's full remaining stack either way.
export function raiseTargetBb(raiseCount, currentBet, seatTotalBb) {
  let target;
  if (raiseCount === 0) target = 2.5;
  else if (raiseCount === 1) target = Math.round(currentBet * 3 * 2) / 2;
  else target = seatTotalBb; // jam
  return Math.min(target, seatTotalBb);
}

export { POSITIONS, STACK_DEPTHS };
