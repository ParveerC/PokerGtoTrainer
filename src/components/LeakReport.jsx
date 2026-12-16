import { useEffect, useMemo, useState } from 'react';
import { POSITIONS, STACK_DEPTHS } from '../lib/ranges.js';
import { accuracyByPosition, accuracyByHand, worstSpots } from '../lib/leaks.js';

const RANK_ORDER = ['A','K','Q','J','T','9','8','7','6','5','4','3','2'];

function pct(acc) {
  return acc == null ? '–' : `${Math.round(acc * 100)}%`;
}

// Red (0%) -> amber (~60%) -> green (100%), dimmed for small samples.
function heatColor(acc, hands) {
  const hue = Math.round(Math.max(0, Math.min(1, acc)) * 120);
  const alpha = Math.min(1, 0.45 + hands * 0.11);
  return `hsla(${hue}, 55%, 42%, ${alpha})`;
}

function cellLabel(i, j) {
  const r1 = RANK_ORDER[i];
  const r2 = RANK_ORDER[j];
  if (i === j) return `${r1}${r1}`;
  if (i < j) return `${r1}${r2}s`;
  return `${r2}${r1}o`;
}

export default function LeakReport({ open, onClose, results, signedIn, onDrill }) {
  const [stack, setStack] = useState('');
  const [position, setPosition] = useState('');

  useEffect(() => {
    if (!open) return;
    function onKey(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const byPosition = useMemo(() => accuracyByPosition(results, { stack }), [results, stack]);
  const byHand = useMemo(
    () => accuracyByHand(results, { stack, position }),
    [results, stack, position]
  );
  const worst = useMemo(() => worstSpots(results, { stack, limit: 8 }), [results, stack]);

  if (!open) return null;

  const total = byPosition.reduce((s, p) => s + p.hands, 0);
  const totalCorrect = byPosition.reduce((s, p) => s + p.correct, 0);

  return (
    <div className="help-modal" role="dialog" aria-modal="true" aria-labelledby="leak-report-title">
      <button type="button" className="help-modal__backdrop" aria-label="Close report" onClick={onClose} />
      <div className="help-modal__panel leak-report">
        <div className="help-modal__header">
          <h2 id="leak-report-title">Leak report</h2>
          <button
            type="button"
            className="help-modal__close"
            onClick={onClose}
            aria-label="Close"
            data-glow
            data-glow-color="red"
          >
            ×
          </button>
        </div>
        <p className="help-modal__intro">
          {total} hands {signedIn ? 'saved to your account' : 'saved in this browser'}
          {total ? ` · ${pct(totalCorrect / total)} correct` : ''}.
        </p>

        <div className="chip-row leak-report__filters">
          <button className={`chip ${stack === '' ? 'chip--active' : ''}`} onClick={() => setStack('')}>All stacks</button>
          {STACK_DEPTHS.map((s) => (
            <button
              key={s.key}
              className={`chip ${stack === s.key ? 'chip--active' : ''}`}
              onClick={() => setStack(s.key)}
            >{s.label}</button>
          ))}
        </div>

        <h3 className="leak-report__h">Accuracy by position</h3>
        <ul className="leak-report__positions">
          {byPosition.map((p) => (
            <li key={p.position}>
              <span className="leak-report__pos">{p.position}</span>
              <span className="leak-report__bar">
                <span
                  className="leak-report__bar-fill"
                  style={{
                    width: `${(p.accuracy ?? 0) * 100}%`,
                    background: p.accuracy == null ? 'transparent' : heatColor(p.accuracy, 10),
                  }}
                />
              </span>
              <span className="leak-report__num">{pct(p.accuracy)}</span>
              <span className="leak-report__count">{p.hands} hands</span>
            </li>
          ))}
        </ul>

        <h3 className="leak-report__h">Biggest leaks</h3>
        {worst.length === 0 ? (
          <p className="leak-report__empty">No recent misses{total ? ' — nice.' : ' yet. Play some hands first.'}</p>
        ) : (
          <ul className="leak-report__worst">
            {worst.map((w) => (
              <li key={w.key}>
                <span className="leak-report__hand">{w.hand}</span>
                <span>{w.position} · {w.stack}bb</span>
                <span>should {w.correctAction}</span>
                <span className="leak-report__miss">missed {w.recentMisses}/{w.recent.length}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="leak-report__heat-head">
          <h3 className="leak-report__h">Accuracy by hand</h3>
          <div className="chip-row">
            <button className={`chip ${position === '' ? 'chip--active' : ''}`} onClick={() => setPosition('')}>All</button>
            {POSITIONS.map((p) => (
              <button
                key={p.key}
                className={`chip ${position === p.key ? 'chip--active' : ''}`}
                onClick={() => setPosition(p.key)}
              >{p.key}</button>
            ))}
          </div>
        </div>
        <div className="matrix leak-report__matrix">
          {RANK_ORDER.map((_, i) =>
            RANK_ORDER.map((__, j) => {
              const label = cellLabel(i, j);
              const h = byHand.get(label);
              return (
                <div
                  key={label}
                  className="matrix__cell leak-report__cell"
                  style={h ? { background: heatColor(h.accuracy, h.hands), color: '#fff' } : undefined}
                  title={h ? `${label}: ${h.correct}/${h.hands} correct` : `${label}: not played yet`}
                >
                  {label}
                </div>
              );
            })
          )}
        </div>
        <p className="side-panel__hint">Green = usually right, red = usually wrong, grey = not played yet. Hover a cell for counts.</p>

        <button type="button" className="btn btn--raise leak-report__cta" onClick={onDrill} data-glow data-glow-color="gold">
          Practice my leaks
        </button>
      </div>
    </div>
  );
}
