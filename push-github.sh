#!/usr/bin/env bash
# Create a new GitHub repo and push StreamFlix to it.
#   GH_TOKEN=ghp_xxx ./push-github.sh [repo-name]
# Token needs "repo" scope (classic) or Contents+Administration (fine-grained, "All repositories").
set -euo pipefail
cd "$(dirname "$0")"

NAME="${1:-streamflix}"
: "${GH_TOKEN:?set GH_TOKEN to a GitHub personal access token}"
API="https://api.github.com"

OWNER=$(curl -fsS -H "Authorization: Bearer $GH_TOKEN" -H "Accept: application/vnd.github+json" "$API/user" \
  | python3 -c 'import sys,json; print(json.load(sys.stdin)["login"])')
echo "▶ account: $OWNER"

VISIBILITY="${VISIBILITY:-public}"
echo "▶ creating $OWNER/$NAME ($VISIBILITY)"
curl -fsS -X POST -H "Authorization: Bearer $GH_TOKEN" -H "Accept: application/vnd.github+json" \
  "$API/user/repos" \
  -d "{\"name\":\"$NAME\",\"private\":$([ "$VISIBILITY" = private ] && echo true || echo false),\"description\":\"StreamFlix v2.3.0 — Netflix-style streaming demo (React + Vite, 9 React Bits components)\"}" \
  > /dev/null || echo "  (repo may already exist — continuing)"

git rev-parse --git-dir > /dev/null 2>&1 || git init -b main
git config user.email "${GIT_EMAIL:-dev@streamflix.local}"
git config user.name "${GIT_NAME:-StreamFlix}"
git add -A
git commit -m "StreamFlix v2.3.0 — profiles + PIN, mini player, experimental transitions" >/dev/null 2>&1 || echo "  (nothing new to commit)"

git remote remove origin 2>/dev/null || true
git remote add origin "https://x-access-token:$GH_TOKEN@github.com/$OWNER/$NAME.git"
git branch -M main
echo "▶ pushing"
git push -u origin main

echo "✔ https://github.com/$OWNER/$NAME"
