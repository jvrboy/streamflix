-- StreamFlix schema (prefix: sf_) — idempotent; safe to run repeatedly.
-- The app connects as the DB owner (bypasses RLS); anon is locked out by RLS with no policies.

-- ─────────────────────────────────────────────────────────────────────────────
-- Channels for the live EPG (single source of truth for the schedule generator).
-- genre_filter / min_maturity / max_maturity define each channel's programme pool.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sf_channels (
  id           text PRIMARY KEY,
  name         text NOT NULL,
  glyph        text,
  color        text,
  tagline      text,
  genre_filter text[],
  min_maturity int,
  max_maturity int,
  sort         int NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE sf_channels ENABLE ROW LEVEL SECURITY;

INSERT INTO sf_channels (id, name, glyph, color, tagline, genre_filter, min_maturity, max_maturity, sort) VALUES
  ('sf1', 'StreamFlix One', '◉', '#e50914', 'Flagships all day',   NULL,                        NULL, NULL, 1),
  ('sf2', 'Noir',            '◐', '#8b8b96', 'Black, white, tense', '{Thriller,Horror,Drama}',  NULL, NULL, 2),
  ('sf3', 'Neon',            '◈', '#22d3ee', 'Sci-fi & animation',  '{Sci-Fi,Animation,Action}',NULL, NULL, 3),
  ('sf4', 'Laugh Track',     '☺', '#facc15', 'Comedy back to back',  '{Comedy,Romance}',          NULL, NULL, 4),
  ('sf5', 'After Dark',      '☾', '#a855f7', '18+ after 21:00',     NULL,                        16,   NULL, 5),
  ('sf6', 'Kids Zone',       '☀', '#34d399', '7+ only, always',     NULL,                        NULL, 7,    6)
