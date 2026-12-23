// "Because you watched …" — real computation, no fake data.
// Signed-in users get the server's version (/api/v1/recommendations — genre
// overlap over the account's watch history); guests get the same arithmetic
// computed locally from this device's watch positions. Both use real viewing
// data only; with no history there is no row.
import { useEffect, useState } from 'react';
import { api } from './api';
import { toCatalogItem } from '../data/catalog';

const WATCHED_THRESHOLD = 0.05;

/**
 * Pure local computation: the most recently watched title is the "source",
 * unwatched titles are ranked by how many of the watched titles share their
 * genre.
 */
export function computeBecauseYouWatched(catalog = [], progress = {}, updated = {}) {
  const watched = catalog.filter((item) => (progress[item.id] || 0) > WATCHED_THRESHOLD);
  if (!watched.length) return { source: null, items: [] };
  const byGenre = {};
  watched.forEach((item) => {
    byGenre[item.genre] = (byGenre[item.genre] || 0) + 1;
  });
  const source = [...watched].sort((a, b) => (updated[b.id] || 0) - (updated[a.id] || 0))[0];
  const items = catalog
    .filter((item) => (progress[item.id] || 0) <= WATCHED_THRESHOLD)
    .map((item) => ({ item, score: byGenre[item.genre] || 0 }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title))
    .slice(0, 12)
    .map((entry) => entry.item);
  return { source, items };
}

/**
 * Hook: the recommendation row for the Home tab. For signed-in users the
 * server computes it from the account history; if that call fails we fall
 * back to the local computation (still real data — this device's positions).
 * Guests always use the local computation.
 */
export function useBecauseYouWatched(catalog, progress, updated, user) {
  const [remote, setRemote] = useState(null);

  useEffect(() => {
    if (!user) {
      setRemote(null);
      return undefined;
    }
    let alive = true;
    api
      .recommendations()
      .then((data) => {
        if (!alive) return;
        const source = data && data.source ? data.source : null;
        const items = ((data && data.items) || []).map(toCatalogItem).filter(Boolean);
        setRemote({ source, items });
      })
      .catch(() => {
        if (alive) setRemote(null); // fall back to the local computation below
      });
    return () => {
      alive = false;
    };
  }, [user && user.id]);

  const local = computeBecauseYouWatched(catalog || [], progress || {}, updated || {});
  if (user && remote) {
    return { source: remote.source, items: remote.items, computed: 'server' };
  }
  return { ...local, computed: 'device' };
}
