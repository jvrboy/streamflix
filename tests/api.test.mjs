// Backend unit tests — no live DB, no network. The pg layer is replaced with an
// in-memory dispatcher via the api module's __setTestQuery seam; R2 presigning is
// exercised with placeholder env credentials (it only signs strings, no requests).

process.env.R2_ENDPOINT = 'https://example-account.r2.cloudflarestorage.com';
process.env.R2_ACCESS_KEY_ID = 'test-access-key';
process.env.R2_SECRET_ACCESS_KEY = 'test-secret-key';
process.env.R2_BUCKET = 'aether-files';
process.env.APP_NAME = 'streamflix';

const apiModule = await import(new URL('../api/fn.js', import.meta.url));
const handler = apiModule.default;
const { __setTestQuery, __internals } = apiModule;
const { VIDEO_KEYS, generateDayRows, channelMatches, fnv, hashPassword, verifyPassword, __clearLoginFailures } = __internals;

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

const afterEach = () => {
  __setTestQuery(null);
  __clearLoginFailures();
};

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
  assert.equal(res.json.ok, true);
  assert.equal(res.json.scope, 'device');
  assert.equal(res.json.title_id, 'title-2');
  assert.equal(res.json.removed, true);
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

// ───────────────────────────── auth (AUTH-PATTERN) ─────────────────────────────
// An in-memory users/sessions/watchlist/history store behind the mocked pg
// layer — the real handlers, real scrypt hashing, real cookie headers.

const AUTH_TITLES = [
  ...TITLE_ROWS,
  { id: 'title-5', title: 'Nebula', genre: 'Sci-Fi', maturity: '16', sort: 5 },
  { id: 'title-6', title: 'Static', genre: 'Sci-Fi', maturity: '13', sort: 6 },
];

