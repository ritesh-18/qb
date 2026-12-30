#!/usr/bin/env bash
# EC2 #3, the worker: one-time setup on Ubuntu 24.04. Run as root:  sudo bash setup.sh
# Installs Docker, gVisor (runsc) as a Docker runtime, Node 24, and the worker as a systemd service.
set -euo pipefail

apt-get update
apt-get install -y ca-certificates curl gnupg git

# Docker Engine
install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" > /etc/apt/sources.list.d/docker.list
apt-get update
apt-get install -y docker-ce docker-ce-cli containerd.io

# gVisor: a user-space kernel between sandboxed code and the host kernel
curl -fsSL https://gvisor.dev/archive.key | gpg --dearmor -o /usr/share/keyrings/gvisor-archive-keyring.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/gvisor-archive-keyring.gpg] https://storage.googleapis.com/gvisor/releases release main" > /etc/apt/sources.list.d/gvisor.list
apt-get update
apt-get install -y runsc
runsc install          # registers the "runsc" runtime in /etc/docker/daemon.json
systemctl restart docker
docker run --rm --runtime=runsc alpine:3 uname -a   # sanity check: should print a gVisor kernel

# Node 24
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
apt-get install -y nodejs

# Service user: may use Docker (that is root-equivalent, which is why this box runs nothing else
# and holds no database credentials).
id qbank >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin qbank
usermod -aG docker qbank
mkdir -p /opt/qbank && chown qbank:qbank /opt/qbank

cp "$(dirname "$0")/qbank-worker.service" /etc/systemd/system/qbank-worker.service
systemctl daemon-reload
systemctl enable qbank-worker
echo "Now: put the repo in /opt/qbank/repo, create /opt/qbank/worker.env (see worker.env.example), then run deploy.sh"
