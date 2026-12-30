# AWS deploy (us-east-1)

Two EC2 instances (t4g.small, Ubuntu 24.04 ARM), managed with SSM Session Manager: no SSH, no keys on the servers.

| Server | Runs | Inbound |
| --- | --- | --- |
| `qbank-app` (Elastic IP) | `web` (Caddy: HTTPS, the built site, `/api` proxy), `api`, `postgres`, `redis` (this folder's `docker-compose.yml`) | 80/443 from anywhere; 6379 from the worker's security group |
| `qbank-worker` | the sandbox worker (systemd, gVisor) | none |

- **Images**: ECR `qbank-api`, `qbank-web` (`web.Dockerfile`), `qbank-sandbox`, built for `linux/arm64`.
- **Settings**: each server's `.env` is a SecureString in SSM Parameter Store (`/qbank/app-env`, `/qbank/worker-env`), read through the instance role. Edit it there, then redeploy.
- **Roles**: `qbank-app-role` (Bedrock, Polly, Transcribe, its parameter, backups), `qbank-worker-role` (its parameter). Both have SSM and ECR read.
- **Backups**: nightly `pg_dump` to `s3://qbank-backups-<account>-us-east-1/postgres/` (kept 30 days).
- **Address**: temporary `https://<elastic-ip-with-dashes>.sslip.io`. For your own domain: point an A record at the Elastic IP, then change `SITE_DOMAIN`, `APP_URL` and `API_URL` in `/qbank/app-env` and redeploy.

## Deploy a new version
1. Build and push the images (from `platform/`, and from `practice/` for the sandbox) with a `linux/arm64` platform and the `latest` tag.
2. Run on each server through SSM (`AWS-RunShellScript`), worker first:
   - worker: `bash /root/worker-setup.sh <registry>`
   - app: `bash /opt/qbank/app-setup.sh <registry>`

Both scripts are safe to run again: a re-run updates the repo checkout, re-reads `.env`, pulls the images and restarts.
