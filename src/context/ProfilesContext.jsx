import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getDeviceId } from '../lib/api';

// Real profiles, per device, from /api/v1/profiles. PINs are created, stored
// (bcrypt-hashed server-side) and verified through the API — there is no
// default PIN and no local copy of any secret.
const ProfilesContext = createContext(null);
const ACTIVE_KEY = 'streamflix.profile.v1';

export function ProfilesProvider({ children }) {
  const deviceId = getDeviceId();
  const [profiles, setProfiles] = useState(null); // null = still loading
  const [error, setError] = useState(null);
  const [activeId, setActiveId] = useState(() => {
    try {
      return window.localStorage.getItem(ACTIVE_KEY) || null;
    } catch (err) {
      return null;
    }
  });

  const apply = useCallback((rows) => {
    setProfiles(rows);
    setActiveId((current) => {
      if (current && rows.some((p) => p.id === current)) return current;
      const next = rows.length ? rows[0].id : null;
      try {
        if (next) window.localStorage.setItem(ACTIVE_KEY, next);
        else window.localStorage.removeItem(ACTIVE_KEY);
      } catch (err) {
        /* ignore */
      }
      return next;
    });
  }, []);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const data = await api.profiles(deviceId);
      apply(data.profiles || []);
    } catch (err) {
      setError(err);
    }
  }, [apply, deviceId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const activate = useCallback((profile) => {
    if (!profile) return;
    setActiveId(profile.id);
    try {
      window.localStorage.setItem(ACTIVE_KEY, profile.id);
    } catch (err) {
      /* ignore */
    }
  }, []);

  const createProfile = useCallback(
    async ({ name, kid = false, pin = null, avatar }) => {
      const data = await api.createProfile({ device_id: deviceId, name, kid, pin, avatar });
      await refresh();
      return data.profile;
    },
    [deviceId, refresh]
  );

  const setPin = useCallback(
    async (profileId, pin) => {
      const data = await api.setPin(profileId, deviceId, pin);
      await refresh();
      return data.profile;
    },
    [deviceId, refresh]
  );

  const verifyPin = useCallback((profileId, pin) => api.verifyPin(profileId, deviceId, pin), [deviceId]);

  const value = useMemo(() => {
    const active = (profiles || []).find((p) => p.id === activeId) || null;
    return {
      deviceId,
      profiles,
      active,
      activeId: active ? active.id : null,
      profileName: active ? active.name : 'Guest',
      kids: !!(active && active.kid),
      loading: profiles === null && !error,
      error,
      refresh,
      activate,
      createProfile,
      setPin,
      verifyPin,
    };
  }, [profiles, activeId, error, refresh, activate, createProfile, setPin, verifyPin, deviceId]);

  return <ProfilesContext.Provider value={value}>{children}</ProfilesContext.Provider>;
}

export const useProfiles = () => {
  const ctx = useContext(ProfilesContext);
  if (!ctx) throw new Error('useProfiles must be used inside ProfilesProvider');
  return ctx;
};