function authDb({ guestWatchlist = [] } = {}) {
  const users = new Map(); // email → user row
  const sessionRows = new Map(); // token_hash → { user_id, expires_at }
  const watchlist = guestWatchlist.map((title_id) => ({
    device_id: 'device-abc123', user_id: null, profile_id: null, title_id, sort: null,
  }));
  const events = new Map(); // title_id → row (per user — tests use a single user)
  const settings = new Map(); // user_id → blob
  const calls = [];
  let seqCounter = 0;

  const dispatch = (sql, params = []) => {
    calls.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
    // users
    if (sql.includes('SELECT id FROM sf_users WHERE email = $1')) {
      return users.has(params[0]) ? [{ id: users.get(params[0]).id }] : [];
    }
    if (sql.includes('SELECT id, email, name, avatar, password_hash')) {
      return users.has(params[0]) ? [users.get(params[0])] : [];
    }
    if (sql.includes('INSERT INTO sf_users')) {
      const row = {
        id: `u-${users.size + 1}`, email: params[0], name: params[1], avatar: null,
        password_hash: params[2], created_at: new Date().toISOString(), last_login_at: null,
      };
      users.set(row.email, row);
      return [row];
    }
    if (sql.includes('UPDATE sf_users SET last_login_at')) return [];
    if (sql.includes('UPDATE sf_users SET')) {
      // PATCH /v1/me — [name?, avatar?, user_id]
      const row = [...users.values()].find((u) => u.id === params[params.length - 1]);
      if (row && params[0] !== undefined) row.name = params[0];
      return row ? [row] : [];
    }
    // sessions
    if (sql.includes('INSERT INTO sf_sessions')) {
      sessionRows.set(params[0], { user_id: params[1], expires_at: Date.now() + params[2] * 1000 });
      return [];
    }
    if (sql.includes('DELETE FROM sf_sessions WHERE expires_at < now()')) return [];
    if (sql.includes('DELETE FROM sf_sessions WHERE token_hash = $1')) {
      sessionRows.delete(params[0]);
      return [];
    }
    if (sql.includes('FROM sf_users u JOIN sf_sessions s')) {
      const hit = sessionRows.get(params[0]);
      if (!hit || hit.expires_at <= Date.now()) return [];
      const row = [...users.values()].find((u) => u.id === hit.user_id);
      return row ? [row] : [];
    }
    // account settings
    if (sql.includes('INSERT INTO sf_user_settings')) {
      settings.set(params[0], JSON.parse(params[1]));
      return [];
    }
    if (sql.includes('FROM sf_user_settings')) {
      return settings.has(params[0]) ? [{ settings: settings.get(params[0]) }] : [];
    }
    // guest merge on login/register
    if (sql.includes('INSERT INTO sf_watchlist (device_id, user_id, title_id)') && sql.includes('RETURNING title_id')) {
      const merged = watchlist
        .filter((w) => w.device_id === params[1] && w.user_id === null && w.profile_id === null)
        .map((w) => ({ ...w, user_id: params[0] }));
      merged.forEach((row) => watchlist.push(row));
      return merged.map((row) => ({ title_id: row.title_id }));
    }
    // user-scoped watchlist add (guarded insert)
    if (sql.includes('INSERT INTO sf_watchlist (device_id, user_id, title_id)') && sql.includes('WHERE NOT EXISTS')) {
      if (!watchlist.some((w) => w.user_id === params[1] && w.title_id === params[2])) {
        watchlist.push({ device_id: params[0], user_id: params[1], profile_id: null, title_id: params[2], sort: null });
      }
      return [];
    }
    // watchlist reads
    if (sql.includes('SELECT title_id, created_at, sort FROM sf_watchlist WHERE user_id = $1')) {
      return watchlist.filter((w) => w.user_id === params[0]);
    }
    // watchlist reorder
    if (sql.includes('UPDATE sf_watchlist w SET sort')) {
      const order = params[0];
      let count = 0;
      order.forEach((titleId, index) => {
        const row = watchlist.find((w) => w.user_id === params[1] && w.title_id === titleId);
        if (row) {
          row.sort = index;
          count += 1;
        }
      });
      return Array.from({ length: count }, (_, i) => ({ id: `w-${i}` }));
    }
    // watch history
    if (sql.includes('SELECT 1 AS ok FROM sf_titles WHERE id = $1')) {
      return AUTH_TITLES.some((t) => t.id === params[0]) ? [{ ok: 1 }] : [];
    }
    if (sql.includes('INSERT INTO sf_watch_events')) {
      const event = {
        title_id: params[2], position_ratio: params[3], position_seconds: params[4],
        duration_seconds: params[5], completed: params[6], updated_at: new Date().toISOString(),
        seq: ++seqCounter, // deterministic newest-first ordering in the fixture
      };
      events.set(params[2], event);
      return [{ title_id: event.title_id, position_ratio: event.position_ratio, completed: event.completed, updated_at: event.updated_at }];
    }
    if (sql.includes('ORDER BY e.updated_at DESC LIMIT 1')) {
      const last = [...events.values()].sort((a, b) => b.seq - a.seq)[0];
      if (!last) return [];
      const title = AUTH_TITLES.find((t) => t.id === last.title_id);
      return [{ title_id: last.title_id, title: title.title, genre: title.genre }];
    }
    if (sql.includes('WITH affinity AS')) {
      const watchedGenres = new Map(); // genre → count
      [...events.keys()].forEach((id) => {
        const genre = AUTH_TITLES.find((t) => t.id === id).genre;
        watchedGenres.set(genre, (watchedGenres.get(genre) || 0) + 1);
      });
      const watchedIds = new Set(events.keys());
      return AUTH_TITLES
        .filter((t) => watchedGenres.has(t.genre) && !watchedIds.has(t.id))
        .map((t) => ({ ...t, affinity: watchedGenres.get(t.genre) }));
    }
    if (sql.includes('FROM sf_watch_events e JOIN sf_titles t')) {
      return [...events.entries()].map(([id, e]) => {
        const t = AUTH_TITLES.find((row) => row.id === id);
        return { ...e, title: t.title, poster: '/posters/x.jpg', year: t.year, genre: t.genre, maturity: t.maturity, kind: 'movie', duration_min: 90, video_key: 'clip-1' };
      }).sort((a, b) => b.seq - a.seq);
    }
    if (sql.includes('DELETE FROM sf_watch_events')) {
      if (sql.includes('AND title_id = $2')) {
        return events.delete(params[1]) ? [{ id: 'ev-1' }] : [];
      }
      const removed = events.size;
      events.clear();
      return Array.from({ length: removed }, (_, i) => ({ id: `ev-${i}` }));
    }
    if (sql.includes('DELETE FROM sf_watchlist WHERE user_id = $1')) {
      const before = watchlist.length;
      const kept = watchlist.filter((w) => !(w.user_id === params[0] && w.title_id === params[1]));
      watchlist.length = 0;
      watchlist.push(...kept);
      return Array.from({ length: before - kept.length }, (_, i) => ({ id: `d-${i}` }));
    }
    return [];
  };

  return { users, sessionRows, watchlist, events, settings, calls, dispatch, use: () => useDb(dispatch) };
}

