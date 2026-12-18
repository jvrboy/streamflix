// Live EPG — the real schedule from /api/v1/epg (rows in sf_schedule, joined
// with sf_titles). The backend keeps 14 days of deterministic slots warm and
// backfills missing days server-side; this module just fetches, maps and
// caches, and computes "live" from the clock like the guide always did.
import { useEffect, useState } from 'react';
import { api } from './api';

let cache = { data: null, at: 0, promise: null };
const FRESH_MS = 10 * 60 * 1000; // refetch at most every 10 minutes

/** Map the API payload to the guide shape TvGuide renders. */
export function mapEpg(payload) {
  const channels = (payload.channels || []).map((ch) => ({
    id: ch.id,
    name: ch.name,
    glyph: ch.glyph,
    color: ch.color,
    tagline: ch.tagline,
    slots: (ch.slots || []).map((slot) => {
      const start = Date.parse(slot.starts_at);
      return {
        id: slot.id,
        titleId: slot.title_id,
        // enough to open the title; App resolves the full catalogue row by id
        item: {
          id: slot.title_id,
          title: slot.title,
          genre: slot.genre,
          maturity: slot.maturity,
          src: slot.poster,
          alt: slot.title,
          year: slot.year,
        },
        start,
        end: start + slot.duration_min * 60000,
        minutes: slot.duration_min,
      };
    }),
  }));
  return { days: payload.days || [], channels };
}

export async function fetchEpg(force = false) {
  if (!force && cache.data && Date.now() - cache.at < FRESH_MS) return cache.data;
  if (!force && cache.promise) return cache.promise;
  cache.promise = api
    .epg()
    .then((payload) => {
      cache.data = mapEpg(payload);
      cache.at = Date.now();
      return cache.data;
    })
    .finally(() => {
      cache.promise = null;
    });
  return cache.promise;
}

/** The programme a channel is airing right now (null between fetches). */
export function liveSlot(channel, now = Date.now()) {
  if (!channel) return null;
  return channel.slots.find((slot) => slot.start <= now && slot.end > now) || null;
}

/**
 * React hook: one fetch per mount (shared through the module cache), honest
 * loading + error states, and a manual reload.
 */
export function useEpg() {
  const [state, setState] = useState(() => ({
    guide: cache.data,
    loading: !cache.data,
    error: null,
  }));

  useEffect(() => {
    let alive = true;
    if (!cache.data) setState({ guide: null, loading: true, error: null });
    fetchEpg()
      .then((guide) => {
        if (alive) setState({ guide, loading: false, error: null });
      })
      .catch((error) => {
        if (alive) setState((prev) => ({ guide: prev.guide, loading: false, error }));
      });
    return () => {
      alive = false;
    };
  }, []);

  const reload = () =>
    fetchEpg(true)
      .then((guide) => setState({ guide, loading: false, error: null }))
      .catch((error) => setState((prev) => ({ guide: prev.guide, loading: false, error })));

  return { ...state, reload };
}

export const clock = (ms) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
