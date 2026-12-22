// api/fn.js — StreamFlix single-function backend (adapted from the canonical template)
// Stack: Vercel Serverless Function (Node 20) + Supabase Postgres (direct pg) + Cloudflare R2 (presigned media).
// Every request to /api/* on the deployment routes here. Total functions in the deployment: 1.
//
// Env vars required (set in Vercel project settings):
//   SUPABASE_DB_URL       postgresql://... connection string (server-side ONLY)
//   R2_ENDPOINT           https://<accountid>.r2.cloudflarestorage.com
//   R2_ACCESS_KEY_ID      S3 access key
//   R2_SECRET_ACCESS_KEY  S3 secret key
//   R2_BUCKET             aether-files
//   APP_NAME              streamflix
//   ADMIN_TOKEN           (optional) shared secret for admin endpoints
//
// Dependencies: pg, bcryptjs (pure-JS bcrypt — no native build step on Vercel).
// SQL schema for this app's tables lives in repo: sql/001_schema.sql (idempotent, sf_ prefix).

import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const APP = process.env.APP_NAME || 'streamflix';
const R2 = {
  endpoint: (process.env.R2_ENDPOINT || '').replace(/\/+$/, ''),
  accessKey: process.env.R2_ACCESS_KEY_ID || '',
  secretKey: process.env.R2_SECRET_ACCESS_KEY || '',
  bucket: process.env.R2_BUCKET || 'aether-files',
};

// Real media in R2 (uploaded at apps/streamflix/media/<key>.mp4). Keys are
// allowlisted — the stream endpoint never presigns anything else.
const MEDIA_KEY_PREFIX = 'apps/streamflix/media/';
const VIDEO_KEYS = ['clip-1', 'clip-2', 'clip-3', 'clip-4', 'ad'];
const STREAM_TTL = 3600;

// ---------------------------------------------------------------- HTTP plumbing
export default async function handler(req, res) {
  const method = (req.method || 'GET').toUpperCase();
  const url = new URL(req.url, 'https://api.local');
  let path = url.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
  // Platform routing: vercel.json rewrites /api/* to /api/fn?_p=$1; recover the original path.
  if (path === '/fn' && url.searchParams.has('_p')) {
    path = ('/' + decodeURIComponent(url.searchParams.get('_p') || '')).replace(/\/+$/, '') || '/';
  }
  try {
    const route = ROUTES.find((r) => r.method === method && r.pattern.test(path));
    if (!route) return json(res, 404, { error: 'not_found', app: APP, path });
    const ctx = { req, res, url, path, method, params: (path.match(route.pattern) || []).slice(1) };
    if (method === 'POST' || method === 'PATCH' || method === 'PUT' || method === 'DELETE') {
      ctx.body = await readJson(req);
    }
    await route.handler(ctx);
  } catch (err) {
    const status = (err && err.status) || 500;
    json(res, status, { error: status === 500 ? 'internal' : (err && err.code) || 'error', message: String((err && err.message) || err).slice(0, 300) });
  }
}

function json(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': headers.cache || 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...(headers.extra || {}),
  });
  res.end(body);
}

async function readJson(req, maxBytes = 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw httpError(413, 'payload_too_large', 'body exceeds limit');
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  return JSON.parse(raw);
}

function httpError(status, code, message) {
  const e = new Error(message || code);
  e.status = status;
  e.code = code;
  return e;
}

function ok(ctx, data, cache) {
  json(ctx.res, 200, data, cache ? { cache: `public, s-maxage=${cache}, stale-while-revalidate=300` } : {});
}

function created(ctx, data) {
  json(ctx.res, 201, data);
}

// ---------------------------------------------------------------- Supabase Postgres (direct connection — the REST data API is quota-restricted on this project)
import pg from 'pg';

const DB_URL = process.env.SUPABASE_DB_URL || '';
let _pool = null;
function pool() {
  if (!DB_URL) throw httpError(503, 'backend_not_configured', 'SUPABASE_DB_URL env var is not set');
  if (!_pool) {
    _pool = new pg.Pool({
      connectionString: DB_URL,
      ssl: { rejectUnauthorized: false },
      max: 2,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 8000,
    });
    _pool.on('error', () => { _pool = null; });
  }
  return _pool;
}

