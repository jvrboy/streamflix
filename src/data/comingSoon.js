/**
 * "in 5d 4h" / "in 3h 12m" / "in 8m" — always short enough for a chip.
 * The coming-soon slate itself is served by /api/v1/catalog (coming_soon).
 */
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