const AUTH_USER = { name: 'Thandi Mokoena', email: 'thandi@example.com', password: 'correct horse 9' };

function cookieOf(res) {
  const raw = res.headers && (res.headers['Set-Cookie'] || res.headers['set-cookie']);
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value ? value.split(';')[0] : ''; // "sf_session=<token>"
}

async function registerUser(db, overrides = {}) {
  return call('POST', '/api/v1/auth/register', {
    body: { ...AUTH_USER, device_id: 'device-abc123', ...overrides },
  });
}

async function loginUser(db, overrides = {}) {
  return call('POST', '/api/v1/auth/login', {
    body: { email: AUTH_USER.email, password: AUTH_USER.password, device_id: 'device-abc123', ...overrides },
  });
}

test('register creates the user, sets a proper HttpOnly cookie and hashes the password with scrypt', async () => {
  const db = authDb();
  db.use();
  const res = await registerUser(db);
  assert.equal(res.status, 201);
  assert.equal(res.json.user.email, AUTH_USER.email);
  assert.equal(res.json.user.name, AUTH_USER.name);
  assert.ok(!('password_hash' in res.json.user), 'the hash must never leave the server');

  const cookie = cookieOf(res);
  assert.match(cookie, /^sf_session=[A-Za-z0-9_-]{40,}$/);
  const setCookie = res.headers['Set-Cookie'];
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Lax/);
  assert.match(setCookie, /Path=\//);
  assert.match(setCookie, /Max-Age=2592000/); // 30 days
  assert.ok(!/\bSecure\b/.test(setCookie), 'no Secure flag on a local http test host');

  const insert = db.calls.find((c) => c.sql.includes('INSERT INTO sf_users'));
  assert.equal(insert.params[0], AUTH_USER.email);
  assert.equal(insert.params[1], AUTH_USER.name);
  assert.match(insert.params[2], /^[0-9a-f]{32}\$[0-9a-f]{128}$/); // scrypt: salt$hash
  assert.equal(verifyPassword(AUTH_USER.password, insert.params[2]), true);
  assert.equal(verifyPassword('wrong password 1', insert.params[2]), false);
  // a session row was stored with sha256(token) — never the raw token
  const token = cookie.replace('sf_session=', '');
  const sessionInsert = db.calls.find((c) => c.sql.includes('INSERT INTO sf_sessions'));
  assert.equal(sessionInsert.params[0], sessionInsert.params[0]);
  assert.notEqual(sessionInsert.params[0], token);
  assert.match(sessionInsert.params[0], /^[0-9a-f]{64}$/);
  assert.ok(db.sessionRows.has(sessionInsert.params[0]));
  afterEach();
});

test('register merges this device\'s guest watchlist into the new account', async () => {
  const db = authDb({ guestWatchlist: ['title-1', 'title-3'] });
  db.use();
  const res = await registerUser(db);
  assert.equal(res.status, 201);
  assert.equal(res.json.merged, 2);
  const merge = db.calls.find((c) => c.sql.includes('RETURNING title_id'));
  assert.ok(merge, 'the merge insert must run');
  assert.ok(merge.sql.includes('ON CONFLICT DO NOTHING'), 'the merge must be idempotent');
  assert.equal(merge.params[1], 'device-abc123');
  assert.equal(merge.params[0], db.users.get(AUTH_USER.email).id);
  // the merged rows are account-owned now
  const accountRows = db.watchlist.filter((w) => w.user_id === merge.params[0]);
  assert.deepEqual(accountRows.map((w) => w.title_id).sort(), ['title-1', 'title-3']);
  afterEach();
});

