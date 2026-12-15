import { describe, it, expect } from 'vitest';
import { bestHand, compareScore, CATEGORY } from '../handEval.js';

// "As Kd" -> [{rank:'A',suit:'s'}, {rank:'K',suit:'d'}]
const cards = (str) => str.split(/\s+/).map((c) => ({ rank: c[0], suit: c[1] }));
const cat = (str) => bestHand(cards(str)).category;
const beats = (a, b) => compareScore(bestHand(cards(a)), bestHand(cards(b)));

describe('bestHand categories (5 cards)', () => {
  it.each([
    ['As Kd 9h 7c 3s', CATEGORY.HIGH_CARD],
    ['As Ad 9h 7c 3s', CATEGORY.PAIR],
    ['As Ad 9h 9c 3s', CATEGORY.TWO_PAIR],
    ['As Ad Ah 9c 3s', CATEGORY.TRIPS],
    ['9s Td Jh Qc Ks', CATEGORY.STRAIGHT],
    ['As 2d 3h 4c 5s', CATEGORY.STRAIGHT],
    ['Ts Jd Qh Kc As', CATEGORY.STRAIGHT],
    ['As Ks 9s 7s 3s', CATEGORY.FLUSH],
    ['As Ad Ah 9c 9s', CATEGORY.FULL_HOUSE],
    ['As Ad Ah Ac 9s', CATEGORY.QUADS],
    ['5h 6h 7h 8h 9h', CATEGORY.STRAIGHT_FLUSH],
    ['Ah 2h 3h 4h 5h', CATEGORY.STRAIGHT_FLUSH],
  ])('%s', (hand, expected) => {
    expect(cat(hand)).toBe(expected);
  });

  it('does not treat a wraparound (Q K A 2 3) as a straight', () => {
    expect(cat('Qs Kd Ah 2c 3s')).toBe(CATEGORY.HIGH_CARD);
  });
});

describe('bestHand picks the best 5 of 7', () => {
  it('finds a flush hidden among 7 cards', () => {
    expect(cat('2h 7h Kh 9h Jc Qh 3s')).toBe(CATEGORY.FLUSH);
  });

  it('prefers a straight flush over a plain flush', () => {
    expect(cat('5h 6h 7h 8h 9h Ah Kh')).toBe(CATEGORY.STRAIGHT_FLUSH);
  });

  it('makes a full house from two sets of trips', () => {
    const score = bestHand(cards('Ks Kd Kh 7c 7s 7d 2h'));
    expect(score.category).toBe(CATEGORY.FULL_HOUSE);
    expect(score.tiebreak).toEqual([13, 7]);
  });

  it('uses the best two pairs out of three', () => {
    const score = bestHand(cards('As Ad 9h 9c 4s 4d 2h'));
    expect(score.category).toBe(CATEGORY.TWO_PAIR);
    expect(score.tiebreak).toEqual([14, 9, 4]);
  });

  it('works with 6 cards', () => {
    expect(cat('As Ad Ah 9c 3s 2d')).toBe(CATEGORY.TRIPS);
  });
});

describe('compareScore', () => {
  it('ranks categories in order', () => {
    expect(beats('As Ad 9h 9c 3s', 'As Ad 9h 7c 3s')).toBeGreaterThan(0);
    expect(beats('5h 6h 7h 8h 9h', 'As Ad Ah Ac 9s')).toBeGreaterThan(0);
  });

  it('breaks pair ties on kickers', () => {
    expect(beats('As Ad Kh 7c 3s', 'Ac Ah Qd 7s 3d')).toBeGreaterThan(0);
    expect(beats('As Ad Kh 7c 2s', 'Ac Ah Kd 7s 3d')).toBeLessThan(0);
  });

  it('ranks the wheel as the lowest straight', () => {
    expect(beats('As 2d 3h 4c 5s', '2s 3d 4h 5c 6s')).toBeLessThan(0);
  });

  it('compares full houses by trips first', () => {
    expect(beats('3s 3d 3h 2c 2s', '2c 2h 2d Ac As')).toBeGreaterThan(0);
  });

  it('compares quads kickers', () => {
    expect(beats('9s 9d 9h 9c As', '9s 9d 9h 9c Ks')).toBeGreaterThan(0);
  });

  it('compares flushes card by card', () => {
    expect(beats('As Ks 9s 7s 3s', 'Ah Kh 9h 7h 2h')).toBeGreaterThan(0);
  });

  it('returns 0 for a split pot (board plays)', () => {
    const board = 'Ts Jd Qh Kc As';
    expect(compareScore(bestHand(cards(`2c 3d ${board}`)), bestHand(cards(`4c 5d ${board}`)))).toBe(0);
  });
});
