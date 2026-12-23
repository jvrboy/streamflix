# StreamFlix

A Netflix-style streaming app for desktop and mobile — hero carousel, genre browsing, PIN profiles,
live TV, downloads, kids mode and a settings system that actually persists. Built with **React +
Vite**, a serverless API (single Vercel function), **Supabase Postgres** and **Cloudflare R2**, and
all nine **React Bits** components.

```
npm install
npm run dev      # http://localhost:5173
npm run build    # production bundle in dist/
```

![Tab bar](./docs/nav-bar.png)

---

## What's in the app

| Section | What it does | React Bits component |
|---|---|---|
| Hero | Draggable, WebGL lens-bent poster row. Auto-plays the intro "rise" animation, click a card to open the player. | `FlexCarousel` (`preset="liquid"`, `intro="rise"`, `focusOnClick`, `captions`) |
| Hero background | Animated holographic tile wall behind the headline. | `HoloMosaic` |
| Stats strip | Real catalogue numbers from `/api/v1/stats` — titles, episodes, coming soon, channels | `Counter` |
| Browse by genre | Scroll/drag wheel on the left filters the poster grid instantly. | `OptionWheel` |
| "Look closer." panel | Liquid glass lens over a poster that bends the headline and follows your cursor. | `FluidGlass` |
| Library | Everything saved on this device — My List (synced to the server watchlist), the queue, downloads and collections. | — |
| Who's watching | Real per-device profiles from the API (create, optional bcrypt-hashed PIN, kids flag). | `ProfileCard` |
| Live TV | Green phosphor terminal; click to glitch it, cursor heats the glyphs. | `FaultyTerminal` |
| Plans background | Animated thread bundle behind the pricing section. | `Threads` |
| Type & icons | Self-hosted Inter + Space Grotesk + Instrument Serif, switchable display face, and a 40-glyph inline SVG icon set. |
| Brand | Supplied S-mark artwork drives the header lockup, splash, app icons and favicon. |
| Small screens | Audited 320→1024px on every tab; phone-fullscreen player, one-line transport, touch copy. |
| Liquid glass | One glass recipe (frosted fill, hairline edge, specular line, soft shadow) across every button, chip, dock and menu. |
| Top 10 & Coming soon | Ranked board with outlined numerals, plus premieres with live countdowns and reminders. |
| Deep links & gestures | Every title is shareable as `#/tab?title=<id>`; the phone player skips, scrubs and sets volume by touch. |
| Filters & sort | Nine genre chips plus Match / Newest / A–Z / Shortest on Browse, all instant and phone-friendly. |
| Trailers & glow | Ad-free trailer mode from any title page, and an ambient poster glow behind the player stage. |
| Voice search | Web Speech API in the search overlay, with a listening pulse and a graceful no-mic path. |
| Surprise me | 🎲 header/palette/hero action that opens a random title sheet. |
| Live guide | Deterministic six-channel EPG with per-slot runtime sizing, live progress and sheet/play actions. |
| Title pages | Poster tap opens a sheet with synopsis, cast, actions (play/list/rate/collection/download), resume bar and similar titles. |
| Collections | Named user lists with add-from-card, rename, per-title remove and delete; header badge + palette entry. |
| Backup | Settings → App export/import of library, ratings and collections as JSON. |
| Story | Sixth tab: watch-time minutes, genre mix, 7-day chart, top titles and 8 badges, all computed on-device. |
| Discover | Search overlay (⌘F) with fuzzy ranking, genre chips, recents; 👍/👎 ratings feeding a “For you” shelf. |
| Watch party | Same-device rooms: cross-tab playback sync over BroadcastChannel and live reactions. |
| Accounts & sync | Optional sign-in: scrypt + HttpOnly DB sessions, account-scoped My List, cross-device watch history, "Because you watched …", settings sync. Guests keep everything. |
| PWA | Installable, offline app shell, maskable icons and app shortcuts. |
| Player | Fullscreen theatre: auto-hiding controls, scrubbing with chapters, volume, speed menu, CC, PiP, resume, sleep timer, skippable pre-roll + mid-roll ads. | — |

Screenshots of every section live in [`docs/`](./docs).

---

## Navigation system

Five tabs (`Home · Browse · Library · Profiles · Live`) share one model in `src/navigation/`.

| Piece | File | What it does |
|---|---|---|
| Tab model | `navigation/tabs.js` | One array drives the nav, the dock, the palette and the keyboard map (glyph, hint, key `1–6`). |
| Router | `navigation/useTabRouter.js` | Hash routes (`#/home` … `#/live`), View Transitions with a 380 ms skip budget, a 900 ms safety release, queued intents, per-tab scroll restore, and `replace: true` history sync so back/forward stay clean. |
| Nav bar | `components/BrainNav.jsx` | Gooey SVG-filter pill bar with a morphing indicator, roving tabindex, `variant="top"` (header) and `variant="bottom"` (mobile dock). |
| Palette | `components/CommandPalette.jsx` | `⌘K` / `Ctrl+K` / `/` — fuzzy search over tabs, commands and titles; arrows + Enter. |
| Panel | `components/TabView.jsx` | `role="tabpanel"`, direction-aware View Transition, keyframe fallback, pointer-swipe to change tab. |

**Shortcuts:** `1`–`6` tabs · `Alt + ←/→` step · `⌘K` palette · `⌘F` / `/` search · `⌘,` / `?` settings · `Esc` closes ·
swipe on touch · optional vim keys `h`/`l` (tab) and `j`/`k` (scroll). Bare-key shortcuts are
suppressed while a dialog (PIN pad, player, drawer) is open — the player is a real
`role="dialog" aria-modal="true"` now, so `1`–`6` no longer switch tabs behind it.

**In the player:** `Space`/`K` play · `←/→` skip interval · `↑/↓` volume · `M` mute · `F` fullscreen ·
`C` captions · `P` picture-in-picture · `[`/`]` speed · `?` shortcut map · `Esc` leave fullscreen.

