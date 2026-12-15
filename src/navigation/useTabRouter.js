import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

const prefersReduced = () => {
  if (typeof window === 'undefined') return false;
  const system = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  // the settings drawer can turn page transitions off per device
  const manual = document.documentElement.dataset.motion === 'off';
  return system || manual;
};

/**
 * Experimental tab router.
 * - hash routes (#/browse) so tabs are shareable and the back button works
 * - remembers scroll position per tab
 * - uses the View Transitions API when the browser supports it, with a
 *   direction-aware CSS fallback
 */
const LAST_TAB_KEY = 'streamflix.lastTab';

export function useTabRouter(tabs, { startPage = 'resume', singleKey = true, vimKeys = false } = {}) {
  const ids = tabs.map(t => t.id);
  const readHash = () => {
    if (typeof window === 'undefined') return ids[0];
    // strip any query string so shareable links like #/browse?title=p1 still route
    const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0];
    if (ids.includes(raw)) return raw;
    if (startPage === 'resume') {
      try {
        const last = window.localStorage.getItem(LAST_TAB_KEY);
        if (last && ids.includes(last)) return last;
      } catch (error) {
        /* ignore */
      }
    }
    return ids[0];
  };

  const [active, setActive] = useState(readHash);
  const [direction, setDirection] = useState(1);
  const [pending, setPending] = useState(false);
  const scrollMemo = useRef({});
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    try {
      window.localStorage.setItem(LAST_TAB_KEY, active);
    } catch (error) {
      /* ignore */
    }
  }, [active]);
  const busyRef = useRef(false);
  const queuedRef = useRef(null);

  const go = useCallback(
    (next, { replace = false, restore = true } = {}) => {
      if (!ids.includes(next) || next === activeRef.current) return;
      // a transition is already running: remember the newest intent and replay
      // it as soon as the current one lands, so fast taps never get dropped
      if (busyRef.current) {
        queuedRef.current = next;
        return;
      }
      const from = ids.indexOf(activeRef.current);
      const to = ids.indexOf(next);
      scrollMemo.current[activeRef.current] = window.scrollY;
      const dir = to > from ? 1 : -1;

      // the URL moves first so the address bar / back button never wait on a
      // slow frame; only the React flush happens inside the transition
      if (replace) window.history.replaceState(null, '', `#/${next}`);
      else window.history.pushState(null, '', `#/${next}`);

      const apply = () => {
        setDirection(dir);
        setActive(next);
        document.documentElement.dataset.tabDir = dir === 1 ? 'forward' : 'back';
      };

      const saved = restore ? scrollMemo.current[next] || 0 : 0;
      const restoreScroll = () => {
        if (!saved) return;
        let tries = 0;
        const attempt = () => {
          window.scrollTo({ top: saved, behavior: 'auto' });
          if (Math.abs(window.scrollY - saved) > 4 && tries < 8) {
            tries += 1;
            setTimeout(attempt, 60);
          }
        };
        requestAnimationFrame(attempt);
      };

      busyRef.current = true;
      setPending(true);
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        busyRef.current = false;
        setPending(false);
        restoreScroll();
        const queued = queuedRef.current;
        queuedRef.current = null;
        if (queued && queued !== next) setTimeout(() => go(queued), 0);
      };
      // hard safety net: never let an interrupted transition block navigation
      setTimeout(finish, 900);

      if (!prefersReduced() && typeof document.startViewTransition === 'function') {
        try {
          const transition = document.startViewTransition(() => flushSync(apply));
          // budget: if the snapshot hasn't started yet (heavy WebGL frame, slow
          // device) drop the animation so the tab still swaps immediately
          let started = false;
          transition.ready.then(
            () => {
              started = true;
            },
            () => {}
          );
          setTimeout(() => {
            if (started) return;
            try {
              transition.skipTransition();
            } catch (error) {
              /* noop */
            }
          }, 380);
          transition.finished.then(finish, finish);
        } catch (error) {
          apply();
          finish();
        }
      } else {
        apply();
        setTimeout(finish, prefersReduced() ? 0 : 240);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ids.join('|')]
  );

  const step = useCallback(
    (delta) => {
      const i = ids.indexOf(activeRef.current);
      const next = ids[(i + delta + ids.length) % ids.length];
      go(next);
    },
    [go, ids.join('|')] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // back / forward + manual hash edits
  useEffect(() => {
    const sync = () => {
      const next = readHash();
      // coming from the browser's own history: never push another entry
      if (next !== activeRef.current) go(next, { replace: true });
    };
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, [go]);

  // first paint: normalise the URL
  useEffect(() => {
    if (!window.location.hash) window.history.replaceState(null, '', `#/${activeRef.current}`);
  }, []);

  // keyboard: 1–5 to jump, alt+←/→ to cycle, optional vim keys
  useEffect(() => {
    const onKey = (event) => {
      const el = event.target;
      const typing =
        el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
      if (typing || event.metaKey || event.ctrlKey) return;
      // don't hijack keys while a dialog (PIN pad, player, drawers) is open
      if (document.querySelector('[aria-modal="true"]')) return;
      if (event.altKey && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
        event.preventDefault();
        step(event.key === 'ArrowRight' ? 1 : -1);
        return;
      }
      if (vimKeys) {
        const key = event.key.toLowerCase();
        if (key === 'h' || key === 'l') {
          event.preventDefault();
          step(key === 'l' ? 1 : -1);
          return;
        }
        if (key === 'j' || key === 'k') {
          event.preventDefault();
          window.scrollBy({ top: key === 'j' ? window.innerHeight * 0.7 : -window.innerHeight * 0.7 });
          return;
        }
      }
      if (!singleKey) return;
      const index = Number(event.key) - 1;
      if (Number.isInteger(index) && ids[index]) {
        event.preventDefault();
        go(ids[index]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, step, singleKey, vimKeys]);

  return {
    active,
    activeIndex: ids.indexOf(active),
    direction,
    pending,
    go,
    step,
    isActive: id => id === active,
  };
}
