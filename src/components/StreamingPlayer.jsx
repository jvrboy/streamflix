import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSubscription } from '../context/SubscriptionContext';
import { useSettings } from '../context/SettingsContext';
import { useLibrary } from '../context/LibraryContext';
import { AD_VIDEO } from '../data/catalog';

const CAPTIONS = [
  'The city never really sleeps — it just changes frequency.',
  '[ low hum of the reactor ]',
  'You were never supposed to find this place.',
  'Every signal leaves a shadow. Follow it.',
  '[ distant sirens ]',
  'We only get one clean shot at this.',
];

const fmt = (seconds) => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
};

const RANK = { '720p': 1, '1080p': 2, '4K': 3 };

export default function StreamingPlayer({ itemId, title, streamUrl, poster, onClose, onMinimize, onUpgrade, onNext }) {
  const { showAds, tier, maxQuality } = useSubscription();
  const { speed, subtitles, subtitleSize, quality, skipIntro, autoplay, sleepTimer, audioLang, audioDescription, lite } = useSettings();
  const { progress, setProgress, downloads } = useLibrary();
  const download = itemId ? downloads[itemId] : null;

  const videoRef = useRef(null);
  const [playingAd, setPlayingAd] = useState(showAds);
  const [skipIn, setSkipIn] = useState(5);
  const [midRollDone, setMidRollDone] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [cue, setCue] = useState(0);
  const [resumed, setResumed] = useState(false);
  const [ended, setEnded] = useState(false);
  const [sleepHit, setSleepHit] = useState(false);
  const watched = useRef(0);

  const savedRatio = itemId ? progress[itemId] || 0 : 0;
  const activeSource = playingAd ? AD_VIDEO : streamUrl;

  // quality actually available: settings cap ∩ plan cap
  const effectiveQuality = useMemo(() => {
    const planCap = maxQuality;
    const wanted = quality === 'auto' ? planCap : quality;
    return RANK[wanted] > RANK[planCap] ? planCap : wanted;
  }, [quality, maxQuality]);

  useEffect(() => {
    setPlayingAd(showAds);
    setSkipIn(5);
    setMidRollDone(false);
    setEnded(false);
    setResumed(false);
    setTime(0);
  }, [streamUrl, showAds]);

  // ad skip countdown
  useEffect(() => {
    if (!playingAd) return undefined;
    const timer = setInterval(() => setSkipIn(s => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [playingAd]);

  useEffect(() => {
    const v = videoRef.current;
    if (v) v.play().catch(() => {});
  }, [activeSource]);

  // playback speed from settings
  useEffect(() => {
    const v = videoRef.current;
    if (v) v.playbackRate = speed;
  }, [speed, activeSource]);

  // subtitles: rotate demo cues while the main title is playing
  useEffect(() => {
    if (!subtitles || playingAd || !playing) return undefined;
    const timer = setInterval(() => setCue(c => (c + 1) % CAPTIONS.length), 4200);
    return () => clearInterval(timer);
  }, [subtitles, playingAd, playing]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  }, []);

  const seekBy = useCallback((delta) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min((v.duration || 0) - 0.4, v.currentTime + delta));
  }, []);

  const togglePip = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch (error) {
      /* not supported */
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else v.requestFullscreen?.().catch(() => {});
  }, []);

  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    setDuration(v.duration || 0);
    if (!playingAd && !resumed && savedRatio > 0.02 && savedRatio < 0.95) {
      v.currentTime = savedRatio * v.duration;
      setResumed(true);
    } else if (!playingAd && skipIntro && !resumed) {
      v.currentTime = Math.min(12, (v.duration || 20) * 0.04);
      setResumed(true);
    }
  };

  const lastSaved = useRef(0);
  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    setTime(v.currentTime);
    if (!v.paused) watched.current += 0.25;
    if (sleepTimer > 0 && !sleepHit && watched.current >= sleepTimer * 60) {
      v.pause();
      setSleepHit(true);
    }
    if (playingAd || !itemId || !v.duration) return;
    const now = Date.now();
    if (now - lastSaved.current > 2000) {
      lastSaved.current = now;
      setProgress(itemId, v.currentTime / v.duration);
    }
    // mid-roll for the free tier, once, at the halfway point
    if (showAds && !midRollDone && v.duration > 30 && v.currentTime / v.duration > 0.5) {
      setMidRollDone(true);
      setSkipIn(5);
      setPlayingAd(true);
    }
  };

  const handleEnded = () => {
    if (playingAd) {
      setPlayingAd(false);
      return;
    }
    if (itemId) setProgress(itemId, 1);
    setEnded(true);
    if (autoplay && onNext) {
      const timer = setTimeout(() => onNext(), 1200);
      return () => clearTimeout(timer);
    }
  };

  // keyboard shortcuts while the player is open
  useEffect(() => {
    const onKey = (event) => {
      const el = event.target;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA')) return;
      switch (event.key) {
        case ' ':
          event.preventDefault();
          togglePlay();
          break;
        case 'ArrowLeft':
          event.preventDefault();
          seekBy(-10);
          break;
        case 'ArrowRight':
          event.preventDefault();
          seekBy(10);
          break;
        case 'f':
        case 'F':
          toggleFullscreen();
          break;
        case 'm':
        case 'M': {
          const v = videoRef.current;
          if (v) v.muted = !v.muted;
          break;
        }
        case 'p':
        case 'P':
          togglePip();
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, seekBy, toggleFullscreen, togglePip]);

  const scrub = (event) => {
    const v = videoRef.current;
    if (!v) return;
    const ratio = Number(event.target.value) / 1000;
    v.currentTime = ratio * (v.duration || 0);
  };

  const pct = duration ? (time / duration) * 100 : 0;

  return (
    <div className="player-wrap">
      <div className="player-head">
        <div>
          <strong>{title}</strong>
          <span className="player-meta">
            {tier.toUpperCase()} · {effectiveQuality}
            {showAds ? ' · Ads on' : ' · Ad-free'}
            {speed !== 1 ? ` · ${speed}×` : ''}
            {audioLang !== 'en' ? ` · ${audioLang.toUpperCase()} dub` : ''}
            {download?.state === 'ready' ? ' · Offline copy' : ''}
            {resumed && savedRatio > 0.02 ? ' · resumed' : ''}
          </span>
        </div>
        <div className="player-head__actions">
          {onMinimize && (
            <button className="btn btn-ghost" onClick={onMinimize} title="Keep playing in the mini player">
              ▁ Minimize
            </button>
          )}
          <button className="btn btn-ghost" onClick={onClose}>✕ Close</button>
        </div>
      </div>

      <div className={`player-box ${subtitles && !playingAd ? `cc-${subtitleSize}` : ''}`}>
        <video
          ref={videoRef}
          key={activeSource}
          src={activeSource}
          poster={poster}
          autoPlay
          playsInline
          className="player-video"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onLoadedMetadata={handleLoadedMetadata}
          onTimeUpdate={handleTimeUpdate}
          onEnded={handleEnded}
          onClick={togglePlay}
        />

        {subtitles && !playingAd && playing && (
          <div className="cc" aria-live="polite">
            <span>{CAPTIONS[cue]}</span>
          </div>
        )}

        {resumed && savedRatio > 0.02 && time < savedRatio * duration - 1 && (
          <div className="resume-chip">Resumed at {Math.round(savedRatio * 100)}%</div>
        )}

        {playingAd && (
          <div className="ad-overlay">
            <span className="ad-badge">
              AD · Free Tier · {midRollDone ? 'Mid-roll' : 'Pre-roll'}
            </span>
            <div className="ad-actions">
              <button className="btn btn-red" onClick={onUpgrade}>Go Ad-Free →</button>
              <button
                className="btn btn-ghost"
                disabled={skipIn > 0}
                onClick={() => setPlayingAd(false)}
              >
                {skipIn > 0 ? `Skip in ${skipIn}s` : 'Skip Ad ▶'}
              </button>
            </div>
            <p className="ad-note">Free plan shows ads before &amp; during playback. Upgrade to remove ads and unlock 4K.</p>
          </div>
        )}

        {sleepHit && (
          <div className="player-end">
            <strong>Sleep timer</strong>
            <span>{sleepTimer} minutes played — playback paused.</span>
            <button
              className="btn btn-red btn-sm"
              onClick={() => {
                watched.current = 0;
                setSleepHit(false);
                videoRef.current?.play().catch(() => {});
              }}
            >
              Keep watching
            </button>
          </div>
        )}

        {ended && (
          <div className="player-end">
            <strong>Finished.</strong>
            <span>{autoplay && onNext ? 'Up next in a moment…' : 'Pick something else from Browse.'}</span>
            {onNext && <button className="btn btn-red btn-sm" onClick={onNext}>Play next ▶</button>}
          </div>
        )}
      </div>

      <div className="pp-bar">
        <button type="button" className="pp-btn" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? '❚❚' : '▶'}
        </button>
        <span className="pp-time">{fmt(time)}<i>/</i>{fmt(duration)}</span>
        <input
          className="pp-seek"
          type="range"
          min="0"
          max="1000"
          value={Math.round(pct * 10)}
          onChange={scrub}
          aria-label="Seek"
          style={{ '--seek': `${pct}%` }}
        />
        <div className="pp-chips">
          <span className="pp-chip" title="Quality cap from settings ∩ plan">{effectiveQuality}</span>
          <span className="pp-chip">{speed}×</span>
          <span className="pp-chip" title="Audio track">
            {audioLang.toUpperCase()}{audioDescription ? ' · AD' : ''}
          </span>
          {download?.state === 'ready' && <span className="pp-chip" title="Downloaded">⤓ offline</span>}
          {sleepTimer > 0 && <span className="pp-chip" title="Sleep timer">⏾ {sleepTimer}m</span>}
          <button type="button" className="pp-chip pp-chip--btn" onClick={togglePip}>PiP</button>
          <button type="button" className="pp-chip pp-chip--btn" onClick={toggleFullscreen}>⛶</button>
        </div>
      </div>

      <div className="player-foot">
        <span>Space play/pause · ←/→ seek · F fullscreen · M mute · P picture-in-picture</span>
        {showAds && <button className="link" onClick={onUpgrade}>Upgrade to Premium</button>}
      </div>
    </div>
  );
}
