import React from 'react';
import Icon from './Icon';
import './QueuePanel.css';

/**
 * Watch queue — a glass drawer that lists what's up next, in order.
 * Reorder, remove, clear or start the whole thing; the player reads the same
 * list when a title finishes.
 */
export default function QueuePanel({ open, onClose, catalog, queue, onRemove, onMove, onClear, onPlay, onPlayAll }) {
  if (!open) return null;
  const rows = queue.map(id => catalog.find(item => item.id === id)).filter(Boolean);
  const total = rows.reduce((sum, item) => sum + (Number.parseInt(item.duration, 10) || 0), 0);

  return (
    <div className="queue-backdrop" onClick={onClose} role="presentation">
      <section
        className="queue-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Watch queue"
        onClick={event => event.stopPropagation()}
      >
        <header className="queue-head">
          <div>
            <p className="eyebrow">Up next</p>
            <h2>Your queue</h2>
            <p className="queue-head__meta">
              {rows.length
                ? `${rows.length} ${rows.length === 1 ? 'title' : 'titles'} · ${Math.floor(total / 60)}h ${String(total % 60).padStart(2, '0')}m total`
                : 'Nothing queued yet'}
            </p>
          </div>
          <button type="button" className="queue-close" onClick={onClose} aria-label="Close queue">
            <Icon name="close" size={15} />
          </button>
        </header>

        {rows.length === 0 ? (
          <div className="queue-empty">
            <Icon name="queue" size={26} />
            <p>Queue a few titles and they will play one after another. Add from any title page.</p>
          </div>
        ) : (
          <>
            <ol className="queue-list">
              {rows.map((item, index) => (
                <li key={item.id} className="queue-row">
                  <span className="queue-row__index">{index + 1}</span>
                  <button type="button" className="queue-row__art" onClick={() => onPlay?.(item)} aria-label={`Play ${item.title}`}>
                    <img src={item.src} alt="" loading="lazy" />
                  </button>
                  <div className="queue-row__body">
                    <strong>{item.title}</strong>
                    <em>{item.year} · {item.genre} · {item.duration}</em>
                  </div>
                  <div className="queue-row__actions">
                    <button
                      type="button"
                      onClick={() => onMove?.(item.id, -1)}
                      disabled={index === 0}
                      aria-label={`Move ${item.title} up`}
                    >
                      <Icon name="chevronUp" size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onMove?.(item.id, 1)}
                      disabled={index === rows.length - 1}
                      aria-label={`Move ${item.title} down`}
                    >
                      <Icon name="chevronDown" size={14} />
                    </button>
                    <button type="button" onClick={() => onRemove?.(item.id)} aria-label={`Remove ${item.title} from the queue`}>
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            <footer className="queue-foot">
              {onPlayAll && (
                <button type="button" className="btn btn-red" onClick={() => onPlayAll(rows[0])}>
                  <Icon name="play" size={15} /> Play all
                </button>
              )}
              <button type="button" className="btn btn-ghost" onClick={onClear}>
                <Icon name="trash" size={15} /> Clear queue
              </button>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
