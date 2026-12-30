#!/usr/bin/env bash
# Runs on the worker EC2 (called by CI over SSH/SSM):  sudo -u qbank bash deploy.sh <git-sha>
set -euo pipefail
SHA="${1:-origin/main}"
cd /opt/qbank/repo
git fetch --quiet origin
git checkout --quiet --force "$SHA"
source /opt/qbank/worker.env
docker pull "$SANDBOX_IMAGE"
cd platform
npm ci -w @qbank/shared -w @qbank/worker --include-workspace-root --no-audit --no-fund
npm run build -w @qbank/shared
npm run build -w @qbank/worker
sudo systemctl restart qbank-worker
echo "worker deployed at $(git rev-parse --short HEAD)"
