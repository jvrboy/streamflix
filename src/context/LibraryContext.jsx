import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, getDeviceId } from '../lib/api';

const STORAGE_KEY = 'streamflix.library.v1';
const CHANNEL = 'streamflix-library';

const EMPTY = { list: [], progress: {}, updated: {}, downloads: {}, ratings: {}, collections: [], queue: [] };

const LibraryContext = createContext(null);

function load() {
  if (typeof window === 'undefined') return EMPTY;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw);
    return {
      list: Array.isArray(parsed.list) ? parsed.list : [],
      progress: parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : {},
      updated: parsed.updated && typeof parsed.updated === 'object' ? parsed.updated : {},
      downloads: parsed.downloads && typeof parsed.downloads === 'object' ? parsed.downloads : {},
      ratings: parsed.ratings && typeof parsed.ratings === 'object' ? parsed.ratings : {},
      collections: Array.isArray(parsed.collections) ? parsed.collections : [],
      queue: Array.isArray(parsed.queue) ? parsed.queue : [],
    };
  } catch (error) {
    return EMPTY;
  }
}

export function LibraryProvider({ children }) {
  const [state, setState] = useState(load);
  const channelRef = useRef(null);
  const remoteRef = useRef(false);

  // My List syncs to the server watchlist (device-scoped). On load we merge the
  // server's rows into the local list (offline additions survive); every toggle
  // then pushes to /api/v1/watchlist. Failures surface as syncError — never a
  // silent fake "saved".
  const [syncError, setSyncError] = useState(null);
  useEffect(() => {
    let alive = true;
    api
      .watchlist(getDeviceId())
      .then((data) => {
        if (!alive) return;
        setSyncError(null);
        const ids = (data.items || []).map((item) => item.title_id);
        setState((current) => {
          const merged = [...new Set([...current.list, ...ids])];
          return merged.length === current.list.length ? current : { ...current, list: merged };
        });
      })
      .catch(() => {
        if (alive) setSyncError('watchlist');
      });
    return () => {
      alive = false;
    };
  }, []);

  const pushWatchlist = useCallback((id, present) => {
    const device = getDeviceId();
    const call = present ? api.addWatchlist(device, id) : api.removeWatchlist(device, id);
    call.then(() => setSyncError(null)).catch(() => setSyncError('watchlist'));
  }, []);


  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      /* ignore */
    }
    if (remoteRef.current) {
      remoteRef.current = false;
      return;
    }
    channelRef.current?.postMessage({ type: 'library', value: state });
  }, [state]);

  // keep My List and watch progress in sync across tabs
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const channel = new BroadcastChannel(CHANNEL);
    channelRef.current = channel;
    channel.onmessage = (event) => {
      if (event.data?.type !== 'library' || !event.data.value) return;
      remoteRef.current = true;
      setState(current => ({ ...current, ...event.data.value }));
    };
    return () => {
      channelRef.current = null;
      channel.close();
    };
  }, []);

  const toggle = useCallback(
    (id) => {
      const listed = state.list.includes(id);
      setState((current) => {
        const has = current.list.includes(id);
        return {
          ...current,
          list: has ? current.list.filter((x) => x !== id) : [...current.list, id],
          updated: { ...current.updated, [id]: Date.now() },
        };
      });
      pushWatchlist(id, !listed);
    },
    [state.list, pushWatchlist]
  );

  const has = useCallback((id) => state.list.includes(id), [state.list]);

  const setProgress = useCallback((id, ratio) => {
    if (!id) return;
    setState(current => {
      const next = { ...current.progress };
      if (!ratio || ratio < 0.01) delete next[id];
      else next[id] = Math.min(1, ratio);
      return { ...current, progress: next, updated: { ...current.updated, [id]: Date.now() } };
    });
  }, []);

  const clearProgress = useCallback(() => {
    setState(current => ({ ...current, progress: {} }));
  }, []);

  const clearList = useCallback(() => {
    state.list.forEach((id) => pushWatchlist(id, false));
    setState((current) => ({ ...current, list: [] }));
  }, [state.list, pushWatchlist]);

  /* ── watch queue ──────────────────────────────────────────────── */
  const queueAdd = useCallback((id) => {
    if (!id) return;
    setState(current => (
      current.queue.includes(id) ? current : { ...current, queue: [...current.queue, id] }
    ));
  }, []);

  const queueRemove = useCallback((id) => {
    setState(current => ({ ...current, queue: current.queue.filter(entry => entry !== id) }));
  }, []);

  const queueMove = useCallback((id, direction) => {
    setState(current => {
      const index = current.queue.indexOf(id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.queue.length) return current;
      const next = [...current.queue];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...current, queue: next };
    });
  }, []);

  const queueClear = useCallback(() => setState(current => ({ ...current, queue: [] })), []);

  const clearAll = useCallback(() => setState(EMPTY), []);

  /* ── downloads (simulated transfer, real state machine) ───────── */
  const startDownload = useCallback((id, quality = '1080p') => {
    if (!id) return;
    setState(current => {
      const existing = current.downloads[id];
      if (existing && existing.state !== 'cancelled') return current;
      return {
        ...current,
        downloads: {
          ...current.downloads,
          [id]: { pct: 0, state: 'downloading', quality, startedAt: Date.now() },
        },
      };
    });
  }, []);

  const pauseDownload = useCallback((id) => {
    setState(current => {
      const item = current.downloads[id];
      if (!item || item.state !== 'downloading') return current;
      return { ...current, downloads: { ...current.downloads, [id]: { ...item, state: 'paused' } } };
    });
  }, []);

  const resumeDownload = useCallback((id) => {
    setState(current => {
      const item = current.downloads[id];
      if (!item || item.state !== 'paused') return current;
      return { ...current, downloads: { ...current.downloads, [id]: { ...item, state: 'downloading' } } };
    });
  }, []);

  const removeDownload = useCallback((id) => {
    setState(current => {
      const next = { ...current.downloads };
      delete next[id];
      return { ...current, downloads: next };
    });
  }, []);

  const clearDownloads = useCallback(() => {
    setState(current => ({ ...current, downloads: {} }));
  }, []);

  /** rate(itemId, 'up' | 'down' | null) — null clears the rating. */
  const rate = useCallback((itemId, value) => {
    setState(current => {
      const next = { ...current.ratings };
      if (!value || next[itemId] === value) delete next[itemId];
      else next[itemId] = value;
      return { ...current, ratings: next };
    });
  }, []);

  const clearRatings = useCallback(() => {
    setState(current => ({ ...current, ratings: {} }));
  }, []);

  /* ── collections ─────────────────────────────────────────────── */
  const newId = () => `col-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const createCollection = useCallback((name) => {
    const clean = String(name || '').trim().slice(0, 40);
    if (!clean) return null;
    const id = newId();
    setState(current => ({
      ...current,
      collections: [...current.collections, { id, name: clean, items: [], createdAt: Date.now() }],
    }));
    return id;
  }, []);

  const renameCollection = useCallback((id, name) => {
    const clean = String(name || '').trim().slice(0, 40);
    if (!clean) return;
    setState(current => ({
      ...current,
      collections: current.collections.map(col => (col.id === id ? { ...col, name: clean } : col)),
    }));
  }, []);

  const deleteCollection = useCallback((id) => {
    setState(current => ({ ...current, collections: current.collections.filter(col => col.id !== id) }));
  }, []);

  const toggleInCollection = useCallback((id, titleId) => {
    setState(current => ({
      ...current,
      collections: current.collections.map(col => {
        if (col.id !== id) return col;
        const has = col.items.includes(titleId);
        return { ...col, items: has ? col.items.filter(x => x !== titleId) : [...col.items, titleId] };
      }),
    }));
  }, []);

  const clearCollections = useCallback(() => {
    setState(current => ({ ...current, collections: [] }));
  }, []);

  /** replace the whole library blob (backup restore) */
  const importData = useCallback((payload) => {
    if (!payload || typeof payload !== 'object') return false;
    const safe = {
      list: Array.isArray(payload.list) ? payload.list : [],
      progress: payload.progress && typeof payload.progress === 'object' ? payload.progress : {},
      updated: payload.updated && typeof payload.updated === 'object' ? payload.updated : {},
      downloads: payload.downloads && typeof payload.downloads === 'object' ? payload.downloads : {},
      ratings: payload.ratings && typeof payload.ratings === 'object' ? payload.ratings : {},
      collections: Array.isArray(payload.collections) ? payload.collections : [],
    };
    setState(safe);
    return true;
  }, []);

  const snapshot = useCallback(
    () => ({
      list: state.list,
      progress: state.progress,
      updated: state.updated,
      downloads: state.downloads,
      ratings: state.ratings,
      collections: state.collections,
    }),
    [state]
  );

  // advance every in-flight transfer twice a second
  useEffect(() => {
    const timer = setInterval(() => {
      setState(current => {
        const entries = Object.entries(current.downloads);
        if (!entries.some(([, d]) => d.state === 'downloading')) return current;
        const next = { ...current.downloads };
        entries.forEach(([id, download]) => {
          if (download.state !== 'downloading') return;
          const pct = Math.min(100, download.pct + 3 + Math.random() * 7);
          next[id] = { ...download, pct, state: pct >= 100 ? 'ready' : 'downloading' };
        });
        return { ...current, downloads: next };
      });
    }, 550);
    return () => clearInterval(timer);
  }, []);

  const value = useMemo(
    () => ({
      list: state.list,
      progress: state.progress,
      updated: state.updated,
      downloads: state.downloads,
      ratings: state.ratings,
      ratedCount: Object.keys(state.ratings).length,
      collections: state.collections,
      collectionCount: state.collections.length,
      queue: state.queue,
      queueCount: state.queue.length,
      syncError,
      queueAdd,
      queueRemove,
      queueMove,
      queueClear,
      createCollection,
      renameCollection,
      deleteCollection,
      toggleInCollection,
      clearCollections,
      importData,
      snapshot,
      rate,
      clearRatings,
      count: state.list.length,
      downloadCount: Object.keys(state.downloads).length,
      readyCount: Object.values(state.downloads).filter(d => d.state === 'ready').length,
      toggle,
      has,
      setProgress,
      clearProgress,
      clearList,
      clearAll,
      startDownload,
      pauseDownload,
      resumeDownload,
      removeDownload,
      clearDownloads,
    }),
    [
      state,
      syncError,
      toggle,
      has,
      setProgress,
      clearProgress,
      clearList,
      clearAll,
      startDownload,
      pauseDownload,
      resumeDownload,
      removeDownload,
      clearDownloads,
      rate,
      clearRatings,
      createCollection,
      renameCollection,
      deleteCollection,
      toggleInCollection,
      clearCollections,
      importData,
      snapshot,
      queueAdd,
      queueRemove,
      queueMove,
      queueClear,
    ]
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export const useLibrary = () => {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used inside LibraryProvider');
  return ctx;
};
