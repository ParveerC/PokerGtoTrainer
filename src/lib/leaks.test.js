import { describe, it, expect } from 'vitest';
import {
  accuracyByPosition, accuracyByHand, worstSpots, leakWeights, pickLeakSpot, spotStats,
} from './leaks.js';
import { getRange, distanceFromCutoff } from './ranges.js';
import { cardsForHandType } from './deck.js';
import { handTypeLabel } from './ranges.js';

function row(position, hand, isCorrect, stack = '100') {
  return {
    position, stack, hand, mode: 'drill',
    action: 'raise', correct_action: isCorrect ? 'raise' : 'fold', is_correct: isCorrect,
  };
}

describe('accuracy breakdowns', () => {
  const results = [
    row('UTG', 'AKs', true), row('UTG', 'K9o', false), row('BTN', 'K9o', true),
    row('BTN', 'K9o', true, '20'),
  ];

  it('groups by position and filters by stack', () => {
    const all = accuracyByPosition(results);
    expect(all.find((p) => p.position === 'UTG')).toMatchObject({ hands: 2, correct: 1, accuracy: 0.5 });
    expect(all.find((p) => p.position === 'BTN').hands).toBe(2);
    expect(all.find((p) => p.position === 'CO')).toMatchObject({ hands: 0, accuracy: null });
    const deep = accuracyByPosition(results, { stack: '100' });
    expect(deep.find((p) => p.position === 'BTN').hands).toBe(1);
  });

  it('groups by hand, optionally per position', () => {
    expect(accuracyByHand(results).get('K9o')).toMatchObject({ hands: 3, correct: 2 });
    expect(accuracyByHand(results, { position: 'UTG' }).get('K9o')).toMatchObject({ hands: 1, correct: 0 });
  });
});

describe('leak detection', () => {
  it('only counts recent attempts, so fixed leaks fade', () => {
    const results = [row('CO', 'A5o', false), ...Array.from({ length: 6 }, () => row('CO', 'A5o', true))];
    expect(spotStats(results).get('CO|100|A5o').recentMisses).toBe(0);
    expect(worstSpots(results)).toHaveLength(0);
  });

  it('ranks the most-missed spots first', () => {
    const results = [
      row('CO', 'A5o', false), row('CO', 'A5o', false),
      row('HJ', 'T9s', false), row('HJ', 'T9s', true), row('HJ', 'T9s', true),
    ];
    const worst = worstSpots(results);
    expect(worst.map((w) => w.hand)).toEqual(['A5o', 'T9s']);
  });

  it('weights a missed spot far above a random one', () => {
    const results = [row('UTG', '72o', false)];
    const w = leakWeights(results, '100');
    const leak = w.find((x) => x.position === 'UTG' && x.hand === '72o');
    const other = w.find((x) => x.position === 'BTN' && x.hand === '72o');
    expect(leak.reason).toBe('leak');
    expect(leak.weight).toBeGreaterThan(other.weight * 50);
  });

  it('deals missed spots much more often than their fair share', () => {
    const results = [row('UTG', '72o', false), row('UTG', '72o', false)];
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let hits = 0;
    const N = 4000;
    for (let i = 0; i < N; i++) {
      const s = pickLeakSpot(results, '100', { rng });
      if (s.position === 'UTG' && s.hand === '72o') hits++;
    }
    // 845 spots, so a uniform deal would hit ~0.12% of the time.
    expect(hits / N).toBeGreaterThan(0.1);
  });

  it('with no history, favours borderline hands', () => {
    const w = leakWeights([], '100', ['UTG']);
    const top = [...w].sort((a, b) => b.weight - a.weight).slice(0, 5);
    for (const t of top) expect(distanceFromCutoff('UTG', '100', t.hand)).toBeLessThanOrEqual(2);
    expect(w.find((x) => x.hand === 'AA').weight).toBeLessThan(top[0].weight / 10);
  });

  it('respects avoid so the same spot is not dealt twice in a row', () => {
    const results = [row('UTG', '72o', false)];
    for (let i = 0; i < 50; i++) {
      const s = pickLeakSpot(results, '100', { positionKeys: ['UTG'], avoid: { position: 'UTG', hand: '72o' } });
      expect(s.hand).not.toBe('72o');
    }
  });
});

describe('ranges and cards', () => {
  it('exposes the cutoff so the range set equals the top of the order', () => {
    const { set, order, cutoff } = getRange('CO', '40');
    expect(new Set(order.slice(0, cutoff))).toEqual(set);
    expect(order).toHaveLength(169);
  });

  it('deals cards that match the hand type', () => {
    for (const label of ['AKs', 'AKo', '77', 'T2o', '54s']) {
      for (let i = 0; i < 20; i++) {
        const [a, b] = cardsForHandType(label);
        expect(handTypeLabel(a.rank, b.rank, a.suit === b.suit)).toBe(label);
        expect(`${a.rank}${a.suit}`).not.toBe(`${b.rank}${b.suit}`);
      }
    }
  });
});
