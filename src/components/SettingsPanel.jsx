import React, { useEffect, useRef, useState } from 'react';
import { useSettings, ACCENTS, THEMES, QUALITIES, SPEEDS, TEXT_SCALES, SLEEP_TIMERS } from '../context/SettingsContext';
import { useLibrary } from '../context/LibraryContext';
import { useAuth } from '../context/AuthContext';
import { APP_VERSION } from '../data/changelog';
import { MATURITY_LEVELS } from '../data/catalog';
import { LANGUAGES } from '../i18n/strings';
import Diagnostics from './Diagnostics';
import { canInstall, isStandalone, promptInstall } from '../lib/install';
import './SettingsPanel.css';

function Switch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="sw"
      data-on={checked || undefined}
      onClick={() => onChange(!checked)}
    >
      <span className="sw__dot" />
    </button>
  );
}

function Segmented({ options, value, onChange, label }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          className="seg__btn"
          data-on={value === option.value || undefined}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function Row({ title, hint, children }) {
  return (
    <div className="set__row">
      <div className="set__row-text">
        <strong>{title}</strong>
        {hint && <em>{hint}</em>}
      </div>
      <div className="set__row-control">{children}</div>
    </div>
  );
}

function Group({ title, note, children }) {
  return (
    <section className="set__group">
      <header className="set__group-head">
        <h3>{title}</h3>
        {note && <p>{note}</p>}
      </header>
      <div className="set__group-body">{children}</div>
    </section>
  );
}

const SHORTCUTS = [
  ['1 – 6', 'Jump to a tab'],
  ['Alt ← / →', 'Previous / next tab'],
  ['⌘K  ·  Ctrl K', 'Command palette'],
  ['/  ·  ⌘F', 'Search overlay'],
  ['?', 'This list'],
  ['Space  ·  K', 'Play / pause in the player'],
  ['← / →', 'Seek by your skip interval'],
  ['↑ / ↓  ·  M', 'Volume up / down · mute'],
  ['F  ·  C  ·  P', 'Fullscreen · captions · picture-in-picture'],
  ['[  ·  ]', 'Playback speed down / up'],
  ['⌘,', 'Settings drawer'],
  ['H  ·  L', 'Previous / next tab (vim keys)'],
  ['J  ·  K', 'Scroll down / up (vim keys)'],
  ['?', 'Player shortcut map (in the player)'],
];

export default function SettingsPanel({ open, onClose, onOpenWhatsNew, onSignIn, notify }) {
  const s = useSettings();
  const library = useLibrary();
  const auth = useAuth();
  const closeRef = useRef(null);
  const [installed, setInstalled] = useState(() => isStandalone());
  const [installable, setInstallable] = useState(() => canInstall());
  const [swReady, setSwReady] = useState(false);
  const [accountName, setAccountName] = useState('');
  const [savingName, setSavingName] = useState(false);

  useEffect(() => {
    if (open) setAccountName(auth.user ? auth.user.name : '');
  }, [open, auth.user]);

  useEffect(() => {
    const onAvailable = () => setInstallable(true);
    const onInstalled = () => { setInstalled(true); notify?.('StreamFlix installed'); };
    window.addEventListener('sf-installable', onAvailable);
    window.addEventListener('sf-installed', onInstalled);
    if (navigator.serviceWorker?.controller) setSwReady(true);
    return () => {
      window.removeEventListener('sf-installable', onAvailable);
      window.removeEventListener('sf-installed', onInstalled);
    };
  }, [notify]);

  const installHint = installed
    ? 'Running as an installed app.'
    : installable
      ? 'Adds StreamFlix to your dock or home screen.'
      : 'Use your browser menu → “Install app” / “Add to Home Screen”.';

  const handleExport = () => {
    const payload = {
      app: 'streamflix',
      version: APP_VERSION,
      exportedAt: new Date().toISOString(),
      library: library.snapshot ? library.snapshot() : {},
      settings: typeof localStorage !== 'undefined' ? JSON.parse(localStorage.getItem('streamflix.settings.v1') || '{}') : {},
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `streamflix-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    notify?.(`Backup exported · ${library.count} list items, ${library.collectionCount} collections`);
  };

  const handleImport = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const payload = parsed?.library ?? parsed;
      const ok = library.importData(payload);
      notify?.(ok ? `Restored ${payload?.list?.length || 0} list items` : 'That file is not a StreamFlix backup');
    } catch (error) {
      notify?.('Could not read that backup file');
    }
  };

  const handleInstall = async () => {
    const accepted = await promptInstall();
    if (accepted) {
      setInstalled(true);
      notify?.('Installing StreamFlix…');
    } else if (!installable) {
      notify?.('Use the browser menu to install');
    }
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    const timer = window.setTimeout(() => closeRef.current?.focus(), 40);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, [open, onClose]);

  if (!open) return null;

  const saveAccountName = async () => {
    const clean = accountName.trim();
    if (!auth.user || !clean || clean.length < 2 || savingName) return;
    setSavingName(true);
    try {
      await auth.updateAccount({ name: clean.slice(0, 80) });
      notify?.(`Account name saved: ${clean.slice(0, 80)}`);
    } catch (err) {
      notify?.(err.message || 'Could not save the name — try again');
    } finally {
      setSavingName(false);
    }
  };

  return (
    <div className="set-backdrop" onPointerDown={onClose}>
      <aside
        className="set"
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        onPointerDown={e => e.stopPropagation()}
      >
        <header className="set__head">
          <div>
            <p className="eyebrow">Preferences</p>
            <h2>Settings</h2>
            <p className="set__version">
              StreamFlix v{APP_VERSION} · {auth.user ? 'synced to your account' : 'saved on this device'}
            </p>
          </div>
          <button ref={closeRef} type="button" className="set__close" onClick={onClose} aria-label="Close settings">
            ✕
          </button>
        </header>

        <div className="set__body">
          <Group
            title="Account"
            note={
              auth.user
                ? 'Your name, settings, My List and watch history sync across every signed-in device.'
                : 'Guests keep everything — an account only adds sync.'
            }
          >
            {auth.user ? (
              <>
                <Row title={auth.user.name} hint={auth.user.email}>
                  <span className="set__sync-pill" title={library.syncError ? 'Last sync attempt failed — retried on the next change' : 'Synced'}>
                    {library.syncError ? '↻ retrying' : '✓ synced'}
                  </span>
                </Row>
                <Row title="Account name" hint="How StreamFlix greets you.">
                  <div className="set__name-edit">
                    <input
                      value={accountName}
                      onChange={event => setAccountName(event.target.value.slice(0, 80))}
                      placeholder="Your name"
                      aria-label="Account name"
                      maxLength={80}
                    />
                    <button
                      type="button"
                      className="btn btn-red btn-sm"
                      disabled={savingName || accountName.trim().length < 2 || accountName.trim() === auth.user.name}
                      onClick={saveAccountName}
                    >
                      {savingName ? 'Saving…' : 'Save'}
                    </button>
                  </div>
                </Row>
                <Row title="Sign out" hint="The device keeps browsing as a guest.">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={async () => {
                      try {
                        await auth.logout();
                        notify?.('Signed out — settings stay on this device');
                      } catch (err) {
                        notify?.('Sign out failed — try again');
                      }
                    }}
                  >
                    Sign out
                  </button>
                </Row>
              </>
            ) : (
              <>
                <Row title="Guest · this device" hint="My List, progress and settings are stored locally only.">
                  <button type="button" className="btn btn-red btn-sm" onClick={onSignIn}>
                    Sign in to sync
                  </button>
                </Row>
              </>
            )}
          </Group>

          <Group title="Appearance" note="Repaints the whole app instantly.">
            <div className="set__themes">
              {Object.entries(THEMES).map(([id, theme]) => (
                <button
                  key={id}
                  type="button"
                  className="theme-card"
                  data-on={s.theme === id || undefined}
                  onClick={() => s.set('theme', id)}
                  aria-pressed={s.theme === id}
                >
                  <span className="theme-card__swatch" style={{ background: theme.bg }}>
                    <i style={{ background: theme.swatch }} />
                  </span>
                  <strong>{theme.label}</strong>
                  <em>{theme.hint}</em>
                </button>
              ))}
            </div>

            <Row title="Accent" hint="Buttons, badges and the live signal.">
              <div className="swatches">
                {Object.entries(ACCENTS).map(([id, accent]) => (
                  <button
                    key={id}
                    type="button"
                    className="swatch"
                    style={{ background: accent.hex }}
                    data-on={s.accent === id || undefined}
                    aria-label={accent.label}
                    aria-pressed={s.accent === id}
                    onClick={() => s.set('accent', id)}
                  />
                ))}
              </div>
            </Row>

            <Row title="Motion" hint="Animations and page transitions.">
              <Segmented
                label="Motion"
                value={s.motion}
                onChange={value => s.set('motion', value)}
                options={[
                  { value: 'full', label: 'Full' },
                  { value: 'calm', label: 'Calm' },
                  { value: 'off', label: 'Off' },
                ]}
              />
            </Row>

            <Row title="Density" hint="Spacing across rows and cards.">
              <Segmented
                label="Density"
                value={s.density}
                onChange={value => s.set('density', value)}
                options={[
                  { value: 'comfy', label: 'Comfortable' },
                  { value: 'compact', label: 'Compact' },
                ]}
              />
            </Row>
            <Row title="Typeface" hint="Display face for headings and the wordmark.">
              <Segmented
                label="Typeface"
                value={s.typeface || 'grotesk'}
                onChange={value => s.set('typeface', value)}
                options={[
                  { value: 'grotesk', label: 'Grotesk' },
                  { value: 'inter', label: 'Inter' },
                  { value: 'serif', label: 'Serif' },
                ]}
              />
            </Row>
            <Row title="Text size" hint="Scales the whole content area.">
              <Segmented
                label="Text size"
                value={s.textScale}
                onChange={value => s.set('textScale', value)}
                options={TEXT_SCALES.map(o => ({ value: o.value, label: o.label }))}
              />
            </Row>
            <Row title="High contrast" hint="Stronger borders, brighter secondary text.">
              <Switch label="High contrast" checked={s.contrast === 'high'} onChange={v => s.set('contrast', v ? 'high' : 'normal')} />
            </Row>
            <Row title="Ambient glow" hint="Bleeds the poster's colour behind the player stage.">
              <Switch label="Ambient glow" checked={s.ambilight} onChange={v => s.set('ambilight', v)} />
            </Row>
            <Row title="Solid surfaces" hint="Turns off translucency and blur for readability.">
              <Switch label="Solid surfaces" checked={s.solid} onChange={v => s.set('solid', v)} />
            </Row>
          </Group>

          <Group title="Language & region" note="Applies to navigation, headings and the hero.">
            <Row title="Language" hint="English · isiZulu · Afrikaans">
              <Segmented
                label="Language"
                value={s.language}
                onChange={value => s.set('language', value)}
                options={LANGUAGES.map(l => ({ value: l.id, label: l.short }))}
              />
            </Row>
            <Row title="Open on" hint="Start where you left off, or always at Home.">
              <Segmented
                label="Open on"
                value={s.startPage}
                onChange={value => s.set('startPage', value)}
                options={[
                  { value: 'resume', label: 'Last tab' },
                  { value: 'home', label: 'Home' },
                ]}
              />
            </Row>
          </Group>

          <Group title="Playback" note="Applied the next time the player opens.">
            <Row title="Autoplay next" hint="Start the next title when one ends.">
              <Switch label="Autoplay next" checked={s.autoplay} onChange={v => s.set('autoplay', v)} />
            </Row>
            <Row title="Skip interval" hint="Used by the ⏪/⏩ buttons and the arrow keys.">
              <Segmented
                label="Skip interval"
                value={String(s.skipSeconds)}
                onChange={value => s.set('skipSeconds', Number(value))}
                options={[
                  { value: '5', label: '5s' },
                  { value: '10', label: '10s' },
                  { value: '30', label: '30s' },
                ]}
              />
            </Row>
            <Row title="Auto-hide controls" hint="Fade the player controls and cursor while playing.">
              <Segmented
                label="Auto-hide controls"
                value={String(s.hideDelay)}
                onChange={value => s.set('hideDelay', Number(value))}
                options={[
                  { value: '2', label: '2s' },
                  { value: '3', label: '3s' },
                  { value: '5', label: '5s' },
                  { value: '0', label: 'Never' },
                ]}
              />
            </Row>
            <Row title="Start in fullscreen" hint="Open every title in the fullscreen stage.">
              <Switch label="Start in fullscreen" checked={s.startFullscreen} onChange={v => s.set('startFullscreen', v)} />
            </Row>
            <Row title="Skip intros" hint="Jump past opening credits automatically.">
              <Switch label="Skip intros" checked={s.skipIntro} onChange={v => s.set('skipIntro', v)} />
            </Row>
            <Row title="Quality cap" hint="Capped by your plan.">
              <Segmented
                label="Quality cap"
                value={s.quality}
                onChange={value => s.set('quality', value)}
                options={QUALITIES.map(q => ({ value: q, label: q === 'auto' ? 'Auto' : q }))}
              />
            </Row>
            <Row title="Playback speed" hint={`${s.speed}× — long-press ⇧ for fine steps.`}>
              <div className="speeds">
                {SPEEDS.map(speed => (
                  <button
                    key={speed}
                    type="button"
                    className={`speed-btn ${s.speed === speed ? 'is-on' : ''}`}
                    onClick={() => s.set('speed', speed)}
                  >
                    {speed}×
                  </button>
                ))}
              </div>
            </Row>
            <Row title="Audio track" hint="Dub language preference (the sample media has one track).">
              <Segmented
                label="Audio track"
                value={s.audioLang}
                onChange={value => s.set('audioLang', value)}
                options={[
                  { value: 'en', label: 'EN' },
                  { value: 'zu', label: 'ZU' },
                  { value: 'af', label: 'AF' },
                ]}
              />
            </Row>
            <Row title="Audio description" hint="Narrates action between dialogue.">
              <Switch label="Audio description" checked={s.audioDescription} onChange={v => s.set('audioDescription', v)} />
            </Row>
            <Row title="Subtitles" hint="English (SDH) sample track.">
              <Switch label="Subtitles" checked={s.subtitles} onChange={v => s.set('subtitles', v)} />
            </Row>
            <Row title="Sleep timer" hint="Pauses playback after the set time.">
              <Segmented
                label="Sleep timer"
                value={s.sleepTimer}
                onChange={value => s.set('sleepTimer', value)}
                options={SLEEP_TIMERS.map(v => ({ value: v, label: v === 0 ? 'Off' : `${v}m` }))}
              />
            </Row>
            <Row title="Caption size" hint="Only when subtitles are on.">
              <Segmented
                label="Caption size"
                value={s.subtitleSize}
                onChange={value => s.set('subtitleSize', value)}
                options={[
                  { value: 'sm', label: 'S' },
                  { value: 'md', label: 'M' },
                  { value: 'lg', label: 'L' },
                ]}
              />
            </Row>
          </Group>

          <Group title="Content" note="Filters the catalogue, the palette and the shelves.">
            <Row title="Maturity limit" hint="Highest rating you want to see.">
              <Segmented
                label="Maturity limit"
                value={s.kidsMode ? '13' : s.maturityLimit}
                onChange={value => s.set('maturityLimit', value)}
                options={MATURITY_LEVELS.map(level => ({ value: level.value, label: level.label }))}
              />
            </Row>
            <Row title="Kids mode" hint="Locks everything to 13+ and below.">
              <Switch label="Kids mode" checked={s.kidsMode} onChange={v => s.set('kidsMode', v)} />
            </Row>
            <Row title="Personalised rows" hint="Builds “For you” from your 👍 / 👎 ratings.">
              <Switch label="Personalised rows" checked={s.personalised !== false} onChange={v => s.set('personalised', v)} />
            </Row>
            <Row title="Ratings" hint={`${library.ratedCount} title${library.ratedCount === 1 ? '' : 's'} rated`}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  library.clearRatings();
                  notify?.('Ratings cleared');
                }}
                disabled={!library.ratedCount}
              >
                Clear ratings
              </button>
            </Row>
            <Row title="Hover previews" hint="Plays a muted clip when you hover a poster.">
              <Switch label="Hover previews" checked={s.previews} onChange={v => s.set('previews', v)} />
            </Row>
          </Group>

          <Group title="Downloads" note="Stored on this device only.">
            <Row title="Download quality" hint="Bigger files, better picture.">
              <Segmented
                label="Download quality"
                value={s.downloadQuality}
                onChange={value => s.set('downloadQuality', value)}
                options={[
                  { value: '720p', label: '720p' },
                  { value: '1080p', label: '1080p' },
                  { value: '4K', label: '4K' },
                ]}
              />
            </Row>
            <Row title="Wi-Fi only" hint="Hold transfers until you're on Wi-Fi.">
              <Switch label="Wi-Fi only" checked={s.wifiOnly} onChange={v => s.set('wifiOnly', v)} />
            </Row>
            <Row title="On this device" hint={`${library.downloadCount} download${library.downloadCount === 1 ? '' : 's'}`}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  library.clearDownloads();
                  notify?.('All downloads removed');
                }}
              >
                Clear downloads
              </button>
            </Row>
          </Group>

          <Group title="Keyboard" note="Single-key shortcuts are off while you type.">
            <Row title="Single-key shortcuts" hint="1–5 tabs · / search · ? settings">
              <Switch label="Single-key shortcuts" checked={s.singleKey} onChange={v => s.set('singleKey', v)} />
            </Row>
            <Row title="Vim keys" hint="h / l change tab, j / k scroll.">
              <Switch label="Vim keys" checked={s.vimKeys} onChange={v => s.set('vimKeys', v)} />
            </Row>
          </Group>

          <Group title="Performance" note="For older laptops and metered data.">
            <Row title="Lite mode" hint="Removes the WebGL backdrops and caps quality at 720p.">
              <Switch label="Lite mode" checked={s.lite} onChange={v => s.set('lite', v)} />
            </Row>
          </Group>

          <Group title="Notifications" note="In-app toasts only — nothing leaves the device.">
            <Row title="New releases">
              <Switch label="New release notifications" checked={s.notifyReleases} onChange={v => s.set('notifyReleases', v)} />
            </Row>
            <Row title="Recommendations">
              <Switch label="Recommendation notifications" checked={s.notifyRecommendations} onChange={v => s.set('notifyRecommendations', v)} />
            </Row>
            <Row title="Plan changes">
              <Switch label="Plan change notifications" checked={s.notifyPlan} onChange={v => s.set('notifyPlan', v)} />
            </Row>
            <Row title="Undo actions" hint="Offer an undo when something is removed.">
              <Switch label="Undo toasts" checked={s.notifyUndo} onChange={v => s.set('notifyUndo', v)} />
            </Row>
          </Group>

          <Group title="Shortcuts">
            <ul className="keys">
              {SHORTCUTS.map(([keys, what], index) => (
                <li key={`${keys}-${index}`}>
                  <kbd>{keys}</kbd>
                  <span>{what}</span>
                </li>
              ))}
            </ul>
          </Group>

          <Group title="App" note="Install StreamFlix and use it offline.">
            <Row title="Install StreamFlix" hint={installHint}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleInstall} disabled={installed}>
                {installed ? 'Installed' : 'Install'}
              </button>
            </Row>
            <Row title="Offline app shell" hint="Service worker caches the app after the first load.">
              <span className="set__value">{swReady ? 'Active' : 'Prod build only'}</span>
            </Row>
            <Row title="Version" hint="Release notes live under Your data.">
              <span className="set__value">v{APP_VERSION}</span>
            </Row>
            <Row title="Backup" hint="Downloads My List, progress, ratings and collections as JSON.">
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleExport}>
                Export
              </button>
            </Row>
            <Row title="Restore" hint="Replaces this device’s library from a backup file.">
              <label className="btn btn-ghost btn-sm set__file">
                Import
                <input type="file" accept="application/json,.json" onChange={handleImport} />
              </label>
            </Row>
          </Group>

          <Group title="Experimental" note="Beta switches that change how the app moves.">
            <Row title="Page transition" hint="How tabs hand over to each other.">
              <Segmented
                label="Page transition"
                value={s.transition}
                onChange={value => s.set('transition', value)}
                options={[
                  { value: 'slide', label: 'Slide' },
                  { value: 'fade', label: 'Fade' },
                  { value: 'zoom', label: 'Zoom' },
                  { value: 'none', label: 'Off' },
                ]}
              />
            </Row>
            <Row title="Mini player on close" hint="Keep playback going in the corner.">
              <Switch label="Mini player on close" checked={s.miniOnClose} onChange={v => s.set('miniOnClose', v)} />
            </Row>
            <Row title="PIN for adult profiles" hint="Ask for the 4-digit PIN before switching.">
              <Switch label="PIN for adult profiles" checked={s.requirePin} onChange={v => s.set('requirePin', v)} />
            </Row>
          </Group>

          <Group title="Advanced" note="Live telemetry and a portable settings file.">
            <Diagnostics />
            <div className="set__actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  const blob = new Blob([s.exportJson()], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'streamflix-settings.json';
                  a.click();
                  URL.revokeObjectURL(url);
                  notify?.('Settings exported');
                }}
              >
                Export settings
              </button>
              <label className="btn btn-ghost btn-sm file-btn">
                Import settings
                <input
                  type="file"
                  accept="application/json"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    const text = await file.text();
                    const ok = s.importJson(text);
                    notify?.(ok ? 'Settings imported' : 'That file is not valid JSON');
                    event.target.value = '';
                  }}
                />
              </label>
            </div>
          </Group>

          <Group title="Your data" note={`${library.count} saved · ${Object.keys(library.progress).length} in progress`}>
            <div className="set__actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  library.clearProgress();
                  notify?.('Watch history cleared');
                }}
              >
                Clear watch history
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  library.clearList();
                  notify?.('My List emptied');
                }}
              >
                Empty My List
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  s.reset();
                  notify?.('Settings restored to defaults');
                }}
              >
                Reset settings
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenWhatsNew}>
                What's new in v{APP_VERSION}
              </button>
            </div>
          </Group>
        </div>

        <footer className="set__foot">
          <span className={`dot ${s.isDefault ? 'dot--calm' : 'dot--live'}`} aria-hidden="true" />
          {s.isDefault ? 'All defaults' : 'Custom preferences active'}
          <button type="button" className="btn btn-red btn-sm" onClick={onClose}>
            Done
          </button>
        </footer>
      </aside>
    </div>
  );
}
