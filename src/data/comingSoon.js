/**
 * Coming-soon slate.
 *
 * Dates are fixed (not relative to "now") so the countdown is deterministic
 * for screenshots and tests. Each entry borrows its poster/title from the
 * catalogue via `id`, so the artwork always stays in sync.
 */
export const COMING_SOON = [
  {
    id: 'title-6',
    title: 'Brim: Night Shift',
    tag: 'Season 2 drops',
    release: '2026-12-20T18:00:00+02:00',
    blurb: 'Six new cases, one long night.',
  },
  {
    id: 'title-3',
    title: 'Liquid Metal II',
    tag: 'Film premiere',
    release: '2026-12-27T19:00:00+02:00',
    blurb: 'The alloy learns to remember.',
  },
  {
    id: 'title-9',
    title: 'Obsidian: Deep Cut',
    tag: 'Special',
    release: '2027-01-09T20:00:00+02:00',
    blurb: 'An hour of footage that was never meant to leave the vault.',
  },
  {
    id: 'title-7',
    title: 'Three Forms',
    tag: 'Animated feature',
    release: '2027-01-17T17:00:00+02:00',
    blurb: 'A shape-shifter tries on every body it can borrow.',
  },
];

/** "in 5d 4h" / "in 3h 12m" / "in 8m" — always short enough for a chip. */
export function countdown(iso, now = Date.now()) {
  const target = new Date(iso).getTime();
  const diff = target - now;
  if (!Number.isFinite(diff)) return '';
  if (diff <= 0) return 'Out now';
  const mins = Math.floor(diff / 60000);
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const rest = mins % 60;
  if (days > 0) return `in ${days}d ${hours}h`;
  if (hours > 0) return `in ${hours}h ${rest}m`;
  return `in ${Math.max(rest, 1)}m`;
}
