#!/usr/bin/env bash
# App server (Ubuntu 24.04 arm64): setup and deploy. Safe to run again; a re-run is a deploy.
#   sudo bash app-setup.sh <ecr-registry> [git-ref]
# Reads its .env from SSM Parameter Store (/qbank/app-env) through the instance role; no keys on the box.
set -euo pipefail
REGISTRY="${1:?ecr registry, e.g. 123456789012.dkr.ecr.us-east-1.amazonaws.com}"
REF="${2:-origin/main}"
REGION="${AWS_REGION:-us-east-1}"
REPO_URL="${REPO_URL:-https://github.com/ritesh-18/qb.git}"
export DEBIAN_FRONTEND=noninteractive

# 2 GB swap: a t4g.small has 2 GB of RAM for Postgres + Redis + API + Caddy.
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q /swapfile /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

if ! command -v docker >/dev/null; then
  apt-get update -q
  apt-get install -y -q ca-certificates curl gnupg git
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" > /etc/apt/sources.list.d/docker.list
  apt-get update -q
  apt-get install -y -q docker-ce docker-ce-cli containerd.io docker-compose-plugin
  apt-get install -y -q --no-install-recommends amazon-ecr-credential-helper
  echo '{"log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"3"}}' > /etc/docker/daemon.json
  systemctl restart docker
fi
command -v aws >/dev/null || snap install aws-cli --classic
# Pull from ECR with the instance role (no docker login, no stored token).
mkdir -p /root/.docker
echo "{\"credHelpers\":{\"$REGISTRY\":\"ecr-login\"}}" > /root/.docker/config.json

# The question bank (read by the API as content).
mkdir -p /opt/qbank/app
if [ ! -d /opt/qbank/repo/.git ]; then git clone --quiet "$REPO_URL" /opt/qbank/repo; fi
# -c safe.directory: the checkout may belong to another user (qbank), and root has no HOME under SSM
GIT="git -c safe.directory=/opt/qbank/repo -C /opt/qbank/repo"
$GIT fetch --quiet origin
$GIT checkout --quiet --force "$REF"

cd /opt/qbank/app
# docker-compose.yml and backup.sh are put here by the caller (SSM) or copied from the repo.
[ -f docker-compose.yml ] || cp /opt/qbank/repo/platform/infra/aws/docker-compose.yml .
[ -f backup.sh ] || cp /opt/qbank/repo/platform/infra/db/backup.sh .
ENV_BODY="$(aws ssm get-parameter --region "$REGION" --with-decryption --name /qbank/app-env --query Parameter.Value --output text)"
case "$ENV_BODY" in *SITE_DOMAIN=*) ;; *) echo "could not read /qbank/app-env from SSM" >&2; exit 1;; esac
install -m 600 /dev/null .env && printf '%s\n' "$ENV_BODY" > .env && unset ENV_BODY

docker compose pull --quiet
docker compose up -d --remove-orphans
for i in $(seq 1 60); do
  if docker compose exec -T api wget -qO- http://127.0.0.1:4000/api/health >/dev/null 2>&1; then break; fi
  sleep 3
done
docker compose exec -T api wget -qO- http://127.0.0.1:4000/api/health; echo
docker image prune -f >/dev/null

# Nightly Postgres backup to S3 (02:30 UTC).
BUCKET="$(grep -E '^BACKUP_BUCKET=' .env | cut -d= -f2- || true)"
if [ -n "$BUCKET" ]; then
  echo "30 2 * * * root BACKUP_BUCKET=$BUCKET PATH=/usr/local/bin:/usr/bin:/bin:/snap/bin bash /opt/qbank/app/backup.sh >> /var/log/qbank-backup.log 2>&1" > /etc/cron.d/qbank-backup
fi
echo "app deployed at $($GIT rev-parse --short HEAD)"
