// Local smoke server: serves dist/ (the built SPA) and mounts the REAL api
// function with a fixture-backed fake query layer — an end-to-end wiring check
// without a database or network. Used by tests/smoke.test.mjs (`npm test`);
// run it standalone with `node tests/smoke-server.mjs` for manual poking.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '..', 'dist');

process.env.R2_ENDPOINT = process.env.R2_ENDPOINT || 'https://example-account.r2.cloudflarestorage.com';
process.env.R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || 'test-access-key';
process.env.R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY || 'test-secret-key';
process.env.R2_BUCKET = process.env.R2_BUCKET || 'aether-files';

const apiModule = await import(new URL('../api/fn.js', import.meta.url));
const handler = apiModule.default;
const { __setTestQuery, __internals } = apiModule;

// ── fixtures (mirrors the real seeds, scaled down for a smoke test) ──────────
const TITLES = [
  { id: 'title-1', title: 'Iridescence', synopsis: 'A colourist…', cast_list: ['Naledi Mokoena'], poster: '/posters/p1.jpg', year: 2026, maturity: '16', genre: 'Sci-Fi', kind: 'movie', seasons: null, duration_min: 90, quality: '4K', rating: null, video_key: 'clip-1', featured: true, sort: 1 },
  { id: 'title-2', title: 'Low Tops', synopsis: 'Four sneaker obsessives…', cast_list: ['Kabelo Motaung'], poster: '/posters/p5.jpg', year: 2025, maturity: '7', genre: 'Comedy', kind: 'movie', seasons: null, duration_min: 158, quality: '1080p', rating: null, video_key: 'clip-2', featured: true, sort: 2 },
  { id: 'title-3', title: 'Obsidian', synopsis: 'A volcanologist…', cast_list: ['Lindiwe Ndlovu'], poster: '/posters/p9.jpg', year: 2025, maturity: '18', genre: 'Horror', kind: 'movie', seasons: null, duration_min: 146, quality: '720p', rating: null, video_key: 'clip-3', featured: true, sort: 3 },
];
const CHANNELS = [
  { id: 'sf1', name: 'StreamFlix One', glyph: '◉', color: '#e50914', tagline: 'Flagships all day', genre_filter: null, min_maturity: null, max_maturity: null, sort: 1 },
  { id: 'sf6', name: 'Kids Zone', glyph: '☀', color: '#34d399', tagline: '7+ only, always', genre_filter: null, min_maturity: null, max_maturity: 7, sort: 2 },
];
const PROFILES = [
  { id: '11111111-2222-3333-4444-555555555555', device_id: 'smoke-device', name: 'Thandi', avatar: '/avatars/a1.jpg', kid: false, pin_hash: null, created_at: new Date().toISOString() },
];
const WATCHLIST = [];
const USER_ROW = {
  id: '99999999-8888-7777-6666-555555555555',
  email: 'sipho@example.com',
  name: 'Sipho',
  avatar: null,
  password_hash: null, // set below (scrypt, same scheme as the API)
  created_at: new Date().toISOString(),
  last_login_at: null,
};
const SESSIONS = new Map(); // token_hash → { user_id, expires_at }
const USER_SETTINGS = {};
const EVENTS = []; // sf_watch_events rows
const USERS = new Map(); // email → user row (register + login lookups)
USER_ROW.password_hash = __internals.hashPassword('correct horse battery 9');
USERS.set(USER_ROW.email, USER_ROW);

