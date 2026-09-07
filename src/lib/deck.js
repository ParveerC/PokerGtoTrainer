import { RANKS } from './ranges.js';

const SUITS = ['s', 'h', 'd', 'c']; // spades, hearts, diamonds, clubs

// Deals two hole cards weighted correctly by real combo frequency
// (pairs: 6 combos, suited: 4 combos, offsuit: 12 combos) by picking
// two distinct cards from a 52-card deck uniformly at random.
export function dealHand() {
  const deck = [];
  for (const r of RANKS) {
    for (const s of SUITS) deck.push({ rank: r, suit: s });
  }
  const i = Math.floor(Math.random() * deck.length);
  let j = Math.floor(Math.random() * (deck.length - 1));
  if (j >= i) j += 1;
  return [deck[i], deck[j]];
}

export function randomPosition(positions) {
  return positions[Math.floor(Math.random() * positions.length)];
}

// Fisher-Yates shuffle of a full 52-card deck, for dealing multiple hands
// plus a community-card runout from one consistent deck (no repeated cards).
export function shuffledDeck() {
  const deck = [];
  for (const r of RANKS) {
    for (const s of SUITS) deck.push({ rank: r, suit: s });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export const SUIT_SYMBOL = { s: '\u2660', h: '\u2665', d: '\u2666', c: '\u2663' };
export const SUIT_COLOR = { s: 'spade', h: 'heart', d: 'diamond', c: 'club' };
