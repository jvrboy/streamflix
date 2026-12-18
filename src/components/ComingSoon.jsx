import React, { useEffect, useMemo, useState } from 'react';
import Icon from './Icon';
import { countdown } from '../data/comingSoon';
import './ComingSoon.css';

const KEY = 'streamflix.reminders.v1';

function load() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (error) {
    return {};
  }
}

/**
 * "Coming soon" slate with reminders — the slate itself comes from
 * /api/v1/catalog (coming_soon rows). Reminders persist locally, sync between
 * tabs of the same browser and are pushed into the activity feed.
 */
export default function ComingSoon({ catalog = [], entries = [], onOpen, onRemind }) {
  const [reminded, setReminded] = useState(load);
  const [now, setNow] = useState(() => Date.now());

  // one tick a minute is plenty for a d/h/m countdown
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(reminded));
    } catch (error) {
      /* ignore */
    }
  }, [reminded]);

  useEffect(() => {
    const sync = event => {
      if (event.key === KEY) setReminded(load());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const rows = useMemo(
    () =>
      entries.map(entry => {
        const item = catalog.find(entryItem => entryItem.id === entry.titleId) || {};
        return {
          ...entry,
          poster: entry.art || item.src,
          meta: `${item.year || ''} ${item.genre || ''}`.trim(),
        };
      }),
    [catalog, entries]
  );

  const toggle = row => {
    const on = !reminded[row.id];
    setReminded(current => {
      const next = { ...current };
      if (on) next[row.id] = true;
      else delete next[row.id];
      return next;
    });
    onRemind?.(row, on);
  };

  const count = Object.keys(reminded).length;

  return (
    <section className="coming">
      <div className="coming__head">
        <h2>Coming soon</h2>
        <span>{count ? `${count} reminder${count === 1 ? '' : 's'} set` : 'Remind me and it lands in your feed'}</span>
      </div>
      <div className="coming__row">
        {rows.map(row => {
          const on = !!reminded[row.id];
          return (
            <article key={row.id} className="coming-card" data-reminded={on || undefined}>
              <button
                type="button"
                className="coming-card__art"
                onClick={() => onOpen?.(catalog.find(entry => entry.id === row.titleId))}
                aria-label={`Open ${row.title}`}
              >
                <img src={row.poster} alt="" loading="lazy" />
                <span className="coming-card__tag">{row.tag}</span>
                <span className="coming-card__when">
                  <Icon name="clock" size={12} /> {countdown(row.release, now)}
                </span>
              </button>
              <div className="coming-card__body">
                <strong>{row.title}</strong>
                <p>{row.blurb}</p>
                <button
                  type="button"
                  className="coming-card__remind"
                  data-on={on || undefined}
                  onClick={() => toggle(row)}
                  aria-pressed={on}
                >
                  <Icon name={on ? 'check' : 'bell'} size={14} /> {on ? 'Reminder set' : 'Remind me'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
