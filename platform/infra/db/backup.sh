#!/usr/bin/env bash
# Nightly backup to S3. Install with:  crontab -e  ->  30 2 * * * /opt/qbank-db/backup.sh >> /var/log/qbank-backup.log 2>&1
# Needs the AWS CLI and an instance role that can s3:PutObject to the bucket.
set -euo pipefail
BUCKET="${BACKUP_BUCKET:?set BACKUP_BUCKET, e.g. s3://my-qbank-backups}"
STAMP="$(date -u +%Y-%m-%dT%H%M%SZ)"
FILE="/tmp/qbank-${STAMP}.dump"
cd "$(dirname "$0")"
docker compose exec -T postgres pg_dump -U qbank -d qbank -Fc > "$FILE"
aws s3 cp "$FILE" "${BUCKET}/postgres/qbank-${STAMP}.dump" --only-show-errors
rm -f "$FILE"
echo "$(date -u) backup ok: ${STAMP}"
# Restore (test this once!):
#   aws s3 cp s3://BUCKET/postgres/qbank-XXXX.dump /tmp/r.dump
#   docker compose exec -T postgres pg_restore -U qbank -d qbank --clean --if-exists < /tmp/r.dump