// Test seam: unit tests inject a fake query layer here (no live DB / network in tests).
let _testQuery = null;
export function __setTestQuery(fn) { _testQuery = typeof fn === 'function' ? fn : null; }

/** SELECT: const rows = await q('SELECT * FROM books WHERE id = $1 LIMIT 1', [id]) */
async function q(sql, params = []) {
  if (_testQuery) return _testQuery(sql, params);
  const { rows } = await pool().query(sql, params);
  return rows;
}
/** INSERT/UPDATE/DELETE with RETURNING *: const [row] = await x('INSERT INTO orders(id) VALUES($1) RETURNING *', [id]) */
async function x(sql, params = []) {
  if (_testQuery) return _testQuery(sql, params);
  const { rows } = await pool().query(sql, params);
  return rows;
}

// ---------------------------------------------------------------- Cloudflare R2 (SigV4 presign, no deps)
const enc = (s) => encodeURIComponent(s);

function r2Presign(key, { method = 'GET', ttl = 3600 } = {}) {
  if (!R2.endpoint || !R2.accessKey) throw httpError(503, 'storage_not_configured', 'R2 env vars are not set');
  const host = new URL(R2.endpoint).host;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const q = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${R2.accessKey}/${scope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(ttl)],
    ['X-Amz-SignedHeaders', 'host'],
  ].map(([k, v]) => `${enc(k)}=${enc(v)}`).sort().join('&');
  const canonicalUri = `/${R2.bucket}/${key.split('/').map(enc).join('/')}`;
  const canonicalRequest = [method, canonicalUri, q, `host:${host}\n`, 'host', 'UNSIGNED-PAYLOAD'].join('\n');
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, crypto.createHash('sha256').update(canonicalRequest).digest('hex')].join('\n');
  const hmacb = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
  const signingKey = hmacb(hmacb(hmacb(hmacb('AWS4' + R2.secretKey, dateStamp), 'auto'), 's3'), 'aws4_request');
  const sig = crypto.createHmac('sha256', signingKey).update(stringToSign).digest('hex');
  return `${R2.endpoint}${canonicalUri}?${q}&X-Amz-Signature=${sig}`;
}

// ---------------------------------------------------------------- helpers
function deviceId(ctx) {
  return String(ctx.req.headers['x-device-id'] || '').slice(0, 64) || null;
}
function adminOk(ctx) {
  return !!process.env.ADMIN_TOKEN && ctx.req.headers['x-admin-token'] === process.env.ADMIN_TOKEN;
}

/** StreamFlix device id: query param, else POST/PATCH body, else x-device-id header. */
function requireDeviceId(ctx) {
  const raw = String(ctx.url.searchParams.get('device_id') || (ctx.body && ctx.body.device_id) || deviceId(ctx) || '').trim();
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(raw)) throw httpError(400, 'invalid_device_id', 'device_id must be 6-64 characters (letters, digits, - or _)');
  return raw;
}

function profileUuid(param) {
  const id = String(param || '').toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) throw httpError(400, 'invalid_id', 'profile id must be a uuid');
  return id;
}

