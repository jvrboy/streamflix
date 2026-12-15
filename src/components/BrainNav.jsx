import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icon';
import './BrainNav.css';

let uid = 0;

/**
 * Experimental tab bar:
 * - a springy "gooey" pill that morphs between tabs (SVG filter merges the
 *   active pill with a ghost blob that follows the cursor)
 * - velocity-free but touch/mouse agnostic: measures real DOM rects, so it
 *   works with any label length or font
 * - keyboard focusable, arrow-key roving tabindex
 */
export default function BrainNav({ tabs, active, onChange, variant = 'top', pending = false, onOpenPalette }) {
  const navRef = useRef(null);
  const tabRefs = useRef([]);
  const [pill, setPill] = useState({ x: 0, w: 0, ready: false });
  const [ghost, setGhost] = useState({ x: 0, w: 0, on: false });
  const [gooId] = useState(() => `brain-goo-${(uid += 1)}`);

  const measure = useCallback(() => {
    const nav = navRef.current;
    const el = tabRefs.current[tabs.findIndex(t => t.id === active)];
    if (!nav || !el) return;
    const base = nav.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    setPill({ x: rect.left - base.left, w: rect.width, ready: true });
  }, [active, tabs]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    window.addEventListener('resize', measure);
    const fonts = document.fonts?.ready;
    fonts?.then(measure).catch(() => {});
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  const aimGhost = (index) => {
    const nav = navRef.current;
    const el = tabRefs.current[index];
    if (!nav || !el) return;
    const base = nav.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    setGhost({ x: rect.left - base.left, w: rect.width, on: true });
  };

  const onKeyDown = (event) => {
    const current = tabs.findIndex(t => t.id === active);
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      const next = (current + delta + tabs.length) % tabs.length;
      onChange(tabs[next].id);
      requestAnimationFrame(() => tabRefs.current[next]?.focus());
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : tabs.length - 1;
      onChange(tabs[next].id);
      requestAnimationFrame(() => tabRefs.current[next]?.focus());
    }
  };

  return (
    <nav
      ref={navRef}
      className={`brain-nav brain-nav--${variant}${pending ? ' is-pending' : ''}`}
      role="tablist"
      aria-label="Primary"
      onKeyDown={onKeyDown}
      onMouseLeave={() => setGhost(g => ({ ...g, on: false }))}
    >
      <svg className="brain-nav__defs" aria-hidden="true" focusable="false">
        <defs>
          <filter id={gooId}>
            <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -10"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      <span className="brain-nav__goo" style={{ filter: `url(#${gooId})` }} aria-hidden="true">
        <span
          className="brain-nav__ghost"
          data-on={ghost.on || undefined}
          style={{ transform: `translate3d(${ghost.x}px,0,0)`, width: `${ghost.w}px` }}
        />
        <span
          className="brain-nav__pill"
          data-ready={pill.ready || undefined}
          style={{ transform: `translate3d(${pill.x}px,0,0)`, width: `${pill.w}px` }}
        />
      </span>

      {tabs.map((tab, index) => (
        <button
          key={tab.id}
          ref={el => { tabRefs.current[index] = el; }}
          type="button"
          role="tab"
          id={`tab-${tab.id}`}
          aria-selected={active === tab.id}
          aria-controls={`panel-${tab.id}`}
          tabIndex={active === tab.id ? 0 : -1}
          className="brain-nav__tab"
          data-active={active === tab.id || undefined}
          onClick={() => onChange(tab.id)}
          onMouseEnter={() => aimGhost(index)}
          onFocus={() => aimGhost(index)}
          title={`${tab.hint} · press ${tab.key}`}
        >
          <span className="brain-nav__glyph" aria-hidden="true">
            {tab.icon ? <Icon name={tab.icon} size={18} stroke={1.8} /> : tab.glyph}
          </span>
          <span className="brain-nav__label">{tab.label}</span>
          <span className="brain-nav__key" aria-hidden="true">{tab.key}</span>
        </button>
      ))}

      {variant === 'top' && (
        <button type="button" className="brain-nav__palette" onClick={onOpenPalette} title="Search everything (⌘K)">
          <span aria-hidden="true">⌘</span>K
        </button>
      )}
    </nav>
  );
}
