#!/usr/bin/env bash
# Pull and restart the speech server. Usage: deploy.sh [image-tag]
set -euo pipefail
cd /opt/qbank-speech
TAG="${1:-latest}"
IMAGE_BASE="$(grep ^SPEECH_IMAGE= .env | cut -d= -f2 | sed 's/:[^:]*$//')"
export SPEECH_IMAGE="${IMAGE_BASE}:${TAG}"
docker compose pull
docker compose up -d
for i in $(seq 1 60); do curl -fs "http://$(grep ^PRIVATE_IP= .env | cut -d= -f2):8000/health" >/dev/null && { echo "speech server healthy ($SPEECH_IMAGE)"; exit 0; }; sleep 2; done
echo "speech server did not become healthy" >&2
docker compose logs --tail 50
exit 1