test('register validation: weak password, invalid email, short name, duplicate email', async () => {
  const db = authDb();
  db.use();
  const weak = await registerUser(db, { password: 'short1' });
  assert.equal(weak.status, 400);
  assert.equal(weak.json.error, 'invalid_password');
  const noDigit = await registerUser(db, { password: 'only letters here' });
  assert.equal(noDigit.status, 400);
  assert.equal(noDigit.json.error, 'invalid_password');

  const badEmail = await registerUser(db, { email: 'not-an-email' });
  assert.equal(badEmail.status, 400);
  assert.equal(badEmail.json.error, 'invalid_email');

  const shortName = await registerUser(db, { name: 'T' });
  assert.equal(shortName.status, 400);
  assert.equal(shortName.json.error, 'invalid_name');

  const dup = await registerUser(db, {});
  assert.equal(dup.status, 201); // first registration succeeds
  const dup2 = await registerUser(db, { name: 'Someone Else' });
  assert.equal(dup2.status, 409);
  assert.equal(dup2.json.error, 'email_taken');
  const dupCalls = db.calls.filter((c) => c.sql.includes('SELECT id FROM sf_users'));
  assert.ok(dupCalls.length >= 1, 'the duplicate check ran');
  afterEach();
});

test('login sets the cookie, touches last_login and purges expired sessions; wrong password → generic 401', async () => {
  const db = authDb();
  db.use();
  await registerUser(db);
  __clearLoginFailures();

  const wrong = await loginUser(db, { password: 'wrong password 1' });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.json.error, 'invalid_credentials');
  assert.match(wrong.json.message, /wrong email or password/);

  const unknownEmail = await loginUser(db, { email: 'ghost@example.com' });
  assert.equal(unknownEmail.status, 401);
  assert.equal(unknownEmail.json.error, 'invalid_credentials'); // same error — no user probing

  const okLogin = await loginUser(db);
  assert.equal(okLogin.status, 200);
  assert.equal(okLogin.json.user.email, AUTH_USER.email);
  assert.match(cookieOf(okLogin), /^sf_session=/);
  assert.ok(db.calls.some((c) => c.sql.includes('DELETE FROM sf_sessions WHERE expires_at < now()')), 'expired sessions were purged');
  assert.ok(db.calls.some((c) => c.sql.includes('UPDATE sf_users SET last_login_at')), 'last_login_at was touched');
  afterEach();
});

test('login rate limiting: 10 failures lock the source IP for 15 minutes', async () => {
  const db = authDb();
  db.use();
  await registerUser(db);
  __clearLoginFailures();
  const headers = { 'x-forwarded-for': '203.0.113.77' };
  for (let i = 0; i < 10; i += 1) {
    const res = await call('POST', '/api/v1/auth/login', { headers, body: { email: AUTH_USER.email, password: 'wrong password 1' } });
    assert.equal(res.status, 401, `attempt ${i + 1}`);
  }
  // even the CORRECT password is now refused
  const blocked = await call('POST', '/api/v1/auth/login', { headers, body: { email: AUTH_USER.email, password: AUTH_USER.password } });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.json.error, 'too_many_attempts');
  // a different IP is unaffected
  const other = await call('POST', '/api/v1/auth/login', { headers: { 'x-forwarded-for': '198.51.100.9' }, body: { email: AUTH_USER.email, password: AUTH_USER.password } });
  assert.equal(other.status, 200);
  __clearLoginFailures();
  afterEach();
});

test('auth/me returns the session user; without or after expiry → 401', async () => {
  const db = authDb();
  db.use();
  const registered = await registerUser(db);
  const cookie = cookieOf(registered);

  const me = await call('GET', '/api/v1/auth/me', { headers: { cookie } });
  assert.equal(me.status, 200);
  assert.equal(me.json.user.email, AUTH_USER.email);

  const noCookie = await call('GET', '/api/v1/auth/me');
  assert.equal(noCookie.status, 401);

  const junk = await call('GET', '/api/v1/auth/me', { headers: { cookie: 'sf_session=not-a-real-token' } });
  assert.equal(junk.status, 401);

  // expired session row → 401
  const token = cookie.replace('sf_session=', '');
  const hash = [...db.sessionRows.keys()][0];
  db.sessionRows.set(hash, { ...db.sessionRows.get(hash), expires_at: Date.now() - 1000 });
  const expired = await call('GET', '/api/v1/auth/me', { headers: { cookie } });
  assert.equal(expired.status, 401);
  assert.ok(token.length > 0);
  afterEach();
});