| Home | Browse | Library |
|---|---|---|
| ![Home](./docs/tab-home.png) | ![Browse](./docs/tab-browse.png) | ![Library](./docs/my-list.png) |

| Profiles | Live | Story |
|---|---|---|
| ![Profiles](./docs/tab-profiles.png) | ![Live](./docs/tab-live.png) | ![Story](./docs/story.png) |

| Command palette | Story on a phone |
|---|---|
| ![Palette](./docs/command-palette.png) | ![Story mobile](./docs/story-mobile.png) |

---

## Your story — the sixth tab

Press `6` (or pick **Story** in the dock) for an on-device wrap-up of your viewing:

* **Headline numbers** — minutes watched (weighted by real progress × runtime), titles started,
  titles finished and ratings given, each rendered with the odometer `Counter`.
* **Genre mix** — share of watch time per genre, animated bars sorted by weight.
* **Last 7 days** — a small bar chart of titles touched, bucketed from library timestamps.
* **Top titles** — ranked by completion; tap a row to jump back into the title.
* **Eight badges** — First play, Finisher, Binge, Explorer, Critic, Night owl, Curator, Off the
  grid, with a progress ring in the header (`2/8` … `8/8`).
* Nothing is uploaded: every figure is derived from `streamflix.library.v1` at render time, and a
  fresh profile gets a friendly empty state instead of zeros for days.

---

## Settings

`⌘,`, the gear button or `?` opens the drawer. Everything persists to `localStorage`
(`streamflix.settings.v1`), broadcasts to other tabs and is mirrored onto `<html data-theme data-motion
data-density data-contrast data-solid data-lang>`, so CSS reacts instantly. Signed-in users get the
whole blob synced to their account (`sf_user_settings`) — pulled on sign-in, pushed (debounced) on
change — with an **Account** group at the top (name, email, sync status, name editor, sign out; or the
guest badge with a sign-in CTA).

| Group | Settings |
|---|---|
| Appearance | **Theme** (Midnight · Neon · Cinema · Mono), **accent** (red · violet · cyan · phosphor), **motion** (full / calm / off — off disables View Transitions), **density**, **text size** (90 / 100 / 112 %), **high contrast**, **solid surfaces** |
| Language & region | **English · isiZulu · Afrikaans**, **open on** last tab vs. Home |
| Playback | autoplay next, **skip interval** (5s / 10s / 30s), **auto-hide controls** (2s / 3s / 5s / never), **start in fullscreen**, skip intros, quality cap, speed (0.75×–1.5×), **sleep timer** (off / 15 / 30 / 45 min), **audio track** (EN / ZU / AF), audio description, subtitles + caption size |
| Content | **maturity limit** (All / 13+ / 16+ / 18+), **kids mode** (hard ceiling at 13+), **personalised rows**, **ratings counter + clear**, hover previews |
| Downloads | quality (720p / 1080p / 4K), **Wi-Fi only**, storage + clear |
| Keyboard | single-key shortcuts on/off, **vim keys** |
| Performance | **Lite mode** — drops every WebGL backdrop and caps quality at 720p |
| Notifications | new releases, recommendations, profile switches, undo toasts |
| App | **install** (PWA), **offline app shell** status, version |
| Experimental | **page transition** (slide / fade / zoom / off), mini player on close, PIN for adult profiles |
| Advanced | **live diagnostics** (fps, GPU, canvases, DPR, storage, network) and **export / import settings JSON** |
| Your data | clear watch history, empty My List, reset settings, release notes |

![Settings](./docs/settings.png)

| Accessibility | Keyboard | Advanced + diagnostics |
|---|---|---|
| ![Accessibility](./docs/settings-accessibility.png) | ![Keyboard](./docs/settings-keyboard.png) | ![Advanced](./docs/settings-advanced.png) |

| Content | Playback | Themes + accent |
|---|---|---|
| ![Content](./docs/settings-content.png) | ![Playback](./docs/settings-playback.png) | ![Theme](./docs/settings-theme.png) |

### Languages

`src/i18n/strings.js` carries English, isiZulu and Afrikaans for the nav, hero, section headings,
search placeholder and live panel.

![isiZulu](./docs/language-zulu.png)

### Accessibility

Text size scales the content area, high contrast lifts every muted label and doubles the focus ring,
solid surfaces removes translucency and blur everywhere.

![Large text + high contrast](./docs/text-large-contrast.png)

### Cross-tab sync

Both providers open a `BroadcastChannel` (`streamflix-settings`, `streamflix-library`), so a theme,
language or My List change lands in every open tab immediately — with an echo guard.

---

## Accounts, sync & guest mode

Guests are the default state: the whole catalogue, the player and the live guide stay public with no
account. Signing in (a two-panel auth screen from the header — **Sign in / Create account** tabs plus
an explicit **Continue as guest**) only adds sync:

* **Sessions** — `POST /api/v1/auth/register` · `/login` · `/logout` · `GET /api/v1/auth/me`.
  Passwords are scrypt-hashed (`node:crypto`, salt`$`hash); the 30-day `sf_session` cookie is
  HttpOnly + SameSite=Lax (Secure in production), and only `sha256(token)` is stored in `sf_sessions`.
  Sign-out deletes the session row server-side. Login/register failures are rate-limited (10 per 15 min
  per IP); login failures always return the same generic 401.
* **My List** — signed-in users get an account-scoped watchlist (`sf_watchlist.user_id`) that syncs
  across devices, including a manual order (`PATCH /api/v1/watchlist/reorder`). On first sign-in the
  server merges this device's guest rows into the account (`ON CONFLICT DO NOTHING`) so nothing is
  lost. Guests keep the original device-scoped behaviour.
