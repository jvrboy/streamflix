# Deploying StreamFlix to Vercel

## What exists on Vercel right now

| Item | Value |
|---|---|
| Project | **streamflix** — `prj_zKgjXG8R7n1DKmmTZ9YQzXpIv1s0` |
| Team | `justinsimpsad-1880's projects` (`team_IR4WHpSZLwPSM6aeeRrgdkiT`) |
| Production deployment | `dpl_FrSMh23tjw4E48fv1fmBgLb8xnrB` — **READY** |
| URL | https://streamflix-justinsimpsad-1880s-projects.vercel.app |
| Serves | the deploy gateway page (`deploy-gateway/index.html`), **not** the app bundle |

### Why the app itself isn't on that URL yet

The Vercel connector available in this session creates deployments from **inline file contents**
(`{"file": "...", "data": "..."}`), with no binary upload step and no git source. This project's
build is:

- `dist/assets/index-*.js` — 431 kB of minified JS (≈ 120k characters, far past a single tool-call payload), and
- `public/` — 1.6 MB of **binary** assets (`clip-1..4.mp4`, `ad.mp4`, posters, avatars) that cannot be
  transmitted as text at all.

So the deployment pipeline was proven end-to-end (project created, build command executed, deployment
READY), and the real bundle ships from the steps below. Nothing else is missing: `vercel.json` is
committed, the production build is green, and `dist/` is already built inside the zip.

---

## Path A — drag & drop, no Node needed (fastest, ~30 s)

1. Download **`streamflix-deploy.zip`** (3.4 MB) from the workspace and unzip it.
2. Open <https://vercel.com/new> → **Deploy** → drag the **`streamflix/dist`** folder (it is already built:
   `index.html`, `assets/`, `media/`, `posters/`, `avatars/`).
3. Name it `streamflix` to replace the gateway page, then **Deploy**.

No install, no build step, no config — `dist/` is a finished static site.

---

## Path B — one command with the CLI

1. Download **`streamflix-deploy.zip`** (3.4 MB, 118 files, `node_modules` and `docs/` excluded) from the workspace.
2. Unzip it and open a terminal in `streamflix/`, then either run the bundled script:

```bash
./deploy.sh                        # npm install → build → vercel link → deploy --prod
```

or the individual steps:

```bash
npm install
npm run build                      # → dist/ + public/ media copied in
npx vercel link                    # pick "justinsimpsad-1880's projects" → existing project "streamflix"
npx vercel deploy --prod --prebuilt
```

If you already have a token, skip the login entirely:

```bash
VERCEL_TOKEN=xxxxx ./deploy.sh
```

`vercel.json` already declares the Vite preset, `dist` as the output directory and immutable caching
for `/assets`, so no dashboard configuration is needed.

## Path C — from this chat (if you hand over a token)

Create a token at <https://vercel.com/account/tokens> (scope: *justinsimpsad-1880's projects*),
paste it in the chat, and I run the deploy from this sandbox — the Vercel CLI is already installed and
tested here (`Vercel CLI 69.2.0`). Same result as Path B, no download needed.

## Path D — Git (auto-deploys on every push)

1. Push the unzipped folder to a GitHub repo.
2. Vercel → **Add New → Project** → import the repo (framework is auto-detected as **Vite**).
3. Done — every push to `main` produces a production deployment.

---

## Turn off Vercel Authentication

The team default protects every deployment (`ssoProtection: all_except_custom_domains`), so the URL
currently answers `302 → Protected by Vercel Authentication` for anyone not signed into Vercel.

Project → **Settings → Deployment Protection → Vercel Authentication → Disabled** (or add a custom
domain, which is exempt by default). After that the URL is public.

---

## Build facts for reference

| | |
|---|---|
| Install | `npm install` (deps: `react`, `react-dom`, `ogl`, `@hugeicons/react`, `@hugeicons/core-free-icons`, `vite`, `@vitejs/plugin-react`) |
| Build | `npm run build` → `dist/` |
| Output size | 431.24 kB JS (139.54 kB gzip) · 68.08 kB CSS (13.84 kB gzip) + 1.6 MB local media |
| Routing | hash-based (`/#/browse`), so no SPA rewrites are required |
| Env vars | none — all state lives in `localStorage` |
| Node | 22.x or 26.x |

## Smoke test after deploying

1. Header shows `v2.3.0` and the What's New modal lists 2.3.0.
2. Press `1`–`5`: tabs switch with the sliding indicator.
3. Avatar → *Thandi M.* → PIN pad appears → `1234` unlocks.
4. Open any title → `▁ Minimize` → mini player keeps playing while you browse.
5. Settings → Experimental: switch the page transition to *Zoom* and change tabs.