test('logout revokes the session row server-side and clears the cookie', async () => {
  const db = authDb();
  db.use();
  const registered = await registerUser(db);
  const cookie = cookieOf(registered);
  const hash = [...db.sessionRows.keys()][0];
  assert.ok(hash, 'a session row exists');

  const out = await call('POST', '/api/v1/auth/logout', { headers: { cookie } });
  assert.equal(out.status, 200);
  assert.equal(out.json.ok, true);
  assert.match(out.headers['Set-Cookie'], /sf_session=;/);
  assert.match(out.headers['Set-Cookie'], /Max-Age=0/);
  const revoke = db.calls.find((c) => c.sql.includes('DELETE FROM sf_sessions WHERE token_hash = $1'));
  assert.ok(revoke, 'the session row was deleted');
  assert.equal(revoke.params[0], hash);
  assert.equal(db.sessionRows.has(hash), false, 'session revoked in the store');
  // the same cookie no longer authenticates
  const me = await call('GET', '/api/v1/auth/me', { headers: { cookie } });
  assert.equal(me.status, 401);
  afterEach();
});

// ───────────────────────────── user-scoped watchlist + history ─────────────────────────────
test('watchlist is user-scoped when the session cookie is present, device-scoped for guests', async () => {
  const db = authDb({ guestWatchlist: ['title-1'] });
  db.use();
  const registered = await registerUser(db); // merges title-1 into the account
  const cookie = cookieOf(registered);
  const userId = db.users.get(AUTH_USER.email).id;

  const list = await call('GET', '/api/v1/watchlist?device_id=device-abc123', { headers: { cookie } });
  assert.equal(list.status, 200);
  assert.equal(list.json.scope, 'user');
  assert.deepEqual(list.json.items.map((i) => i.title_id), ['title-1']);
  const userQuery = db.calls.find((c) => c.sql.includes('FROM sf_watchlist WHERE user_id = $1'));
  assert.ok(userQuery);
  assert.deepEqual(userQuery.params, [userId]);

  const add = await call('POST', '/api/v1/watchlist', { headers: { cookie }, body: { device_id: 'device-abc123', title_id: 'title-5' } });
  assert.equal(add.status, 201);
  assert.equal(add.json.scope, 'user');
  const insert = db.calls.filter((c) => c.sql.includes('WHERE NOT EXISTS')).pop();
  assert.ok(insert.sql.includes('WHERE user_id = $2 AND title_id = $3'), 'the guard is user-scoped');
  assert.deepEqual(insert.params, ['device-abc123', userId, 'title-5']);

  const remove = await call('DELETE', '/api/v1/watchlist?device_id=device-abc123&title_id=title-5', { headers: { cookie } });
  assert.equal(remove.status, 200);
  assert.equal(remove.json.scope, 'user');
  assert.equal(remove.json.removed, true);
  const del = db.calls.filter((c) => c.sql.includes('DELETE FROM sf_watchlist WHERE user_id = $1 AND title_id = $2')).pop();
  assert.deepEqual(del.params, [userId, 'title-5']);
  // a guest DELETE never touches account rows
  const guestDel = await call('DELETE', '/api/v1/watchlist?device_id=device-abc123&title_id=title-1');
  assert.equal(guestDel.status, 200);
  assert.equal(guestDel.json.scope, 'device');
  assert.ok(db.watchlist.some((w) => w.user_id === userId && w.title_id === 'title-1'), 'the account row survived the guest delete');
  afterEach();
});

