import React, { useEffect } from 'react';
import Icon from './Icon';
import './QuickActions.css';

/*
 * The menu behind a long press (touch) or a right click (mouse) on any poster.
 * It is deliberately the five things you want *while browsing* — the title page
 * still owns the full set of actions.
 */
export default function QuickActions({ item, saved, inQueue, onClose, onPlay, onQueue, onToggleList, onTrailer, onShare }) {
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

  if (!item) return null;

  const run = (fn) => () => {
    fn(item);
    onClose();
  };

  return (
    <div className="qa-backdrop" onPointerDown={onClose}>
      <section
        className="qa"
        role="dialog"
        aria-modal="true"
        aria-label={`Quick actions for ${item.title}`}
        onPointerDown={event => event.stopPropagation()}
      >
        <header className="qa__head">
          <span className="qa__art" style={{ backgroundImage: `url(${item.src})` }} aria-hidden="true" />
          <div className="qa__id">
            <strong>{item.title}</strong>
            <em>{item.year} · {item.genre} · {item.duration}</em>
          </div>
          <button type="button" className="qa__close" onClick={onClose} aria-label="Close quick actions">
            <Icon name="close" size={14} />
          </button>
        </header>

        <div className="qa__grid">
          <button type="button" className="qa__act qa__act--go" onClick={run(onPlay)}>
            <Icon name="play" size={15} />
            <span>Play</span>
          </button>
          <button type="button" className="qa__act" data-on={inQueue || undefined} onClick={run(onQueue)}>
            <Icon name="queue" size={15} />
            <span>{inQueue ? 'Queued' : 'Queue'}</span>
          </button>
          <button type="button" className="qa__act" data-on={saved || undefined} onClick={run(onToggleList)}>
            <Icon name={saved ? 'check' : 'plus'} size={15} />
            <span>{saved ? 'In list' : 'My List'}</span>
          </button>
          <button type="button" className="qa__act" onClick={run(onTrailer)}>
            <Icon name="film" size={15} />
            <span>Trailer</span>
          </button>
          <button type="button" className="qa__act" onClick={run(onShare)}>
            <Icon name="share" size={15} />
            <span>Copy link</span>
          </button>
        </div>

        <p className="qa__hint">Long-press any poster for this menu · right-click on desktop</p>
      </section>
    </div>
  );
}