* **Continue watching** — the player reports real positions to `POST /api/v1/history` (throttled to one
  request per title per 15 s, flushed on pause/end/close) into `sf_watch_events`; Home's
  **Continue watching** row then follows the account across devices. A resume prompt asks
  *“Resume ‘Title’? — you left off at 42%”* with a Start-over option.
* **“Because you watched …”** — `GET /api/v1/recommendations` computes a real genre overlap from the
  account's watch history (unwatched titles from the genres you watch most). Guests get the same
  arithmetic computed on-device from local progress; no history means no shelf.
* **Settings sync** — signed-in users get the whole settings blob in `sf_user_settings`
  (`GET/PUT /api/v1/me/settings`, debounced), plus an editable account name (`PATCH /api/v1/me`).
* **Guest badges** — wherever personal data shows (shelves, Library, Settings, the profile menu) a
  *“Guest · this device”* pill with an inline *Sign in to sync* CTA appears. No nagging modals.

---

## My List & Continue Watching

`LibraryContext` keeps the saved ids and a `0–1` progress ratio per title (written every two seconds
by the player). Every poster has a **+ / ✓** button, Home grows **Continue watching** and **My List**
shelves with progress bars, the player resumes where you stopped — asking first — and removals offer
**Undo**. My List rows carry **play / move up / move down / remove** tools (the order persists
server-side, account-scoped when signed in, device-scoped for guests).

![My List](./docs/my-list.png)

---

## Downloads & offline

Every poster carries a **⤓** button. Downloads run a real state machine
(`downloading → paused → ready`) with simulated transfer progress, per-title quality, a header badge
and a drawer with pause / resume / delete / "remove all". Entries are labelled honestly as **site
sample media** — playback streams from the server, so it needs a connection.

* completed entries show a green ✓ on the poster and a **Play** action in the drawer
* the player reports `Offline copy` in its meta line and a `⤓ offline` chip
* quality, Wi-Fi-only and clearing live in **Settings → Downloads**

![Downloads](./docs/downloads-panel.png)

---

## Kids mode & maturity

Each title has a rating (`7+ / 13+ / 16+ / 18+`, derived from genre). Two settings gate the app:
**Maturity limit** (All / 13+ / 16+ / 18+) and **Kids mode** (hard ceiling at 13+, wins over the limit).
Both filter the Browse grid, the palette catalogue, the hero carousel and the shelves; every poster
shows its rating pill. Kids mode takes the grid from 12 titles to 6.

| Kids mode | Poster grid |
|---|---|
| ![Kids mode](./docs/kids-mode.png) | ![Grid](./docs/downloads-browse.png) |

---

## Activity feed

Download-started, download-complete and profile events go to `NotificationsContext` (persisted,
capped at 40). The header bell carries an unread badge; opening the Activity tab shows the feed and
clears the badge.

![Activity](./docs/activity-feed.png)

---

## Profiles & PIN

The avatar in the header opens a profile switcher (avatars, KIDS/PIN tags, active tick). Profiles
are real: they live in `sf_profiles` on the server, scoped to this device's id, and you create them
on the Profiles tab (name, avatar, kids flag, optional PIN).

* **PINs are optional** — 4 digits, bcrypt-hashed server-side, no default and no hint anywhere.
  Setting, changing and removing them happens on the Profiles tab; verification runs through
  `POST /api/v1/profiles/:id/verify` and is rate limited to 10 attempts per hour per device.
* A **kids profile** flips kids mode + the 13+ ceiling automatically when active.
* The PIN pad accepts keyboard digits or taps, shakes on a wrong code, unlocks for the session and
  can be turned off in **Settings → Experimental**.

| Switcher | PIN gate | Kids profile |
|---|---|---|
| ![Switcher](./docs/profile-menu.png) | ![PIN](./docs/pin-gate.png) | ![Kids](./docs/profile-kids.png) |

---

## Mini player

Hit **▁ Minimize** in the player and playback continues in a 320 px corner window that survives tab
changes — play/pause, live progress, expand back to the full player (resuming where it left off) or
close. Controlled by **Settings → Experimental → Mini player on close**.

![Mini player](./docs/mini-player.png)

---

## Page transitions

**Settings → Experimental** swaps the View Transition style: `slide` (default), `fade`, `zoom` or off.
The choice is a `data-transition` attribute on `<html>` and drives the `::view-transition-*`
pseudo-element animations, so it applies to the native API and the keyframe fallback alike.

![Experimental](./docs/settings-experimental.png)

---

## Search & ratings

`⌘F`, `/`, or pressing **Enter** in the header field opens the search overlay:

* **Fuzzy ranking** — exact title › starts-with › contains › genre › subtitle › quality › year.
* **Genre chips** with live result counts, plus a “nothing matched” state.
* **Inline actions** — 👍 / 👎 straight from a result, and badges for *In My List* / *Downloaded*.
* **Keyboard first** — `↑`/`↓` move, `↵` opens, `Esc` closes; mouse hover keeps the selection in sync.
* **Recent searches** persist per device (`streamflix.searches.v1`) and can be cleared.

Ratings live in the library (`streamflix.library.v1`) and feed the **“For you”** shelf on Home: liked
genres are scored +2, dislikes −1, and disliked titles are filtered out. Rate from a browse card
(hover), the search overlay, or the player header. **Settings → Content** carries a *Personalised
rows* toggle and a ratings counter with a clear action.

| Search overlay | For you |
|---|---|
| ![Search](./docs/search-overlay.png) | ![For you](./docs/for-you.png) |

---

## Type & icons

**Type** is bundled, not fetched: `public/fonts/*.woff2` holds Inter (variable, 300–900),
Space Grotesk (variable, display) and Instrument Serif, wired through `src/fonts.css` and preloaded in
`index.html`. That means the same letterforms online, offline and inside the sandboxed preview.

