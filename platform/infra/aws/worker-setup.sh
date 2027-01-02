#!/usr/bin/env bash
# Worker server (Ubuntu 24.04 arm64): setup and deploy. Safe to run again; a re-run is a deploy.
#   sudo bash worker-setup.sh <ecr-registry> [git-ref]
# Reads /opt/qbank/worker.env from SSM Parameter Store (/qbank/worker-env) through the instance role.
set -euo pipefail
REGISTRY="${1:?ecr registry}"
REF="${2:-origin/main}"
REGION="${AWS_REGION:-us-east-1}"
REPO_URL="${REPO_URL:-https://github.com/ritesh-18/qb.git}"
export DEBIAN_FRONTEND=noninteractive

if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q /swapfile /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

apt-get update -q && apt-get install -y -q git
command -v aws >/dev/null || snap install aws-cli --classic
mkdir -p /opt/qbank
if [ ! -d /opt/qbank/repo/.git ]; then git clone --quiet "$REPO_URL" /opt/qbank/repo; fi
# -c safe.directory: the checkout may belong to another user (qbank), and root has no HOME under SSM
GIT="git -c safe.directory=/opt/qbank/repo -C /opt/qbank/repo"
$GIT fetch --quiet origin
$GIT checkout --quiet --force "$REF"

# Docker + gVisor + Node 24 + the systemd unit (one time).
if ! command -v runsc >/dev/null || ! command -v node >/dev/null; then
  bash /opt/qbank/repo/platform/infra/worker/setup.sh
fi

# After Docker is in (setup.sh): no recommends, or apt pulls Ubuntu's docker.io next to docker-ce.
apt-get install -y -q --no-install-recommends amazon-ecr-credential-helper
ENV_BODY="$(aws ssm get-parameter --region "$REGION" --with-decryption --name /qbank/worker-env --query Parameter.Value --output text)"
case "$ENV_BODY" in *REDIS_URL=*) ;; *) echo "could not read /qbank/worker-env from SSM" >&2; exit 1;; esac
install -m 600 /dev/null /opt/qbank/worker.env && printf '%s\n' "$ENV_BODY" > /opt/qbank/worker.env && unset ENV_BODY
chown -R qbank:qbank /opt/qbank
chmod 600 /opt/qbank/worker.env

# The qbank user pulls the sandbox image from ECR with the instance role.
QHOME="$(getent passwd qbank | cut -d: -f6)"
mkdir -p "$QHOME/.docker"
echo "{\"credHelpers\":{\"$REGISTRY\":\"ecr-login\"}}" > "$QHOME/.docker/config.json"
chown -R qbank:qbank "$QHOME/.docker"

# Build the worker and pull the sandbox (as qbank), then restart (as root).
sudo -u qbank -H bash -c '
  set -euo pipefail
  source /opt/qbank/worker.env
  docker pull --quiet "$SANDBOX_IMAGE"
  cd /opt/qbank/repo/platform
  npm ci -w @qbank/shared -w @qbank/worker --include-workspace-root --no-audit --no-fund --loglevel=error
  npm run build -w @qbank/shared >/dev/null
  npm run build -w @qbank/worker >/dev/null
'
systemctl restart qbank-worker
sleep 5
systemctl is-active qbank-worker
journalctl -u qbank-worker -n 5 --no-pager
docker image prune -f >/dev/null
echo "worker deployed at $($GIT rev-parse --short HEAD)"
