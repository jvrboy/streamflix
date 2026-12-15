import React, { useEffect } from 'react';
import './TabView.css';

export const supportsViewTransitions =
  typeof document !== 'undefined' && typeof document.startViewTransition === 'function';

const BLOCKED = '.flex-carousel, .option-wheel, .no-swipe, canvas, input, textarea, select';

/**
 * Panel shell for a tab. When the View Transitions API is available the
 * browser animates the snapshot (`view-transition-name: tabpanel`) in the
 * direction of travel; otherwise a CSS keyframe fallback runs instead.
 * On touch devices a horizontal swipe anywhere outside the WebGL widgets
 * moves to the next / previous tab.
 */
export default function TabView({ id, direction, onSwipe, children }) {
  useEffect(() => {
    if (!onSwipe) return undefined;
    let startId = null;
    let x0 = 0;
    let y0 = 0;
    let armed = false;

    const onDown = (event) => {
      if (event.pointerType !== 'touch') return;
      if (event.target?.closest?.(BLOCKED)) return;
      startId = event.pointerId;
      x0 = event.clientX;
      y0 = event.clientY;
      armed = true;
    };
    const onMove = (event) => {
      if (!armed || event.pointerId !== startId) return;
      const dx = event.clientX - x0;
      const dy = event.clientY - y0;
      if (Math.abs(dx) > 64 && Math.abs(dy) < 52) {
        armed = false;
        onSwipe(dx < 0 ? 1 : -1);
      }
    };
    const stop = () => { armed = false; startId = null; };

    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', stop, { passive: true });
    window.addEventListener('pointercancel', stop, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
  }, [onSwipe]);

  return (
    <section
      key={id}
      id={`panel-${id}`}
      role="tabpanel"
      aria-labelledby={`tab-${id}`}
      tabIndex={-1}
      className="tab-view"
      data-vt={supportsViewTransitions ? '' : undefined}
      data-dir={direction === -1 ? 'back' : 'forward'}
    >
      {children}
    </section>
  );
}
