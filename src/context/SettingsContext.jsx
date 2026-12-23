import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';

const STORAGE_KEY = 'streamflix.settings.v1';
const CHANNEL = 'streamflix-settings';

/** Accent palettes — the value is written into --accent / --accent-glow. */
export const ACCENTS = {
  red: { label: 'Signal red', hex: '#e50914', glow: 'rgba(229, 9, 20, 0.45)' },
  violet: { label: 'Ultraviolet', hex: '#8b5cf6', glow: 'rgba(139, 92, 246, 0.45)' },
  cyan: { label: 'Cyanotype', hex: '#22d3ee', glow: 'rgba(34, 211, 238, 0.45)' },
  lime: { label: 'Phosphor', hex: '#a7ef9e', glow: 'rgba(167, 239, 158, 0.45)' },
};

export const THEMES = {
  midnight: { label: 'Midnight', hint: 'The default cinema black', swatch: '#e50914', bg: '#0a0a0c' },
  neon: { label: 'Neon', hint: 'Cool blue, violet glow', swatch: '#7c3aed', bg: '#06070f' },
  cinema: { label: 'Cinema', hint: 'Warm projector tint', swatch: '#f0a35e', bg: '#0d0906' },
  mono: { label: 'Mono', hint: 'Pure greyscale, no hue', swatch: '#d4d4d8', bg: '#0b0b0b' },
};

export const QUALITIES = ['auto', '720p', '1080p', '4K'];
export const SPEEDS = [0.75, 1, 1.25, 1.5];
export const TEXT_SCALES = [
  { value: 0.9, label: 'Small' },
  { value: 1, label: 'Default' },
  { value: 1.12, label: 'Large' },
];
export const SLEEP_TIMERS = [0, 15, 30, 45];

export const DEFAULTS = {
  // appearance
  theme: 'midnight',
  accent: 'red',
  motion: 'full', // full | calm | off
  density: 'comfy', // comfy | compact
  textScale: 1,
  typeface: 'grotesk',
  contrast: 'normal', // normal | high
  solid: false,
  // language & behaviour
  language: 'en', // en | zu | af
  startPage: 'resume', // resume (last tab) | home
  // playback
  autoplay: true,
  quality: 'auto',
  speed: 1,
  subtitles: false,
  subtitleSize: 'md', // sm | md | lg
  skipIntro: true,
  skipSeconds: 10, // 5 | 10 | 30
  hideDelay: 3, // seconds before controls fade (0 = never)
  startFullscreen: false,
  volume: 1,
  muted: false,
  sleepTimer: 0, // minutes, 0 = off
  // performance
  lite: false,
  // keyboard
  singleKey: true,
  vimKeys: false,
  // content
  maturityLimit: 'all', // all | 13 | 16 | 18
  kidsMode: false,
  previews: true,
  ambilight: true,
  personalised: true,
  // downloads
  downloadQuality: '1080p',
  wifiOnly: true,
  // audio
  audioLang: 'en', // en | zu | af
  audioDescription: false,
  // watch party
  partySync: true,
  partyReactions: true,
  // experimental
  transition: 'slide', // slide | fade | zoom | none
  miniOnClose: true,
  requirePin: true,
  // notifications
  notifyReleases: true,
  notifyRecommendations: true,
  notifyPlan: true,
  notifyUndo: true,
};

const SettingsContext = createContext(null);

function load() {
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw);
    // merge so new keys added in later versions keep their defaults
    return { ...DEFAULTS, ...parsed };
  } catch (error) {
    return DEFAULTS;
  }
}

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(load);
  const channelRef = useRef(null);
  const remoteRef = useRef(false);
  const { user } = useAuth();
  // when the server's settings are applied locally, skip the immediate echo push
  const skipNextPush = useRef(false);

  // Signed-in users: the server blob is the source of truth across devices.
  // Pull once per sign-in / session boot (a pull failure keeps the local
  // settings — never silently faked sync).
  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    api
      .mySettings()
      .then((data) => {
        if (!alive || !data || !data.settings || !Object.keys(data.settings).length) return;
        skipNextPush.current = true;
        remoteRef.current = true; // do not broadcast a loop to other tabs
        setSettings({ ...DEFAULTS, ...data.settings });
      })
      .catch(() => {
        /* offline: local settings stay; sync resumes on the next change */
      });
    return () => {
      alive = false;
    };
  }, [user && user.id]);

  // local changes push up (debounced) while signed in
  useEffect(() => {
    if (!user) return undefined;
    if (skipNextPush.current) {
      skipNextPush.current = false;
      return undefined;
    }
    const timer = window.setTimeout(() => {
      api.putMySettings(settings).catch(() => {
        /* a failed push is retried by the next change — no fake success */
      });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [settings, user && user.id]);

  // persist + broadcast to other tabs
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (error) {
      /* private mode / quota — settings just stay in memory */
    }
    if (remoteRef.current) {
      remoteRef.current = false;
      return;
    }
    channelRef.current?.postMessage({ type: 'settings', value: settings });
  }, [settings]);

  // receive changes from another tab
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const channel = new BroadcastChannel(CHANNEL);
    channelRef.current = channel;
    channel.onmessage = (event) => {
      if (event.data?.type !== 'settings' || !event.data.value) return;
      remoteRef.current = true;
      setSettings(current => ({ ...current, ...event.data.value }));
    };
    return () => {
      channelRef.current = null;
      channel.close();
    };
  }, []);

  // reflect on <html> so CSS can react
  useEffect(() => {
    const root = document.documentElement;
    const accent = ACCENTS[settings.accent] || ACCENTS.red;
    root.dataset.theme = settings.theme;
    root.dataset.typeface = settings.typeface || 'grotesk';
    root.dataset.motion = settings.motion;
    root.dataset.density = settings.density;
    root.dataset.lite = String(settings.lite);
    root.dataset.contrast = settings.contrast;
    root.dataset.solid = String(settings.solid);
    root.dataset.lang = settings.language;
    root.dataset.transition = settings.transition;
    root.style.setProperty('--accent', accent.hex);
    root.style.setProperty('--accent-glow', accent.glow);
    root.style.setProperty('--ui-scale', String(settings.textScale));
  }, [
    settings.theme,
    settings.typeface,
    settings.accent,
    settings.motion,
    settings.density,
    settings.lite,
    settings.contrast,
    settings.solid,
    settings.language,
    settings.textScale,
    settings.transition,
  ]);

  const set = useCallback((key, value) => {
    setSettings(current => (current[key] === value ? current : { ...current, [key]: value }));
  }, []);

  const toggle = useCallback((key) => {
    setSettings(current => ({ ...current, [key]: !current[key] }));
  }, []);

  const reset = useCallback(() => setSettings(DEFAULTS), []);

  const exportJson = useCallback(() => JSON.stringify(settings, null, 2), [settings]);

  const importJson = useCallback((text) => {
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object') return false;
      setSettings({ ...DEFAULTS, ...parsed });
      return true;
    } catch (error) {
      return false;
    }
  }, []);

  const isDefault = useMemo(
    () => Object.keys(DEFAULTS).every(key => DEFAULTS[key] === settings[key]),
    [settings]
  );

  const value = useMemo(
    () => ({ ...settings, set, toggle, reset, isDefault, exportJson, importJson }),
    [settings, set, toggle, reset, isDefault, exportJson, importJson]
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
};
