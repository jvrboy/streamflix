// Backend unit tests — no live DB, no network. The pg layer is replaced with an
// in-memory dispatcher via the api module's __setTestQuery seam; R2 presigning is
// exercised with placeholder env credentials (it only signs strings, no requests).

process.env.R2_ENDPOINT = 'https://example-account.r2.cloudflarestorage.com';
process.env.R2_ACCESS_KEY_ID = 'test-access-key';
process.env.R2_SECRET_ACCESS_KEY = 'test-secret-key';
process.env.R2_BUCKET = 'aether-files';
process.env.APP_NAME = 'streamflix';

const apiModule = await import(new URL('../api/[[...path]].js', import.meta.url));
const handler = apiModule.default;
const { __setTestQuery, __internals } = apiModule;
const { VIDEO_KEYS, generateDayRows, channelMatches, fnv } = __internals;

import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';

// ───────────────────────────── test plumbing ─────────────────────────────
class MockRes {
  constructor() {
    this.status = null;
    this.headers = null;
    this.body = '';
  }
  writeHead(status, headers) {
    this.status = status;
    this.headers = headers || {};
    return this;
  }
  end(body) {
    if (body !== undefined) this.body = String(body);
    return this;
  }
}

function mockReq({ method = 'GET', url = '/api/health', headers = {}, body } = {}) {
  const chunks = body === undefined || body === null ? [] : [Buffer.from(JSON.stringify(body))];
  return {
    method,
    url,
    headers,
    async *[Symbol.asyncIterator]() {
      for (const chunk of chunks) yield chunk;
    },
  };
}

async function call(method, url, { headers, body } = {}) {
  const res = new MockRes();
  await handler(mockReq({ method, url, headers, body }), res);
  const json = res.body ? JSON.parse(res.body) : null;
  return { status: res.status, headers: res.headers, json };
}

/** Fake DB: dispatch(sql, params) -> rows. Records every call. */
function useDb(dispatch) {
  const calls = [];
  __setTestQuery((sql, params) => {
    calls.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
    const rows = dispatch ? dispatch(sql, params) : [];
    return Array.isArray(rows) ? rows : [];
  });
  return calls;
}

const afterEach = () => __setTestQuery(null);

// ───────────────────────────── fixtures ─────────────────────────────
const TITLE_ROWS = [
  { id: 'title-1', title: 'Iridescence', genre: 'Sci-Fi', maturity: '16', sort: 1 },
  { id: 'title-2', title: 'Low Tops', genre: 'Comedy', maturity: '7', sort: 2 },
  { id: 'title-3', title: 'Obsidian', genre: 'Horror', maturity: '18', sort: 3 },
  { id: 'title-4', title: 'White Room', genre: 'Drama', maturity: '13', sort: 4 },
];

const CHANNEL_ROWS = [
  { id: 'sf1', name: 'StreamFlix One', glyph: '◉', color: '#e50914', tagline: 'Flagships all day', genre_filter: null, min_maturity: null, max_maturity: null, sort: 1 },
  { id: 'sf5', name: 'After Dark', glyph: '☾', color: '#a855f7', tagline: '18+ after 21:00', genre_filter: null, min_maturity: 16, max_maturity: null, sort: 2 },
  { id: 'sf6', name: 'Kids Zone', glyph: '☀', color: '#34d399', tagline: '7+ only, always', genre_filter: null, min_maturity: null, max_maturity: 7, sort: 3 },
];

const PROFILE_ROW = {
  id: '11111111-2222-3333-4444-555555555555',
  device_id: 'device-abc123',
  name: 'Thandi',
  avatar: '/avatars/a1.jpg',
  kid: false,
  pin_hash: null,
  created_at: '2026-01-01T00:00:00.000Z',
};

// ───────────────────────────── routing + health ─────────────────────────────
test('unknown /api path returns 404 json', async () => {
  useDb(null);
  const res = await call('GET', '/api/v1/does-not-exist');
  assert.equal(res.status, 404);
  assert.equal(res.json.error, 'not_found');
  afterEach();
});

