import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const STORAGE_KEY = 'streamflix.party.v1';
const CHANNEL = 'streamflix-party';
const PRESENCE_MS = 45000;

const PartyContext = createContext(null);

const randomId = () => Math.random().toString(36).slice(2, 10);
const makeCode = () => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
};

const readParty = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
};

const writeParty = (party) => {
  try {
    if (party) localStorage.setItem(STORAGE_KEY, JSON.stringify(party));
    else localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    /* storage disabled */
  }
};

export function PartyProvider({ children }) {
  const selfId = useRef(randomId());
  const channelRef = useRef(null);
  const [party, setParty] = useState(readParty);
  const [members, setMembers] = useState([]);
  const [reactions, setReactions] = useState([]);
  const [identity, setIdentity] = useState({ name: 'Guest', handle: 'guest', avatarUrl: '' });

  // keep a stable broadcast channel
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const channel = new BroadcastChannel(CHANNEL);
    channelRef.current = channel;
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, []);

  const send = useCallback((message) => {
    channelRef.current?.postMessage({ ...message, from: selfId.current, at: Date.now() });
  }, []);

  const setSelf = useCallback((next) => {
    setIdentity(current => (current.handle === next.handle && current.name === next.name ? current : next));
  }, []);

  // ── presence heartbeat ───────────────────────────────────────────
  useEffect(() => {
    if (!party) {
      setMembers([]);
      return undefined;
    }
    const announce = () => send({ type: 'presence', party: party.code, member: { ...identity, id: selfId.current } });
    announce();
    const timer = setInterval(announce, 4000);
    return () => clearInterval(timer);
  }, [party, identity, send]);

  // ── channel protocol ─────────────────────────────────────────────
  useEffect(() => {
    const channel = channelRef.current;
    if (!channel) return undefined;
    const onMessage = (event) => {
      const msg = event.data || {};
      if (msg.from === selfId.current) return;
      if (msg.type === 'presence' && msg.member && party && msg.party === party.code) {
        setMembers(current => {
          const next = current.filter(m => m.id !== msg.member.id);
          next.push({ ...msg.member, seen: Date.now() });
          return next;
        });
      }
      if (msg.type === 'hello' && party?.hostId === selfId.current && msg.party === party.code) {
        send({ type: 'presence', party: party.code, member: { ...identity, id: selfId.current } });
        send({ type: 'party-state', party });
        if (msg.ask) setParty(current => (current ? { ...current } : current));
      }
      if (msg.type === 'party-state' && msg.party) {
        if (!party || msg.party.code === party.code) setParty(msg.party);
      }
      if (msg.type === 'party-end' && msg.code === party?.code) {
        setParty(null);
        writeParty(null);
      }
      if (msg.type === 'reaction' && msg.party === party?.code) {
        const reaction = { id: randomId(), emoji: msg.emoji, name: msg.name };
        setReactions(current => [...current.slice(-6), reaction]);
        setTimeout(() => setReactions(current => current.filter(r => r.id !== reaction.id)), 3200);
      }
    };
    channel.addEventListener('message', onMessage);
    return () => channel.removeEventListener('message', onMessage);
  }, [party, identity, send]);

  // prune stale members
  useEffect(() => {
    if (!party) return undefined;
    const timer = setInterval(() => {
      setMembers(current => current.filter(m => Date.now() - (m.seen || 0) < PRESENCE_MS));
    }, 15000);
    return () => clearInterval(timer);
  }, [party]);

  // ── api ──────────────────────────────────────────────────────────
  const createParty = useCallback((options = {}) => {
    const next = {
      code: options.code || makeCode(),
      name: options.name || 'Movie night',
      titleId: options.titleId || null,
      titleName: options.titleName || null,
      hostId: selfId.current,
      hostName: identity.name,
      createdAt: Date.now(),
    };
    writeParty(next);
    setParty(next);
    setMembers([{ ...identity, id: selfId.current, seen: Date.now() }]);
    send({ type: 'party-state', party: next });
    return next;
  }, [identity, send]);

  const joinParty = useCallback((rawCode) => {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) return { ok: false, reason: 'Enter a room code' };
    const found = readParty();
    if (!found || found.code !== code) return { ok: false, reason: 'No party with that code on this device' };
    setParty(found);
    setMembers(current => (current.some(m => m.id === selfId.current)
      ? current
      : [...current, { ...identity, id: selfId.current, seen: Date.now() }]));
    send({ type: 'hello', party: code, ask: true });
    send({ type: 'presence', party: code, member: { ...identity, id: selfId.current } });
    return { ok: true, party: found };
  }, [identity, send]);

  const leaveParty = useCallback(() => {
    if (party) {
      if (party.hostId === selfId.current) {
        send({ type: 'party-end', code: party.code });
        writeParty(null);
      } else {
        send({ type: 'bye', party: party.code });
      }
    }
    setParty(null);
    setMembers([]);
  }, [party, send]);

  const react = useCallback((emoji) => {
    if (!party) return;
    send({ type: 'reaction', party: party.code, emoji, name: identity.name });
    const reaction = { id: randomId(), emoji, name: identity.name, self: true };
    setReactions(current => [...current.slice(-6), reaction]);
    setTimeout(() => setReactions(current => current.filter(r => r.id !== reaction.id)), 3200);
  }, [identity.name, party, send]);

  const broadcastPlayback = useCallback((state) => {
    if (!party) return;
    send({ type: 'playback', party: party.code, state });
  }, [party, send]);

  const value = useMemo(() => ({
    party,
    members,
    reactions,
    selfId: selfId.current,
    isHost: !!party && party.hostId === selfId.current,
    inParty: !!party,
    createParty,
    joinParty,
    leaveParty,
    react,
    setSelf,
    broadcastPlayback,
    onPlayback: (handler) => {
      const channel = channelRef.current;
      if (!channel) return () => {};
      const listener = (event) => {
        const msg = event.data || {};
        if (msg.type === 'playback' && msg.from !== selfId.current) handler(msg.state, msg.from);
      };
      channel.addEventListener('message', listener);
      return () => channel.removeEventListener('message', listener);
    },
  }), [party, members, reactions, createParty, joinParty, leaveParty, react, setSelf, broadcastPlayback]);

  return <PartyContext.Provider value={value}>{children}</PartyContext.Provider>;
}

export function useParty() {
  const context = useContext(PartyContext);
  if (!context) throw new Error('useParty must be used inside PartyProvider');
  return context;
}
