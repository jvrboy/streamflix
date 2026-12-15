import React, { useMemo } from 'react';
import Counter from './Counter';
import Icon from './Icon';
import './StatsTab.css';

const DAY = 86400000;

/** catalogue durations read like "129 min" or 129 — normalise to minutes */
const minsOf = (item) => {
  const raw = typeof item.duration === 'number' ? item.duration : parseInt(String(item.duration ?? ''), 10);
  return Number.isFinite(raw) ? raw : 0;
};

const fmtHours = (minutes) => {
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = minutes / 60;
  return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)}h`;
};

export default function StatsTab({ catalog, library, openTitle, go, t }) {
  const stats = useMemo(() => {
    const rows = catalog.map(item => {
      const ratio = library.progress[item.id] || 0;
      const rated = library.ratings?.[item.id];
      return { item, ratio, rated, at: library.updated[item.id] || 0 };
    });
    const started = rows.filter(row => row.ratio > 0);
    const finished = rows.filter(row => row.ratio >= 0.97);
    const minutes = started.reduce((sum, row) => sum + row.ratio * minsOf(row.item), 0);
    const genreTotals = {};
    started.forEach(row => {
      genreTotals[row.item.genre] = (genreTotals[row.item.genre] || 0) + row.ratio;
    });
    const genres = Object.entries(genreTotals)
      .sort((a, b) => b[1] - a[1])
      .map(([name, value]) => ({ name, value }));
    const genreSum = genres.reduce((sum, row) => sum + row.value, 0) || 1;
    const likes = Object.values(library.ratings || {}).filter(value => value === 'up').length;
    const dislikes = Object.values(library.ratings || {}).filter(value => value === 'down').length;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = Array.from({ length: 7 }, (_, index) => {
      const start = today.getTime() - (6 - index) * DAY;
      const count = rows.filter(row => row.at >= start && row.at < start + DAY).length;
      return { label: new Date(start).toLocaleDateString(undefined, { weekday: 'narrow' }), count };
    });
    const nightOwl = rows.some(row => {
      if (!row.at) return false;
      const hour = new Date(row.at).getHours();
      return hour >= 22 || hour < 5;
    });

    const badges = [
      { id: 'start', icon: 'play', name: 'First play', hint: 'Start any title', done: started.length > 0 },
      { id: 'finish', icon: 'check', name: 'Finisher', hint: 'Reach the credits', done: finished.length > 0 },
      { id: 'binge', icon: 'sparkle', name: 'Binge', hint: 'Three titles past halfway', done: rows.filter(row => row.ratio >= 0.5).length >= 3 },
      { id: 'explorer', icon: 'browse', name: 'Explorer', hint: 'Three different genres', done: Object.keys(genreTotals).length >= 3 },
      { id: 'critic', icon: 'thumbsUp', name: 'Critic', hint: 'Rate three titles', done: likes + dislikes >= 3 },
      { id: 'owl', icon: 'clock', name: 'Night owl', hint: 'Watch after 22:00', done: nightOwl },
      { id: 'curator', icon: 'bookmark', name: 'Curator', hint: 'Save five to My List', done: library.count >= 5 },
      { id: 'offline', icon: 'download', name: 'Off the grid', hint: 'Keep a download ready', done: library.downloadCount > 0 },
    ];

    const top = started
      .slice()
      .sort((a, b) => b.ratio - a.ratio || b.at - a.at)
      .slice(0, 5);

    return { started, finished, minutes, genres, genreSum, likes, dislikes, days, badges, top };
  }, [catalog, library]);

  const unlocked = stats.badges.filter(badge => badge.done).length;
  const peak = Math.max(1, ...stats.days.map(day => day.count));

  return (
    <div className="story">
      <header className="story__head">
        <div>
          <p className="eyebrow">{t ? t('hero.eyebrow') : 'Your year on Streamflix'}</p>
          <h1>Your story<span>.</span></h1>
          <p className="story__sub">
            Everything you watched, loved and finished — computed on this device, never uploaded.
          </p>
        </div>
        <div className="story__badge-ring">
          <svg viewBox="0 0 42 42" aria-hidden="true">
            <circle cx="21" cy="21" r="16" className="story__ring-bg" />
            <circle
              cx="21"
              cy="21"
              r="16"
              className="story__ring-fg"
              strokeDasharray={`${(unlocked / stats.badges.length) * 100.53} 100.53`}
            />
          </svg>
          <div>
            <strong>{unlocked}<i>/{stats.badges.length}</i></strong>
            <span>badges</span>
          </div>
        </div>
      </header>

      <section className="story__cards">
        <article className="story-card">
          <div className="story-card__num"><Counter value={Math.round(stats.minutes)} fontSize={34} fontWeight={800} /></div>
          <span className="story-card__label">minutes watched</span>
        </article>
        <article className="story-card">
          <div className="story-card__num"><Counter value={stats.started.length} fontSize={34} fontWeight={800} /></div>
          <span className="story-card__label">titles started</span>
        </article>
        <article className="story-card">
          <div className="story-card__num"><Counter value={stats.finished.length} fontSize={34} fontWeight={800} /></div>
          <span className="story-card__label">finished</span>
        </article>
        <article className="story-card">
          <div className="story-card__num"><Counter value={stats.likes + stats.dislikes} fontSize={34} fontWeight={800} /></div>
          <span className="story-card__label">ratings given</span>
        </article>
      </section>

      {stats.started.length === 0 ? (
        <section className="story__empty">
          <strong>Nothing tracked yet.</strong>
          <p>Play anything — even for a few seconds — and this page fills with your numbers.</p>
          <button type="button" className="btn btn-red" onClick={() => go('browse')}>Browse titles →</button>
        </section>
      ) : (
        <>
          <div className="story__grid">
            <section className="story-panel">
              <div className="story-panel__head">
                <h2>Genre mix</h2>
                <span>share of watch time</span>
              </div>
              <ul className="story-bars">
                {stats.genres.map((row, index) => (
                  <li key={row.name}>
                    <span className="story-bars__name">{row.name}</span>
                    <span className="story-bars__track">
                      <i
                        style={{
                          width: `${Math.max(4, (row.value / stats.genreSum) * 100)}%`,
                          animationDelay: `${index * 70}ms`,
                        }}
                      />
                    </span>
                    <span className="story-bars__pct">{Math.round((row.value / stats.genreSum) * 100)}%</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="story-panel">
              <div className="story-panel__head">
                <h2>Last 7 days</h2>
                <span>titles touched</span>
              </div>
              <div className="story-week">
                {stats.days.map((day, index) => (
                  <div key={index} className="story-week__col">
                    <i style={{ height: `${(day.count / peak) * 100}%`, animationDelay: `${index * 60}ms` }} data-zero={day.count === 0 || undefined} />
                    <em>{day.label}</em>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <section className="story-panel">
            <div className="story-panel__head">
              <h2>Top titles</h2>
              <span>by completion</span>
            </div>
            <ol className="story-top">
              {stats.top.map((row, index) => (
                <li key={row.item.id}>
                  <button type="button" onClick={() => openTitle(row.item)}>
                    <b>{index + 1}</b>
                    <img src={row.item.src} alt="" loading="lazy" />
                    <span>
                      <strong>{row.item.title}</strong>
                      <em>{row.item.genre} · {row.ratio >= 0.97 ? 'Finished' : `${Math.round(row.ratio * 100)}% watched`}</em>
                    </span>
                    <span className="story-top__bar"><i style={{ width: `${Math.round(row.ratio * 100)}%` }} /></span>
                    <span className="story-top__min">{fmtHours(row.ratio * minsOf(row.item))}</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>

          <section className="story-panel">
            <div className="story-panel__head">
              <h2>Badges</h2>
              <span>{unlocked} of {stats.badges.length} unlocked</span>
            </div>
            <ul className="story-badges">
              {stats.badges.map(badge => (
                <li key={badge.id} data-done={badge.done || undefined}>
                  <span className="story-badges__glyph" aria-hidden="true">
                    {badge.done ? <Icon name={badge.icon} size={16} /> : <Icon name="lock" size={14} />}
                  </span>
                  <strong>{badge.name}</strong>
                  <em>{badge.hint}</em>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
