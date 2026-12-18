import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { toCatalogItem, toComingSoonItem } from '../data/catalog';

// Real catalogue: titles, coming-soon slate, episodes and honest stats from
// /api/v1/catalog + /api/v1/stats. No hardcoded rows anywhere.
const CatalogContext = createContext(null);

export function CatalogProvider({ children }) {
  const [catalog, setCatalog] = useState(null); // null = still loading
  const [comingSoon, setComingSoon] = useState([]);
  const [episodes, setEpisodes] = useState([]);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [catalogData, statsData] = await Promise.all([api.catalog(), api.stats()]);
      setCatalog((catalogData.featured || []).map(toCatalogItem).filter(Boolean));
      setComingSoon((catalogData.coming_soon || []).map(toComingSoonItem).filter(Boolean));
      setEpisodes(catalogData.episodes || []);
      setStats(statsData);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const value = useMemo(() => {
    const genres = catalog ? [...new Set(catalog.map((item) => item.genre))].sort() : [];
    return {
      catalog,
      featured: catalog, // the featured slate is the catalogue
      comingSoon,
      episodes,
      stats,
      genres,
      loading: !catalog && !error,
      error,
      reload: load,
    };
  }, [catalog, comingSoon, episodes, stats, error, load]);

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export const useCatalog = () => {
  const ctx = useContext(CatalogContext);
  if (!ctx) throw new Error('useCatalog must be used inside CatalogProvider');
  return ctx;
};
