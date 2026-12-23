import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getDeviceId } from '../lib/api';

// Auth state (AUTH-PATTERN). The backend is the single source of truth: on
// boot we ask /api/v1/auth/me; nothing is ever optimistically "logged in".
// Guests are the default state — browsing and playback stay fully public.
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null); // null = guest (or still booting)
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState(null); // network error only — 401 just means guest

  useEffect(() => {
    let alive = true;
    api.auth
      .me()
      .then((data) => {
        if (alive) setUser((data && data.user) || null);
      })
      .catch((err) => {
        // 401 = guest, that is the normal case; anything else is a service problem
        if (alive && err && err.status !== 401) setBootError(err);
      })
      .finally(() => {
        if (alive) setBooting(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  /** Sign in. The server merges this device's guest watchlist into the account. */
  const login = useCallback(async (email, password) => {
    const data = await api.auth.login({ email, password, device_id: getDeviceId() });
    setUser((data && data.user) || null);
    setBootError(null);
    return data;
  }, []);

  const register = useCallback(async ({ name, email, password }) => {
    const data = await api.auth.register({ name, email, password, device_id: getDeviceId() });
    setUser((data && data.user) || null);
    setBootError(null);
    return data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.auth.logout();
    } finally {
      setUser(null); // even if the network call failed, we are signed out locally
    }
  }, []);

  /** Update the account profile (name / avatar) — server-side, then locally. */
  const updateAccount = useCallback(async (payload) => {
    const data = await api.updateAccount(payload);
    setUser((data && data.user) || null);
    return data;
  }, []);

  const value = useMemo(
    () => ({
      user,
      booting,
      bootError,
      guest: !user,
      login,
      register,
      logout,
      updateAccount,
    }),
    [user, booting, bootError, login, register, logout, updateAccount]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
