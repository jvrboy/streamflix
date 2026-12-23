import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSettings } from '../context/SettingsContext';
import { useLibrary } from '../context/LibraryContext';
import { useParty } from '../context/PartyContext';
import { resolveStreamUrl, clearStreamCache } from '../lib/api';
import Icon from './Icon';
import './StreamingPlayer.css';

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

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const CHAPTERS = [0, 0.32, 0.66, 1];

const PARTY_REACTIONS = ['❤️', '😂', '🔥', '👏', '😱'];

const SHORTCUTS = [
  ['Space / K', 'Play · pause'],
  ['← / →', 'Seek by the skip interval'],
  ['↑ / ↓', 'Volume up · down'],
  ['M', 'Mute'],
  ['F', 'Fullscreen'],
  ['C', 'Captions on · off'],
  ['P', 'Picture-in-picture'],
  ['[ / ]', 'Playback speed'],
  ['?', 'This panel'],
  ['Esc', 'Exit fullscreen · close panel'],
];

export default function StreamingPlayer({ itemId, title, videoKey, poster, onClose, onMinimize, onNext, trailer = false, onTrailerEnd }) {
  const showAds = !trailer; // StreamFlix is free with ads; a trailer never carries one
  const settings = useSettings();
  const { speed, subtitles, subtitleSize, quality, skipIntro, autoplay, sleepTimer, audioLang, audioDescription } = settings;
  const { skipSeconds, hideDelay, startFullscreen, volume, muted } = settings;
  const { progress, reportProgress, downloads, ratings, rate } = useLibrary();
  const party = useParty();
  const download = itemId ? downloads[itemId] : null;

  const stageRef = useRef(null);
  const wrapRef = useRef(null);
  const videoRef = useRef(null);
  const seekRef = useRef(null);

  const [playingAd, setPlayingAd] = useState(showAds);
  const [skipIn, setSkipIn] = useState(5);
  const [midRollDone, setMidRollDone] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [cue, setCue] = useState(0);
  const [resumed, setResumed] = useState(false);
  const [ended, setEnded] = useState(false);
  const [sleepHit, setSleepHit] = useState(false);
  const [idle, setIdle] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [pseudoFs, setPseudoFs] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState(false);
  const [dragging, setDragging] = useState(null);
  const [hover, setHover] = useState(null);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [showKeys, setShowKeys] = useState(false);
  const [partyMenu, setPartyMenu] = useState(false);
  const [toast, setToast] = useState('');
  const [nextIn, setNextIn] = useState(0);
  const watched = useRef(0);
  const idleTimer = useRef(0);
  const toastTimer = useRef(0);
  const lastTap = useRef(0);
  const gesture = useRef(null);
  const [hud, setHud] = useState(null);

  const savedRatio = itemId ? progress[itemId] || 0 : 0;

  // resume prompt: when there is a saved position, ask before jumping into it
  const [resumePrompt, setResumePrompt] = useState(null); // { ratio }
  const [resumedFrom, setResumedFrom] = useState(0); // ratio actually resumed from (drives the chip)
  const resumeTimer = useRef(0);

  const applyResume = (ratio) => {
    const v = videoRef.current;
    if (v && Number.isFinite(v.duration) && ratio > 0) {
      v.currentTime = Math.min(v.duration - 0.2, ratio * v.duration);
      v.play().catch(() => {});
    }
  };

  const openResumePrompt = (ratio) => {
    setResumePrompt({ ratio });
    window.clearTimeout(resumeTimer.current);
    // auto-resume after 7s so the flow never blocks a viewer who walked away
    resumeTimer.current = window.setTimeout(() => {
      setResumePrompt((prompt) => {
        if (prompt) {
          applyResume(prompt.ratio);
          setResumedFrom(prompt.ratio);
        }
        return null;
      });
    }, 7000);
  };

  const resolveResume = (resume) => {
    window.clearTimeout(resumeTimer.current);
    const prompt = resumePrompt;
    setResumePrompt(null);
    if (resume && prompt) {
      applyResume(prompt.ratio);
      setResumedFrom(prompt.ratio);
    } else {
      videoRef.current?.play().catch(() => {});
    }
  };

  useEffect(() => () => window.clearTimeout(resumeTimer.current), []);

  // The real stream lives in R2 behind presigned URLs — ask the backend for a
  // fresh link before play (memoised briefly by the api module).
  const activeKey = playingAd ? 'ad' : videoKey;
  const [sourceUrl, setSourceUrl] = useState(null);
  const [sourceError, setSourceError] = useState(null);
  const [sourceAttempt, setSourceAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setSourceUrl(null);
    setSourceError(null);
    resolveStreamUrl(activeKey)
      .then((url) => {
        if (alive) setSourceUrl(url);
      })
      .catch((err) => {
        if (alive) setSourceError(err);
      });
    return () => {
      alive = false;
    };
  }, [activeKey, sourceAttempt]);

  const activeSource = sourceUrl || '';

  const retrySource = () => {
    clearStreamCache(activeKey);
    setSourceAttempt((n) => n + 1);
  };

  const effectiveQuality = useMemo(() => (quality === 'auto' ? 'Auto' : quality), [quality]);

  const flash = useCallback((message) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 900);
  }, []);

  // ── watch party sync ─────────────────────────────────────────────
  const remoteApplying = useRef(false);
  const broadcast = useCallback((state) => {
    if (!party.inParty || !settings.partySync || remoteApplying.current) return;
    party.broadcastPlayback({ ...state, itemId });
  }, [party, settings.partySync, itemId]);

  useEffect(() => {
    if (!party.inParty) return undefined;
    return party.onPlayback((state) => {
      if (!settings.partySync || !state || state.itemId !== itemId) return;
      const v = videoRef.current;
      if (!v) return;
      remoteApplying.current = true;
      if (typeof state.time === 'number' && Math.abs((v.currentTime || 0) - state.time) > 1.2) {
        v.currentTime = Math.max(0, Math.min((v.duration || 0) - 0.2, state.time));
      }
      if (state.playing && v.paused) v.play().catch(() => {});
      if (!state.playing && !v.paused) v.pause();
      flash('Synced with the party');
      window.setTimeout(() => { remoteApplying.current = false; }, 600);
    });
  }, [party, settings.partySync, itemId, flash]);

  useEffect(() => {
    setPlayingAd(showAds);
    setSkipIn(5);
    setMidRollDone(false);
    setEnded(false);
    setResumed(false);
    setResumedFrom(0);
    setError(false);
    setNextIn(0);
    setTime(0);
    setResumePrompt(null);
    window.clearTimeout(resumeTimer.current);
  }, [videoKey, showAds]);

  // ── ad skip countdown ────────────────────────────────────────────
  useEffect(() => {
    if (!playingAd) return undefined;
    const timer = setInterval(() => setSkipIn(value => (value > 0 ? value - 1 : 0)), 1000);
    return () => clearInterval(timer);
  }, [playingAd]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    // hold the start while the resume prompt is deciding where to begin
    if (resumePrompt) v.pause();
    else v.play().catch(() => {});
  }, [activeSource, resumePrompt]);

  useEffect(() => {
    const v = videoRef.current;
    if (v) v.playbackRate = speed;
  }, [speed, activeSource]);

  // ── volume / mute persistence ────────────────────────────────────
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = volume;
    v.muted = muted;
  }, [volume, muted, activeSource]);

  // ── captions rotation ────────────────────────────────────────────
  useEffect(() => {
    if (!subtitles || playingAd || !playing) return undefined;
    const timer = setInterval(() => setCue(index => (index + 1) % CAPTIONS.length), 4200);
    return () => clearInterval(timer);
  }, [subtitles, playingAd, playing]);

  // ── fullscreen tracking ──────────────────────────────────────────
  useEffect(() => {
    const onFsChange = () => setFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen?.().catch(() => {});
      return;
    }
    try {
      await stage.requestFullscreen?.();
    } catch (err) {
      setPseudoFs(current => !current); // iOS Safari fallback
    }
  }, []);

  // start in fullscreen if the setting says so
  useEffect(() => {
    if (!startFullscreen) return;
    const timer = setTimeout(() => { toggleFullscreen(); }, 450);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── auto-hide controls ───────────────────────────────────────────
  const bumpControls = useCallback(() => {
    setIdle(false);
    clearTimeout(idleTimer.current);
    const delay = Number(hideDelay) > 0 ? Number(hideDelay) * 1000 : 0;
    if (!delay) return;
    idleTimer.current = setTimeout(() => {
      const v = videoRef.current;
      if (v && !v.paused) setIdle(true);
    }, delay);
  }, [hideDelay]);

  useEffect(() => {
    bumpControls();
    return () => clearTimeout(idleTimer.current);
  }, [bumpControls, playing, playingAd, showKeys, speedOpen]);

  // ── transport ────────────────────────────────────────────────────
  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  }, []);

  const seekTo = useCallback((seconds) => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration)) return;
    v.currentTime = Math.max(0, Math.min(v.duration - 0.2, seconds));
  }, []);

  const seekBy = useCallback((delta) => {
    const v = videoRef.current;
    if (!v) return;
    seekTo((v.currentTime || 0) + delta);
    flash(`${delta > 0 ? '+' : ''}${delta}s`);
  }, [flash, seekTo]);

  const setVolume = useCallback((value) => {
    const next = Math.max(0, Math.min(1, value));
    settings.set('volume', Number(next.toFixed(2)));
    if (next > 0 && muted) settings.set('muted', false);
    flash(`Volume ${Math.round(next * 100)}%`);
  }, [flash, muted, settings]);

  /* ── touch gestures (phones) ────────────────────────────────────
       double-tap left / right : ±10s
       horizontal drag         : scrub, with a live time bubble
       vertical drag           : volume on the right half
     The transport bar, ad card, menus and the end screen opt out. */
  const GESTURE_OPTOUT = '.pl-ctrls, .ad-overlay, .pl-bigplay, .pl-keys, .pl-menu, .pl-error, .pl-end, .pl-spinner';

  const showHud = useCallback((payload) => {
    setHud(payload);
    window.clearTimeout(showHud.timer);
    showHud.timer = window.setTimeout(() => setHud(null), 900);
  }, []);

  const onStagePointerDown = useCallback((event) => {
    if (event.button > 0) return;
    if (event.target.closest?.(GESTURE_OPTOUT)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    gesture.current = {
      id: event.pointerId,
      x0: event.clientX,
      y0: event.clientY,
      at: Date.now(),
      rect,
      mode: null,
      look: null,
      volume0: muted ? 0 : volume,
      time0: videoRef.current?.currentTime || 0,
      duration: videoRef.current?.duration || 0,
    };
    bumpControls();
  }, [bumpControls, muted, volume]);

  const onStagePointerMove = useCallback((event) => {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    const dx = event.clientX - g.x0;
    const dy = event.clientY - g.y0;
    if (!g.mode) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return;
      const rightSide = g.x0 - g.rect.left > g.rect.width * 0.55;
      g.mode = Math.abs(dx) > Math.abs(dy) ? 'seek' : rightSide ? 'volume' : 'none';
      if (g.mode !== 'none') event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    if (g.mode === 'seek') {
      const span = g.duration || 120;
      const target = Math.max(0, Math.min(span - 0.2, g.time0 + (dx / g.rect.width) * span));
      g.look = target;
      showHud({ kind: 'seek', value: target, delta: target - g.time0 });
    }
    if (g.mode === 'volume') {
      const next = Math.max(0, Math.min(1, g.volume0 - dy / (g.rect.height * 0.7)));
      g.look = next;
      showHud({ kind: 'volume', value: next });
    }
  }, [showHud]);

  const onStagePointerUp = useCallback((event) => {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    gesture.current = null;
    const quick = Date.now() - g.at < 280;
    const still = Math.abs(event.clientX - g.x0) < 12 && Math.abs(event.clientY - g.y0) < 12;

    if (g.mode === 'seek' && Number.isFinite(g.look)) {
      seekTo(g.look);
      flash(`${fmt(g.look)} / ${fmt(g.duration)}`);
      return;
    }
    if (g.mode === 'volume' && Number.isFinite(g.look)) {
      setVolume(g.look);
      return;
    }
    if (g.mode || !quick || !still) return;

    // double tap: skip forward on the right half, back on the left
    const now = Date.now();
    const rightSide = event.clientX - g.rect.left > g.rect.width * 0.5;
    if (now - lastTap.current < 320) {
      lastTap.current = 0;
      // the HUD is the feedback here — skip the toast so they don't stack
      const video = videoRef.current;
      const delta = rightSide ? skipSeconds : -skipSeconds;
      if (video) seekTo((video.currentTime || 0) + delta);
      showHud({ kind: 'skip', value: delta });
      return;
    }
    lastTap.current = now;
  }, [flash, seekBy, seekTo, setVolume, showHud, skipSeconds]);

  const toggleMute = useCallback(() => {
    settings.set('muted', !muted);
    flash(!muted ? 'Muted' : 'Unmuted');
  }, [flash, muted, settings]);

  const togglePip = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch (err) {
      /* not supported */
    }
  }, []);

  const cycleSpeed = useCallback((direction) => {
    const index = SPEEDS.indexOf(speed);
    const next = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, (index < 0 ? 2 : index) + direction))];
    settings.set('speed', next);
    flash(`${next}× speed`);
  }, [flash, settings, speed]);

  const toggleCaptions = useCallback(() => {
    settings.set('subtitles', !subtitles);
    flash(!subtitles ? 'Captions on' : 'Captions off');
  }, [flash, settings, subtitles]);

  const retry = () => {
    const v = videoRef.current;
    setError(false);
    if (!v) return;
    v.load();
    v.play().catch(() => {});
  };

  const replay = () => {
    setEnded(false);
    setNextIn(0);
    seekTo(0);
    videoRef.current?.play().catch(() => {});
  };

  // ── media events ─────────────────────────────────────────────────
  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    setDuration(v.duration || 0);
    if (!playingAd && !resumed) {
      if (savedRatio > 0.02 && savedRatio < 0.95) {
        // a saved position exists — ask (auto-resumes after a few seconds)
        openResumePrompt(savedRatio);
        setResumed(true);
      } else if (skipIntro) {
        v.currentTime = Math.min(12, (v.duration || 20) * 0.04);
        setResumed(true);
      }
    }
  };

  const lastSaved = useRef(0);
  const latestPosition = useRef(null);
  const reportProgressRef = useRef(reportProgress);
  reportProgressRef.current = reportProgress;
  // leaving the player (close, minimise, navigate) flushes the position once
  useEffect(() => () => {
    const last = latestPosition.current;
    if (last && last.id && last.ratio > 0.01 && last.ratio < 0.99) {
      reportProgressRef.current(last.id, last.ratio, last.seconds, last.duration, { force: true });
    }
  }, []);
  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    setTime(v.currentTime);
    if (v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1));
    if (!v.paused) watched.current += 0.25;
    if (sleepTimer > 0 && !sleepHit && watched.current >= sleepTimer * 60) {
      v.pause();
      setSleepHit(true);
    }
    if (playingAd || !itemId || !v.duration) return;
    const now = Date.now();
    if (now - lastSaved.current > 2000) {
      lastSaved.current = now;
      // local progress always; the account history is throttled inside
      reportProgress(itemId, v.currentTime / v.duration, v.currentTime, v.duration);
      latestPosition.current = { id: itemId, ratio: v.currentTime / v.duration, seconds: v.currentTime, duration: v.duration };
    }
    if (showAds && !midRollDone && v.duration > 30 && v.currentTime / v.duration > 0.5) {
      setMidRollDone(true);
      setSkipIn(5);
      setPlayingAd(true);
    }
  };

  const handleEnded = () => {
    if (playingAd) {
      setPlayingAd(false);
      return undefined;
    }
    // a trailer hands control straight back to the title page
    if (trailer) {
      setEnded(true);
      onTrailerEnd?.();
      return undefined;
    }
    if (itemId) reportProgress(itemId, 1, time || duration, duration, { force: true });
    setEnded(true);
    if (autoplay && onNext) {
      setNextIn(6);
      return undefined;
    }
    return undefined;
  };

  // up-next countdown
  useEffect(() => {
    if (!nextIn) return undefined;
    const timer = setInterval(() => {
      setNextIn(current => {
        if (current <= 1) {
          clearInterval(timer);
          onNext?.();
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [nextIn, onNext]);

  // ── keyboard ─────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (event) => {
      const el = event.target;
      if (el && ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) return;
      const key = event.key;
      if (key === ' ' || key === 'k' || key === 'K') {
        event.preventDefault();
        togglePlay();
      } else if (key === 'ArrowLeft') {
        event.preventDefault();
        seekBy(-skipSeconds);
      } else if (key === 'ArrowRight') {
        event.preventDefault();
        seekBy(skipSeconds);
      } else if (key === 'ArrowUp') {
        event.preventDefault();
        setVolume(volume + 0.1);
      } else if (key === 'ArrowDown') {
        event.preventDefault();
        setVolume(volume - 0.1);
      } else if (key === 'm' || key === 'M') {
        toggleMute();
      } else if (key === 'f' || key === 'F') {
        toggleFullscreen();
      } else if (key === 'c' || key === 'C') {
        toggleCaptions();
      } else if (key === 'p' || key === 'P') {
        togglePip();
      } else if (key === '[') {
        cycleSpeed(-1);
      } else if (key === ']') {
        cycleSpeed(1);
      } else if (key === '?' || (key === '/' && event.shiftKey)) {
        event.preventDefault();
        setShowKeys(current => !current);
      } else if (key === 'Escape') {
        if (showKeys) setShowKeys(false);
        else if (pseudoFs) setPseudoFs(false);
      }
      bumpControls();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [bumpControls, cycleSpeed, pseudoFs, seekBy, setVolume, showKeys, skipSeconds, toggleCaptions, toggleFullscreen, togglePip, toggleMute, togglePlay, volume]);

  // ── scrubber ─────────────────────────────────────────────────────
  const shownTime = dragging !== null ? (dragging / 1000) * duration : time;
  const pct = duration ? (shownTime / duration) * 100 : 0;
  const bufferedPct = duration ? Math.min(100, (buffered / duration) * 100) : 0;

  const commitSeek = (value) => {
    const ratio = value / 1000;
    seekTo(ratio * (duration || 0));
    setDragging(null);
  };

  const onSeekHover = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    setHover({ left: ratio * 100, time: ratio * (duration || 0) });
  };

  return (
    <div
      ref={wrapRef}
      className="player-wrap pl"
      data-pseudo={pseudoFs || undefined}
      onPointerMove={bumpControls}
    >
      <div className="player-head">
        <div>
          <strong>{title}{trailer && <span className="pl-trailer-chip">Trailer</span>}</strong>
          <span className="player-meta">
            FREE · {effectiveQuality}{showAds ? ' · Ads on' : ''}
            {speed !== 1 ? ` · ${speed}×` : ''}
            {audioLang !== 'en' ? ` · ${audioLang.toUpperCase()} dub` : ''}
            {download?.state === 'ready' ? ' · Offline copy' : ''}
            {resumed && savedRatio > 0.02 ? ' · resumed' : ''}
          </span>
        </div>
        <div className="player-head__actions">
          {itemId && (
            <div className="pl-rate">
              {['up', 'down'].map(direction => (
                <button
                  key={direction}
                  type="button"
                  className="btn btn-ghost btn-sm"
                  data-on={(progress && undefined) || undefined}
                  data-rated={ratings[itemId] === direction || undefined}
                  aria-label={`${direction === 'up' ? 'Like' : 'Dislike'} ${title}`}
                  onClick={() => {
                    rate(itemId, direction);
                    flash(ratings[itemId] === direction ? 'Rating removed' : direction === 'up' ? 'Liked' : 'Disliked');
                  }}
                >
                  <Icon name={direction === 'up' ? 'thumbsUp' : 'thumbsDown'} size={15} />
                </button>
              ))}
            </div>
          )}
          {onMinimize && (
            <button className="btn btn-ghost" onClick={onMinimize} title="Keep playing in the mini player">
              <Icon name="minimize" size={15} /> <span className="btn-label">Minimize</span>
            </button>
          )}
          <button className="btn btn-ghost btn--close" onClick={onClose}><Icon name="close" size={15} /> <span className="btn-label">Close</span></button>
        </div>
      </div>

      {settings.ambilight && !settings.lite && poster && (
        <div className="pl-ambilight" style={{ backgroundImage: `url(${poster})` }} aria-hidden="true" />
      )}

      <div
        ref={stageRef}
        className={`player-box pl-stage ${subtitles && !playingAd ? `cc-${subtitleSize}` : ''}`}
        data-idle={idle || undefined}
        data-ad={playingAd || undefined}
        data-fs={fullscreen || pseudoFs || undefined}
        onPointerMove={bumpControls}
        onPointerDown={onStagePointerDown}
        onPointerMoveCapture={onStagePointerMove}
        onPointerUp={onStagePointerUp}
        onPointerCancel={() => { gesture.current = null; }}
        onMouseLeave={() => { if (playing) setIdle(true); }}
      >
        {sourceUrl ? (
          <video
            ref={videoRef}
            key={activeSource}
            src={activeSource}
            poster={poster}
            autoPlay
            playsInline
            disableRemotePlayback
            className="player-video pl-video"
            onPlay={() => {
              setPlaying(true);
              setBuffering(false);
              broadcast({ playing: true, time: videoRef.current?.currentTime || 0 });
            }}
            onPause={() => {
              setPlaying(false);
              broadcast({ playing: false, time: videoRef.current?.currentTime || 0 });
              // pausing the main video flushes the watch position immediately
              if (!playingAd && itemId && videoRef.current?.duration) {
                const v = videoRef.current;
                latestPosition.current = { id: itemId, ratio: v.currentTime / v.duration, seconds: v.currentTime, duration: v.duration };
                reportProgress(itemId, v.currentTime / v.duration, v.currentTime, v.duration, { force: true });
              }
            }}
            onSeeked={() => broadcast({ playing: !videoRef.current?.paused, time: videoRef.current?.currentTime || 0 })}
            onWaiting={() => setBuffering(true)}
            onPlaying={() => setBuffering(false)}
            onCanPlay={() => setBuffering(false)}
            onLoadedMetadata={handleLoadedMetadata}
            onTimeUpdate={handleTimeUpdate}
            onProgress={handleTimeUpdate}
            onEnded={handleEnded}
            onError={() => setError(true)}
            onClick={togglePlay}
            onDoubleClick={toggleFullscreen}
            onVolumeChange={(event) => {
              const v = event.currentTarget;
              if (v.muted !== muted) settings.set('muted', v.muted);
            }}
          />
        ) : !sourceError ? (
          <div className="pl-spinner" role="status" aria-label="Preparing the stream">
            <i /><i /><i />
          </div>
        ) : (
          <div className="pl-error" role="alert">
            <strong>Playback unavailable</strong>
            <span>{sourceError.message || 'Could not get a playback link from the server.'}</span>
            <button className="btn btn-red btn-sm" onClick={retrySource}>Retry</button>
          </div>
        )}

        {/* centre tap ripple feedback + play state */}
        {sourceUrl && !playing && !ended && !playingAd && !error && (
          <button type="button" className="pl-bigplay" onClick={togglePlay} aria-label="Play">
            <Icon name="play" size={22} />
          </button>
        )}

        {buffering && !error && (
          <div className="pl-spinner" role="status" aria-label="Buffering">
            <i /><i /><i />
          </div>
        )}

        {error && (
          <div className="pl-error" role="alert">
            <strong>Playback stopped</strong>
            <span>The stream could not be loaded. Check your connection and try again.</span>
            <button className="btn btn-red btn-sm" onClick={retry}>Retry</button>
          </div>
        )}

        {toast && <div className="pl-toast">{toast}</div>}

        {resumePrompt && (
          <div className="pl-resume" role="dialog" aria-label="Resume playback">
            <strong>Resume &ldquo;{title}&rdquo;?</strong>
            <span>
              You left off at {Math.round(resumePrompt.ratio * 100)}%
              {duration ? ` (${fmt(resumePrompt.ratio * duration)} of ${fmt(duration)})` : ''}.
            </span>
            <div className="pl-resume__actions">
              <button type="button" className="btn btn-red btn-sm" onClick={() => resolveResume(true)}>
                Resume
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => resolveResume(false)}>
                Start over
              </button>
            </div>
            <em>Resuming automatically in a moment…</em>
          </div>
        )}

        {hud && (
          <div className="pl-hud" data-kind={hud.kind} role="status" aria-live="polite">
            {hud.kind === 'seek' && (
              <>
                <Icon name="skipForward" size={18} />
                <strong>{fmt(hud.value)}</strong>
                <em>{hud.delta >= 0 ? '+' : ''}{Math.round(hud.delta)}s</em>
              </>
            )}
            {hud.kind === 'volume' && (
              <>
                <Icon name={hud.value === 0 ? 'volumeOff' : 'volume'} size={18} />
                <strong>{Math.round(hud.value * 100)}%</strong>
              </>
            )}
            {hud.kind === 'skip' && (
              <>
                <Icon name={hud.value > 0 ? 'skipForward' : 'skipBack'} size={18} />
                <strong>{Math.abs(hud.value)}s</strong>
              </>
            )}
          </div>
        )}

        {settings.partyReactions && party.reactions.length > 0 && (
          <div className="pl-reactions" aria-live="polite">
            {party.reactions.map(reaction => (
              <span key={reaction.id} data-self={reaction.self || undefined}>{reaction.emoji}</span>
            ))}
          </div>
        )}

        {subtitles && !playingAd && playing && (
          <div className="cc" aria-live="polite">
            <span>{CAPTIONS[cue]}</span>
          </div>
        )}

        {resumedFrom && time < resumedFrom * duration - 1 && (
          <div className="resume-chip">Resumed at {Math.round(resumedFrom * 100)}%</div>
        )}

        {showKeys && (
          <div className="pl-keys" role="dialog" aria-label="Player shortcuts">
            <div className="pl-keys__head">
              <strong>Player shortcuts</strong>
              <button type="button" onClick={() => setShowKeys(false)} aria-label="Close shortcuts">✕</button>
            </div>
            <dl>
              {SHORTCUTS.map(([key, action]) => (
                <div key={key}>
                  <dt><kbd>{key}</kbd></dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {playingAd && (
          <div className="ad-overlay">
            <span className="ad-badge">
              AD · {midRollDone ? 'Mid-roll' : 'Pre-roll'}
            </span>
            <div className="ad-actions">
              <button className="btn btn-ghost" disabled={skipIn > 0} onClick={() => setPlayingAd(false)}>
                {skipIn > 0 ? `Skip in ${skipIn}s` : 'Skip Ad ▶'}
              </button>
            </div>
            <p className="ad-note">StreamFlix is free with ads — this one is skippable.</p>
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
          <div className="player-end pl-end">
            <strong>Finished.</strong>
            <span>
              {nextIn > 0 ? `Up next in ${nextIn}s…` : autoplay && onNext ? 'Up next' : 'Pick something else from Browse.'}
            </span>
            <div className="pl-end__row">
              <button className="btn btn-ghost btn-sm" onClick={replay}><Icon name="refresh" size={14} /> Replay</button>
              {onNext && <button className="btn btn-red btn-sm" onClick={() => { setNextIn(0); onNext(); }}>Play next ▶</button>}
              {nextIn > 0 && (
                <button className="btn btn-ghost btn-sm" onClick={() => setNextIn(0)}>Cancel</button>
              )}
            </div>
          </div>
        )}

        {/* ── control layer ─────────────────────────────────────── */}
        <div className="pl-ctrls" data-hidden={idle && playing && !showKeys && !speedOpen ? '' : undefined}>
          {!playingAd && (
            <div
              className="pl-seekwrap"
              onMouseMove={onSeekHover}
              onMouseLeave={() => setHover(null)}
            >
              <div className="pl-track">
                <i className="pl-track__buffer" style={{ width: `${bufferedPct}%` }} />
                <i className="pl-track__played" style={{ width: `${pct}%` }} />
                <b className="pl-thumb" style={{ left: `${pct}%` }} aria-hidden="true" />
                {CHAPTERS.slice(1, -1).map(mark => (
                  <b key={mark} className="pl-chapter" style={{ left: `${mark * 100}%` }} />
                ))}
              </div>
              {hover && (
                <span className="pl-hover" style={{ left: `${hover.left}%` }}>{fmt(hover.time)}</span>
              )}
              <input
                ref={seekRef}
                className="pl-seek"
                type="range"
                min="0"
                max="1000"
                step="1"
                value={dragging !== null ? dragging : Math.round(pct * 10)}
                onChange={(event) => setDragging(Number(event.target.value))}
                onPointerUp={(event) => commitSeek(Number(event.currentTarget.value))}
                onKeyUp={(event) => {
                  if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
                    commitSeek(Number(event.currentTarget.value));
                  }
                }}
                aria-label="Seek"
                aria-valuetext={`${fmt(shownTime)} of ${fmt(duration)}`}
              />
            </div>
          )}

          <div className="pl-row">
            <button type="button" className="pl-btn pl-btn--play" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>
              <Icon name={playing ? 'pause' : 'play'} size={16} />
            </button>
            <button type="button" className="pl-btn" onClick={() => seekBy(-skipSeconds)} aria-label={`Back ${skipSeconds} seconds`}>
              <Icon name="skipBack" size={19} /><span className="pl-skip-num">{skipSeconds}</span>
            </button>
            <button type="button" className="pl-btn" onClick={() => seekBy(skipSeconds)} aria-label={`Forward ${skipSeconds} seconds`}>
              <Icon name="skipForward" size={19} /><span className="pl-skip-num">{skipSeconds}</span>
            </button>

            <div className="pl-vol">
              <button type="button" className="pl-btn" onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'}>
                <Icon name={muted || volume === 0 ? 'volumeOff' : 'volume'} size={18} />
              </button>
              <input
                className="pl-vol__slider"
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={muted ? 0 : volume}
                onChange={(event) => setVolume(Number(event.target.value))}
                aria-label="Volume"
                style={{ '--vol': `${(muted ? 0 : volume) * 100}%` }}
              />
            </div>

            <span className="pl-time">{fmt(shownTime)}<i>/</i>{fmt(duration)}</span>

            <div className="pl-spacer" />

            {party.inParty && (
              <div className="pl-speed pl-party">
                <button
                  type="button"
                  className="pl-btn pl-btn--text pl-party__btn"
                  onClick={() => setPartyMenu(open => !open)}
                  aria-expanded={partyMenu}
                  aria-label={`Watch party ${party.party.code}, send a reaction`}
                >
                  ◉ {party.party.code}
                </button>
                {partyMenu && (
                  <div className="pl-menu pl-party__menu" role="menu">
                    {PARTY_REACTIONS.map(emoji => (
                      <button
                        key={emoji}
                        type="button"
                        role="menuitem"
                        onClick={() => { party.react(emoji); setPartyMenu(false); }}
                        aria-label={`React ${emoji}`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="pl-speed">
              <button
                type="button"
                className="pl-btn pl-btn--text"
                onClick={() => setSpeedOpen(open => !open)}
                aria-expanded={speedOpen}
                aria-label={`Playback speed ${speed}×`}
              >
                {speed}×
              </button>
              {speedOpen && (
                <div className="pl-menu" role="menu">
                  {SPEEDS.map(option => (
                    <button
                      key={option}
                      type="button"
                      role="menuitem"
                      data-on={option === speed || undefined}
                      onClick={() => { settings.set('speed', option); setSpeedOpen(false); flash(`${option}× speed`); }}
                    >
                      {option}×
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              className="pl-btn"
              data-on={subtitles || undefined}
              onClick={toggleCaptions}
              aria-label={subtitles ? 'Turn captions off' : 'Turn captions on'}
            >
              <Icon name="captions" size={17} />
            </button>
            <button type="button" className="pl-btn" data-optional="pip" onClick={togglePip} aria-label="Picture-in-picture"><Icon name="pip" size={17} /></button>
            <button
              type="button"
              className="pl-btn pl-btn--text"
              data-optional="keys"
              onClick={() => setShowKeys(open => !open)}
              aria-label="Player shortcuts"
            >
              <Icon name="help" size={17} />
            </button>
            <button
              type="button"
              className="pl-btn"
              onClick={toggleFullscreen}
              aria-label={fullscreen || pseudoFs ? 'Exit fullscreen' : 'Enter fullscreen'}
            >
              <Icon name={fullscreen || pseudoFs ? 'shrink' : 'fullscreen'} size={17} />
            </button>
          </div>
        </div>
      </div>

      <div className="pp-bar">
        <div className="pp-chips">
          <span className="pp-chip" title="Quality preference — the sample media plays at its source resolution">{effectiveQuality}</span>
          <span className="pp-chip">{speed}×</span>
          <span className="pp-chip" title="Audio track">
            {audioLang.toUpperCase()}{audioDescription ? ' · AD' : ''}
          </span>
          {download?.state === 'ready' && <span className="pp-chip" title="Downloaded">⤓ offline</span>}
          <button
            type="button"
            className="pp-chip pp-chip--action"
            data-on={sleepTimer > 0 || undefined}
            onClick={() => {
              const steps = [0, 15, 30, 45, 60];
              const index = steps.indexOf(Number(sleepTimer));
              const next = steps[(index + 1) % steps.length];
              settings.set('sleepTimer', next);
              flash(next ? `Sleep timer · ${next}m` : 'Sleep timer off');
            }}
            title="Cycle the sleep timer"
            aria-label={sleepTimer ? `Sleep timer ${sleepTimer} minutes` : 'Set a sleep timer'}
          >
            <Icon name="clock" size={12} /> {sleepTimer ? `${sleepTimer}m` : 'Sleep'}
          </button>
          {subtitles && <span className="pp-chip">CC on</span>}
          {party.inParty && (
            <span className="pp-chip pp-chip--party" title="Watch party room">
              ◉ {party.party.code} · {Math.max(party.members.length, 1)} watching
            </span>
          )}
          <span className="pp-chip pp-chip--dim">{skipSeconds}s skip</span>
        </div>
        <div className="player-foot">
          <span>Space/K play · ←/→ {skipSeconds}s · ↑/↓ volume · M mute · F fullscreen · C captions · ? shortcuts</span>
        </div>
      </div>
    </div>
  );
}