function profileName(body) {
  const name = String((body && body.name) || '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 24) throw httpError(400, 'invalid_name', 'name must be 1-24 characters');
  return name;
}

const AVATARS = ['/avatars/a1.jpg', '/avatars/a2.jpg', '/avatars/a3.jpg'];
function profileAvatar(body) {
  const raw = (body && body.avatar) || AVATARS[0];
  if (!AVATARS.includes(raw)) throw httpError(400, 'invalid_avatar', `avatar must be one of: ${AVATARS.join(', ')}`);
  return raw;
}

/** PIN: 4-8 digits, optional. null/'' clears an existing PIN. */
function pinValue(body) {
  const pin = body ? body.pin : undefined;
  if (pin === null || pin === undefined || pin === '') return null;
  if (!/^\d{4,8}$/.test(String(pin))) throw httpError(400, 'invalid_pin', 'pin must be 4-8 digits (or null to clear)');
  return String(pin);
}

const publicProfile = (row) => ({
  id: row.id,
  device_id: row.device_id,
  name: row.name,
  avatar: row.avatar,
  kid: !!row.kid,
  has_pin: !!row.pin_hash,
  created_at: row.created_at,
});

/** Watchlist scope: a profile (if profile_id given) or the device itself. */
function watchlistScope(ctx) {
  const profileId = String(ctx.url.searchParams.get('profile_id') || (ctx.body && ctx.body.profile_id) || '').trim();
  const deviceParam = String(ctx.url.searchParams.get('device_id') || (ctx.body && ctx.body.device_id) || deviceId(ctx) || '').trim();
  if (profileId) return { profile_id: profileUuid(profileId), device_id: deviceParam || null };
  if (!deviceParam) throw httpError(400, 'missing_owner', 'device_id or profile_id is required');
  return { profile_id: null, device_id: requireDeviceId(ctx) };
}

function titleId(ctx) {
  const id = String((ctx.body && ctx.body.title_id) || ctx.url.searchParams.get('title_id') || '').trim();
  if (!/^title-\d{1,6}$/.test(id)) throw httpError(400, 'invalid_title_id', 'title_id must look like "title-<number>"');
  return id;
}

// ---------------------------------------------------------------- live schedule (deterministic EPG)
const SCHEDULE_DAYS = 14; // how many days of slots are kept warm
const SLOT_DURATIONS = [30, 45, 60, 90];

/** FNV-1a — same stable hash the client used to derive line-ups. */
function fnv(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Channel pool rules from sf_channels (genre_filter / min_maturity / max_maturity). */
function channelMatches(channel, title) {
  const maturity = Number(title.maturity) || 0;
  if (Array.isArray(channel.genre_filter) && channel.genre_filter.length && !channel.genre_filter.includes(title.genre)) return false;
  if (channel.min_maturity != null && maturity < channel.min_maturity) return false;
  if (channel.max_maturity != null && maturity > channel.max_maturity) return false;
  return true;
}

function utcDayKey(date) {
  return date.toISOString().slice(0, 10);
}

/** Deterministic back-to-back slots for one UTC day, over the real titles. Pure — unit tested. */
function generateDayRows(dayKey, channels, titles) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey) || !Array.isArray(channels) || !Array.isArray(titles) || !titles.length) return [];
  const [y, m, d] = dayKey.split('-').map(Number);
  const rows = [];
  for (const channel of channels) {
    const pool = titles.filter((t) => channelMatches(channel, t));
    const lineup = pool.length ? pool : titles;
    let slot = 0;
    let minutes = 0;
    while (minutes < 1440) {
      const seed = fnv(`${channel.id}-${dayKey}-${slot}`);
      const duration = SLOT_DURATIONS[(seed + slot) % SLOT_DURATIONS.length];
      const item = lineup[(seed >>> 3) % lineup.length];
      rows.push({
        id: `${channel.id}-${dayKey}-${slot}`,
        channel: channel.id,
        slot_index: slot,
        title_id: item.id,
        starts_at: new Date(Date.UTC(y, m - 1, d, 0, minutes, 0)).toISOString(),
        duration_min: duration,
        day: dayKey,
      });
      minutes += duration;
      slot += 1;
    }
  }
  return rows;
}

/**
 * Ensure the schedule covers today and the next SCHEDULE_DAYS-1 days. Missing
 * days (first request of a new day, or a schema seed that has aged out) are
 * generated server-side and INSERTed, then the caller reads the grid.
 */
async function ensureSchedule() {
  const channels = await q('SELECT id, name, glyph, color, tagline, genre_filter, min_maturity, max_maturity, sort FROM sf_channels ORDER BY sort');
  const titles = await q('SELECT id, title, genre, maturity, sort FROM sf_titles ORDER BY sort');
  if (!channels.length || !titles.length) throw httpError(503, 'schedule_unavailable', 'channel or title seed data is missing');

  const today = new Date();
  const wanted = Array.from({ length: SCHEDULE_DAYS }, (_, i) => utcDayKey(new Date(today.getTime() + i * 86400000)));
  const existing = await q(
    `SELECT to_char(day, 'YYYY-MM-DD') AS day_key FROM sf_schedule WHERE day >= $1::date GROUP BY day`,
    [wanted[0]]
  );
  const have = new Set(existing.map((r) => r.day_key));
  const missing = wanted.filter((day) => !have.has(day));
  for (const day of missing) {
    const rows = generateDayRows(day, channels, titles);
    for (let i = 0; i < rows.length; i += 100) {
      const batch = rows.slice(i, i + 100);
      const values = [];
      const params = [];
      batch.forEach((row, n) => {
        const b = n * 7;
        values.push(`($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}::timestamptz, $${b + 6}, $${b + 7}::date)`);
        params.push(row.id, row.channel, row.slot_index, row.title_id, row.starts_at, row.duration_min, row.day);
      });
      await x(
        `INSERT INTO sf_schedule (id, channel, slot_index, title_id, starts_at, duration_min, day)
         VALUES ${values.join(', ')} ON CONFLICT (id) DO NOTHING`,
        params
      );
    }
  }
}