* **Inter** runs the UI — with `cv02/cv03/cv04/cv11/ss03` features on for a cleaner a/g/l.
* **Space Grotesk** takes every heading, the wordmark and the big Story counters (`--font-display`).
* **Settings → Appearance → Typeface** switches the display face between *Grotesk / Inter / Serif*
  (`data-typeface` on `<html>`); Instrument Serif gives an editorial, poster-like headline.
* Timers, runtimes and counters use `tabular-nums` so they never jitter.

**Icons** are one hand-built set now — `src/components/Icon.jsx`, a 24 px grid at 1.75 stroke with
round caps, rendering inline SVG so they inherit `currentColor`, stay crisp at any size and need no
network. 40+ glyphs cover navigation, the header cluster (dice, collections, party, downloads, bell,
settings), thumbs, plus/check/close, folders, trash, locks, playback and the Story badges. Every
emoji and text glyph that used to stand in for an icon in the chrome is gone.

| Home | Serif headline | Story |
|---|---|---|
| ![Type](./docs/type-home.png) | ![Serif](./docs/type-serif.png) | ![Story](./docs/type-story.png) |

---

## Filters, trailers and voice search

**Browse filters** — a chip row for `All Titles` plus the eight genres, and a glass `<select>` for
sort order. Both are local state, so filtering and sorting never touch the network: `filtered`
(genre + search) is sorted by match percentage, release year, title, or runtime depending on the
mode, and the count in the wheel header reports the current view.

**Ambient glow** — `settings.ambilight` (Appearance → Ambient glow) paints a blurred copy of the
poster behind the player stage: `blur(46px) saturate(190%)` at 55% opacity on desktop, 38px/42%
on phones. It is skipped entirely in Lite mode and in Solid mode.

**Trailers** — the title page's Trailer action sets `trailerMode`, which opens the player with
`trailer` and therefore with no ad (the app is free with ads; trailers never carry one). The head shows a red
TRAILER chip, and `onEnded` calls `onTrailerEnd` so you land back on the title page instead of the
"Finished" screen.

![Filters, the queue, billing history and the sleep timer](./docs/215-plate.png)

**Voice search** — the mic in the search overlay constructs `SpeechRecognition` (or
`webkitSpeechRecognition`), listens with interim results, and writes the transcript into the query
as you speak. No support, a blocked mic or a failure all end in a toast rather than a dead button,
and the recogniser is stopped when the overlay unmounts.

![Quick actions, runtime filter, Watch again and the plan FAQ](./docs/216-plate.png)

## Quick actions on a poster

Long-press any poster on a phone — or right-click it on a desktop — for the five things you want
*while browsing*: Play, Queue, My List, Trailer and Copy link. `src/lib/pressHandlers.js` owns the
gesture: a 450ms hold, cancelled by any drag over 6px (shelves scroll horizontally, so a scroll must
never count as a hold), and `consumeClick()` swallows the synthetic click that follows the lift so
the title page never opens behind the menu. Right-click takes the `contextmenu` path instead, which
sends no click of its own.

The menu itself (`src/components/QuickActions.jsx`) is a bottom sheet under 560px and a centred card
above it, and every button is at least 42px tall.

![Quick actions](./docs/quick-actions.png)

## Runtime filter and cast search

**Length** — three more chips sit at the end of the Browse chip row behind a divider: `Under 100m`,
`100–130m`, `130m+`. They compose with the genre chips, the search field and the sort (the filter runs
before the sort), the wheel header reports the slice, and tapping the active chip clears it. Because
they live inside the existing scroller they cost no extra vertical space at 320px.

**Cast search** — the overlay's scorer now checks `item.cast` and `item.director` too, at a weight
below title matches but above quality and year. A hit that came from a person is badged in amber with
the name, so you can see *why* a row matched.

## Watch again

Finished titles (≥90% watched) get their own shelf on Home, newest first, next to Continue watching —
the two ends of the same lifecycle. It reuses the existing `Shelf`, so it inherits the poster menu,
the progress bar and the horizontal scroll for free.

![Watch again](./docs/watch-again.png)

## Watch queue

Any title page has a **Queue** action. `LibraryContext` keeps the list (`queue`) and exposes
`queueAdd` / `queueRemove` / `queueMove` / `queueClear`; it persists in `streamflix.library.v1`
alongside My List, so the queue survives a reload and syncs across tabs.

The drawer (`src/components/QueuePanel.{jsx,css}`) is a bottom sheet: numbered rows, per-row
`move up` / `move down` / `remove`, plus **Play all** and **Clear queue** in the footer. It opens
from the command palette (`Open queue`) and is full-width at 320px, where the rows restack rather
than shrink.

![The queue drawer](./docs/queue.png)

Consumption is derived, never mutated during render: `StreamingPlayer`'s `onNext` takes the queue
head first and only falls back to autoplay when the queue is empty. (An earlier version shifted the
list inside a state updater — a side effect in an updater, and a bug worth not repeating.)

## Library, ads and a sleep timer

**Library** — the third tab is an honest home for your data: cards for My List, the queue, downloads
and collections with live counts, plus a shelf of what is saved on this device. There are no paid
plans, no billing history and no gift cards — StreamFlix is free with ads.

**Ads** — every full playback starts with a skippable pre-roll (one mid-roll at 50% on longer
titles) served from the same presigned media pipeline as the content. Trailers never carry one.

**Sleep timer** — the chip in the player HUD cycles `off → 15 → 30 → 45 → 60` minutes, writes
`settings.sleepTimer`, and flashes the new value. When playback reaches that many minutes the
player pauses and offers to resume, exactly as the Settings slider always did — the chip is just
a faster way in.

**Watch tonight** — the Browse bar's dice button picks a random title from the *currently filtered*
set rather than the whole catalogue, so the genre chips and the sort still mean something.

## Top 10, coming soon and gestures

