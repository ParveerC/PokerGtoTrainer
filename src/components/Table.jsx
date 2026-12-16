import { SUIT_SYMBOL, SUIT_COLOR } from '../lib/deck.js';

export function Card({ card, faceDown = false }) {
  if (faceDown) {
    return <div className="card card--back" aria-hidden="true" />;
  }
  return (
    <div className={`card card--${SUIT_COLOR[card.suit]}`}>
      <span className="card__rank">{card.rank}</span>
      <span className="card__suit">{SUIT_SYMBOL[card.suit]}</span>
    </div>
  );
}

// Fixed 6-max seat map (clockwise from the button: BTN → SB → BB → UTG → HJ → CO).
export const TABLE_SEATS = [
  { key: 'UTG', label: 'UTG', full: 'Under the Gun', className: 'seat--utg' },
  { key: 'HJ', label: 'HJ', full: 'Hijack', className: 'seat--hj' },
  { key: 'CO', label: 'CO', full: 'Cutoff', className: 'seat--co' },
  { key: 'BTN', label: 'BTN', full: 'Button', className: 'seat--btn', dealer: true },
  { key: 'SB', label: 'SB', full: 'Small Blind', className: 'seat--sb' },
  { key: 'BB', label: 'BB', full: 'Big Blind', className: 'seat--bb' },
];

// Simple seat ring used by the drills: highlights hero's seat. Optional
// props let the Facing a Raise drill grey out folded seats and show bets.
export function TableSeats({ heroKey, foldedKeys = [], bets = {} }) {
  const showBets = Object.keys(bets).length > 0;
  return (
    <div className="table-seats" aria-label="6-max table layout">
      {TABLE_SEATS.map((seat) => {
        const isHero = seat.key === heroKey;
        const isFolded = foldedKeys.includes(seat.key);
        return (
          <div
            key={seat.key}
            className={[
              'seat',
              seat.className,
              isHero ? 'seat--hero' : 'seat--villain',
              !showBets && seat.key === 'BB' ? 'seat--observe' : '',
              isFolded ? 'seat--folded' : '',
            ].join(' ')}
            title={seat.full}
          >
            {seat.dealer && <span className="seat__dealer" aria-label="Dealer button">D</span>}
            <div className="seat__player">
              <span className="seat__avatar" aria-hidden="true">
                {isHero ? '★' : '●'}
              </span>
              <span className="seat__label">{seat.label}</span>
              {isHero && <span className="seat__you">You</span>}
              {bets[seat.key] && <span className="seat__bet">{bets[seat.key]}</span>}
            </div>
          </div>
        );
      })}
      <div className="table-seats__pot" aria-hidden="true">Pot</div>
    </div>
  );
}