__setTestQuery((sql, params = []) => {
  // ── auth + account (stateful so the cookie roundtrip really works) ──
  if (sql.includes('INSERT INTO sf_users')) {
    const row = { id: crypto.randomUUID(), email: params[0], name: params[1], avatar: null, password_hash: params[2], created_at: new Date().toISOString(), last_login_at: null };
    USERS.set(row.email, row);
    return [row];
  }
  if (sql.includes('SELECT id FROM sf_users WHERE email = $1')) {
    return USERS.has(params[0]) ? [{ id: USERS.get(params[0]).id }] : [];
  }
  if (sql.includes('FROM sf_users WHERE email = $1')) {
    return USERS.has(params[0]) ? [USERS.get(params[0])] : [];
  }
  if (sql.includes('INSERT INTO sf_sessions')) {
    SESSIONS.set(params[0], { user_id: params[1], expires_at: Date.now() + params[2] * 1000 });
    return [];
  }
  if (sql.includes('DELETE FROM sf_sessions WHERE expires_at < now()')) return [];
  if (sql.includes('DELETE FROM sf_sessions WHERE token_hash = $1')) {
    SESSIONS.delete(params[0]);
    return [];
  }
  if (sql.includes('FROM sf_users u JOIN sf_sessions s')) {
    const hit = SESSIONS.get(params[0]);
    if (!hit || hit.expires_at <= Date.now()) return [];
    const row = [...USERS.values()].find((u) => u.id === hit.user_id);
    return row ? [row] : [];
  }
  if (sql.includes('UPDATE sf_users SET last_login_at')) {
    const row = USERS.get(params[0]);
    if (row) row.last_login_at = new Date().toISOString();
    return [];
  }
  if (sql.includes('INSERT INTO sf_user_settings')) {
    USER_SETTINGS[params[0]] = JSON.parse(params[1]);
    return [];
  }
  if (sql.includes('FROM sf_user_settings')) {
    return USER_SETTINGS[params[0]] ? [{ settings: USER_SETTINGS[params[0]] }] : [];
  }
  if (sql.includes('UPDATE sf_users SET')) {
    // PATCH /v1/me — params: [name?, avatar?, user_id] (the id is always last)
    const userId = params[params.length - 1];
    const row = [...USERS.values()].find((u) => u.id === userId);
    if (row && params[0] !== undefined) row.name = params[0];
    return row ? [row] : [];
  }
  if (sql.includes('INSERT INTO sf_watch_events')) {
    const [userId, device, titleId, ratio] = params;
    EVENTS.push({ user_id: userId, device_id: device, title_id: titleId, position_ratio: ratio, updated_at: new Date().toISOString() });
    return [{ title_id: titleId, position_ratio: ratio, completed: false, updated_at: new Date().toISOString() }];
  }
  if (sql.includes('ORDER BY e.updated_at DESC LIMIT 1')) {
    // most-recently-watched (recommendations source) — checked before the history JOIN
    const last = EVENTS[EVENTS.length - 1];
    const title = last ? TITLES.find((t) => t.id === last.title_id) : null;
    return last && title ? [{ title_id: last.title_id, title: title.title, genre: title.genre }] : [];
  }
  if (sql.includes('WITH affinity AS')) {
    // real smoke fixtures: recommend unwatched titles from watched genres
    const watchedGenres = new Set(EVENTS.map((e) => (TITLES.find((t) => t.id === e.title_id) || {}).genre));
    const watchedIds = new Set(EVENTS.map((e) => e.title_id));
    return TITLES.filter((t) => watchedGenres.has(t.genre) && !watchedIds.has(t.id)).map((t) => ({ ...t, affinity: 1 }));
  }
  if (sql.includes('FROM sf_watch_events e JOIN sf_titles t')) {
    return EVENTS.flatMap((e) =>
      TITLES.filter((t) => t.id === e.title_id).map((t) => ({
        title_id: e.title_id, position_ratio: e.position_ratio, position_seconds: null, duration_seconds: null,
        completed: false, updated_at: e.updated_at, title: t.title, poster: t.poster, year: t.year, genre: t.genre,
        maturity: t.maturity, kind: t.kind, duration_min: t.duration_min, video_key: t.video_key,
      }))
    );
  }
  if (sql.includes('DELETE FROM sf_watch_events')) {
    const removed = EVENTS.splice(0);
    return removed.map((e) => ({ id: 'ev-1' }));
  }
  if (sql.includes('INSERT INTO sf_watchlist (device_id, user_id, title_id)') && sql.includes('RETURNING title_id')) {
    // guest merge on login/register: the device's guest rows become account rows
    // (the fixture keeps the same rows so account GETs still see them)
    const merged = WATCHLIST.splice(0).map((w) => ({ ...w, created_at: new Date().toISOString() }));
    WATCHLIST.push(...merged);
    return merged.map((w) => ({ title_id: w.title_id }));
  }
  if (sql.includes('UPDATE sf_watchlist w SET sort')) return [];
  // ── catalogue / epg / profiles (as before) ──
  // count queries first — they all mention the tables they count
  if (sql.includes('count(*)::int AS n FROM sf_titles')) return [{ n: TITLES.length }];
  if (sql.includes('count(*)::int AS n FROM sf_episodes')) return [{ n: 0 }];
  if (sql.includes('count(*)::int AS n FROM sf_coming_soon')) return [{ n: 0 }];
  if (sql.includes('count(*)::int AS n FROM sf_channels')) return [{ n: CHANNELS.length }];
  if (sql.includes('count(*)::int AS n FROM sf_profiles')) return [{ n: PROFILES.length }];
  if (sql.includes('FROM sf_titles')) return TITLES;
  if (sql.includes('FROM sf_coming_soon')) return [];
  if (sql.includes('FROM sf_episodes')) return [];
  if (sql.includes('FROM sf_channels')) return CHANNELS;
  if (sql.includes('SELECT id, title, genre, maturity, sort FROM sf_titles')) return TITLES;
  if (sql.includes('to_char(day')) return []; // force schedule backfill through the generator
  if (sql.includes('INSERT INTO sf_schedule')) return [];
  if (sql.includes('FROM sf_schedule s JOIN')) {
    return CHANNELS.flatMap((ch, ci) =>
      [0, 1, 2].map((slot) => ({
        id: `${ch.id}-slot-${slot}`,
        channel: ch.id,
        slot_index: slot,
        starts_at: new Date(Date.now() + (slot * 60 - 30) * 60000).toISOString(),
        duration_min: 60,
        title_id: TITLES[ci % TITLES.length].id,
        title: TITLES[ci % TITLES.length].title,
        genre: TITLES[ci % TITLES.length].genre,
        maturity: TITLES[ci % TITLES.length].maturity,
        poster: TITLES[ci % TITLES.length].poster,
        year: TITLES[ci % TITLES.length].year,
        kind: 'movie',
        title_duration_min: 90,
      }))
    );
  }
  if (sql.includes('INSERT INTO sf_profiles')) return [PROFILES[0]];
  if (sql.includes('FROM sf_profiles WHERE device_id = $1')) return PROFILES;
  if (sql.includes('SELECT 1 AS ok FROM sf_titles WHERE id = $1')) return [{ ok: 1 }];
  if (sql.includes('DELETE FROM sf_watchlist')) return WATCHLIST.splice(0);
  if (sql.includes('INSERT INTO sf_watchlist')) {
    // params: [device_id, profile_id, title_id] — mirror the insert so GET/DELETE see it
    WATCHLIST.push({ title_id: params[2], created_at: new Date().toISOString() });
    return [];
  }
  if (sql.includes('FROM sf_watchlist WHERE')) return WATCHLIST;
  return [];
});

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.svg': 'image/svg', '.ico': 'image/x-icon' };

function createServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      await handler(req, res);
      return;
    }
    let file = path.join(dist, decodeURIComponent(url.pathname));
    if (!file.startsWith(dist)) { res.writeHead(403).end(); return; }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
    if (!fs.existsSync(file)) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('dist/ is not built — run npm run build');
      return;
    }
    const ext = path.extname(file);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
}

export function start(port = 0) {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const { address, port: bound } = server.address();
      resolve({ server, origin: `http://${address === '::' ? 'localhost' : address}:${bound}` });
    });
  });
}

// standalone: `node tests/smoke-server.mjs [port]`
if (process.argv[1] && import.meta.url === new URL(`file://${path.resolve(process.argv[1])}`).href) {
  start(Number(process.env.PORT || 4173)).then(({ origin }) => console.log(`smoke server on ${origin} (dist + mocked-pg api)`));
}