**Top 10** — `src/components/TopTen.jsx` scores the catalogue on rating (when one exists) and
release year, then renders a horizontally scrolling board of big outlined numerals
(`-webkit-text-stroke`) beside each poster. The ranking is deterministic, so the board is
identical on every device; titles without a real rating render no rating chip at all.

**Coming soon** — the slate is served by `/api/v1/catalog` (`sf_coming_soon` rows);
`countdown()` renders `in 4d 19h` / `in 3h 12m` / `in 8m` and a single 60-second interval keeps
every chip fresh. **Remind me** writes `streamflix.reminders.v1`, listens for `storage` events so
other tabs follow, and pushes an entry through `NotificationsContext` — which is why the bell
badge increments the moment you tap it.

**Deep links** — the tab router strips any query string, so `#/browse?title=title-3` lands on
Browse *and* opens that title's sheet. The sheet's **Share** action builds the same URL and hands
it to `navigator.share` when available, otherwise copies it to the clipboard.

**Player gestures** (touch) — on `.pl-stage`:

| Gesture | Result |
| --- | --- |
| Double-tap right half | skip forward by your skip-seconds setting, HUD shows `10s` |
| Double-tap left half | skip back |
| Horizontal drag | scrub with a live target-time bubble |
| Vertical drag, right half | volume, with a percentage HUD |
| Tap on the transport bar / ad card / menus | opted out — those keep their native behaviour |

A 12px dead zone and a 280ms tap window keep gestures from firing during normal taps, and the
whole layer is skipped while an ad owns the stage.

## Liquid glass

Every piece of chrome that floats above the page shares one recipe, defined once in
`src/index.css` and applied by class — no per-component guesswork:

```css
--glass-fill:   linear-gradient(180deg, rgba(255,255,255,.13), rgba(255,255,255,.035));
--glass-edge:   rgba(255,255,255,.17);
--glass-blur:   blur(20px) saturate(170%);
--glass-inner:  inset 0 1px 0 rgba(255,255,255,.30), inset 0 -1px 0 rgba(255,255,255,.045);
--glass-drop:   0 14px 30px -20px rgba(0,0,0,.92);
```

* **Surfaces** — header pills, icon buttons, search field, secondary buttons, chips, the ad
  card, player menus, toasts, the command palette and the mini player.
* **Hover** — the hairline edge brightens and a diagonal highlight sweeps across the button
  (`::after`, 520ms). Reduced-motion users get none of it.
* **Accent buttons** stay solid red so hierarchy survives the glass, but take a gloss and an
  accent-coloured glow.
* **The dock** is the deepest glass in the app — 26px blur / 190% saturation — with a
  rounded capsule that wraps the active tab rather than the old circle that clipped labels.
* **Lite mode** (`[data-solid='true']`) strips the blur and gradients back to flat fills.

Button geometry is audited too: a script walks every `button`, `[role=tab]` and `input` on
all six tabs and every overlay at 320 / 360 / 390px wide, then reports any pair whose boxes
intersect by more than 3px and anything under 28px. Current state: **0 overlaps, nothing
outside the viewport**, and every touch target ≥ 32px (header 34px, logo tile 40px, dock
tabs 50px tall).

## Brand

The red **S** mark (supplied artwork) is the app's identity now:

* **Header lockup** — mark + `STREAMFLIX` wordmark, mark glowing softly, animated in on first paint.
* **Cold-start splash** — lives in `index.html` (not React), so it paints before the bundle and can
  never be knocked out by a re-render; it fades after ~1 s and is skipped entirely for reduced
  motion, Lite mode, or any revisit in the same session.
