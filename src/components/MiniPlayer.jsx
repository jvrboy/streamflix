import React, { useEffect, useRef, useState } from 'react';
import { useLibrary } from '../context/LibraryContext';
import './MiniPlayer.css';

const fmt = (seconds) => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};

export default function MiniPlayer({ item, onExpand, onClose }) {
  const videoRef = useRef(null);
  const { progress, setProgress } = useLibrary();
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const lastSave = useRef(0);

  useEffect(() => {
    const v = videoRef.current;
    if (v) v.play().catch(() => setPlaying(false));
  }, [item?.id]);

  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };

  if (!item) return null;
  const pct = duration ? (time / duration) * 100 : (progress[item.id] || 0) * 100;

  return (
    <div className="mini" role="region" aria-label={`Mini player: ${item.title}`}>
      <div className="mini__video" onClick={onExpand}>
        <video
          ref={videoRef}
          src={item.streamUrl}
          poster={item.src}
          muted={false}
          playsInline
          loop
          autoPlay
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onLoadedMetadata={(event) => {
            const v = event.currentTarget;
            setDuration(v.duration || 0);
            const saved = progress[item.id] || 0;
            if (saved > 0.02 && saved < 0.95 && v.duration) v.currentTime = saved * v.duration;
          }}
          onTimeUpdate={(event) => {
            const v = event.currentTarget;
            setTime(v.currentTime);
            const now = Date.now();
            if (now - lastSave.current > 2500 && v.duration) {
              lastSave.current = now;
              setProgress(item.id, v.currentTime / v.duration);
            }
          }}
        />
        <span className="mini__expand" aria-hidden="true">⤢</span>
      </div>

      <div className="mini__body">
        <strong title={item.title}>{item.title}</strong>
        <em>{fmt(time)} / {fmt(duration)}</em>
        <div className="mini__bar">
          <i style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="mini__actions">
        <button type="button" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <button type="button" onClick={onExpand} aria-label="Open full player">⤢</button>
        <button type="button" onClick={onClose} aria-label="Close mini player">✕</button>
      </div>
    </div>
  );
}