ON CONFLICT (id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- Catalogue titles (the 12 featured rows the site ships with, as real data).
-- rating is real-or-NULL: no fabricated "% Match" numbers.
-- video_key points at the R2 media for this title (apps/streamflix/media/<key>.mp4).
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sf_titles (
  id           text PRIMARY KEY,
  title        text NOT NULL,
  synopsis     text NOT NULL DEFAULT '',
  cast_list    jsonb NOT NULL DEFAULT '[]',
  poster       text NOT NULL,
  year         int,
  maturity     text NOT NULL DEFAULT '13',
  genre        text NOT NULL DEFAULT 'Drama',
  kind         text NOT NULL DEFAULT 'movie',
  seasons      int,
  duration_min int,
  quality      text,
  rating       text,
  video_key    text NOT NULL,
  featured     boolean NOT NULL DEFAULT false,
  sort         int NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE sf_titles ENABLE ROW LEVEL SECURITY;

INSERT INTO sf_titles (id, title, synopsis, cast_list, poster, year, maturity, genre, kind, seasons, duration_min, quality, rating, video_key, featured, sort) VALUES
  ('title-1',  'Iridescence',  'A colourist discovers that the faces she restores in old films are quietly rewriting her own memories. Shot entirely through liquid-glass optics.', '["Naledi Mokoena","Tobias Rehn","Ayanda Zulu"]', '/posters/p1.jpg',  2026, '16', 'Sci-Fi',     'movie',  NULL,  90, '4K',    NULL, 'clip-1', true, 1),
  ('title-2',  'White Room',   'Two strangers wake in a gallery with no doors and one instruction: describe what you see. Every answer repaints the room.',                    '["Lerato Dube","Johan van Wyk","Mia Ferreira"]', '/posters/p2.jpg',  2025, '13', 'Drama',      'movie',  NULL, 107, '1080p', NULL, 'clip-2', true, 2),
  ('title-3',  'Liquid Metal', 'A courier in a chrome city has ninety minutes to deliver a package that keeps changing shape — and everyone wants it.',                    '["Sipho Nkosi","Karin Blom","Diego Salas"]',     '/posters/p3.jpg',  2026, '16', 'Action',     'movie',  NULL, 124, '720p',  NULL, 'clip-3', true, 3),
  ('title-4',  'Clay Study',   'A sculptor loses her sight mid-commission and starts working from memory, discovering a face she never meant to make.',                   '["Thandi Mahlangu","Pieter Kruger","Nia Adams"]','/posters/p4.jpg',  2024, '13', 'Drama',      'movie',  NULL, 141, '4K',    NULL, 'clip-4', true, 4),
  ('title-5',  'Low Tops',     'Four sneaker obsessives share one storage unit, one dream and absolutely no budget. A comedy about getting by with style.',               '["Kabelo Motaung","Zanele Khumalo","Ryan Petersen"]', '/posters/p5.jpg', 2025, '7',  'Comedy',     'movie',  NULL, 158, '1080p', NULL, 'clip-1', true, 5),
  ('title-6',  'Brim',         'A night-shift security guard notices the same hat in every camera feed — three seconds before each crime.',                             '["Marius Coetzee","Refilwe Sithole","Anja Botha"]', '/posters/p6.jpg', 2026, '18', 'Thriller',   'series', 2,    95, '720p',  NULL, 'clip-2', true, 6),
  ('title-7',  'Three Forms',  'An animated triptych about a shape that keeps trying to become a person, told in three hand-painted movements.',                        '["Nomsa Radebe","Eli Winter"]',                  '/posters/p7.jpg',  2025, '7',  'Animation',  'series', 1,   112, '4K',    NULL, 'clip-3', true, 7),
  ('title-8',  'Automaton',    'The last maintenance engineer in a decommissioned factory teaches a broken automation to want something before the power runs out.',    '["Tshepo Mnguni","Ilse Marais","Owen Dube"]',    '/posters/p8.jpg',  2026, '16', 'Sci-Fi',     'series', 1,   129, '1080p', NULL, 'clip-4', true, 8),
  ('title-9',  'Obsidian',     'A volcanologist drilling into a dormant flow hears something breathing beneath the basalt. It has been waiting for the drill.',          '["Lindiwe Ndlovu","Andre Fourie","Kai September"]','/posters/p9.jpg', 2025, '18', 'Horror',     'movie',  NULL, 146, '720p',  NULL, 'clip-1', true, 9),
  ('title-10', 'Poise',        'A ballerina and a welder practise for the same role in a film neither of them will ever see.',                                            '["Bianca Rossi","Sibusiso Mahlaba","Tumi Jacobs"]','/posters/p10.jpg', 2024, '13', 'Romance',    'movie',  NULL, 163, '4K',    NULL, 'clip-2', true, 10),
  ('title-11', 'Fins',         'A freediver takes one last job mapping a flooded diamond mine — and finds the water is not empty.',                                       '["Grant Bezuidenhout","Nomvula Khoza","Alex Mbeki"]','/posters/p11.jpg', 2026, '16', 'Action',     'movie',  NULL, 100, '1080p', NULL, 'clip-3', true, 11),
  ('title-12', 'Plaster',      'Renovating her late mother''s house, a nurse peels back wallpaper and finds a decade of letters addressed to her.',                       '["Palesa Sebola","Hendrik van der Merwe","Cara Naidoo"]', '/posters/p12.jpg', 2025, '13', 'Drama',     'movie',  NULL, 117, '720p',  NULL, 'clip-4', true, 12)
ON CONFLICT (id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- Episodes for the series titles. video_key references the site's real media
-- (10-second sample clips served from R2 via /api/v1/stream/<key>).
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sf_episodes (
  id         text PRIMARY KEY,
  title_id   text NOT NULL REFERENCES sf_titles(id),
  season     int NOT NULL,
  ep         int NOT NULL,
  name       text NOT NULL,
  duration_s int,
  video_key  text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE sf_episodes ENABLE ROW LEVEL SECURITY;

INSERT INTO sf_episodes (id, title_id, season, ep, name, duration_s, video_key) VALUES
  ('ep-6-1-1', 'title-6', 1, 1, 'Night Shift',   10, 'clip-1'),
  ('ep-6-1-2', 'title-6', 1, 2, 'The Hat',       10, 'clip-2'),
  ('ep-6-1-3', 'title-6', 1, 3, 'Three Seconds',  10, 'clip-3'),
  ('ep-6-1-4', 'title-6', 1, 4, 'Feed 12',        10, 'clip-4'),
  ('ep-7-1-1', 'title-7', 1, 1, 'Form One: Clay', 10, 'clip-1'),
  ('ep-7-1-2', 'title-7', 1, 2, 'Form Two: Wire', 10, 'clip-2'),
  ('ep-7-1-3', 'title-7', 1, 3, 'Form Three: Light', 10, 'clip-3'),
  ('ep-8-1-1', 'title-8', 1, 1, 'Power Save',     10, 'clip-2'),
  ('ep-8-1-2', 'title-8', 1, 2, 'The Last Engineer', 10, 'clip-3'),
  ('ep-8-1-3', 'title-8', 1, 3, 'Want',           10, 'clip-4')
ON CONFLICT (id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- Coming-soon slate.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sf_coming_soon (
  id        text PRIMARY KEY,
  title_id  text,
  title     text NOT NULL,
  tag       text,
  date      timestamptz NOT NULL,
  synopsis  text,
  art       text,
  sort      int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE sf_coming_soon ENABLE ROW LEVEL SECURITY;

INSERT INTO sf_coming_soon (id, title_id, title, tag, date, synopsis, art, sort) VALUES
  ('cs-1', 'title-6', 'Brim: Night Shift',     'Season 2 drops',    '2026-12-20T18:00:00+02:00', 'Six new cases, one long night.',                          '/posters/p6.jpg', 1),
  ('cs-2', 'title-3', 'Liquid Metal II',       'Film premiere',     '2026-12-27T19:00:00+02:00', 'The alloy learns to remember.',                           '/posters/p3.jpg', 2),
  ('cs-3', 'title-9', 'Obsidian: Deep Cut',    'Special',           '2027-01-09T20:00:00+02:00', 'An hour of footage that was never meant to leave the vault.', '/posters/p9.jpg', 3),
  ('cs-4', 'title-7', 'Three Forms',           'Animated feature',  '2027-01-17T17:00:00+02:00', 'A shape-shifter tries on every body it can borrow.',      '/posters/p7.jpg', 4)
ON CONFLICT (id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- Live schedule: deterministic slots over the real titles, one row per
-- programme. The seed below fills 14 days from now; the API regenerates any
-- missing days on the fly (same channel rules, same slot arithmetic).
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sf_schedule (
  id           text PRIMARY KEY,
  channel      text NOT NULL,
  slot_index   int NOT NULL,
  title_id     text NOT NULL REFERENCES sf_titles(id),
  starts_at    timestamptz NOT NULL,
  duration_min int NOT NULL,
  day          date NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE sf_schedule ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS sf_schedule_channel_day_idx ON sf_schedule (channel, day);

-- Seed 14 days of back-to-back programmes (skipped if any schedule rows already
-- exist; missing days are backfilled by GET /api/v1/epg at request time).
DO $seed$
DECLARE
  ch         record;
  d          int;
  day        date;
  day_text   text;
  slot       int;
  mins       int;
  seed       int;
  dur        int;
  tid        text;
  pool_count int;
BEGIN
  IF EXISTS (SELECT 1 FROM sf_schedule LIMIT 1) THEN
    RETURN;
  END IF;
  PERFORM set_config('timezone', 'UTC', true);
  FOR d IN 0..13 LOOP
    day := current_date + d;
    day_text := to_char(day, 'YYYY-MM-DD');
    FOR ch IN SELECT * FROM sf_channels ORDER BY sort LOOP
      SELECT count(*) INTO pool_count FROM sf_titles
       WHERE (ch.genre_filter IS NULL OR genre = ANY (ch.genre_filter))
         AND (ch.min_maturity IS NULL OR maturity::int >= ch.min_maturity)
         AND (ch.max_maturity IS NULL OR maturity::int <= ch.max_maturity);
      IF pool_count = 0 THEN
        SELECT count(*) INTO pool_count FROM sf_titles;
      END IF;
      CONTINUE WHEN pool_count = 0;
      slot := 0;
      mins := 0;
      WHILE mins < 1440 LOOP
        seed := hashtext(ch.id || '-' || day_text || '-' || slot::text) & 2147483647;
        dur  := (ARRAY[30,45,60,90])[1 + (seed + slot) % 4];
        SELECT t.id INTO tid FROM sf_titles t
         WHERE (ch.genre_filter IS NULL OR t.genre = ANY (ch.genre_filter))
           AND (ch.min_maturity IS NULL OR t.maturity::int >= ch.min_maturity)
           AND (ch.max_maturity IS NULL OR t.maturity::int <= ch.max_maturity)
         ORDER BY t.sort
         OFFSET (seed % pool_count) LIMIT 1;
        IF tid IS NULL THEN
          SELECT t.id INTO tid FROM sf_titles t ORDER BY t.sort OFFSET (seed % pool_count) LIMIT 1;
        END IF;
        INSERT INTO sf_schedule (id, channel, slot_index, title_id, starts_at, duration_min, day)
        VALUES (ch.id || '-' || day_text || '-' || slot::text, ch.id, slot, tid,
                day::timestamptz + make_interval(mins => mins), dur, day)
        ON CONFLICT (id) DO NOTHING;
        mins  := mins + dur;
        slot  := slot + 1;
      END LOOP;
    END LOOP;
  END LOOP;
END $seed$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Profiles (per device). PINs are stored hashed only — never a default, never
-- in the clear. has_pin is derived; the hash never leaves the server.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sf_profiles (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id  text NOT NULL,
  name       text NOT NULL,
  avatar     text,
  kid        boolean NOT NULL DEFAULT false,
  pin_hash   text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE sf_profiles ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS sf_profiles_device_idx ON sf_profiles (device_id);

-- Failed/successful PIN verification attempts (rate limit: 10 per hour per device).
CREATE TABLE IF NOT EXISTS sf_pin_attempts (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  device_id   text NOT NULL,
  profile_id  uuid,
  created_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE sf_pin_attempts ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS sf_pin_attempts_device_idx ON sf_pin_attempts (device_id, created_at);

-- ─────────────────────────────────────────────────────────────────────────────
-- Watchlist. Owner is a device (profile_id NULL) or a specific profile.
-- The COALESCE index keeps device-level rows unique too (plain UNIQUE treats
-- NULLs as distinct), so POST is idempotent in both scopes.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sf_watchlist (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id  text NOT NULL,
  profile_id uuid,
  title_id   text NOT NULL REFERENCES sf_titles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (device_id, profile_id, title_id)
);
ALTER TABLE sf_watchlist ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX IF NOT EXISTS sf_watchlist_owner_title_idx
  ON sf_watchlist (device_id, COALESCE(profile_id, '00000000-0000-0000-0000-000000000000'::uuid), title_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Accounts + sessions (AUTH-PATTERN). Passwords are scrypt-hashed
-- (salt$hash hex). Sessions store sha256(token) only — the raw token lives
-- solely in the HttpOnly sf_session cookie.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sf_users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE,
  name          text NOT NULL,
  password_hash text NOT NULL,            -- scrypt: salt$hash hex
  avatar        text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);
ALTER TABLE sf_users ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS sf_sessions (
  token_hash text PRIMARY KEY,             -- sha256(token) hex — the raw token is never stored
  user_id    uuid NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
ALTER TABLE sf_sessions ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS sf_sessions_user_idx ON sf_sessions (user_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Watch history per account: the player reports real progress, the account
-- gets cross-device "Continue watching" and the recommendation row.
-- One row per (user, title) — upserted as the position advances.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sf_watch_events (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES sf_users(id) ON DELETE CASCADE,
  device_id        text NOT NULL,
  title_id         text NOT NULL REFERENCES sf_titles(id),
  position_ratio   real NOT NULL DEFAULT 0,
  position_seconds real,
  duration_seconds real,
  completed        boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, title_id)
);
ALTER TABLE sf_watch_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS sf_watch_events_user_updated_idx ON sf_watch_events (user_id, updated_at DESC);

-- ─────────────────────────────────────────────────────────────────────────────
-- Per-account settings blob (cross-device settings sync for signed-in users).
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sf_user_settings (
  user_id    uuid PRIMARY KEY REFERENCES sf_users(id) ON DELETE CASCADE,
  settings   jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE sf_user_settings ENABLE ROW LEVEL SECURITY;

-- ─────────────────────────────────────────────────────────────────────────────
-- Watchlist gains an account owner and a manual ordering:
--   guest rows   : user_id IS NULL — device-scoped, unchanged behaviour
--   account rows : user_id set — synced across the account's devices
--   sort         : NULL until the user manually reorders (NULLS LAST, then
--                  newest first); reorder sets 0..n from the client order.
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE sf_watchlist ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES sf_users(id) ON DELETE CASCADE;
ALTER TABLE sf_watchlist ADD COLUMN IF NOT EXISTS sort int;
CREATE UNIQUE INDEX IF NOT EXISTS sf_watchlist_user_title_idx
  ON sf_watchlist (user_id, title_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS sf_watchlist_user_idx ON sf_watchlist (user_id);