* **Icons** — `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, plus
  `brand/apple-touch-icon.png` and a 32 px favicon, all generated from the artwork with a dark
  rounded plate and a red glow.
* **In-app touches** — the mark appears in the What's New header, and the service worker precaches
  every brand asset so offline launches stay branded.
* Source files: `public/brand/logo-512.png`, `logo-256.png`, `logo-96.png`, `logo-64.png`.

| Splash | Header |
|---|---|
| ![Splash](./docs/splash.png) | ![Header](./docs/logo-header.png) |

**Surprise me** — a 🎲 in the header, the palette command *Surprise me*, and a hero button roll a
random title from the active profile's catalogue and open its sheet (never repeating the one already
on screen).

---

## Live TV guide

The Live tab carries a working **EPG** under its signal test, driven by the real server-side
schedule (`sf_schedule`):

* **Six channels** (StreamFlix One, Noir, Neon, Laugh Track, After Dark, Kids Zone), each with a
  curated pool — *Kids Zone* only shows 7+, *After Dark* only 16+.
* **Back-to-back slots all day**, each block sized by its runtime (30/45/60/90 min). The guide
  fetches today + tomorrow from `GET /api/v1/epg`; the API generates and stores any missing days
  first (14 kept warm), so the grid is always deterministic per day.
* The **on-air** slot gets a red border, a live dot, a ▶ shortcut and a progress bar that advances;
  the client recomputes "live" from the clock every 30 s.
* Clicking a slot opens the **title sheet**; ▶ plays the channel's current programme. Loading and
  error states are honest — if the schedule service is unreachable the guide says so and offers a
  retry.

The former gift-card redemption (any `SF-XXXX-XXXX` code adding credit) was fake — it has been
removed entirely, along with the Plans page it lived on.

| TV guide | On a phone |
|---|---|
| ![TV guide](./docs/tv-guide.png) | ![TV guide mobile](./docs/tv-guide-mobile.png) |

---

## Title pages

Tapping a poster (grid, shelf, carousel, search result, Story row or collection chip) opens a
**title sheet** rather than jumping straight into playback:

* **Hero** with the poster art, genre · year, the rating (only when a real one exists), runtime,
  maturity badge and quality pill.
* **Synopsis + cast** — the twelve loglines and cast lists served by `GET /api/v1/catalog`
  (rows in `sf_titles`; mapped in `data/catalog.js`).
* **One action row** — Play/Resume, My List, 👍/👎, Collection (opens the drawer focused on this
  title) and Download (shows live progress, then “✓ Downloaded”).
* **Resume bar** when you are partway through, and **“More like this”** — same genre first, then
  nearest years, so the row always fills.
* Phone layout is a bottom sheet with full-width actions. `Esc` closes it.
* Hero/“Play Featured” buttons, the palette, the player’s *up next* and watch-party joins still go
  straight to playback — the sheet is for browsing, not a toll gate.

| Title sheet | On a phone |
|---|---|
| ![Title sheet](./docs/title-sheet.png) | ![Title sheet mobile](./docs/title-sheet-mobile.png) |

---

## Collections & backups

**Collections** are your own lists, separate from My List:

* Header 🗂 button (with a live count) or the palette command opens the drawer.
* Create, **rename inline**, expand, remove titles one by one, or delete a whole collection
  (two-step confirm).
* Every poster card carries a `＋` — it opens the drawer focused on that title so one tap files it.
* Stored inside `streamflix.library.v1`, so collections sync across tabs like the rest of the library.

**Settings → App → Backup** exports a single JSON file (`streamflix-backup-YYYY-MM-DD.json`) holding
My List, progress, ratings and collections plus your settings; **Restore** reads it back through a
file picker and replaces the local library. Verified round-trip: export → edit → import restored
both collections and their items.

| Collections drawer | On a phone |
|---|---|
| ![Collections](./docs/collections.png) | ![Collections mobile](./docs/collections-mobile.png) |

---

## Watch parties

Start a room from the 👥 header button, share `?party=CODE`, and every tab in the room follows the
same playhead. Rooms coordinate over a `BroadcastChannel` (`streamflix-party`), so it works with zero
backend and across browser tabs on the same device.

* **Room code + invite link** — copy `origin/?party=CODE`; opening it joins automatically.
* **Presence** — avatars, names and a 45 s heartbeat keep the member list honest (background tabs
  throttle timers, so the window is generous).
* **Playback sync** — play, pause and seek in one tab and the others follow, with a “Synced with the
  party” toast. Toggle in the panel or **Settings → Party sync**.
* **Reactions** — ❤️ 😂 🔥 👏 😱 float over the video for everyone; send them from the panel or the
  `◉ CODE` button inside the player.

| Start a room | In the room | Reactions in the player |
|---|---|---|
| ![Start](./docs/party-start.png) | ![Room](./docs/party-panel.png) | ![Player](./docs/party-player.png) |

---

## Install as an app (PWA)

`public/manifest.webmanifest` + `public/sw.js` make StreamFlix installable and offline-capable.

* **Manifest** — standalone display, midnight theme, maskable icons, and two app shortcuts
  (Browse, Watch party).
* **Service worker** — precaches the shell, the hashed JS/CSS (injected at build time by
  `scripts/build-sw.mjs`), the manifest and icons; network-first navigation with an offline
  fallback, cache-first for assets and clips.
* **Install row** — Settings → App offers *Install* (via `beforeinstallprompt`), the shell status and
  the running version.

![App settings](./docs/settings-app.png)

---

## Player

Rebuilt in 2.4.0 as a proper theatre — the control layer lives **inside** the stage, so it survives
fullscreen.

* **True fullscreen** — `requestFullscreen()` on the stage (not the `<video>`), so captions, toasts,
  the ad overlay and the controls travel with it. `F`, the ⛶ button or a double-click toggles it; iOS
  falls back to a CSS pseudo-fullscreen stage. *Start in fullscreen* opens every title that way.
* **Auto-hiding controls** — fade out after 2/3/5 s (or never), cursor hides too, any pointer move,
  key press or pause brings them back.
* **Scrubber with detail** — buffered range, chapter marks, hover time tooltip, drag preview, and the
  played span is accent-filled with a thumb.
* **Volume that remembers** — slider + mute (`M`), persisted to settings, `↑/↓` in 10 % steps.
* **Skip interval** — `⏪ ⏩` and `←/→` honour the 5 s / 10 s / 30 s setting, with an on-screen toast.
* **Speed menu** — 0.5× → 2× from the player, or `[` / `]`.
* **Captions** — `C` toggles the SDH track, size from settings (S/M/L).
* **Shortcut map** — `?` opens a 10-row cheat sheet inside the player.
* **Robust states** — buffering dots, an error card with *Retry*, *Replay*, and an up-next countdown
  with *Cancel*.
* Ads: a skippable pre-roll + one mid-roll at 50 %; playback streams the site's real sample clips
  from Cloudflare R2 via short-lived presigned URLs minted by `/api/v1/stream/<key>`.

| Controls | Fullscreen | Shortcuts | Up next |
|---|---|---|---|
| ![Player](./docs/player-controls.png) | ![Fullscreen](./docs/player-fullscreen.png) | ![Shortcuts](./docs/player-shortcuts.png) | ![Up next](./docs/player-upnext.png) |

The speed popover and the Playback settings group:

| Speed menu | Playback settings |
|---|---|
| ![Speed](./docs/player-speed.png) | ![Playback](./docs/settings-playback.png) |

---

## Profiles, ads and the watchlist

`src/context/ProfilesContext.jsx` is the single source of truth for who is watching:

```js
profiles      // real rows from /api/v1/profiles (scoped to this device's id)
active        // the profile currently watching (persisted locally)
kids          // active.kid → drives the catalogue ceiling
createProfile / setPin / verifyPin   // server-backed, PINs bcrypt-hashed
```

Everything reacts to it: the header avatar, kids mode, the profile switcher and the PIN pad
(verification is rate limited server-side, and there is no default PIN — ever). The app is free with
ads, so `StreamingPlayer` always runs the ad gate (trailers except it); the ad clip comes from the
same presigned pipeline (`/api/v1/stream/ad`).

My List (`src/context/LibraryContext.jsx`) syncs to the server watchlist —
`GET/POST/DELETE /api/v1/watchlist` + `PATCH /api/v1/watchlist/reorder` — merging server rows on load
and pushing every toggle and reorder. The scope is decided by the session cookie server-side
(account when signed in, device for guests); sync failures show in the header banner instead of
pretending to be saved.

The header's account area is `src/context/AuthContext.jsx`: a **Sign in** button for guests, an
account chip (name + initial) when signed in, and the profile menu carries the account block
(name/email/sign-out or the guest badge with a sign-in CTA).

---

## Release notes

`src/data/changelog.js` holds `APP_VERSION` (currently **3.1.0**) and the changelog. The header chip
opens the What's New modal, which also appears once per version (`streamflix.whatsnew.<version>`).

![What's new](./docs/whats-new.png)

---

## Lite mode

One switch removes the WebGL surfaces and swaps in static fallbacks — canvases drop to `0`, downloads
and previews keep working.

![Lite mode](./docs/lite-mode.png)

---

## Files

```
streamflix/
├── index.html
├── api/fn.js                  # the whole backend: one Vercel serverless function
├── sql/001_schema.sql          # sf_ tables + seeds (idempotent)
├── tests/api.test.mjs          # backend tests with a mocked pg layer (node --test)
├── tests/smoke-server.mjs      # dist/ + the real api over a fixture DB (end-to-end smoke)
├── .env.example                # required environment variables
├── vite.config.js               # host 0.0.0.0:5173, allowedHosts: true (previews/tunnels)
├── public/
│   ├── posters/p1..p12.jpg      # local posters
│   └── avatars/a1..a3.jpg
└── src/
    ├── main.jsx
    ├── App.jsx                  # tab shell, five sections, player modal, panels
    ├── index.css                # theme tokens, layout, cards, player, responsive rules
    ├── lib/
    │   ├── api.js               # the single fetch layer (/api/v1, cookie sessions)
    │   ├── epg.js               # EPG fetch + guide mapping
    │   ├── install.js           # beforeinstallprompt capture for the PWA
    │   ├── personalize.js       # "Because you watched …" (server + on-device computation)
    │   └── browseQuery.js       # debounced server-side browse filters
