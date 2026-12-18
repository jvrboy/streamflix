import React, { useEffect, useMemo } from 'react';
import { useLibrary } from '../context/LibraryContext';
import Icon from './Icon';
import './TitleSheet.css';

export default function TitleSheet({ item, catalog, onClose, onPlay, onCollection, onTrailer, onQueue, notify }) {
  const library = useLibrary();

  useEffect(() => {
    if (!item) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  const similar = useMemo(() => {
    if (!item) return [];
    const others = catalog.filter(entry => entry.id !== item.id);
    const sameGenre = others.filter(entry => entry.genre === item.genre);
    // pad with the closest years so the row never collapses to a single tile
    const filler = others
      .filter(entry => entry.genre !== item.genre)
      .sort((a, b) => Math.abs(a.year - item.year) - Math.abs(b.year - item.year));
    return [...sameGenre, ...filler].slice(0, 6);
  }, [item, catalog]);

  if (!item) return null;

  const ratio = library.progress[item.id] || 0;
  const rating = library.ratings?.[item.id];
  const saved = library.has(item.id);
  const download = library.downloads?.[item.id];
  const inCollections = library.collections.filter(col => col.items.includes(item.id));

  return (
    <div className="sheet-backdrop" onPointerDown={onClose}>
      <section
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`${item.title} details`}
        onPointerDown={event => event.stopPropagation()}
      >
        <header className="sheet__hero">
          <span className="sheet__art" style={{ backgroundImage: `url(${item.src})` }} aria-hidden="true" />
          <span className="sheet__scrim" aria-hidden="true" />
          <button type="button" className="sheet__close" onClick={onClose} aria-label="Close details">
            <Icon name="close" size={15} />
          </button>
          <div className="sheet__hero-text">
            <p className="sheet__eyebrow">{item.genre} · {item.year}</p>
            <h2>{item.title}</h2>
            <div className="sheet__meta">
              {item.rating && <span className="sheet__match">{item.rating}</span>}
              <span>{item.duration}</span>
              <span className="sheet__age">{item.maturity}+</span>
              <span className="sheet__quality">{item.quality}</span>
              {rating && <span className="sheet__you">{rating === 'up' ? '👍 Liked' : '👎 Not for you'}</span>}
            </div>
          </div>
        </header>

        <div className="sheet__body">
          {ratio > 0 && (
            <div className="sheet__resume">
              <span className="sheet__resume-track"><i style={{ width: `${Math.round(ratio * 100)}%` }} /></span>
              <span>{Math.round(ratio * 100)}% watched</span>
            </div>
          )}

          <p className="sheet__synopsis">{item.synopsis}</p>

          {item.cast?.length > 0 && (
            <p className="sheet__cast">
              <em>Cast</em>
              {item.cast.map(name => <span key={name}>{name}</span>)}
            </p>
          )}

          <div className="sheet__actions">
            <button type="button" className="btn btn-red" onClick={() => onPlay(item)}>
              <Icon name="play" size={15} /> {ratio > 0.02 && ratio < 0.97 ? 'Resume' : 'Play'}
            </button>
            {onQueue && (
              <button type="button" className="btn btn-ghost sheet__queue" onClick={() => onQueue(item)}>
                <Icon name="queue" size={15} /> Queue
              </button>
            )}
            {onTrailer && (
              <button type="button" className="btn btn-ghost sheet__trailer" onClick={() => onTrailer(item)}>
                <Icon name="film" size={15} /> Trailer
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost"
              data-on={saved || undefined}
              onClick={() => {
                library.toggle(item.id);
                notify?.(saved ? `${item.title} removed from My List` : `${item.title} added to My List`);
              }}
            >
              <Icon name={saved ? 'check' : 'plus'} size={15} /> My List
            </button>
            {['up', 'down'].map(direction => (
              <button
                key={direction}
                type="button"
                className="btn btn-ghost sheet__rate"
                data-on={rating === direction || undefined}
                aria-label={`${direction === 'up' ? 'Like' : 'Dislike'} ${item.title}`}
                onClick={() => {
                  library.rate(item.id, direction);
                  notify?.(`${item.title} ${direction === 'up' ? 'liked' : 'disliked'}`);
                }}
              >
                <Icon name={direction === 'up' ? 'thumbsUp' : 'thumbsDown'} size={15} />
              </button>
            ))}
            <button
              type="button"
              className="btn btn-ghost sheet__share"
              onClick={async () => {
                const base = window.location.pathname + (window.location.hash.split('?')[0] || '#/browse');
                const url = `${window.location.origin}${base}?title=${item.id}`;
                const payload = { title: item.title, text: `${item.title} on StreamFlix`, url };
                try {
                  if (navigator.share) {
                    await navigator.share(payload);
                    return;
                  }
                  await navigator.clipboard.writeText(url);
                  notify?.('Link copied — open it anywhere');
                } catch (error) {
                  notify?.('Could not share this device');
                }
              }}
              aria-label={`Share ${item.title}`}
            >
              <Icon name="share" size={15} /> Share
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => onCollection(item)}>
              <Icon name="collections" size={15} /> {inCollections.length ? `In ${inCollections.length}` : 'Collection'}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                if (download) {
                  library.removeDownload(item.id);
                  notify?.(`${item.title} download removed`);
                } else {
                  library.startDownload(item.id, '720p');
                  notify?.(`Downloading ${item.title}`);
                }
              }}
            >
              <Icon name={download?.state === 'ready' ? 'check' : 'download'} size={15} />
              {download ? (download.state === 'ready' ? 'Downloaded' : `${Math.round(download.pct)}%`) : 'Download'}
            </button>
          </div>

          {inCollections.length > 0 && (
            <p className="sheet__collections">
              <em>In</em>
              {inCollections.map(col => <span key={col.id}>{col.name}</span>)}
            </p>
          )}

          {similar.length > 0 && (
            <div className="sheet__more">
              <div className="sheet__more-head">
                <h3>More like this</h3>
                <span>{item.genre} first</span>
              </div>
              <div className="sheet__more-row">
                {similar.map(entry => (
                  <button key={entry.id} type="button" onClick={() => onPlay(entry)} title={`Play ${entry.title}`}>
                    <img src={entry.src} alt={entry.alt} loading="lazy" />
                    <span>{entry.title}</span>
                    <em>{entry.year}</em>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
