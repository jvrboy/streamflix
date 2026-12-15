#!/usr/bin/env bash
# StreamFlix · one-command deploy to the existing Vercel project "streamflix".
set -euo pipefail
cd "$(dirname "$0")"

echo "▶ installing deps"
npm install

echo "▶ building"
npm run build

if [ ! -f "$HOME/.vercel/auth.json" ] && [ -z "${VERCEL_TOKEN:-}" ]; then
  echo "▶ not signed in — run:  npx vercel login   (then re-run this script)"
  npx vercel@latest login || true
fi

echo "▶ linking project"
if [ -z "${VERCEL_TOKEN:-}" ]; then
  npx vercel@latest link --yes --project streamflix
  echo "▶ deploying to production"
  npx vercel@latest deploy --prod --prebuilt
else
  npx vercel@latest deploy --prod --prebuilt --yes --token "$VERCEL_TOKEN" --scope justinsimpsad-1880s-projects --name streamflix
fi
echo "✔ done"