├── navigation/
    │   ├── tabs.js
    │   └── useTabRouter.js
    ├── i18n/strings.js          # en / zu / af + useT()
    ├── context/
    │   ├── AuthContext.jsx          # session state: register / login / logout / me
    │   ├── CatalogContext.jsx       # catalogue + stats from /api/v1 (loading/error states)
    │   ├── ProfilesContext.jsx      # server-backed profiles, active profile, PIN ops
    │   ├── SettingsContext.jsx      # preferences + theme tokens + cross-tab sync (+ account sync)
    │   ├── LibraryContext.jsx       # My List (account/device watchlist sync), progress, history reporting
    │   └── NotificationsContext.jsx # activity feed
    ├── data/
    │   ├── catalog.js           # UI rules + API row mappers (content comes from /api/v1/catalog)
    │   └── changelog.js
    └── components/
        ├── FlexCarousel · OptionWheel · FluidGlass · ProfileCard · PixelCard
        ├── Counter · HoloMosaic · Threads · FaultyTerminal
        ├── AuthScreen.jsx + .css   # two-panel sign-in / create-account / guest screen
        ├── BrainNav.jsx + .css      # gooey nav / mobile dock
        ├── CommandPalette.jsx + .css
        ├── SettingsPanel.jsx + .css # settings drawer (account group included)
        ├── ActivityPanel.jsx + .css # downloads + activity drawer
        ├── ProfileMenu.jsx + .css   # header profile switcher + account block
        ├── PinPad.jsx + .css        # 4-digit PIN gate
        ├── MiniPlayer.jsx + .css    # persistent corner player
        ├── PartyPanel.jsx + .css    # watch-party drawer (code, members, reactions)
        ├── SearchOverlay.jsx + .css # ⌘F search: ranking, genre chips, recents, ratings
        ├── Diagnostics.jsx          # live fps / GPU / storage readout
        ├── WhatsNew.jsx + .css      # release notes modal
        ├── TabView.jsx + .css       # transitioned tabpanel + swipe
        ├── StatsTab.jsx + .css      # Story tab: watch stats, genre mix, badges
        ├── CollectionsPanel.jsx + .css # user lists drawer (create, rename, add, delete)
        ├── TitleSheet.jsx + .css    # pre-play detail sheet (synopsis, cast, actions, similar)
        ├── TvGuide.jsx + .css       # six-channel EPG for the Live tab
        ├── ../lib/epg.js            # EPG fetch + guide mapping (schedule lives in sf_schedule)
        ├── ../../public/brand/      # logo + apple touch icon derived from the supplied artwork
        ├── Icon.jsx                 # 24px inline SVG icon set
        └── ../fonts.css             # @font-face + type tokens (bundled woff2)
        └── StreamingPlayer.jsx + .css # fullscreen player: auto-hide controls, scrubber, volume, speed, CC
