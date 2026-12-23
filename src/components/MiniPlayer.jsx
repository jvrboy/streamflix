import React, { useEffect, useRef, useState } from 'react';
import { useLibrary } from '../context/LibraryContext';
import { resolveStreamUrl } from '../lib/api';
import './MiniPlayer.css';

const fmt = (seconds) => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};

export default function MiniPlayer({ item, onExpand, onClose }) {
  const videoRef = useRef(null);
  const { progress, reportProgress } = useLibrary();
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const lastSave = useRef(0);
  // watch position reporting — same rules as the full player
  const latest = useRef(null);
  const reportRef = useRef(reportProgress);
  reportRef.current = reportProgress;
  useEffect(() => () => {
    const last = latest.current;
    if (last && last.id && last.ratio > 0.01 && last.ratio < 0.99) {
      reportRef.current(last.id, last.ratio, last.seconds, last.duration, { force: true });
    }
  }, []);

  // the mini player streams the same presigned R2 source as the full player
  const [sourceUrl, setSourceUrl] = useState(null);
  const [sourceError, setSourceError] = useState(null);
  useEffect(() => {
    let alive = true;
    setSourceUrl(null);
    setSourceError(null);
    if (!item?.videoKey) return undefined;
    resolveStreamUrl(item.videoKey)
      .then((url) => { if (alive) setSourceUrl(url); })
      .catch((err) => { if (alive) setSourceError(err); });
    return () => { alive = false; };
  }, [item?.videoKey]);

  useEffect(() => {
    const v = videoRef.current;
    if (v) v.play().catch(() => setPlaying(false));
  }, [item?.id, sourceUrl]);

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
        {sourceUrl ? (
          <video
            ref={videoRef}
            src={sourceUrl}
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
                const ratio = v.currentTime / v.duration;
                latest.current = { id: item.id, ratio, seconds: v.currentTime, duration: v.duration };
                reportProgress(item.id, ratio, v.currentTime, v.duration);
              }
            }}
          />
        ) : (
          <div className="mini__loading" role="status">{sourceError ? 'Playback unavailable' : 'Preparing stream…'}</div>
        )}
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
