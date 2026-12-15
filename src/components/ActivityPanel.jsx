import React, { useEffect, useMemo } from 'react';
import { useLibrary } from '../context/LibraryContext';
import { useNotifications } from '../context/NotificationsContext';
import { CATALOG } from '../data/catalog';
import './ActivityPanel.css';

const SIZE = { '720p': 480, '1080p': 950, '4K': 2400 };

const ago = (stamp) => {
  const seconds = Math.max(1, Math.round((Date.now() - stamp) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
};

export default function ActivityPanel({ open, onClose, tab, onTab, onPlay, notify }) {
  const library = useLibrary();
  const activity = useNotifications();

  const downloads = useMemo(
    () =>
      Object.entries(library.downloads)
        .map(([id, download]) => ({
          id,
          download,
          item: CATALOG.find(entry => entry.id === id),
        }))
        .filter(entry => entry.item)
        .sort((a, b) => (b.download.startedAt || 0) - (a.download.startedAt || 0)),
    [library.downloads]
  );

  const usedMb = downloads
    .filter(entry => entry.download.state === 'ready')
    .reduce((total, entry) => total + (SIZE[entry.download.quality] || 950), 0);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || tab !== 'activity') return undefined;
    // let the unread dots show for a beat before clearing them
    const timer = setTimeout(() => activity.markAllRead(), 1400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab]);

  if (!open) return null;

  return (
    <div className="act-backdrop" onPointerDown={onClose}>
      <aside className="act" role="dialog" aria-modal="true" aria-label="Downloads and activity" onPointerDown={e => e.stopPropagation()}>
        <header className="act__head">
          <div>
            <p className="eyebrow">Offline &amp; activity</p>
            <h2>{tab === 'downloads' ? 'Your downloads' : 'Activity'}</h2>
            <p className="act__sub">
              {tab === 'downloads'
                ? `${library.readyCount} ready · ${downloads.filter(d => d.download.state === 'downloading').length} in flight · ${(usedMb / 1024).toFixed(1)} GB used`
                : `${activity.items.length} events · ${activity.unread} unread`}
            </p>
          </div>
          <button type="button" className="act__close" onClick={onClose} aria-label="Close">✕</button>
        </header>

        <div className="act__tabs" role="tablist" aria-label="Panel sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'downloads'}
            className="act__tab"
            data-on={tab === 'downloads' || undefined}
            onClick={() => onTab('downloads')}
          >
            Downloads {downloads.length > 0 && <span className="act__count">{downloads.length}</span>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'activity'}
            className="act__tab"
            data-on={tab === 'activity' || undefined}
            onClick={() => onTab('activity')}
          >
            Activity {activity.unread > 0 && <span className="act__count act__count--hot">{activity.unread}</span>}
          </button>
        </div>

        <div className="act__body">
          {tab === 'downloads' && (
            <>
              {downloads.length === 0 && (
                <div className="act__empty">
                  <strong>No downloads yet.</strong>
                  <p>Hit the ⤓ button on any poster. Downloads keep playing when you go offline.</p>
                </div>
              )}
              {downloads.map(({ id, item, download }) => {
                const pct = Math.round(download.pct);
                return (
                  <article key={id} className="dl" data-state={download.state}>
                    <div className="dl__thumb">
                      <img src={item.src} alt="" />
                      <span className="dl__pct">{download.state === 'ready' ? '✓' : `${pct}%`}</span>
                    </div>
                    <div className="dl__body">
                      <strong>{item.title}</strong>
                      <em>
                        {download.quality} · {(SIZE[download.quality] || 950)} MB ·{' '}
                        {download.state === 'ready' ? 'available offline' : download.state === 'paused' ? 'paused' : 'downloading'}
                      </em>
                      <div className="dl__bar">
                        <i style={{ width: `${pct}%` }} data-ready={download.state === 'ready' || undefined} />
                      </div>
                      <div className="dl__actions">
                        {download.state === 'ready' && (
                          <button type="button" className="btn btn-red btn-sm" onClick={() => { onClose(); onPlay(item); }}>
                            Play offline
                          </button>
                        )}
                        {download.state === 'downloading' && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => library.pauseDownload(id)}
                          >
                            Pause
                          </button>
                        )}
                        {download.state === 'paused' && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => library.resumeDownload(id)}
                          >
                            Resume
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            library.removeDownload(id);
                            notify?.(`Deleted ${item.title} from this device`);
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
              {downloads.length > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm act__clear"
                  onClick={() => {
                    library.clearDownloads();
                    notify?.('All downloads removed');
                  }}
                >
                  Remove all downloads
                </button>
              )}
            </>
          )}

          {tab === 'activity' && (
            <>
              {activity.items.length === 0 && (
                <div className="act__empty">
                  <strong>You're all caught up.</strong>
                  <p>Plan changes, downloads and new releases land here.</p>
                </div>
              )}
              <ul className="feed">
                {activity.items.map(entry => (
                  <li key={entry.id} className="feed__item" data-unread={!entry.read || undefined}>
                    <span className="feed__icon" aria-hidden="true">{entry.icon}</span>
                    <div className="feed__text">
                      <strong>{entry.title}</strong>
                      {entry.body && <p>{entry.body}</p>}
                      <em>{ago(entry.at)}</em>
                    </div>
                    {!entry.read && <span className="feed__dot" aria-label="unread" />}
                  </li>
                ))}
              </ul>
              {activity.items.length > 0 && (
                <button type="button" className="btn btn-ghost btn-sm act__clear" onClick={() => activity.clear()}>
                  Clear activity
                </button>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
