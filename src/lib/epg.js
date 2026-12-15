// Deterministic mini-EPG: six channels, back-to-back programmes derived from the
// catalogue. The grid is stable for a given day (same titles, same slots) and the
// "now playing" block walks forward as the clock does.
import { CATALOG } from '../data/catalog';

export const CHANNELS = [
  { id: 'sf1', name: 'StreamFlix One', glyph: '◉', color: '#e50914', tagline: 'Flagships all day' },
  { id: 'sf2', name: 'Noir', glyph: '◐', color: '#8b8b96', tagline: 'Black, white, tense' },
  { id: 'sf3', name: 'Neon', glyph: '◈', color: '#22d3ee', tagline: 'Sci-fi & animation' },
  { id: 'sf4', name: 'Laugh Track', glyph: '☺', color: '#facc15', tagline: 'Comedy back to back' },
  { id: 'sf5', name: 'After Dark', glyph: '☾', color: '#a855f7', tagline: '18+ after 21:00' },
  { id: 'sf6', name: 'Kids Zone', glyph: '☀', color: '#34d399', tagline: '7+ only, always' },
];

const DURATIONS = [30, 45, 60, 90];

/** tiny stable hash so a channel always shows the same line-up for a given day */
const hash = (value) => {
  let h = 2166136261;
  const text = String(value);
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
};

const dayKey = (date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

export function buildGuide(now = new Date()) {
  const day = dayKey(now);

  return CHANNELS.map((channel, channelIndex) => {
    const slots = [];
    const cursor = new Date(now);
    cursor.setMinutes(0, 0, 0);
    // two slots back so the grid always shows something that has started
    let start = cursor.getTime() - 60 * 60000;
    for (let slot = 0; slot < 7; slot += 1) {
      const seed = hash(`${day}-${channel.id}-${slot}`);
      const pool = CATALOG.filter(item => {
        if (channel.id === 'sf6') return Number(item.maturity) <= 7;
        if (channel.id === 'sf5') return Number(item.maturity) >= 16;
        if (channel.id === 'sf3') return ['Sci-Fi', 'Animation', 'Action'].includes(item.genre);
        if (channel.id === 'sf4') return item.genre === 'Comedy' || item.genre === 'Romance';
        if (channel.id === 'sf2') return ['Thriller', 'Horror', 'Drama'].includes(item.genre);
        return true;
      });
      const lineup = pool.length ? pool : CATALOG;
      const item = lineup[seed % lineup.length];
      const length = DURATIONS[(seed + channelIndex + slot) % DURATIONS.length];
      slots.push({
        id: `${channel.id}-${slot}`,
        item,
        start: start,
        end: start + length * 60000,
        minutes: length,
        live: start <= now.getTime() && start + length * 60000 > now.getTime(),
      });
      start += length * 60000;
    }
    return { ...channel, slots };
  });
}

export const clock = (ms) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