test('health reports db ok when the query succeeds', async () => {
  useDb(() => [{ ok: 1 }]);
  const res = await call('GET', '/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.json.ok, true);
  assert.equal(res.json.supabase, true);
  assert.equal(res.json.r2, true);
  assert.equal(res.json.app, 'streamflix');
  afterEach();
});

test('health reports db down when the query throws', async () => {
  __setTestQuery(() => {
    throw new Error('connection refused');
  });
  const res = await call('GET', '/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.json.ok, false);
  assert.equal(res.json.supabase, false);
  afterEach();
});

test('wrong method on a known route returns 404', async () => {
  useDb(null);
  const res = await call('DELETE', '/api/v1/catalog');
  assert.equal(res.status, 404);
  afterEach();
});

// ───────────────────────────── /v1/stream allowlist ─────────────────────────────
test('stream presigns every allowlisted media key', async () => {
  useDb(null);
  for (const key of VIDEO_KEYS) {
    const res = await call('GET', `/api/v1/stream/${key}`);
    assert.equal(res.status, 200, key);
    assert.match(res.json.url, /^https:\/\/example-account\.r2\.cloudflarestorage\.com\/aether-files\/apps\/streamflix\/media\//);
    assert.match(res.json.url, new RegExp(`${key}\\.mp4\\?`));
    assert.match(res.json.url, /X-Amz-Signature=[0-9a-f]{64}/);
    assert.equal(res.json.key, key);
    assert.equal(res.json.expires_in, 3600);
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }
  afterEach();
});

test('stream rejects unknown keys (allowlist)', async () => {
  useDb(null);
  // keys that fit the route shape but are not allowlisted
  for (const bad of ['clip-5', 'ad-1', 'secrets', 'clip-1-2', 'clip']) {
    const res = await call('GET', `/api/v1/stream/${bad}`);
    assert.equal(res.status, 404, bad);
    assert.equal(res.json.error, 'unknown_video_key', bad);
  }
  // keys that do not even fit the route pattern still never reach the signer
  for (const bad of ['CLIP-1', 'clip-1.mp4', 'clip-1%2Emp4']) {
    const res = await call('GET', `/api/v1/stream/${bad}`);
    assert.equal(res.status, 404, bad);
  }
  const res2 = await call('GET', '/api/v1/stream/..%2Fclip-1');
  assert.ok([400, 404].includes(res2.status));
  afterEach();
});

// ───────────────────────────── /v1/catalog ─────────────────────────────
test('catalog returns featured titles, coming soon and episodes from the database', async () => {
  const calls = useDb((sql) => {
    if (sql.includes('FROM sf_titles')) {
      return [{ id: 'title-1', title: 'Iridescence', synopsis: 'A colourist…', cast_list: ['Naledi Mokoena'], poster: '/posters/p1.jpg', year: 2026, maturity: '16', genre: 'Sci-Fi', kind: 'movie', seasons: null, duration_min: 90, quality: '4K', rating: null, video_key: 'clip-1', featured: true, sort: 1 }];
    }
    if (sql.includes('FROM sf_coming_soon')) {
      return [{ id: 'cs-1', title_id: 'title-6', title: 'Brim: Night Shift', tag: 'Season 2 drops', date: '2026-12-20T16:00:00.000Z', synopsis: 'Six new cases.', art: '/posters/p6.jpg', sort: 1 }];
    }
    if (sql.includes('FROM sf_episodes')) {
      return [{ id: 'ep-6-1-1', title_id: 'title-6', season: 1, ep: 1, name: 'Night Shift', duration_s: 10, video_key: 'clip-1' }];
    }
    return [];
  });
  const res = await call('GET', '/api/v1/catalog');
  assert.equal(res.status, 200);
  assert.equal(res.json.featured.length, 1);
  assert.equal(res.json.featured[0].title, 'Iridescence');
  assert.equal(res.json.featured[0].rating, null); // real-or-NULL, never a fake "% Match"
  assert.deepEqual(res.json.featured[0].cast_list, ['Naledi Mokoena']);
  assert.equal(res.json.coming_soon[0].title, 'Brim: Night Shift');
  assert.equal(res.json.episodes[0].video_key, 'clip-1');
  assert.match(res.headers['Cache-Control'], /s-maxage=300/);
  assert.equal(calls.length, 3); // one query per section, no hidden fallbacks
  afterEach();
});

// ───────────────────────────── /v1/stats ─────────────────────────────
test('stats returns real counts only', async () => {
  useDb((sql) => {
    if (sql.includes('FROM sf_titles')) return [{ n: 12 }];
    if (sql.includes('FROM sf_episodes')) return [{ n: 10 }];
    if (sql.includes('FROM sf_coming_soon')) return [{ n: 4 }];
    if (sql.includes('FROM sf_channels')) return [{ n: 6 }];
    return [];
  });
  const res = await call('GET', '/api/v1/stats');
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { title_count: 12, episode_count: 10, coming_soon_count: 4, channel_count: 6 });
  assert.match(res.headers['Cache-Control'], /s-maxage=300/);
  afterEach();
});

// ───────────────────────────── schedule generator (pure) ─────────────────────────────
test('generateDayRows is deterministic and covers the full day', () => {
  const dayKey = '2026-06-01';
  const a = generateDayRows(dayKey, CHANNEL_ROWS, TITLE_ROWS);
  const b = generateDayRows(dayKey, CHANNEL_ROWS, TITLE_ROWS);
  assert.deepEqual(a, b);
  assert.ok(a.length >= 3 * 20, 'expected ~20+ slots per channel');
  for (const channel of CHANNEL_ROWS) {
    const slots = a.filter((row) => row.channel === channel.id).sort((r1, r2) => r1.slot_index - r2.slot_index);
    assert.equal(slots[0].starts_at, '2026-06-01T00:00:00.000Z');
    let minutes = 0;
    for (const slot of slots) {
      assert.equal(slot.id, `${channel.id}-2026-06-01-${slot.slot_index}`);
      assert.equal(slot.duration_min, [30, 45, 60, 90].includes(slot.duration_min) ? slot.duration_min : -1);
      minutes += slot.duration_min;
    }
    assert.ok(minutes >= 1440 && minutes < 1530, `day should be covered (got ${minutes}m)`);
  }
});

test('generateDayRows honours channel pools (kids channel only 7+, after dark only 16+)', () => {
  const rows = generateDayRows('2026-06-01', CHANNEL_ROWS, TITLE_ROWS);
  const kids = rows.filter((r) => r.channel === 'sf6');
  const dark = rows.filter((r) => r.channel === 'sf5');
  assert.ok(kids.length > 0);
  assert.ok(kids.every((r) => r.title_id === 'title-2')); // only the 7+ title
  assert.ok(dark.length > 0);
  assert.ok(dark.every((r) => ['title-1', 'title-3'].includes(r.title_id))); // 16+ and 18+
  // channelMatches mirrors the same rules
  assert.equal(channelMatches(CHANNEL_ROWS[2], { genre: 'Horror', maturity: '18' }), false);
  assert.equal(channelMatches(CHANNEL_ROWS[1], { genre: 'Comedy', maturity: '7' }), false);
  assert.equal(channelMatches(CHANNEL_ROWS[0], { genre: 'Comedy', maturity: '7' }), true);
});

// ───────────────────────────── /v1/epg ─────────────────────────────
test('epg backfills missing days server-side, then returns the grid grouped by channel', async () => {
  const inserts = [];
  const todayKey = new Date().toISOString().slice(0, 10);
  const calls = useDb((sql) => {
    if (sql.includes('FROM sf_channels')) return CHANNEL_ROWS;
    if (sql.includes('SELECT id, title, genre, maturity, sort FROM sf_titles')) return TITLE_ROWS;
    if (sql.includes('to_char(day')) return []; // no days exist yet
    if (sql.includes('INSERT INTO sf_schedule')) {
      inserts.push(sql);
      return [];
    }
    if (sql.includes('FROM sf_schedule s JOIN')) {
      return [
        { id: 'sf1-x', channel: 'sf1', slot_index: 0, starts_at: `${todayKey}T00:00:00.000Z`, duration_min: 60, title_id: 'title-1', title: 'Iridescence', genre: 'Sci-Fi', maturity: '16', poster: '/posters/p1.jpg', year: 2026, kind: 'movie', title_duration_min: 90 },
        { id: 'sf6-x', channel: 'sf6', slot_index: 0, starts_at: `${todayKey}T00:00:00.000Z`, duration_min: 45, title_id: 'title-2', title: 'Low Tops', genre: 'Comedy', maturity: '7', poster: '/posters/p2.jpg', year: 2025, kind: 'movie', title_duration_min: 158 },
      ];
    }
    return [];
  });
  const res = await call('GET', '/api/v1/epg');
  assert.equal(res.status, 200);
  // all 14 days were missing → the API must have inserted rows for every one of them
  assert.ok(inserts.length > 0, 'expected schedule INSERTs for missing days');
  const firstInsert = calls.find((c) => c.sql.startsWith('INSERT INTO sf_schedule'));
  assert.equal(firstInsert.params[6], todayKey);
  assert.equal(res.json.channels.length, 3);
  const kids = res.json.channels.find((c) => c.id === 'sf6');
  assert.equal(kids.name, 'Kids Zone');
  assert.equal(kids.slots[0].title, 'Low Tops');
  assert.equal(res.json.days[0], todayKey);
  afterEach();
});

test('epg skips regeneration when all 14 days already exist', async () => {
  let insertSeen = false;
  const wantedKeys = Array.from({ length: 14 }, (_, i) => new Date(Date.now() + i * 86400000).toISOString().slice(0, 10));
  useDb((sql) => {
    if (sql.includes('FROM sf_channels')) return CHANNEL_ROWS;
    if (sql.includes('SELECT id, title, genre, maturity, sort FROM sf_titles')) return TITLE_ROWS;
    if (sql.includes('to_char(day')) return wantedKeys.map((day_key) => ({ day_key }));
    if (sql.includes('INSERT INTO sf_schedule')) {
      insertSeen = true;
      return [];
    }
    if (sql.includes('FROM sf_schedule s JOIN')) return [];
    return [];
  });
  const res = await call('GET', '/api/v1/epg');
  assert.equal(res.status, 200);
  assert.equal(insertSeen, false, 'no INSERT when all days exist');
  afterEach();
});

// ───────────────────────────── profiles ─────────────────────────────
test('profiles list requires a device id and only uses parameterized SQL', async () => {
  const calls = useDb((sql) => {
    if (sql.includes('FROM sf_profiles')) return [{ ...PROFILE_ROW, pin_hash: 'x' }];
    return [];
  });
  const bad = await call('GET', '/api/v1/profiles');
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error, 'invalid_device_id');

  const res = await call('GET', '/api/v1/profiles?device_id=device-abc123');
  assert.equal(res.status, 200);
  assert.equal(res.json.profiles.length, 1);
  assert.equal(res.json.profiles[0].name, 'Thandi');
  assert.equal(res.json.profiles[0].has_pin, true);
  assert.ok(!('pin_hash' in res.json.profiles[0]), 'the hash must never leave the server');
  const listQuery = calls.find((c) => c.sql.includes('WHERE device_id = $1'));
  assert.ok(listQuery);
  assert.deepEqual(listQuery.params, ['device-abc123']);
  afterEach();
});

test('profile create hashes the pin with bcrypt and never stores a default', async () => {
  const captured = [];
  __setTestQuery((sql, params) => {
    captured.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
    if (sql.includes('count(*)')) return [{ n: 0 }];
    if (sql.includes('INSERT INTO sf_profiles')) return [{ ...PROFILE_ROW, name: params[1], pin_hash: params[4] }];
    return [];
  });
  const withPin = await call('POST', '/api/v1/profiles', { body: { device_id: 'device-abc123', name: 'Sipho', pin: '2468' } });
  assert.equal(withPin.status, 201);
  const insert = captured.find((c) => c.sql.includes('INSERT INTO sf_profiles'));
  assert.equal(withPin.json.ok, true);
  assert.equal(insert.params[0], 'device-abc123');
  assert.equal(insert.params[1], 'Sipho');
  assert.match(insert.params[4], /^\$2[aby]\$/); // bcrypt digest, not the plain pin
  assert.notEqual(insert.params[4], '2468');
  assert.equal(await bcrypt.compare('2468', insert.params[4]), true);
  assert.equal(withPin.json.profile.has_pin, true);

  const withoutPin = await call('POST', '/api/v1/profiles', { body: { device_id: 'device-abc123', name: 'Kids Zone', kid: true } });
  assert.equal(withoutPin.status, 201);
  assert.equal(withoutPin.json.profile.has_pin, false); // NO default pin
  const insert2 = captured.filter((c) => c.sql.includes('INSERT INTO sf_profiles'))[1];
  assert.equal(insert2.params[4], null);
  afterEach();
});

test('profile create validates name, avatar and rejects the 9th profile', async () => {
  useDb(() => [{ n: 0 }]);
  const noName = await call('POST', '/api/v1/profiles', { body: { device_id: 'device-abc123' } });
  assert.equal(noName.status, 400);
  assert.equal(noName.json.error, 'invalid_name');
  const badAvatar = await call('POST', '/api/v1/profiles', { body: { device_id: 'device-abc123', name: 'X', avatar: '/posters/p1.jpg' } });
  assert.equal(badAvatar.status, 400);
  assert.equal(badAvatar.json.error, 'invalid_avatar');
  const badPin = await call('POST', '/api/v1/profiles', { body: { device_id: 'device-abc123', name: 'X', pin: '12' } });
  assert.equal(badPin.status, 400);
  assert.equal(badPin.json.error, 'invalid_pin');
  const full = await call('POST', '/api/v1/profiles', { body: { device_id: 'device-abc123', name: 'X', name2: 1 } });
  assert.equal(full.status, 201);
  afterEach();

  useDb((sql) => (sql.includes('count(*)') ? [{ n: 8 }] : []));
  const ninth = await call('POST', '/api/v1/profiles', { body: { device_id: 'device-abc123', name: 'One too many' } });
  assert.equal(ninth.status, 409);
  assert.equal(ninth.json.error, 'too_many_profiles');
  afterEach();
});

test('profile PATCH sets and clears the pin, scoped to the owning device', async () => {
  const hash = await bcrypt.hash('1357', 4);
  const captured = [];
  __setTestQuery((sql, params) => {
    captured.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
    if (sql.includes('UPDATE sf_profiles')) {
      // SET pin_hash = $3 … (3 params) sets the pin; SET pin_hash = NULL … (2 params) clears it
      return [{ ...PROFILE_ROW, pin_hash: params.length === 3 ? params[2] : null }];
    }
    return [];
  });
  const set = await call('PATCH', `/api/v1/profiles/${PROFILE_ROW.id}`, { body: { device_id: 'device-abc123', pin: '1357' } });
  assert.equal(set.status, 200);
  const update = captured.find((c) => c.sql.includes('UPDATE sf_profiles'));
  assert.match(update.params[2], /^\$2[aby]\$/);
  assert.equal(set.json.profile.has_pin, true);

  const clear = await call('PATCH', `/api/v1/profiles/${PROFILE_ROW.id}`, { body: { device_id: 'device-abc123', pin: null } });
  assert.equal(clear.status, 200);
  const clearUpdate = captured.filter((c) => c.sql.includes('UPDATE sf_profiles'))[1];
  assert.ok(clearUpdate.sql.includes('pin_hash = NULL'));
  assert.equal(clear.json.profile.has_pin, false);
  afterEach();

  // wrong device → the UPDATE matches no rows → not found (no information leak)
  __setTestQuery(() => []);
  const none = await call('PATCH', `/api/v1/profiles/${PROFILE_ROW.id}`, { body: { device_id: 'device-xyz789', pin: '9999' } });
  assert.equal(none.status, 404);
  // a 36-char non-hex id reaches the handler and is rejected; shorter junk just misses the route
  const badUuid = await call('PATCH', '/api/v1/profiles/111111111111111111111111111111111111', { body: { device_id: 'device-abc123', pin: '9999' } });
  assert.equal(badUuid.status, 400);
  assert.equal(badUuid.json.error, 'invalid_id');
  const shortJunk = await call('PATCH', '/api/v1/profiles/not-a-uuid', { body: { device_id: 'device-abc123', pin: '9999' } });
  assert.equal(shortJunk.status, 404);
  afterEach();
});

test('verify accepts the right pin and rejects the wrong one (rate limited)', async () => {
  const hash = await bcrypt.hash('1234', 4);
  let attempts = 0;
  __setTestQuery((sql) => {
    if (sql.includes('DELETE FROM sf_pin_attempts')) return [];
    if (sql.includes('count(*)::int AS n FROM sf_pin_attempts')) {
      attempts += 1;
      return [{ n: attempts - 1 }]; // 0, 1, 2, … per request
    }
    if (sql.includes('INSERT INTO sf_pin_attempts')) return [];
    if (sql.includes('FROM sf_profiles WHERE id = $1')) {
      return [{ ...PROFILE_ROW, pin_hash: hash }];
    }
    return [];
  });
  const good = await call('POST', `/api/v1/profiles/${PROFILE_ROW.id}/verify`, { body: { device_id: 'device-abc123', pin: '1234' } });
  assert.equal(good.status, 200);
  assert.equal(good.json.ok, true);
  assert.ok(!('pin_hash' in good.json.profile));

  const bad = await call('POST', `/api/v1/profiles/${PROFILE_ROW.id}/verify`, { body: { device_id: 'device-abc123', pin: '9999' } });
  assert.equal(bad.status, 401);
  assert.equal(bad.json.error, 'wrong_pin');
  afterEach();

  // rate limit: 10th attempt within the hour is refused before the comparison
  __setTestQuery((sql) => {
    if (sql.includes('DELETE FROM sf_pin_attempts')) return [];
    if (sql.includes('count(*)::int AS n FROM sf_pin_attempts')) return [{ n: 10 }];
    return [];
  });
  const limited = await call('POST', `/api/v1/profiles/${PROFILE_ROW.id}/verify`, { body: { device_id: 'device-abc123', pin: '1234' } });
  assert.equal(limited.status, 429);
  assert.equal(limited.json.error, 'too_many_attempts');
  afterEach();

  // a profile without a pin cannot be "verified"
  __setTestQuery((sql) => (sql.includes('FROM sf_profiles WHERE id = $1') ? [{ ...PROFILE_ROW, pin_hash: null }] : []));
  const noPin = await call('POST', `/api/v1/profiles/${PROFILE_ROW.id}/verify`, { body: { device_id: 'device-abc123', pin: '1234' } });
  assert.equal(noPin.status, 409);
  assert.equal(noPin.json.error, 'no_pin_set');
  afterEach();
});

// ───────────────────────────── watchlist ─────────────────────────────
test('watchlist GET scopes by device or profile', async () => {
  const captured = [];
  __setTestQuery((sql, params) => {
    captured.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
    if (sql.includes('FROM sf_watchlist')) return [{ title_id: 'title-1', created_at: '2026-01-01T00:00:00.000Z' }];
    return [];
  });
  const byDevice = await call('GET', '/api/v1/watchlist?device_id=device-abc123');
  assert.equal(byDevice.status, 200);
  assert.deepEqual(byDevice.json.items, [{ title_id: 'title-1', created_at: '2026-01-01T00:00:00.000Z' }]);
  const deviceQuery = captured[captured.length - 1];
  assert.ok(deviceQuery.sql.includes('profile_id IS NULL'));
  assert.deepEqual(deviceQuery.params, ['device-abc123']);

  const byProfile = await call('GET', `/api/v1/watchlist?profile_id=${PROFILE_ROW.id}`);
  assert.equal(byProfile.status, 200);
  const profileQuery = captured[captured.length - 1];
  assert.ok(profileQuery.sql.includes('profile_id = $1'));
  assert.deepEqual(profileQuery.params, [PROFILE_ROW.id]);

  const missing = await call('GET', '/api/v1/watchlist');
  assert.equal(missing.status, 400);
  assert.equal(missing.json.error, 'missing_owner');
  afterEach();
});

test('watchlist POST validates the title and inserts idempotently', async () => {
  const captured = [];
  __setTestQuery((sql, params) => {
    captured.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
    if (sql.includes('FROM sf_titles WHERE id = $1') && params[0] === 'title-1') return [{ ok: 1 }];
    if (sql.includes('INSERT INTO sf_watchlist')) return [];
    return [];
  });
  const res = await call('POST', '/api/v1/watchlist', { body: { device_id: 'device-abc123', title_id: 'title-1' } });
  assert.equal(res.status, 201);
  const insert = captured.find((c) => c.sql.includes('INSERT INTO sf_watchlist'));
  assert.ok(insert.sql.includes('WHERE NOT EXISTS'), 'insert must be guarded so it is idempotent');
  assert.deepEqual(insert.params, ['device-abc123', null, 'title-1']);

  const unknownTitle = await call('POST', '/api/v1/watchlist', { body: { device_id: 'device-abc123', title_id: 'title-999' } });
  assert.equal(unknownTitle.status, 404);
  assert.equal(unknownTitle.json.error, 'title_not_found');

  const badTitle = await call('POST', '/api/v1/watchlist', { body: { device_id: 'device-abc123', title_id: "title-1'; DROP TABLE sf_titles" } });
  assert.equal(badTitle.status, 400);
  assert.equal(badTitle.json.error, 'invalid_title_id');
  afterEach();
});

test('watchlist DELETE removes by title (idempotent) via query params', async () => {
  const captured = [];
  __setTestQuery((sql, params) => {
    captured.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
    if (sql.includes('DELETE FROM sf_watchlist')) return [{ id: 'w1' }];
    return [];
  });
  const res = await call('DELETE', '/api/v1/watchlist?device_id=device-abc123&title_id=title-2');
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { ok: true, title_id: 'title-2', removed: true });
  const del = captured[0];
  assert.ok(del.sql.includes('profile_id IS NULL'));
  assert.deepEqual(del.params, ['device-abc123', 'title-2']);

  // deleting something that is not there is still ok:true
  __setTestQuery(() => []);
  const again = await call('DELETE', '/api/v1/watchlist?device_id=device-abc123&title_id=title-2');
  assert.equal(again.status, 200);
  assert.equal(again.json.removed, false);
  afterEach();
});

// ───────────────────────────── misc helpers ─────────────────────────────
test('fnv is stable and in uint32 range', () => {
  assert.equal(fnv('sf1-2026-06-01-0'), fnv('sf1-2026-06-01-0'));
  assert.notEqual(fnv('sf1-2026-06-01-0'), fnv('sf1-2026-06-01-1'));
  assert.ok(fnv('x') >= 0 && fnv('x') <= 4294967295);
});
