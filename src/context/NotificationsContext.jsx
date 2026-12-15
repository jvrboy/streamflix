import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'streamflix.activity.v1';

const SEED = [
  {
    id: 'seed-1',
    icon: '✦',
    title: 'v2.2 is here',
    body: 'Downloads, kids mode and a notification feed.',
    at: Date.now() - 1000 * 60 * 4,
    read: false,
  },
  {
    id: 'seed-2',
    icon: '▶',
    title: 'New this week',
    body: 'Automaton and Liquid Metal are now streaming in 4K.',
    at: Date.now() - 1000 * 60 * 90,
    read: false,
  },
];

const NotificationsContext = createContext(null);

function load() {
  if (typeof window === 'undefined') return SEED;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return SEED;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : SEED;
  } catch (error) {
    return SEED;
  }
}

export function NotificationsProvider({ children }) {
  const [items, setItems] = useState(load);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 40)));
    } catch (error) {
      /* ignore */
    }
  }, [items]);

  const push = useCallback((title, body, icon = '•') => {
    setItems(current => [
      { id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, icon, title, body, at: Date.now(), read: false },
      ...current,
    ].slice(0, 40));
  }, []);

  const markAllRead = useCallback(() => {
    setItems(current => current.map(item => ({ ...item, read: true })));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const unread = items.filter(item => !item.read).length;

  const value = useMemo(
    () => ({ items, unread, push, markAllRead, clear }),
    [items, unread, push, markAllRead, clear]
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export const useNotifications = () => {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationsProvider');
  return ctx;
};