// ---------------------------------------------------------------- ROUTES
const ROUTES = [
  // ---- contact form (AdSense kit): stores messages in the shared Supabase table ----
  {
    method: 'POST',
    pattern: /^\/contact\/?$/,
    handler: async (ctx) => {
      function cJson(status, data) {
        const body = JSON.stringify(data);
        ctx.res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        ctx.res.end(body);
      }
      const b = ctx.body || {};
      if (b.company) return cJson(200, { ok: true }); // honeypot: silently accept bot submissions
      const name = String(b.name || '').trim().slice(0, 120);
      const email = String(b.email || '').trim().slice(0, 200);
      const subject = String(b.subject || '').trim().slice(0, 200);
      const message = String(b.message || '').trim().slice(0, 4000);
      if (name.length < 2) return cJson(400, { ok: false, error: 'Please tell us your name.' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return cJson(400, { ok: false, error: 'Enter a valid email address.' });
      if (message.length < 10) return cJson(400, { ok: false, error: 'Please write a short message (10+ characters).' });
      if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return cJson(503, { ok: false, error: 'Contact form is not configured yet.' });
      try {
        const r = await fetch(String(process.env.SUPABASE_URL).replace(/\/+$/, '') + '/rest/v1/contact_messages', {
          method: 'POST',
          headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: 'Bearer ' + process.env.SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ app: process.env.APP_NAME || 'app', name, email, subject, message }),
        });
        if (!r.ok) throw new Error('upstream ' + r.status);
        return cJson(200, { ok: true });
      } catch { return cJson(500, { ok: false, error: 'Could not send your message right now — please email us directly.' }); }
    },
  },

  {
    method: 'GET',
    pattern: /^\/health$/,
    handler: async (ctx) => {
      let db = false;
      try { await q('SELECT 1'); db = true; } catch {}
      ok(ctx, { ok: db, app: APP, supabase: db, r2: !!R2.accessKey, time: new Date().toISOString() });
    },
  },

  // Full catalogue: featured titles with real metadata, the coming-soon slate, series episodes.
  {
    method: 'GET',
    pattern: /^\/v1\/catalog$/,
    handler: async (ctx) => {
      const featured = await q(
        `SELECT id, title, synopsis, cast_list, poster, year, maturity, genre, kind, seasons,
                duration_min, quality, rating, video_key, featured, sort
         FROM sf_titles ORDER BY featured DESC, sort`
      );
      const comingSoon = await q(
        `SELECT id, title_id, title, tag, date, synopsis, art, sort FROM sf_coming_soon ORDER BY sort`
      );
      const episodes = await q(
        `SELECT id, title_id, season, ep, name, duration_s, video_key
         FROM sf_episodes ORDER BY title_id, season, ep`
      );
      ok(ctx, { featured, coming_soon: comingSoon, episodes }, 300);
    },
  },

  // Presigned playback URL for the site's real media (allowlisted keys only).
  {
    method: 'GET',
    pattern: /^\/v1\/stream\/([a-z0-9-]{1,32})$/,
    handler: async (ctx) => {
      const key = String(ctx.params[0] || '');
      if (!VIDEO_KEYS.includes(key)) throw httpError(404, 'unknown_video_key', `video key must be one of: ${VIDEO_KEYS.join(', ')}`);
      const url = r2Presign(MEDIA_KEY_PREFIX + key + '.mp4', { ttl: STREAM_TTL });
      ok(ctx, { key, url, expires_in: STREAM_TTL });
    },
  },

  // Real schedule: backfills missing days, then returns today + tomorrow per channel.
  {
    method: 'GET',
    pattern: /^\/v1\/epg$/,
    handler: async (ctx) => {
      await ensureSchedule();
      const today = new Date();
      const days = [utcDayKey(today), utcDayKey(new Date(today.getTime() + 86400000))];
      const channels = await q('SELECT id, name, glyph, color, tagline, genre_filter, min_maturity, max_maturity, sort FROM sf_channels ORDER BY sort');
      const slots = await q(
        `SELECT s.id, s.channel, s.slot_index, s.starts_at, s.duration_min,
                t.id AS title_id, t.title, t.genre, t.maturity, t.poster, t.year, t.kind, t.duration_min AS title_duration_min
         FROM sf_schedule s JOIN sf_titles t ON t.id = s.title_id
         WHERE s.day = ANY($1::date[])
         ORDER BY s.channel, s.starts_at`,
        [days]
      );
      const byChannel = new Map(channels.map((c) => [c.id, { ...c, slots: [] }]));
      for (const slot of slots) {
        const channel = byChannel.get(slot.channel);
        if (channel) channel.slots.push(slot);
      }
      ok(ctx, { days, generated_at: new Date().toISOString(), channels: [...byChannel.values()] }, 60);
    },
  },

  // Real numbers only (no fabricated marketing stats).
  {
    method: 'GET',
    pattern: /^\/v1\/stats$/,
    handler: async (ctx) => {
      const [titles] = await q('SELECT count(*)::int AS n FROM sf_titles');
      const [episodes] = await q('SELECT count(*)::int AS n FROM sf_episodes');
      const [soon] = await q('SELECT count(*)::int AS n FROM sf_coming_soon');
      const [channels] = await q('SELECT count(*)::int AS n FROM sf_channels');
      ok(ctx, {
        title_count: titles ? titles.n : 0,
        episode_count: episodes ? episodes.n : 0,
        coming_soon_count: soon ? soon.n : 0,
        channel_count: channels ? channels.n : 0,
      }, 300);
    },
  },

  // ── profiles ─────────────────────────────────────────────────────────────
  {
    method: 'GET',
    pattern: /^\/v1\/profiles$/,
    handler: async (ctx) => {
      const device = requireDeviceId(ctx);
      const rows = await q(
        'SELECT id, device_id, name, avatar, kid, pin_hash, created_at FROM sf_profiles WHERE device_id = $1 ORDER BY created_at',
        [device]
      );
      ok(ctx, { count: rows.length, profiles: rows.map(publicProfile) });
    },
  },
  {
    method: 'POST',
    pattern: /^\/v1\/profiles$/,
    handler: async (ctx) => {
      const device = requireDeviceId(ctx);
      const name = profileName(ctx.body);
      const avatar = profileAvatar(ctx.body);
      const kid = !!(ctx.body && ctx.body.kid);
      const pin = pinValue(ctx.body);
      const existing = await q('SELECT count(*)::int AS n FROM sf_profiles WHERE device_id = $1', [device]);
      if (existing[0] && existing[0].n >= 8) throw httpError(409, 'too_many_profiles', 'a device can have at most 8 profiles');
      const pinHash = pin ? await bcrypt.hash(pin, 10) : null; // no default PIN, ever
      const rows = await x(
        'INSERT INTO sf_profiles (device_id, name, avatar, kid, pin_hash) VALUES ($1, $2, $3, $4, $5) RETURNING id, device_id, name, avatar, kid, pin_hash, created_at',
        [device, name, avatar, kid, pinHash]
      );
      created(ctx, { ok: true, profile: publicProfile(rows[0]) });
    },
  },
  {
    method: 'PATCH',
    pattern: /^\/v1\/profiles\/([0-9a-fA-F-]{36})$/,
    handler: async (ctx) => {
      const id = profileUuid(ctx.params[0]);
      const device = requireDeviceId(ctx);
      const pin = pinValue(ctx.body);
      const rows = pin === null
        ? await x(
            'UPDATE sf_profiles SET pin_hash = NULL WHERE id = $1 AND device_id = $2 RETURNING id, device_id, name, avatar, kid, pin_hash, created_at',
            [id, device]
          )
        : await x(
            'UPDATE sf_profiles SET pin_hash = $3 WHERE id = $1 AND device_id = $2 RETURNING id, device_id, name, avatar, kid, pin_hash, created_at',
            [id, device, await bcrypt.hash(pin, 10)]
          );
      if (!rows.length) throw httpError(404, 'not_found', 'no such profile for this device');
      ok(ctx, { ok: true, profile: publicProfile(rows[0]) });
    },
  },
  {
    method: 'POST',
    pattern: /^\/v1\/profiles\/([0-9a-fA-F-]{36})\/verify$/,
    handler: async (ctx) => {
      const id = profileUuid(ctx.params[0]);
      const device = requireDeviceId(ctx);
      const pin = String((ctx.body && ctx.body.pin) || '');
      if (!/^\d{4,8}$/.test(pin)) throw httpError(400, 'invalid_pin', 'pin must be 4-8 digits');

      // rate limit: 10 verification attempts per hour per device
      await x('DELETE FROM sf_pin_attempts WHERE created_at < now() - interval \'2 hours\'');
      const recent = await q(
        'SELECT count(*)::int AS n FROM sf_pin_attempts WHERE device_id = $1 AND created_at > now() - interval \'1 hour\'',
        [device]
      );
      if (recent[0] && recent[0].n >= 10) throw httpError(429, 'too_many_attempts', 'too many PIN attempts — try again in an hour');
      await x('INSERT INTO sf_pin_attempts (device_id, profile_id) VALUES ($1, $2)', [device, id]);

      const rows = await q('SELECT id, device_id, name, avatar, kid, pin_hash, created_at FROM sf_profiles WHERE id = $1 LIMIT 1', [id]);
      const profile = rows[0];
      if (!profile) throw httpError(404, 'not_found', 'no such profile');
      if (!profile.pin_hash) throw httpError(409, 'no_pin_set', 'this profile has no PIN');
      const match = await bcrypt.compare(pin, profile.pin_hash);
      if (!match) throw httpError(401, 'wrong_pin', 'wrong PIN');
      ok(ctx, { ok: true, profile: publicProfile(profile) });
    },
  },

  // ── watchlist (My List) ──────────────────────────────────────────────────
  {
    method: 'GET',
    pattern: /^\/v1\/watchlist$/,
    handler: async (ctx) => {
      const scope = watchlistScope(ctx);
      const items = scope.profile_id
        ? await q(
            'SELECT title_id, created_at FROM sf_watchlist WHERE profile_id = $1 ORDER BY created_at DESC LIMIT 500',
            [scope.profile_id]
          )
        : await q(
            'SELECT title_id, created_at FROM sf_watchlist WHERE device_id = $1 AND profile_id IS NULL ORDER BY created_at DESC LIMIT 500',
            [scope.device_id]
          );
      ok(ctx, { count: items.length, items });
    },
  },
  {
    method: 'POST',
    pattern: /^\/v1\/watchlist$/,
    handler: async (ctx) => {
      const scope = watchlistScope(ctx);
      if (!scope.device_id) throw httpError(400, 'missing_device_id', 'device_id is required for device-level watchlists');
      const title = titleId(ctx);
      const known = await q('SELECT 1 AS ok FROM sf_titles WHERE id = $1 LIMIT 1', [title]);
      if (!known.length) throw httpError(404, 'title_not_found', `no title with id ${title}`);
      await x(
        `INSERT INTO sf_watchlist (device_id, profile_id, title_id)
         SELECT $1, $2, $3
         WHERE NOT EXISTS (
           SELECT 1 FROM sf_watchlist
           WHERE device_id = $1 AND profile_id IS NOT DISTINCT FROM $2 AND title_id = $3
         )`,
        [scope.device_id, scope.profile_id, title]
      );
      created(ctx, { ok: true, title_id: title });
    },
  },
  {
    method: 'DELETE',
    pattern: /^\/v1\/watchlist$/,
    handler: async (ctx) => {
      const scope = watchlistScope(ctx);
      if (!scope.device_id) throw httpError(400, 'missing_device_id', 'device_id is required for device-level watchlists');
      const title = titleId(ctx);
      const rows = scope.profile_id
        ? await x('DELETE FROM sf_watchlist WHERE profile_id = $1 AND title_id = $2 RETURNING id', [scope.profile_id, title])
        : await x('DELETE FROM sf_watchlist WHERE device_id = $1 AND profile_id IS NULL AND title_id = $2 RETURNING id', [scope.device_id, title]);
      ok(ctx, { ok: true, title_id: title, removed: rows.length > 0 });
    },
  },
];

// Test-only exports (pure helpers; never used by the HTTP layer directly).
export const __internals = { VIDEO_KEYS, generateDayRows, channelMatches, fnv, utcDayKey, watchlistScope, profileName, pinValue };
