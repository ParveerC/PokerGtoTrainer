import { describe, it, expect } from 'vitest';
import { buildPots, awardPots } from '../pots.js';

// Scores here are plain numbers: higher wins.
const cmp = (a, b) => a - b;
const F = false;
const T = true;

describe('buildPots', () => {
  it('makes one pot when everyone put in the same', () => {
    expect(buildPots([10, 10, 10, 0, 0, 0], [F, F, F, T, T, T])).toEqual([
      { amount: 30, eligible: [0, 1, 2] },
    ]);
  });

  it('keeps folded chips in the pot but not folded seats', () => {
    expect(buildPots([10, 10, 2.5, 0.5, 1, 0], [F, F, T, T, T, T])).toEqual([
      { amount: 24, eligible: [0, 1] },
    ]);
  });

  it('splits a side pot when one player is all-in for less', () => {
    // Seat 2 all-in for 20, seats 0 and 1 play for 100.
    expect(buildPots([100, 100, 20, 0, 0, 0], [F, F, F, T, T, T])).toEqual([
      { amount: 60, eligible: [0, 1, 2] },
      { amount: 160, eligible: [0, 1] },
    ]);
  });

  it('handles several all-in levels', () => {
    expect(buildPots([10, 30, 60, 60, 0, 0], [F, F, F, F, T, T])).toEqual([
      { amount: 40, eligible: [0, 1, 2, 3] },
      { amount: 60, eligible: [1, 2, 3] },
      { amount: 60, eligible: [2, 3] },
    ]);
  });

  it('turns an over-bet nobody could match into an uncalled pot', () => {
    // Seat 0 jams 100, seat 1 calls all-in for 40.
    expect(buildPots([100, 40, 0, 0, 0, 0], [F, F, T, T, T, T])).toEqual([
      { amount: 80, eligible: [0, 1] },
      { amount: 60, eligible: [0] },
    ]);
  });
});

describe('awardPots', () => {
  it('gives the short stack only the main pot when it has the best hand', () => {
    const pots = buildPots([100, 100, 20, 0, 0, 0], [F, F, F, T, T, T]);
    const { payouts, results } = awardPots(pots, { 0: 5, 1: 3, 2: 9 }, cmp);
    expect(payouts).toEqual({ 2: 60, 0: 160 });
    expect(results.map((r) => r.winners)).toEqual([[2], [0]]);
  });

  it('splits a tied pot evenly', () => {
    const pots = buildPots([10, 10, 10, 0, 0, 0], [F, F, F, T, T, T]);
    const { payouts } = awardPots(pots, { 0: 7, 1: 7, 2: 1 }, cmp);
    expect(payouts).toEqual({ 0: 15, 1: 15 });
  });

  it('returns an uncalled bet to its owner even when they lose the main pot', () => {
    const pots = buildPots([100, 40, 0, 0, 0, 0], [F, F, T, T, T, T]);
    const { payouts, results } = awardPots(pots, { 0: 1, 1: 9 }, cmp);
    expect(payouts).toEqual({ 1: 80, 0: 60 });
    expect(results[1].uncalled).toBe(true);
  });

  it('pays out exactly what went in', () => {
    const contributed = [10, 30, 60, 60, 0.5, 1];
    const folded = [F, F, F, F, T, T];
    const { payouts } = awardPots(buildPots(contributed, folded), { 0: 4, 1: 2, 2: 3, 3: 1 }, cmp);
    const paid = Object.values(payouts).reduce((a, b) => a + b, 0);
    expect(paid).toBeCloseTo(contributed.reduce((a, b) => a + b, 0));
  });
});
