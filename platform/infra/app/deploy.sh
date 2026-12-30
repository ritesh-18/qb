#!/usr/bin/env bash
# Runs on the app EC2 (called by CI):  bash deploy.sh <git-sha>
# Updates the question bank (content) and the API image, then restarts the API (migrations run on start).
set -euo pipefail
SHA="${1:-origin/main}"
cd /opt/qbank
if [ ! -d repo ]; then echo "clone the repo into /opt/qbank/repo first"; exit 1; fi
git -C repo fetch --quiet origin && git -C repo checkout --quiet --force "$SHA"
cd /opt/qbank/app
docker compose pull api
docker compose up -d
docker compose exec -T api wget -qO- http://127.0.0.1:4000/api/health
echo "api deployed at $(git -C ../repo rev-parse --short HEAD)"
