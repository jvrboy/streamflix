// Local smoke server: serves dist/ (the built SPA) and mounts the REAL api
// function with a fixture-backed fake query layer — an end-to-end wiring check
// without a database or network. Used by tests/smoke.test.mjs (`npm test`);
// run it standalone with `node tests/smoke-server.mjs` for manual poking.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '..', 'dist');

process.env.R2_ENDPOINT = process.env.R2_ENDPOINT || 'https://example-account.r2.cloudflarestorage.com';
process.env.R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || 'test-access-key';
process.env.R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY || 'test-secret-key';
process.env.R2_BUCKET = process.env.R2_BUCKET || 'aether-files';

const apiModule = await import(new URL('../api/[[...path]].js', import.meta.url));
const handler = apiModule.default;
const { __setTestQuery } = apiModule;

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

__setTestQuery((sql, params = []) => {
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
  if (sql.includes('INSERT INTO sf_watchlist')) {
    // params: [device_id, profile_id, title_id] — mirror the insert so GET/DELETE see it
    WATCHLIST.push({ title_id: params[2], created_at: new Date().toISOString() });
    return [];
  }
  if (sql.includes('SELECT title_id, created_at FROM sf_watchlist')) return WATCHLIST;
  if (sql.includes('DELETE FROM sf_watchlist')) return WATCHLIST.splice(0);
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
