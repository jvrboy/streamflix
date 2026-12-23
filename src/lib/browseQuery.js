// Server-side browse query: genre / kind / search / sorting run as real SQL
// in /api/v1/catalog (debounced here so dragging the genre wheel does not
// hammer the backend). Honest loading + error states; the last good grid
// stays visible while the next one loads.
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { toCatalogItem } from '../data/catalog';

export function useBrowseQuery(filters) {
  const key = JSON.stringify(filters || {});
  const [state, setState] = useState({ rows: [], loading: true, error: null });
  const attempt = useRef(0);

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      setState((current) => ({ ...current, loading: true, error: null }));
      api
        .catalog(filters)
        .then((data) => {
          if (!alive) return;
          const rows = ((data && data.featured) || []).map(toCatalogItem).filter(Boolean);
          setState({ rows, loading: false, error: null });
        })
        .catch((error) => {
          if (!alive) return;
          setState((current) => ({ rows: current.rows, loading: false, error }));
        });
    }, 220);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const retry = () => {
    attempt.current += 1;
    setState((current) => ({ ...current, loading: true, error: null }));
    api
      .catalog(filters)
      .then((data) => {
        const rows = ((data && data.featured) || []).map(toCatalogItem).filter(Boolean);
        setState({ rows, loading: false, error: null });
      })
      .catch((error) => setState((current) => ({ rows: current.rows, loading: false, error })));
  };

  return { ...state, retry };
}
