import React from 'react';

/**
 * StreamFlix icon set — 24px grid, 1.75 stroke, round joins.
 * Rendered inline so it inherits currentColor, scales cleanly and needs no
 * network requests (works inside the sandboxed preview and offline).
 */
const PATHS = {
  home: <><path d="M3 10.6 12 3.5l9 7.1" /><path d="M5.5 9.6V20h13V9.6" /><path d="M9.9 20v-5.6h4.2V20" /></>,
  browse: <><rect x="3.2" y="3.2" width="7.4" height="7.4" rx="1.8" /><rect x="13.4" y="3.2" width="7.4" height="7.4" rx="1.8" /><rect x="3.2" y="13.4" width="7.4" height="7.4" rx="1.8" /><rect x="13.4" y="13.4" width="7.4" height="7.4" rx="1.8" /></>,
  plans: <><path d="M12 3.4 3.6 8.1l8.4 4.7 8.4-4.7-8.4-4.7Z" /><path d="m4.6 12.4 7.4 4.1 7.4-4.1" /><path d="m4.6 16.7 7.4 4.1 7.4-4.1" /></>,
  profiles: <><circle cx="9.2" cy="8.4" r="3.4" /><path d="M2.8 20.2c0-3.4 2.9-5.5 6.4-5.5s6.4 2.1 6.4 5.5" /><path d="M16.2 5.6a3 3 0 0 1 0 5.6" /><path d="M18.1 20.2c0-2.4-.8-3.9-2.4-4.7" /></>,
  live: <><circle cx="12" cy="12" r="2.6" /><path d="M7.8 7.8a6 6 0 0 0 0 8.4" /><path d="M16.2 16.2a6 6 0 0 0 0-8.4" /><path d="M5 5a10 10 0 0 0 0 14" /><path d="M19 19a10 10 0 0 0 0-14" /></>,
  story: <><path d="M4 19V6.5" /><path d="M4 19h16" /><path d="M8 19v-5.4" /><path d="M12.3 19V9.2" /><path d="M16.6 19v-7.6" /><path d="m7.4 9.6 4-3.2 3 2.2 4.4-4" /></>,
  search: <><circle cx="10.8" cy="10.8" r="6.4" /><path d="m15.6 15.6 4 4" /></>,
  dice: <><rect x="3.4" y="3.4" width="17.2" height="17.2" rx="4" /><circle cx="8.6" cy="8.6" r="1.15" fill="currentColor" stroke="none" /><circle cx="15.4" cy="8.6" r="1.15" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none" /><circle cx="8.6" cy="15.4" r="1.15" fill="currentColor" stroke="none" /><circle cx="15.4" cy="15.4" r="1.15" fill="currentColor" stroke="none" /></>,
  bookmark: <><path d="M6.2 3.6h11.6v17l-5.8-4.2-5.8 4.2v-17Z" /></>,
  bookmarkFilled: <><path d="M6.2 3.6h11.6v17l-5.8-4.2-5.8 4.2v-17Z" fill="currentColor" /></>,
  download: <><path d="M12 3.6v11.2" /><path d="m7.6 10.6 4.4 4.4 4.4-4.4" /><path d="M4.4 20.2h15.2" /></>,
  bell: <><path d="M18 15.6V10a6 6 0 1 0-12 0v5.6L4.4 18h15.2L18 15.6Z" /><path d="M9.6 21a2.6 2.6 0 0 0 4.8 0" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 14.2a7.6 7.6 0 0 0 0-4.4l1.8-1.3-1.9-3.3-2 .9a7.7 7.7 0 0 0-3.8-2.2L13.1 2h-2.2l-.4 1.9a7.7 7.7 0 0 0-3.8 2.2l-2-.9L2.8 8.5l1.8 1.3a7.6 7.6 0 0 0 0 4.4l-1.8 1.3 1.9 3.3 2-.9a7.7 7.7 0 0 0 3.8 2.2l.4 1.9h2.2l.4-1.9a7.7 7.7 0 0 0 3.8-2.2l2 .9 1.9-3.3-1.8-1.3Z" /></>,
  party: <><circle cx="8.6" cy="8" r="3.2" /><path d="M2.8 19.4c0-3.1 2.6-5 5.8-5 1.2 0 2.3.3 3.2.9" /><path d="M17.4 14.2v5.4" /><path d="M14.7 16.9h5.4" /></>,
  collections: <><path d="M3.6 7.2a2 2 0 0 1 2-2h3.1l1.9 2.2h6.2a2 2 0 0 1 2 2v8.4a2 2 0 0 1-2 2H5.6a2 2 0 0 1-2-2V7.2Z" /><path d="M12 11.6v5" /><path d="M9.5 14.1h5" /></>,
  play: <><path d="M8.2 5.4 19 12 8.2 18.6V5.4Z" fill="currentColor" stroke="none" /></>,
  pause: <><rect x="7" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none" /><rect x="13.4" y="5" width="3.6" height="14" rx="1.2" fill="currentColor" stroke="none" /></>,
  plus: <><path d="M12 5.4v13.2" /><path d="M5.4 12h13.2" /></>,
  check: <><path d="m4.8 12.6 4.6 4.6L19.2 7" /></>,
  thumbsUp: <><path d="M7.4 10.6 11 4.2c.7-1.2 2.4-.7 2.4.7v4h5.1a2 2 0 0 1 2 2.4l-1.3 6a2 2 0 0 1-2 1.6H7.4" /><path d="M7.4 10.6H3.6v9.3h3.8v-9.3Z" /></>,
  thumbsDown: <><path d="M16.6 13.4 13 19.8c-.7 1.2-2.4.7-2.4-.7v-4H5.5a2 2 0 0 1-2-2.4l1.3-6a2 2 0 0 1 2-1.6h9.8" /><path d="M16.6 13.4h3.8V4.1h-3.8v9.3Z" /></>,
  close: <><path d="m6.4 6.4 11.2 11.2" /><path d="M17.6 6.4 6.4 17.6" /></>,
  pencil: <><path d="M4.4 19.6h3.4L19 8.4a2.3 2.3 0 0 0-3.3-3.3L4.4 16.2v3.4Z" /><path d="m14.6 6.2 3.2 3.2" /></>,
  trash: <><path d="M4.6 7h14.8" /><path d="M9.4 7V4.8h5.2V7" /><path d="M6.6 7l.9 12.2h9l.9-12.2" /><path d="M10.4 10.6v6" /><path d="M13.6 10.6v6" /></>,
  layers: <><rect x="3.4" y="4.4" width="17.2" height="5.2" rx="1.6" /><rect x="3.4" y="12.2" width="17.2" height="7.4" rx="1.6" /></>,
  sparkle: <><path d="M12 3.6l1.7 4.9 4.9 1.7-4.9 1.7L12 16.8l-1.7-4.9-4.9-1.7 4.9-1.7L12 3.6Z" /><path d="M18.4 16.2l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" /></>,
  gift: <><rect x="3.4" y="9" width="17.2" height="4.2" rx="1.2" /><path d="M5 13.2v6.4a1.4 1.4 0 0 0 1.4 1.4h11.2a1.4 1.4 0 0 0 1.4-1.4v-6.4" /><path d="M12 9v12" /><path d="M12 9C10.8 5.6 9.6 4.4 8.2 4.6 6.6 4.8 6 6.9 7.4 7.9 8.4 8.6 10.2 9 12 9Z" /><path d="M12 9c1.2-3.4 2.4-4.6 3.8-4.4 1.6.2 2.2 2.3.8 3.3-.9.7-2.7 1.1-4.6 1.1Z" /></>,
  clock: <><circle cx="12" cy="12" r="8.4" /><path d="M12 7.4V12l3.2 2" /></>,
  arrowRight: <><path d="M4.6 12h14.2" /><path d="m13.4 6.6 5.4 5.4-5.4 5.4" /></>,
  fullscreen: <><path d="M4.4 9V4.4H9" /><path d="M15 4.4h4.6V9" /><path d="M19.6 15v4.6H15" /><path d="M9 19.6H4.4V15" /></>,
  volume: <><path d="M4.4 9.6h3.2L12 5.8v12.4l-4.4-3.8H4.4V9.6Z" /><path d="M15.4 9.2a4 4 0 0 1 0 5.6" /><path d="M17.8 6.8a7.4 7.4 0 0 1 0 10.4" /></>,
  captions: <><rect x="3.2" y="5.2" width="17.6" height="13.6" rx="2.4" /><path d="M10 10.4a2.4 2.4 0 1 0 0 3.2" /><path d="M16.4 10.4a2.4 2.4 0 1 0 0 3.2" /></>,
  volumeOff: <><path d="M4.4 9.6h3.2L12 5.8v12.4l-4.4-3.8H4.4V9.6Z" /><path d="m15.6 9.8 4.6 4.4" /><path d="m20.2 9.8-4.6 4.4" /></>,
  skipBack: <><path d="M4.6 8.6V4.4" /><path d="M4.6 8.6h4.2" /><path d="M4.9 8.7a8 8 0 1 1-1.4 4.3" /><path d="m9.8 10.2-2.4 1.9" /><path d="m7.4 12.1 2.4 1.9" /></>,
  skipForward: <><path d="M19.4 8.6V4.4" /><path d="M19.4 8.6h-4.2" /><path d="M19.1 8.7a8 8 0 1 0 1.4 4.3" /><path d="m14.2 10.2 2.4 1.9" /><path d="m16.6 12.1-2.4 1.9" /></>,
  pip: <><rect x="2.8" y="4.6" width="18.4" height="14.8" rx="2.4" /><rect x="12.2" y="11.4" width="7" height="6.2" rx="1.4" /></>,
  help: <><circle cx="12" cy="12" r="8.6" /><path d="M9.7 9.4a2.4 2.4 0 1 1 3.5 2.2c-.8.4-1.2 1-1.2 1.9" /><circle cx="12" cy="16.6" r="1" fill="currentColor" stroke="none" /></>,
  mic: <><rect x="9.2" y="3.2" width="5.6" height="10.6" rx="2.8" /><path d="M5.6 11.2a6.4 6.4 0 0 0 12.8 0" /><path d="M12 17.6V21" /><path d="M9 21h6" /></>,
  queue: <><path d="M3.6 7.2h11" /><path d="M3.6 12h11" /><path d="M3.6 16.8h7.4" /><path d="M17.4 10.4v7.4" /><path d="m14.6 15.2 2.8 2.8 2.8-2.8" /></>,
  chevronUp: <><path d="m6 14.5 6-6 6 6" /></>,
  chevronDown: <><path d="m6 9.5 6 6 6-6" /></>,
  film: <><rect x="2.8" y="5.2" width="18.4" height="13.6" rx="2.2" /><path d="M7.4 5.2v13.6" /><path d="M16.6 5.2v13.6" /><path d="M2.8 9.6h4.6" /><path d="M2.8 14.4h4.6" /><path d="M16.6 9.6h4.6" /><path d="M16.6 14.4h4.6" /></>,
  share: <><circle cx="17.6" cy="5.8" r="2.8" /><circle cx="6.4" cy="12" r="2.8" /><circle cx="17.6" cy="18.2" r="2.8" /><path d="m9 10.7 6.1-3.4" /><path d="m9 13.3 6.1 3.4" /></>,
  bellOff: <><path d="M18 15.6V10a6 6 0 0 0-9.2-5.1" /><path d="M6.2 7.9A6 6 0 0 0 6 10v5.6L4.4 18h13" /><path d="M9.6 21a2.6 2.6 0 0 0 4.8 0" /><path d="m3.4 3.4 17.2 17.2" /></>,
  refresh: <><path d="M19.4 11.4a7.5 7.5 0 1 0-1.6 5.2" /><path d="M19.9 5.6v5.6h-5.6" /></>,
  shrink: <><path d="M9.4 4.4v5H4.4" /><path d="M14.6 4.4v5h5" /><path d="M19.6 14.6h-5v5" /><path d="M9.4 14.6h-5v5" /></>,
  minimize: <><path d="M5 12h14" /><path d="M5 17.4h9" /></>,
  users: <><circle cx="12" cy="8.4" r="3.4" /><path d="M5.4 20.2c0-3.4 2.9-5.5 6.6-5.5s6.6 2.1 6.6 5.5" /></>,
  lock: <><rect x="4.6" y="10.4" width="14.8" height="3.4" rx="1.4" /><rect x="4.6" y="10.4" width="14.8" height="9.8" rx="2.2" /><path d="M8.2 10.4V7.8a3.8 3.8 0 0 1 7.6 0v2.6" /></>,
  card: <><rect x="2.8" y="5.2" width="18.4" height="13.6" rx="2.6" /><path d="M2.8 10h18.4" /></>,
  tv: <><rect x="2.8" y="6.2" width="18.4" height="12.6" rx="2.4" /><path d="m8.6 2.8 3.4 3.4 3.4-3.4" /></>,
};

export default function Icon({ name, size = 18, stroke = 1.75, className = '', title, ...rest }) {
  const path = PATHS[name];
  if (!path) return null;
  return (
    <svg
      className={`icon ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      focusable="false"
      {...rest}
    >
      {title && <title>{title}</title>}
      {path}
    </svg>
  );
}

export const ICON_NAMES = Object.keys(PATHS);
