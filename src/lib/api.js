// Same-origin API client for the StreamFlix serverless backend (/api/v1/*).
// No mock fallbacks: when the backend is unreachable, callers get an ApiError
// and must surface an honest loading/error state — never faked data.

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message || code);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`/api/v1${path}`, options);
  } catch (error) {
    throw new ApiError(0, 'network_error', 'Could not reach the StreamFlix service. Check your connection and try again.');
  }
  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    /* non-JSON body */
  }
  if (!response.ok) {
    throw new ApiError(response.status, (data && data.error) || 'request_failed', (data && data.message) || `Request failed (${response.status})`);
  }
  return data;
}

const post = (path, body, method = 'POST') => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body || {}),
});

export const api = {
  catalog: (filters) => {
    const params = new URLSearchParams();
    if (filters && filters.genre) params.set('genre', filters.genre);
    if (filters && filters.kind) params.set('kind', filters.kind);
    if (filters && filters.q) params.set('q', filters.q);
    if (filters && filters.sort) params.set('sort', filters.sort);
    const qs = params.toString();
    return request(`/catalog${qs ? `?${qs}` : ''}`);
  },
  stats: () => request('/stats'),
  epg: () => request('/epg'),
  streamUrl: (key) => request(`/stream/${encodeURIComponent(key)}`),

  profiles: (deviceId) => request(`/profiles?device_id=${encodeURIComponent(deviceId)}`),
  createProfile: (body) => request('/profiles', post('/profiles', body)),
  setPin: (profileId, deviceId, pin) => request(`/profiles/${profileId}`, post(`/profiles/${profileId}`, { device_id: deviceId, pin }, 'PATCH')),
  verifyPin: (profileId, deviceId, pin) => request(`/profiles/${profileId}/verify`, post(`/profiles/${profileId}/verify`, { device_id: deviceId, pin })),

  // ── auth (AUTH-PATTERN): cookie sessions; guests keep the device scope ──
  auth: {
    me: () => request('/auth/me'),
    register: (payload) => request('/auth/register', post('/auth/register', payload)),
    login: (payload) => request('/auth/login', post('/auth/login', payload)),
    logout: () => request('/auth/logout', post('/auth/logout', {})),
  },

  // ── account profile + settings sync (signed-in only) ──
  updateAccount: (payload) => request('/me', post('/me', payload, 'PATCH')),
  mySettings: () => request('/me/settings'),
  putMySettings: (settings) => request('/me/settings', post('/me/settings', { settings }, 'PUT')),

  // watch history (signed-in) — Continue watching + Because you watched
  history: (limit = 50) => request(`/history?limit=${limit}`),
  reportHistory: (payload) => request('/history', post('/history', payload)),
  clearHistory: (titleId) =>
    request(titleId ? `/history?title_id=${encodeURIComponent(titleId)}` : '/history', { method: 'DELETE' }),
  recommendations: () => request('/recommendations'),

  // My List: server-scoped by the session when signed in, by device for guests
  watchlist: (deviceId) => request(`/watchlist?device_id=${encodeURIComponent(deviceId)}`),
  addWatchlist: (deviceId, titleId) => request('/watchlist', post('/watchlist', { device_id: deviceId, title_id: titleId })),
  removeWatchlist: (deviceId, titleId) =>
    request(`/watchlist?device_id=${encodeURIComponent(deviceId)}&title_id=${encodeURIComponent(titleId)}`, { method: 'DELETE' }),
  reorderWatchlist: (order, deviceId) =>
    request('/watchlist/reorder', post('/watchlist/reorder', { order, device_id: deviceId }, 'PATCH')),
};

// ── device identity ─────────────────────────────────────────────────────────
// A stable per-browser id (stored locally) that scopes profiles and the
// server-side watchlist. Server-side it is an opaque string.
const DEVICE_KEY = 'streamflix.device.v1';

export function getDeviceId() {
  const random = () => `dev${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  try {
    let id = window.localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID().replace(/-/g, '') : random();
      window.localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch (error) {
    return random(); // private mode: a per-session id still works for reads/writes
  }
}

// ── presigned stream URLs ───────────────────────────────────────────────────
// The player must ask the backend for a fresh presigned R2 URL before play.
// We memoise them briefly so a hover-preview + play + mini-player sequence
// does not mint three signatures, and expire well before the signature does.
const streamCache = new Map();
const STREAM_TTL_MS = 45 * 60 * 1000; // signatures live 60 min; refresh at 45

export async function resolveStreamUrl(key) {
  const hit = streamCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.url;
  const data = await api.streamUrl(key);
  const ttlMs = Math.max(60 * 1000, (Number(data.expires_in) || 3600) * 1000 - 10 * 60 * 1000);
  streamCache.set(key, { url: data.url, expiresAt: Date.now() + Math.min(STREAM_TTL_MS, ttlMs) });
  return data.url;
}

export function clearStreamCache(key) {
  if (key) streamCache.delete(key);
  else streamCache.clear();
}
