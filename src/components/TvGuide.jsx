import React, { useEffect, useMemo, useState } from 'react';
import { useEpg, clock } from '../lib/epg';
import Icon from './Icon';
import './TvGuide.css';

/**
 * Six-channel EPG from the real schedule (/api/v1/epg → sf_schedule rows).
 * The grid is the same shape it always was; the data now comes from the
 * backend, with honest loading and error states.
 */
export default function TvGuide({ onOpen, onPlay }) {
  const [now, setNow] = useState(() => new Date());
  const { guide, loading, error, reload } = useEpg();

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const channels = useMemo(() => guide?.channels || [], [guide]);
  const stamp = now.getTime();

  if (loading) {
    return (
      <section className="epg" aria-label="TV guide">
        <header className="epg__head">
          <div>
            <h3>TV guide</h3>
            <p>Loading the live schedule…</p>
          </div>
          <span className="epg__now">● {clock(stamp)}</span>
        </header>
        <div className="epg__placeholder" role="status">
          <i /><i /><i /><i /><i /><i />
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="epg" aria-label="TV guide">
        <header className="epg__head">
          <div>
            <h3>TV guide</h3>
            <p>The schedule could not be loaded.</p>
          </div>
          <span className="epg__now">● {clock(stamp)}</span>
        </header>
        <div className="epg__placeholder epg__placeholder--error" role="alert">
          <span>{error.message || 'The schedule service is unreachable.'}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={reload}>Retry</button>
        </div>
      </section>
    );
  }

  return (
    <section className="epg" aria-label="TV guide">
      <header className="epg__head">
        <div>
          <h3>TV guide</h3>
          <p>Six channels, back to back — tap a programme for details.</p>
        </div>
        <span className="epg__now">● On air now · {clock(stamp)}</span>
      </header>

      <ul className="epg__channels">
        {channels.map(channel => {
          const current = channel.slots.find(slot => slot.start <= stamp && slot.end > stamp) || channel.slots[0];
          const progress = current
            ? Math.min(100, Math.max(0, ((stamp - current.start) / (current.end - current.start)) * 100))
            : 0;
          return (
            <li key={channel.id} className="epg__row">
              <button
                type="button"
                className="epg__channel"
                onClick={() => onOpen?.(current?.item)}
                style={{ '--ch': channel.color }}
                title={`${channel.name} — ${channel.tagline}`}
              >
                <span className="epg__glyph" aria-hidden="true"><Icon name="tv" size={14} /></span>
                <span className="epg__names">
                  <strong>{channel.name}</strong>
                  <em>{channel.tagline}</em>
                </span>
              </button>

              <div className="epg__slots">
                {channel.slots
                  .filter(slot => slot.end > stamp)
                  .slice(0, 4)
                  .map(slot => {
                    const live = slot.start <= stamp && slot.end > stamp;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        className="epg__slot"
                        data-live={live || undefined}
                        style={{ flexGrow: slot.minutes }}
                        onClick={() => onOpen?.(slot.item)}
                      >
                        <span className="epg__slot-time">
                          {clock(slot.start)}
                          {live && <i aria-hidden="true">●</i>}
                        </span>
                        <span className="epg__slot-title">{slot.item.title}</span>
                        <span className="epg__slot-meta">{slot.item.genre} · {slot.minutes}m</span>
                        {live && (
                          <span className="epg__bar" aria-hidden="true">
                            <i style={{ width: `${progress}%` }} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                <button
                  type="button"
                  className="epg__play"
                  onClick={() => onPlay?.(current?.item)}
                  aria-label={`Watch ${channel.name} now`}
                >
                  ▶
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      <footer className="epg__foot">
        <span>Times are local · schedule regenerates daily</span>
        <span>{channels.length} channels · {channels.reduce((sum, ch) => sum + ch.slots.length, 0)} slots</span>
      </footer>
    </section>
  );
}
