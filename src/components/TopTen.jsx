import React from 'react';
import './TopTen.css';

/**
 * "Top 10" board — deterministic ranking over the live catalogue rows.
 * Ranked by rating when one exists, then by release year.
 */
export function rankTopTen(catalog, limit = 10) {
  const score = item => {
    const match = Number.parseFloat(String(item.rating || '')) || 0;
    return match * 10 + (item.year ? item.year - 2000 : 0);
  };
  return [...catalog].sort((a, b) => score(b) - score(a)).slice(0, limit);
}

export default function TopTen({ items, onOpen }) {
  if (!items?.length) return null;
  return (
    <section className="top10">
      <div className="top10__head">
        <h2>Top 10 on StreamFlix</h2>
        <span>Ranked from the live catalogue</span>
      </div>
      <ol className="top10__row">
        {items.map((item, index) => (
          <li key={item.id} className="top10__item">
            <button type="button" className="top10__card" onClick={() => onOpen?.(item)}>
              <span className="top10__rank" aria-hidden="true">{index + 1}</span>
              <span className="top10__art">
                <img src={item.src} alt={item.alt || item.title} loading="lazy" />
              </span>
              <span className="top10__body">
                <strong>{item.title}</strong>
                <em>{item.year} · {item.genre}</em>
                {item.rating && <span className="top10__match">{item.rating}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