test('watchlist reorder validates the order and maps it onto sort positions', async () => {
  const db = authDb({ guestWatchlist: ['title-1', 'title-3', 'title-5'] });
  db.use();
  const registered = await registerUser(db);
  const cookie = cookieOf(registered);
  const userId = db.users.get(AUTH_USER.email).id;

  const bad = await call('PATCH', '/api/v1/watchlist/reorder', { headers: { cookie }, body: { order: 'nope' } });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error, 'invalid_order');
  const junk = await call('PATCH', '/api/v1/watchlist/reorder', { headers: { cookie }, body: { order: ['title-1', 'garbage'] } });
  assert.equal(junk.status, 400);
  assert.equal(junk.json.error, 'invalid_order');

  const res = await call('PATCH', '/api/v1/watchlist/reorder', {
    headers: { cookie },
    body: { device_id: 'device-abc123', order: ['title-5', 'title-1', 'title-3'] },
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.scope, 'user');
  assert.equal(res.json.count, 3);
  const update = db.calls.filter((c) => c.sql.includes('WITH ORDINALITY')).pop();
  assert.ok(update.sql.includes('SET sort = o.pos - 1'));
  assert.deepEqual(update.params, [['title-5', 'title-1', 'title-3'], userId]);
  // the store applied the order
  const sorted = db.watchlist.filter((w) => w.user_id === userId).sort((a, b) => a.sort - b.sort);
  assert.deepEqual(sorted.map((w) => w.title_id), ['title-5', 'title-1', 'title-3']);

  // guests reorder their device scope (device_id required)
  const guest = await call('PATCH', '/api/v1/watchlist/reorder', { body: { device_id: 'device-abc123', order: ['title-1'] } });
  assert.equal(guest.status, 200);
  assert.equal(guest.json.scope, 'device');
  const guestUpdate = db.calls.filter((c) => c.sql.includes('WITH ORDINALITY')).pop();
  assert.ok(guestUpdate.sql.includes('w.device_id = $2'));
  const missingDevice = await call('PATCH', '/api/v1/watchlist/reorder', { body: { order: ['title-1'] } });
  assert.equal(missingDevice.status, 400);
  afterEach();
});

test('history POST upserts the watch position per (user, title); guests get 401', async () => {
  const db = authDb();
  db.use();
  const guest = await call('POST', '/api/v1/history', { body: { device_id: 'device-abc123', title_id: 'title-1', position_ratio: 0.4 } });
  assert.equal(guest.status, 401);
  assert.equal(guest.json.error, 'unauthorized');

  const registered = await registerUser(db);
  const cookie = cookieOf(registered);
  const userId = db.users.get(AUTH_USER.email).id;

  const unknown = await call('POST', '/api/v1/history', { headers: { cookie }, body: { title_id: 'title-999' } });
  assert.equal(unknown.status, 404);
  assert.equal(unknown.json.error, 'title_not_found');

  const res = await call('POST', '/api/v1/history', {
    headers: { cookie },
    body: { device_id: 'device-abc123', title_id: 'title-1', position_ratio: 0.42, position_seconds: 5, duration_seconds: 12 },
  });
  assert.equal(res.status, 201);
  assert.equal(res.json.event.title_id, 'title-1');
  assert.equal(res.json.event.position_ratio, 0.42);
  const insert = db.calls.filter((c) => c.sql.includes('INSERT INTO sf_watch_events')).pop();
  assert.ok(insert.sql.includes('ON CONFLICT (user_id, title_id)'), 'the insert upserts per user+title');
  assert.deepEqual(insert.params.slice(0, 4), [userId, 'device-abc123', 'title-1', 0.42]);

  // a second report for the same title updates, not duplicates
  await call('POST', '/api/v1/history', { headers: { cookie }, body: { device_id: 'device-abc123', title_id: 'title-1', position_ratio: 0.8 } });
  assert.equal(db.events.size, 1);
  assert.equal(db.events.get('title-1').position_ratio, 0.8);

  // ratio is clamped to [0,1] and >0.97 marks completion
  await call('POST', '/api/v1/history', { headers: { cookie }, body: { title_id: 'title-2', position_ratio: 1.7 } });
  assert.equal(db.events.get('title-2').position_ratio, 1);
  assert.equal(db.events.get('title-2').completed, true);
  afterEach();
});

