// End-to-end smoke test: boots the real SPA build (dist/) and the REAL api
// function together through tests/smoke-server.mjs — the api's pg layer is
// fixture-backed, so there is no database and no outbound network, but the
// routing, JSON shapes, presigning and static serving are all the real code.
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const { start } = await import('./smoke-server.mjs');

const here = path.dirname(fileURLToPath(import.meta.url));
const hasDist = fs.existsSync(path.resolve(here, '..', 'dist', 'index.html'));

const { server, origin } = await start(0);

const get = async (pathname) => {
  const res = await fetch(`${origin}${pathname}`);
  const json = await res.json().catch(() => null);
  return { status: res.status, headers: res.headers, json };
};
const send = async (method, pathname, body) => {
  const res = await fetch(`${origin}${pathname}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, headers: res.headers, json };
};

test('health: one serverless function answers /api/* over the built SPA', async () => {
  const res = await get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.json.ok, true);
  assert.equal(res.json.supabase, true);
  assert.equal(res.json.r2, true);
  assert.equal(res.json.app, 'streamflix');
});

test('catalog: real rows from the (fixture) database, s-maxage cached', async () => {
  const res = await get('/api/v1/catalog');
  assert.equal(res.status, 200);
  assert.equal(res.json.featured.length, 3);
  assert.equal(res.json.featured[0].id, 'title-1');
  assert.equal(res.json.featured[0].rating, null); // no fabricated ratings
  assert.match(res.headers.get('cache-control') || '', /s-maxage=300/);
});

test('stats: real counts only', async () => {
  const res = await get('/api/v1/stats');
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { title_count: 3, episode_count: 0, coming_soon_count: 0, channel_count: 2 });
});

test('stream: allowlisted keys presign, unknown keys are rejected', async () => {
  const good = await get('/api/v1/stream/clip-1');
  assert.equal(good.status, 200);
  assert.match(good.json.url, /^https:\/\/example-account\.r2\.cloudflarestorage\.com\/aether-files\/apps\/streamflix\/media\/clip-1\.mp4\?/);
  assert.match(good.json.url, /X-Amz-Signature=[0-9a-f]{64}/);
  assert.equal(good.json.expires_in, 3600);

  const bad = await get('/api/v1/stream/clip-5');
  assert.equal(bad.status, 404);
  assert.equal(bad.json.error, 'unknown_video_key');
});

test('epg: missing days are generated server-side, then the grid is served', async () => {
  const res = await get('/api/v1/epg');
  assert.equal(res.status, 200);
  assert.equal(res.json.channels.length, 2);
  const kids = res.json.channels.find((c) => c.id === 'sf6');
  assert.ok(kids, 'Kids Zone is in the guide');
  assert.ok(kids.slots.length > 0);
  assert.ok(res.json.days.length >= 1);
});

test('profiles: create + list through the real route handlers', async () => {
  const created = await send('POST', '/api/v1/profiles', { device_id: 'smoke-device', name: 'Sipho' });
  assert.equal(created.status, 201);
  assert.equal(created.json.profile.name, 'Thandi'); // fixture echoes the stored row
  assert.equal(created.json.profile.has_pin, false); // never a default PIN

  const listed = await get('/api/v1/profiles?device_id=smoke-device');
  assert.equal(listed.status, 200);
  assert.equal(listed.json.count, 1);
  assert.ok(!('pin_hash' in listed.json.profiles[0]));

  const noDevice = await get('/api/v1/profiles');
  assert.equal(noDevice.status, 400);
});

test('watchlist: add → list → delete roundtrip', async () => {
  const add = await send('POST', '/api/v1/watchlist', { device_id: 'smoke-device', title_id: 'title-2' });
  assert.equal(add.status, 201);

  const list = await get('/api/v1/watchlist?device_id=smoke-device');
  assert.equal(list.status, 200);
  assert.deepEqual(list.json.items.map((item) => item.title_id), ['title-2']);

  const remove = await send('DELETE', '/api/v1/watchlist?device_id=smoke-device&title_id=title-2');
  assert.equal(remove.status, 200);
  assert.equal(remove.json.removed, true);

  const after = await get('/api/v1/watchlist?device_id=smoke-device');
  assert.equal(after.json.count, 0);
});

// ── auth roundtrip through the real HTTP layer (cookies included) ─────────────
const cookieOf = (res) => {
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
  return (raw && raw[0] ? raw[0].split(';')[0] : '');
};

test('auth: register → me → history → recommendations → logout, all with the session cookie', async () => {
  // guest add first, so the login merge has something to merge
  await send('POST', '/api/v1/watchlist', { device_id: 'smoke-device', title_id: 'title-1' });

  const registered = await send('POST', '/api/v1/auth/register', {
    name: 'Smoke Tester', email: 'smoke@example.com', password: 'correct horse 9', device_id: 'smoke-device',
  });
  assert.equal(registered.status, 201);
  assert.equal(registered.json.user.email, 'smoke@example.com');
  assert.equal(registered.json.merged, 1); // the guest row joined the account
  const setCookie = registered.headers.getSetCookie()[0];
  const cookie = setCookie.split(';')[0];
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Lax/);
  assert.match(setCookie, /Max-Age=2592000/);

  const me = await fetch(`${origin}/api/v1/auth/me`, { headers: { cookie } }).then((r) => r.json());
  assert.equal(me.user.name, 'Smoke Tester');

  // the account watchlist now contains the merged title
  const list = await fetch(`${origin}/api/v1/watchlist?device_id=smoke-device`, { headers: { cookie } }).then((r) => r.json());
  assert.equal(list.scope, 'user');
  assert.deepEqual(list.items.map((i) => i.title_id), ['title-1']);

  // watch history + recommendations
  const reported = await fetch(`${origin}/api/v1/history`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', cookie },
    body: JSON.stringify({ device_id: 'smoke-device', title_id: 'title-1', position_ratio: 0.45, position_seconds: 4, duration_seconds: 10 }),
  });
  assert.equal(reported.status, 201);
  const history = await fetch(`${origin}/api/v1/history`, { headers: { cookie } }).then((r) => r.json());
  assert.equal(history.count, 1);
  assert.equal(history.items[0].title_id, 'title-1');
  const recs = await fetch(`${origin}/api/v1/recommendations`, { headers: { cookie } }).then((r) => r.json());
  assert.equal(recs.source.title_id, 'title-1');
  assert.ok(recs.items.every((item) => item.genre === 'Sci-Fi' || item.genre === 'Comedy' || item.genre === 'Horror'));

  // logout revokes: me → 401 with the same cookie
  const out = await fetch(`${origin}/api/v1/auth/logout`, { method: 'POST', headers: { cookie } });
  assert.equal(out.status, 200);
  const cleared = cookieOf({ headers: out.headers });
  assert.match(out.headers.getSetCookie()[0], /Max-Age=0/);
  const after = await fetch(`${origin}/api/v1/auth/me`, { headers: { cookie: cleared || cookie } });
  assert.equal(after.status, 401);
  assert.ok(cleared.includes('sf_session='));

  // login roundtrip with the fixture account
  const login = await send('POST', '/api/v1/auth/login', { email: 'sipho@example.com', password: 'correct horse battery 9' });
  assert.equal(login.status, 200);
  assert.equal(login.json.user.email, 'sipho@example.com');
  const loginCookie = cookieOf(login);
  const me2 = await fetch(`${origin}/api/v1/auth/me`, { headers: { cookie: loginCookie } });
  assert.equal(me2.status, 200);
  const wrongPw = await send('POST', '/api/v1/auth/login', { email: 'sipho@example.com', password: 'nope nope nope' });
  assert.equal(wrongPw.status, 401);
  assert.equal(wrongPw.json.error, 'invalid_credentials');
});

test('unknown /api paths 404 as JSON', async () => {
  const res = await get('/api/v1/nope');
  assert.equal(res.status, 404);
  assert.equal(res.json.error, 'not_found');
});

test(
  'the built SPA shell is served (dist/index.html)',
  { skip: hasDist ? false : 'dist/ is not built — run npm run build first' },
  async () => {
    const res = await fetch(`${origin}/`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
    const html = await res.text();
    assert.match(html, /id="root"/);
    assert.match(html, /STREAM/i);
    // the hashed bundle referenced by the shell actually exists
    const match = html.match(/src="\/(assets\/[^"]+\.js)"/);
    assert.ok(match, 'index.html references a hashed bundle');
    assert.ok(fs.existsSync(path.resolve(here, '..', 'dist', match[1])), `${match[1]} exists in dist/`);
  },
);

test.after(() => new Promise((resolve) => server.close(resolve)));