```

Component sources are the React Bits files as supplied; only the surrounding props were tuned.
Extra dependencies: `ogl` (WebGL2) and `@hugeicons/*` (`ProfileCard`).

---

## Architecture — the real backend

One serverless function (`api/fn.js`) serves every `/api/*` route. It talks to **Supabase
Postgres** (direct `pg` connection, all tables prefixed `sf_` — schema in `sql/001_schema.sql`,
idempotent) and presigns **Cloudflare R2** media with hand-rolled SigV4 (no AWS SDK).

| Endpoint | What it does |
|---|---|
| `GET /api/v1/catalog` | Featured titles with real metadata, the coming-soon slate and series episodes (`s-maxage=300`). Optional real-SQL filters: `?genre=` · `?kind=movie\|series` · `?q=` (title/synopsis/cast) · `?sort=match\|new\|az\|short\|rating`. |
| `GET /api/v1/stream/:key` | Allowlisted media keys (`clip-1..4`, `ad`) → a 60-minute presigned R2 GET URL. |
| `GET /api/v1/epg` | The live schedule: backfills any missing days (14 kept warm) into `sf_schedule`, then returns today + tomorrow per channel. |
| `GET /api/v1/stats` | Real counts: titles, episodes, coming-soon rows, channels. |
| `GET/POST /api/v1/profiles` · `PATCH /api/v1/profiles/:id` · `POST /api/v1/profiles/:id/verify` | Per-device profiles; optional 4-digit PIN stored bcrypt-hashed (never a default), verification rate-limited to 10/hour/device. |
| `POST /api/v1/auth/register` · `/login` · `/logout` · `GET /api/v1/auth/me` | Accounts (scrypt hashes) and 30-day HttpOnly DB sessions; the device's guest watchlist merges into the account on sign-in; login failures rate-limited. |
| `GET/POST/DELETE /api/v1/watchlist` · `PATCH /api/v1/watchlist/reorder` | Saved titles — account-scoped when the session cookie is present (cross-device + manual order), device- or profile-scoped for guests (idempotent). |
| `POST/GET/DELETE /api/v1/history` | Per-account watch events (upsert on `user_id, title_id`): positions power Continue watching. |
| `GET /api/v1/recommendations` | "Because you watched …" — real genre overlap computed from the account's watch history. |
| `PATCH /api/v1/me` · `GET/PUT /api/v1/me/settings` | Account name/avatar and the synced settings blob (validated, flat JSON only). |

The schedule is deterministic (FNV-hashed slots over the real titles, per-channel genre/maturity
pools), so the guide is stable per day and backfills invisibly. Client-side, `src/lib/api.js` is the
single fetch layer (no mock fallbacks — failures surface as visible errors), and presigned stream
URLs are memoised briefly so the hover-preview → play → mini-player sequence reuses one signature.

## Deploying

Vercel-ready out of the box: `vercel.json` sets the Vite preset, `npm run build` as the build command,
`dist` as the output directory, immutable caching for `/assets`, sensible caching for
`/posters`, `/avatars`, `/brand`, `/icons`, `/fonts`, no-cache on the HTML, and a CSP
`frame-ancestors` that allows embedding from justins-desktop.vercel.app.

```bash
npm run build
npx vercel deploy --prod
```

Routing is hash-based (`/#/browse`), so no SPA rewrites are needed and every deep link survives a
refresh; `/api/*` is never rewritten over. Set the environment variables from
[`.env.example`](./.env.example) in the Vercel project (`SUPABASE_DB_URL`, `R2_ENDPOINT`,
`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `APP_NAME`), then apply
`sql/001_schema.sql` to the database once. Guests keep preferences and viewing progress in
`localStorage`; signed-in users get My List, watch history and settings in Postgres, the catalogue,
schedule and profiles always in Postgres, and the media in R2. See [DEPLOY.md](./DEPLOY.md) for the
live project details.

---

## Responsive behaviour

* ≥ 1180px — full header: nav, search, downloads, activity, settings, tier badge, version chip.
* ≤ 1180px — version chip, then search, then the tier badge collapse; nav padding tightens at 1100px
  so longer (isiZulu / Afrikaans) labels never overflow.
* ≤ 900px — nav becomes a floating bottom dock, single-column sections, Live clears the dock.
* ≤ 720px — the player takes the whole screen: full-bleed stage, safe-area padding, icon-sized chrome,
  and two low-traffic controls (PiP, shortcut map) step aside so the transport bar stays on one line.
* ≤ 620px — the wordmark hides and the brand mark sits in a small app-icon tile, so six controls plus
  the avatar fit even at 320px; poster grid goes 2-up and the ad card compacts.
* ≤ 430px — player chrome goes icon-only (like / dislike / minimise / close) and the Live strip is 2-up.
* Touch pointers — copy switches to "swipe the carousel · tap a card to play" via `pointer: coarse`.

Audited at **320, 360, 390, 414, 480, 600, 768 and 1024** wide across all six tabs: zero horizontal
overflow (`scrollWidth === clientWidth` everywhere), zero console errors. The header is right-aligned
at 308/348/378/402px inside a 320/360/390/414 viewport, and nothing outside a deliberate scroller
(EPG, carousels, log) pokes past the edge.

| Phone home | Phone browse | Phone player |
| --- | --- | --- |
| ![Home at 390px](./docs/mobile-home.png) | ![Browse at 390px](./docs/mobile-browse.png) | ![Player at 390px](./docs/mobile-player.png) |

---

## Going to iOS / Android / desktop

This repo is the web build; the same components drop into an Expo app:

1. `npx create-expo-app streamflix --template blank-typescript`, then `npx expo install expo-video react-native-webview`.
2. Copy `src/components`, `src/context`, `src/data`, `src/i18n` across.
3. **Web/native split for WebGL** — Metro resolves `.web.tsx` / `.native.tsx`:
   `FlexCarousel.web.tsx` imports the component directly; `FlexCarousel.native.tsx` starts with
   `'use dom'` (Expo DOM Components) and forwards `onSelect(index, item)` to the native player.
   `HoloMosaic`, `FluidGlass`, `Threads`, `FaultyTerminal` and `PixelCard` wrap the same way — keep
   one WebGL context alive at a time on low-end Android (Lite mode already models this).
4. **Player** — swap `<video>` for `expo-video`; keep the same `showAds` gate and download state machine
   (`expo-file-system` for real offline files).
5. **Streaming** — swap the presigned-MP4 pipeline for HLS/DASH manifests behind the same `/api/v1/stream` contract.
6. **Desktop** — wrap the Vite build with Tauri or Electron pointing at `dist/`.