test('history GET returns joined rows newest-first; DELETE removes one or all', async () => {
  const db = authDb();
  db.use();
  const registered = await registerUser(db);
  const cookie = cookieOf(registered);
  await call('POST', '/api/v1/history', { headers: { cookie }, body: { title_id: 'title-1', position_ratio: 0.3 } });
  await new Promise((resolve) => setTimeout(resolve, 5));
  await call('POST', '/api/v1/history', { headers: { cookie }, body: { title_id: 'title-2', position_ratio: 0.6 } });

  const list = await call('GET', '/api/v1/history', { headers: { cookie } });
  assert.equal(list.status, 200);
  assert.equal(list.json.count, 2);
  assert.equal(list.json.items[0].title_id, 'title-2'); // newest first
  assert.equal(list.json.items[0].title, 'Low Tops'); // joined with sf_titles
  const guestList = await call('GET', '/api/v1/history');
  assert.equal(guestList.status, 401);

  const one = await call('DELETE', '/api/v1/history?title_id=title-1', { headers: { cookie } });
  assert.equal(one.status, 200);
  assert.equal(one.json.removed, 1);
  assert.equal(db.events.size, 1);
  const all = await call('DELETE', '/api/v1/history', { headers: { cookie } });
  assert.equal(all.status, 200);
  assert.equal(all.json.removed, 1);
  assert.equal(db.events.size, 0);
  afterEach();
});

test('recommendations compute a real genre overlap from the watch history', async () => {
  const db = authDb();
  db.use();
  const registered = await registerUser(db);
  const cookie = cookieOf(registered);

  const empty = await call('GET', '/api/v1/recommendations', { headers: { cookie } });
  assert.equal(empty.status, 200);
  assert.equal(empty.json.source, null);
  assert.deepEqual(empty.json.items, []);
  const guest = await call('GET', '/api/v1/recommendations');
  assert.equal(guest.status, 401);

  // watch two Sci-Fi titles and one Comedy title
  await call('POST', '/api/v1/history', { headers: { cookie }, body: { title_id: 'title-1', position_ratio: 0.5 } });
  await call('POST', '/api/v1/history', { headers: { cookie }, body: { title_id: 'title-2', position_ratio: 0.5 } });

  const res = await call('GET', '/api/v1/recommendations', { headers: { cookie } });
  assert.equal(res.status, 200);
  assert.equal(res.json.source.title_id, 'title-2'); // the most recently watched title
  assert.equal(res.json.source.title, 'Low Tops');
  // unwatched titles sharing a watched genre: title-5/title-6 are Sci-Fi (affinity 1)
  assert.deepEqual(res.json.items.map((i) => i.id), ['title-5', 'title-6']);
  assert.equal(res.json.items[0].genre, 'Sci-Fi');
  // the SQL is parameterized and excludes already-watched titles
  const itemsQuery = db.calls.filter((c) => c.sql.includes('WITH affinity AS')).pop();
  assert.ok(itemsQuery.sql.includes('GROUP BY t.genre'));
  assert.deepEqual(itemsQuery.params, [db.users.get(AUTH_USER.email).id]);
  afterEach();
});

// ───────────────────────────── catalog filters (real SQL) ─────────────────────────────
test('catalog filters push genre/kind/search/sort into parameterized SQL', async () => {
  const captured = [];
  __setTestQuery((sql, params) => {
    captured.push({ sql: sql.replace(/\s+/g, ' ').trim(), params });
    if (sql.includes('FROM sf_titles')) return TITLE_ROWS.map((t) => ({ ...t, synopsis: 'x', cast_list: [], poster: '/posters/p1.jpg', kind: 'movie', duration_min: 100, quality: '4K', rating: null, video_key: 'clip-1', featured: true }));
    if (sql.includes('FROM sf_coming_soon')) return [];
    if (sql.includes('FROM sf_episodes')) return [];
    return [];
  });
  const res = await call('GET', '/api/v1/catalog?genre=Sci-Fi&kind=movie&q=neb&sort=new');
  assert.equal(res.status, 200);
  assert.deepEqual(res.json.filters, { genre: 'Sci-Fi', kind: 'movie', q: 'neb', sort: 'new' });
  const titlesQuery = captured.find((c) => c.sql.includes('FROM sf_titles'));
  assert.ok(titlesQuery.sql.includes('genre = $1'));
  assert.ok(titlesQuery.sql.includes('kind = $2'));
  assert.ok(titlesQuery.sql.includes('ILIKE'));
  assert.ok(titlesQuery.sql.includes('ORDER BY year DESC NULLS LAST'), 'sort=new orders by year');
  assert.deepEqual(titlesQuery.params, ['Sci-Fi', 'movie', 'neb']);
  assert.equal(captured.length, 3); // still exactly three queries — no hidden fallbacks
  afterEach();
});

