import { describe, it, expect } from 'vitest';
import { HAND_TYPES, POSITIONS, STACK_DEPTHS, getRange, handTypeLabel } from '../ranges.js';

const combosOf = (set) => HAND_TYPES.filter((h) => set.has(h.label)).reduce((s, h) => s + h.combos, 0);

describe('HAND_TYPES', () => {
  it('has all 169 starting hands and 1326 combos', () => {
    expect(HAND_TYPES).toHaveLength(169);
    expect(new Set(HAND_TYPES.map((h) => h.label)).size).toBe(169);
    expect(HAND_TYPES.reduce((s, h) => s + h.combos, 0)).toBe(1326);
  });

  it('has 13 pairs, 78 suited and 78 offsuit hands', () => {
    expect(HAND_TYPES.filter((h) => h.pair)).toHaveLength(13);
    expect(HAND_TYPES.filter((h) => h.suited)).toHaveLength(78);
    expect(HAND_TYPES.filter((h) => !h.pair && !h.suited)).toHaveLength(78);
  });
});

describe('handTypeLabel', () => {
  it('puts the higher rank first regardless of input order', () => {
    expect(handTypeLabel('A', 'K', true)).toBe('AKs');
    expect(handTypeLabel('K', 'A', false)).toBe('AKo');
    expect(handTypeLabel('9', 'T', true)).toBe('T9s');
  });

  it('labels pairs without a suit marker', () => {
    expect(handTypeLabel('7', '7', false)).toBe('77');
    expect(handTypeLabel('7', '7', true)).toBe('77');
  });
});

describe('getRange', () => {
  const allCombos = POSITIONS.flatMap((p) => STACK_DEPTHS.map((s) => [p.key, s.key]));

  it.each(allCombos)('%s @ %sbb opens close to its target %', (pos, stack) => {
    const { set, pct } = getRange(pos, stack);
    const actual = (combosOf(set) / 1326) * 100;
    expect(actual).toBeGreaterThanOrEqual(pct);
    // Overshoots by at most one hand type (12 combos is under 1%).
    expect(actual - pct).toBeLessThan(1);
  });

  it('uses basePct x stack multiplier as the target', () => {
    expect(getRange('UTG', '100').pct).toBe(17);
    expect(getRange('BTN', '20').pct).toBeCloseTo(44 * 0.55);
  });

  it('always opens AA and KK, never 72o', () => {
    for (const [pos, stack] of allCombos) {
      const { set } = getRange(pos, stack);
      expect(set.has('AA')).toBe(true);
      expect(set.has('KK')).toBe(true);
      expect(set.has('72o')).toBe(false);
    }
  });

  it('gets wider from UTG to HJ to CO to BTN at every stack depth', () => {
    for (const { key } of STACK_DEPTHS) {
      const order = ['UTG', 'HJ', 'CO', 'BTN'].map((p) => getRange(p, key).set);
      for (let i = 1; i < order.length; i++) {
        expect(combosOf(order[i])).toBeGreaterThan(combosOf(order[i - 1]));
      }
    }
  });

  it('nests 100bb ranges: every UTG open is also a BTN open', () => {
    const utg = getRange('UTG', '100').set;
    const btn = getRange('BTN', '100').set;
    for (const label of utg) expect(btn.has(label)).toBe(true);
  });

  it('drops speculative hands as stacks get short', () => {
    // 22 needs implied odds: in the CO range at 100bb but not at 20bb.
    expect(getRange('CO', '100').set.has('22')).toBe(true);
    expect(getRange('CO', '20').set.has('22')).toBe(false);
  });

  it('returns the cached object on repeat calls', () => {
    expect(getRange('HJ', '40')).toBe(getRange('HJ', '40'));
  });
});
