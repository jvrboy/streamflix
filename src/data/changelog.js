export const APP_VERSION = '2.3.0';

export const CHANGELOG = [
  {
    version: '2.3.0',
    date: '14 Dec 2026',
    title: 'Profiles with PIN, a mini player & experimental flags',
    items: [
      { icon: '◎', text: 'Profile switcher in the header with avatars, tier chips and a KIDS badge.' },
      { icon: '🔒', text: 'PIN gate on adult profiles — 4-digit keypad, shake on failure, per-session unlock.' },
      { icon: '▁', text: 'A real mini player: minimise from the full player and keep watching while you browse.' },
      { icon: '⇄', text: 'Experimental page transitions — slide, fade, zoom or off, applied to the View Transitions.' },
      { icon: '☺', text: 'The Kids Zone profile now flips kids mode and the maturity ceiling automatically.' },
    ],
  },
  {
    version: '2.2.0',
    date: '14 Dec 2026',
    title: 'Downloads, kids mode & an activity feed',
    items: [
      { icon: '⤓', text: 'Download any title to this device — real progress, pause/resume, per-title quality and offline playback.' },
      { icon: '☺', text: 'Kids mode and a maturity limit (13+ / 16+ / 18+) filter the catalogue, palette and shelves everywhere.' },
      { icon: '◔', text: 'A downloads + activity drawer with unread badges, plan-change and download events.' },
      { icon: '▶', text: 'Hover previews: muted clips play over posters (toggleable, disabled in lite mode).' },
      { icon: '音', text: 'Audio track and audio-description settings, surfaced as player chips.' },
      { icon: '✳', text: 'Settings grew a Content group and a Downloads group with Wi-Fi-only transfers.' },
    ],
  },
  {
    version: '2.1.0',
    date: '14 Dec 2026',
    title: 'Accessibility, languages & live diagnostics',
    items: [
      { icon: '◧', text: 'Text size, high contrast and solid-surface modes, plus a first-class focus ring.' },
      { icon: '文', text: 'Three languages — English, isiZulu and Afrikaans — across nav, headings and the hero.' },
      { icon: '⇄', text: 'Preferences and My List now sync live between every open tab.' },
      { icon: '⏾', text: 'Sleep timer in the player, and an "open on last tab" start page.' },
      { icon: 'jk', text: 'Optional vim keys (h/l tabs, j/k scroll) and a switch to disable single-key shortcuts.' },
      { icon: '↺', text: 'Undo on destructive list actions, and a live diagnostics panel (fps, GPU, canvases, storage).' },
      { icon: '↧', text: 'Export and import your settings as JSON.' },
    ],
  },
  {
    version: '2.0.0',
    date: '14 Dec 2026',
    title: 'Settings, library & smarter playback',
    items: [
      { icon: '⚙', text: 'A full settings drawer — theme, accent, motion, density and playback defaults, saved to this device.' },
      { icon: '◑', text: 'Four themes (Midnight, Neon, Cinema, Mono) and four accent palettes that repaint the whole app live.' },
      { icon: '♥', text: 'My List and Continue Watching — add titles from any card, resume where you left off.' },
      { icon: '⏵', text: 'Player upgrades: resume, playback speed, quality cap, captions, picture-in-picture and keyboard shortcuts.' },
      { icon: '⚡', text: 'Lite mode drops the WebGL backdrops for slow devices and metered connections.' },
      { icon: '⌘', text: 'The command palette now runs app commands, not just navigation.' },
    ],
  },
  {
    version: '1.4.0',
    date: '13 Dec 2026',
    title: 'Navigation system',
    items: [
      { icon: '◇', text: 'Five-tab shell with a gooey morphing indicator and View Transitions.' },
      { icon: '#', text: 'Hash deep links (#/plans), 1–5 shortcuts, Alt + ←/→ and swipe to change tab.' },
      { icon: '⌘', text: 'Fuzzy command palette over tabs, plans and the whole catalogue.' },
    ],
  },
  {
    version: '1.0.0',
    date: '12 Dec 2026',
    title: 'First release',
    items: [
      { icon: '✦', text: 'Nine React Bits components across hero, browse, plans, profiles and live TV.' },
      { icon: '$', text: 'Free tier with pre-roll ads, Standard and Premium ad-free plans.' },
    ],
  },
];
