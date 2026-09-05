import { useEffect } from 'react';

// Tracks the pointer position on the document root so any element with a
// `data-glow` attribute can render a cursor-following spotlight border via
// CSS alone (see the `[data-glow]` rules in App.css). One global listener
// updates every glow element at once, since the CSS vars live on :root and
// each button's gradient reads them via `background-attachment: fixed`.
export function useSpotlightEffect() {
  useEffect(() => {
    const root = document.documentElement;
    function onPointerMove(e) {
      root.style.setProperty('--spot-x', `${e.clientX}px`);
      root.style.setProperty('--spot-y', `${e.clientY}px`);
    }
    window.addEventListener('pointermove', onPointerMove);
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, []);
}
