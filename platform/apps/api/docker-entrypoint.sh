#!/bin/sh
# Apply migrations, optionally sync the question bank, then start the API.
set -e
node dist/cli/migrate.js
if [ "${SYNC_ON_START:-1}" = "1" ] && [ -d "${CONTENT_DIR:-/content}/sde" ]; then
  node dist/cli/sync-content.js
fi
exec node dist/main.js
