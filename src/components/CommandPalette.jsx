import React, { useEffect, useMemo, useRef, useState } from 'react';
import './CommandPalette.css';

const score = (haystack, needle) => {
  const h = haystack.toLowerCase();
  const n = needle.toLowerCase().trim();
  if (!n) return 1;
  if (h.startsWith(n)) return 120;
  if (h.includes(n)) return 80;
  // subsequence match (fuzzy): "brw" -> "browse"
  let i = 0;
  let hits = 0;
  for (const char of h) {
    if (char === n[i]) {
      i += 1;
      hits += 1;
      if (i === n.length) break;
    }
  }
  return i === n.length ? 30 + hits : -1;
};

export default function CommandPalette({ open, tabs, activeTab, catalog, commands = [], onClose, onTab, onTitle, onPlan }) {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setQuery('');
    setCursor(0);
    const t = setTimeout(() => inputRef.current?.focus(), 30);
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const results = useMemo(() => {
    const items = [
      ...tabs.map(t => ({
        kind: 'tab',
        id: `tab:${t.id}`,
        label: t.label,
        meta: t.hint,
        glyph: t.glyph,
        badge: t.id === activeTab ? 'current' : 'tab',
        run: () => onTab(t.id),
      })),
      ...commands.map(cmd => ({ ...cmd, kind: 'cmd', badge: cmd.badge || 'app', meta: cmd.meta || '' })),
      { kind: 'plan', id: 'plan:free', label: 'Switch to Free (with ads)', meta: '720p · pre-roll ads', glyph: '◇', badge: 'plan', run: () => onPlan('free') },
      { kind: 'plan', id: 'plan:standard', label: 'Switch to Standard', meta: '1080p · ad-free', glyph: '◇', badge: 'plan', run: () => onPlan('standard') },
      { kind: 'plan', id: 'plan:premium', label: 'Switch to Premium', meta: '4K HDR · ad-free', glyph: '◇', badge: 'plan', run: () => onPlan('premium') },
      ...catalog.map(item => ({
        kind: 'title',
        id: `title:${item.id}`,
        label: item.title,
        meta: `${item.year} · ${item.genre} · ${item.quality}`,
        glyph: '▶',
        badge: 'title',
        run: () => onTitle(item),
      })),
    ];
    const q = query.trim();
    if (!q) {
      return items
        .filter(i => i.kind !== 'title')
        .concat(items.filter(i => i.kind === 'title').slice(0, 4));
    }
    return items
      .map(item => ({ item, s: Math.max(score(item.label, q), score(item.meta || '', q) - 20) }))
      .filter(r => r.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 9)
      .map(r => r.item);
  }, [query, tabs, activeTab, catalog, commands, onTab, onTitle, onPlan]);

  useEffect(() => {
    setCursor(c => Math.min(c, Math.max(results.length - 1, 0)));
  }, [results.length]);

  useEffect(() => {
    const el = listRef.current?.children?.[cursor];
    el?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  if (!open) return null;

  const fire = (item) => {
    if (!item) return;
    item.run();
    onClose();
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setCursor(c => (c + 1) % Math.max(results.length, 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setCursor(c => (c - 1 + results.length) % Math.max(results.length, 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      fire(results[cursor]);
    } else if (event.key === 'Tab') {
      event.preventDefault();
      setCursor(c => (c + 1) % Math.max(results.length, 1));
    }
  };

  return (
    <div className="cmdk-backdrop" onPointerDown={onClose}>
      <div
        className="cmdk"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onPointerDown={e => e.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="cmdk__field">
          <span className="cmdk__prompt" aria-hidden="true">›</span>
          <input
            ref={inputRef}
            autoFocus
            className="cmdk__input"
            placeholder="Jump to a tab, a title, or run a command…"
            value={query}
            onChange={e => { setQuery(e.target.value); setCursor(0); }}
            aria-label="Command palette search"
          />
          <kbd className="cmdk__esc">esc</kbd>
        </div>

        <ul className="cmdk__list" ref={listRef} role="listbox" aria-label="Results">
          {results.map((item, index) => (
            <li key={item.id} role="option" aria-selected={index === cursor}>
              <button
                type="button"
                className="cmdk__item"
                data-active={index === cursor || undefined}
                onMouseEnter={() => setCursor(index)}
                onClick={() => fire(item)}
              >
                <span className="cmdk__glyph" aria-hidden="true">{item.glyph}</span>
                <span className="cmdk__text">
                  <strong>{item.label}</strong>
                  <em>{item.meta}</em>
                </span>
                <span className="cmdk__badge" data-kind={item.badge}>{item.badge}</span>
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="cmdk__empty">Nothing matches “{query}”.</li>}
        </ul>

        <div className="cmdk__foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
          <span><kbd>↵</kbd> open</span>
          <span><kbd>⌘</kbd><kbd>K</kbd> toggle</span>
          <span className="cmdk__hint">1–5 tabs · ⌘, settings · ? shortcuts</span>
        </div>
      </div>
    </div>
  );
}
