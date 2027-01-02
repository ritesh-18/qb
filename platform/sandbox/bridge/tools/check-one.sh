#!/bin/sh
# Runs one question's TypeScript tests against a Java / C++ / Python solution inside the sandbox image.
#   platform/sandbox/bridge/tools/check-one.sh dsa/001-two-sum java dsa/001-two-sum/solutions/java/Solution.java [--level L2]
# Paths are relative to the practice/ repo root. The container is always removed, even on timeout or Ctrl-C.
set -u
REPO="$(cd "$(dirname "$0")/../../../.." && pwd)"
Q="$1"; LANG_="$2"; SOL="$3"; shift 3
IMAGE="${QB_IMAGE:-qbank-sandbox:ml}"
NAME="qbcheck-$$-$(date +%s)"
trap 'docker kill "$NAME" >/dev/null 2>&1' EXIT INT TERM
timeout -k 10 "${QB_TIMEOUT:-360}" docker run --rm --name "$NAME" --network none -m 1280m \
  -e QB_NODE_MODULES=/bank/node_modules -e QB_RUNTIME=/runner/bridge \
  -v "$REPO:/repo:ro" --entrypoint node "$IMAGE" \
  /repo/platform/sandbox/bridge/tools/run-local.mjs "/repo/$Q" "$LANG_" "/repo/$SOL" "$@"
