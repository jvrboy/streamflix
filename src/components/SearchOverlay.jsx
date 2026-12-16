import React, { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import './SearchOverlay.css';

const RECENT_KEY = 'streamflix.searches.v1';

const readRecent = () => {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch (error) {
    return [];
  }
};

const score = (item, query) => {
  const q = query.toLowerCase();
  const title = item.title.toLowerCase();
  if (title === q) return 100;
  if (title.startsWith(q)) return 80;
  if (title.includes(q)) return 60;
  if (item.genre.toLowerCase().includes(q)) return 40;
  if (item.subtitle.toLowerCase().includes(q)) return 25;
  if (item.quality.toLowerCase().includes(q)) return 15;
  if (String(item.year).includes(q)) return 12;
  // cast and director are searchable too — finding a film by its lead is the
  // most common thing people actually type
  if (item.cast?.some(name => name.toLowerCase().includes(q))) return 30;
  if (item.director?.toLowerCase().includes(q)) return 28;
  return 0;
};

// mark a row whose match came from a person rather than the title
const matchedPerson = (item, query) => {
  const q = query.trim().toLowerCase();
  if (!q) return '';
  const person = (item.cast || []).find(name => name.toLowerCase().includes(q));
  if (person) return person;
  if (item.director?.toLowerCase().includes(q)) return `${item.director} · director`;
  return '';
};

export default function SearchOverlay({ open, onClose, catalog, onOpen, ratings, onRate, library, notify, initialQuery = '' }) {
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('all');
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState(readRecent);
  const inputRef = useRef(null);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);

  /* ── voice search (Web Speech API, with a graceful no-mic path) ── */
  const startVoice = () => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      notify?.('Voice search is not supported in this browser');
      return;
    }
    try {
      const recognition = new Recognition();
      recognition.lang = 'en-ZA';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.onresult = event => {
        const said = Array.from(event.results).map(result => result[0].transcript).join(' ').trim();
        if (said) setQuery(said);
      };
      recognition.onerror = () => {
        setListening(false);
        notify?.('Voice search needs microphone access');
      };
      recognition.onend = () => setListening(false);
      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch (error) {
      setListening(false);
      notify?.('Voice search is unavailable right now');
    }
  };

  useEffect(() => () => {
    try { recognitionRef.current?.stop(); } catch (error) { /* already stopped */ }
  }, []);

  const genres = useMemo(() => ['all', ...Array.from(new Set(catalog.map(item => item.genre)))], [catalog]);

  useEffect(() => {
    if (!open) return;
    setQuery(initialQuery || '');
    setActive(0);
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [open, initialQuery]);

  const results = useMemo(() => {
    const q = query.trim();
    return catalog
      .filter(item => (genre === 'all' ? true : item.genre === genre))
      .map(item => ({ item, s: q ? score(item, q) : 1 }))
      .filter(row => row.s > 0)
      .sort((a, b) => b.s - a.s || a.item.title.localeCompare(b.item.title))
      .map(row => row.item);
  }, [catalog, query, genre]);

  useEffect(() => {
    setActive(current => Math.min(current, Math.max(0, results.length - 1)));
  }, [results.length]);

  const remember = (term) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...recent.filter(item => item.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch (error) {
      /* ignore */
    }
  };

  const openResult = (item) => {
    remember(query);
    onOpen(item);
    onClose();
  };

  if (!open) return null;

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive(current => Math.min(results.length - 1, current + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(current => Math.max(0, current - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const pick = results[active];
      if (pick) openResult(pick);
    }
  };

  return (
    <div className="search-backdrop" onPointerDown={onClose}>
      <div
        className="search-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Search titles"
        onPointerDown={event => event.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="search-field">
          <Icon name="search" size={15} />
          <input
            ref={inputRef}
            value={query}
            placeholder="Titles, genres, years, quality…"
            aria-label="Search titles"
            onChange={(event) => setQuery(event.target.value)}
            onBlur={() => remember(query)}
          />
          <button
            type="button"
            className="search-mic"
            data-listening={listening || undefined}
            onClick={startVoice}
            aria-label={listening ? 'Listening…' : 'Search by voice'}
            aria-pressed={listening}
          >
            <Icon name="mic" size={15} />
          </button>
          {query && (
            <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
            <Icon name="close" size={11} />
          </button>
          )}
          <kbd className="search-esc">Esc</kbd>
        </div>

        <div className="search-filters" role="tablist" aria-label="Filter by genre">
          {genres.map(value => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={genre === value}
              data-on={genre === value || undefined}
              onClick={() => setGenre(value)}
            >
              {value === 'all' ? 'All genres' : value}
            </button>
          ))}
        </div>

        {!query && recent.length > 0 && (
          <div className="search-recent">
            <p>Recent</p>
            <div>
              {recent.map(term => (
                <button key={term} type="button" onClick={() => setQuery(term)}>{term}</button>
              ))}
              <button
                type="button"
                className="search-recent__clear"
                onClick={() => { setRecent([]); localStorage.removeItem(RECENT_KEY); }}
              >
                Clear
              </button>
            </div>
          </div>
        )}

        <p className="search-count">
          {results.length} {results.length === 1 ? 'title' : 'titles'}
          {query ? ` for “${query}”` : ''}
          {genre !== 'all' ? ` · ${genre}` : ''}
        </p>

        <ul className="search-results" role="listbox" aria-label="Results">
          {results.map((item, index) => {
            const rating = ratings?.[item.id];
            const person = matchedPerson(item, query);
            return (
              <li key={item.id}>
                <div
                  role="option"
                  tabIndex={0}
                  aria-selected={index === active}
                  className="search-row"
                  data-active={index === active || undefined}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => openResult(item)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      openResult(item);
                    }
                  }}
                >
                  <img src={item.src} alt="" loading="lazy" />
                  <span className="search-row__text">
                    <strong>{item.title}</strong>
                    <em>{item.subtitle} · {item.duration} · {item.maturity}+</em>
                    <span className="search-row__badges">
                      <i>{item.quality}</i>
                      <i>{item.rating}</i>
                      {person && <i className="is-person">{person}</i>}
                      {library?.has?.(item.id) && <i className="is-list">In My List</i>}
                      {library?.downloads?.[item.id]?.state === 'ready' && <i className="is-dl">Downloaded</i>}
                    </span>
                  </span>
                  <span className="search-row__rate" onClick={event => event.stopPropagation()}>
                    <button
                      type="button"
                      data-on={rating === 'up' || undefined}
                      aria-label={`Like ${item.title}`}
                      onClick={() => { onRate(item.id, 'up'); notify?.(`${item.title} liked`); }}
                    >
                      <Icon name="thumbsUp" size={13} />
                    </button>
                    <button
                      type="button"
                      data-on={rating === 'down' || undefined}
                      aria-label={`Dislike ${item.title}`}
                      onClick={() => { onRate(item.id, 'down'); notify?.(`${item.title} disliked`); }}
                    >
                      <Icon name="thumbsDown" size={13} />
                    </button>
                  </span>
                  <span className="search-row__go" aria-hidden="true">↵</span>
                </div>
              </li>
            );
          })}
          {!results.length && (
            <li className="search-empty">
              <strong>Nothing matched.</strong>
              <span>Try a different spelling, or clear the genre filter.</span>
            </li>
          )}
        </ul>

        <footer className="search-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> move · <kbd>↵</kbd> open · <kbd>Esc</kbd> close</span>
          <span>{catalog.length} titles in this profile’s catalogue</span>
        </footer>
      </div>
    </div>
  );
}
