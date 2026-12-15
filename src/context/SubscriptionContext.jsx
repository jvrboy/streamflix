import React, { createContext, useContext, useState } from 'react';

const SubscriptionContext = createContext(null);

export function SubscriptionProvider({ children }) {
  const [tier, setTier] = useState('free');
  const [profile, setProfile] = useState('Guest');
  const [profileHandle, setProfileHandle] = useState('guest');
  const [kids, setKids] = useState(false);

  const value = {
    tier,
    setTier,
    profile,
    setProfile,
    profileHandle,
    setProfileHandle,
    kids,
    setKids,
    showAds: tier === 'free',
    maxQuality: tier === 'premium' ? '4K' : tier === 'standard' ? '1080p' : '720p',
  };

  return <SubscriptionContext.Provider value={value}>{children}</SubscriptionContext.Provider>;
}

export const useSubscription = () => {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) throw new Error('useSubscription must be used inside SubscriptionProvider');
  return ctx;
};