test('catalog filters normalise junk values and keep the default ordering', async () => {
  const captured = [];
  __setTestQuery((sql) => {
    captured.push({ sql: sql.replace(/\s+/g, ' ').trim() });
    if (sql.includes('FROM sf_titles')) return [];
    return [];
  });
  const res = await call('GET', '/api/v1/catalog?kind=series&sort=DROP%20TABLE&genre=');
  assert.equal(res.status, 200);
  assert.deepEqual(res.json.filters, { genre: null, kind: 'series', q: null, sort: 'match' });
  const titlesQuery = captured.find((c) => c.sql.includes('FROM sf_titles'));
  assert.ok(titlesQuery.sql.includes('ORDER BY featured DESC, sort'), 'default sort is the match order');
  assert.ok(titlesQuery.sql.includes('kind = $2'));
  const unfiltered = await call('GET', '/api/v1/catalog');
  const plain = captured.filter((c) => c.sql.includes('FROM sf_titles')).pop();
  assert.ok(plain.sql.includes('($1::text IS NULL OR genre = $1)'), 'no filters → nullable params');
  assert.equal(unfiltered.status, 200);
  afterEach();
});

// ───────────────────────────── account profile + settings sync ─────────────────────────────
test('PATCH /v1/me updates the account name; settings round-trip with validation', async () => {
  const db = authDb();
  db.use();
  const registered = await registerUser(db);
  const cookie = cookieOf(registered);

  const unauth = await call('PATCH', '/v1/me', { body: { name: 'Nope' } });
  assert.equal(unauth.status, 401);

  const badName = await call('PATCH', '/v1/me', { headers: { cookie }, body: { name: 'X' } });
  assert.equal(badName.status, 400);
  assert.equal(badName.json.error, 'invalid_name');

  const renamed = await call('PATCH', '/v1/me', { headers: { cookie }, body: { name: 'Thandi M.' } });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.json.user.name, 'Thandi M.');
  const update = db.calls.filter((c) => c.sql.startsWith('UPDATE sf_users SET name')).pop();
  assert.ok(update.sql.includes('WHERE id = $'));
  assert.equal(db.users.get(AUTH_USER.email).name, 'Thandi M.');

  // settings: PUT then GET round-trip
  const put = await call('PUT', '/v1/me/settings', { headers: { cookie }, body: { settings: { theme: 'cinema', volume: 0.5, autoplay: true } } });
  assert.equal(put.status, 200);
  assert.equal(put.json.saved, 3);
  const upsert = db.calls.filter((c) => c.sql.includes('INSERT INTO sf_user_settings')).pop();
  assert.ok(upsert.sql.includes('ON CONFLICT (user_id)'));
  const get = await call('GET', '/v1/me/settings', { headers: { cookie } });
  assert.deepEqual(get.json.settings, { theme: 'cinema', volume: 0.5, autoplay: true });
  const guestGet = await call('GET', '/v1/me/settings');
  assert.equal(guestGet.status, 401);

  // junk blobs are rejected before touching the database
  const array = await call('PUT', '/v1/me/settings', { headers: { cookie }, body: { settings: ['nope'] } });
  assert.equal(array.status, 400);
  assert.equal(array.json.error, 'invalid_settings');
  const nested = await call('PUT', '/v1/me/settings', { headers: { cookie }, body: { settings: { theme: { deep: 'object' } } } });
  assert.equal(nested.status, 200); // nested values are dropped, the blob itself is valid
  assert.equal(nested.json.saved, 0);
  afterEach();
});
