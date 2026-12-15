import React from 'react';
import './TopTen.css';

/**
 * "Top 10 in South Africa today".
 * The ranking is deterministic — match score first, then the newer title —
 * so the same board renders for everyone and for every screenshot.
 */
export function rankTopTen(catalog, limit = 10) {
  const score = item => {
    const match = Number.parseInt(String(item.rating || '').replace(/\D/g, ''), 10) || 0;
    return match * 10 + (item.year ? item.year - 2000 : 0);
  };
  return [...catalog].sort((a, b) => score(b) - score(a)).slice(0, limit);
}

export default function TopTen({ items, onOpen }) {
  if (!items?.length) return null;
  return (
    <section className="top10">
      <div className="top10__head">
        <h2>Top 10 in South Africa today</h2>
        <span>Updated this morning</span>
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
                <span className="top10__match">{item.rating}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
