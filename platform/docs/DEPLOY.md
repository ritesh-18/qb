# Deploying to AWS

The target setup is three small EC2 instances plus Vercel (or Amplify) for the web app. You can start with two instances: run Postgres on the app server, then move it later by changing `DATABASE_URL`.

| Instance | Size | Runs | Inbound (security group) |
| --- | --- | --- | --- |
| app | t4g.small | Caddy, the API, Redis (`infra/app`) | 80 and 443 from anywhere; 6379 from the worker's security group; 22 from your IP |
| db | t4g.small | Postgres (`infra/db`) and the nightly S3 backup | 5432 from the app's security group; 22 from your IP |
| worker | t4g.small or t3.small | Docker with gVisor, and the worker under systemd (`infra/worker`) | 22 from your IP only. **Nothing else.** |

Put all three in one VPC. The db and worker instances don't need public IPs if you use SSM Session Manager. The worker only needs outbound access to Redis on the app server and to GHCR.

## 1. Domain and DNS
- Create `api.example.com` as an A record pointing to the app instance's Elastic IP.
- Point `app.example.com` at Vercel or Amplify.
- For email, verify the domain in SES (or Resend), and add the SPF, DKIM and DMARC records they give you. Then request removal of SES's sending limits.

## 2. Database instance (db)
```bash
# install Docker (same as worker/setup.sh, first block), then:
sudo mkdir -p /opt/qbank-db && cd /opt/qbank-db
# copy infra/db/docker-compose.yml and backup.sh here
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" | sudo tee .env
echo "PRIVATE_IP=$(hostname -I | awk '{print $1}')" | sudo tee -a .env
docker compose up -d
# backups: create an S3 bucket, attach an instance role with s3:PutObject on it, then:
echo 'BACKUP_BUCKET=s3://your-bucket' | sudo tee -a /etc/environment
(crontab -l; echo "30 2 * * * BACKUP_BUCKET=s3://your-bucket /opt/qbank-db/backup.sh >> /var/log/qbank-backup.log 2>&1") | crontab -
```
Test a restore once. The commands are at the bottom of `backup.sh`.

## 2b. AI assistant on Bedrock (optional, no keys)
1. In the Bedrock console for your region (for example ap-south-1), request access to **Claude Haiku 5.5** and **Claude Sonnet 5.5**.
2. Attach an IAM role to the **app** instance with this policy. The API's SDK picks the role up automatically:
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [{
       "Effect": "Allow",
       "Action": "bedrock-mantle:CreateInference",
       "Resource": "*"
     }]
   }
   ```
   Narrow `Resource` to the two model ARNs once you have them from the console.
3. In the app's `.env`, set `AI_PROVIDER=bedrock` and `AWS_REGION`. The model IDs default to `anthropic.claude-haiku-5-5` and `anthropic.claude-sonnet-5-5`.

The API runs in Docker. Containers reach the instance role through instance metadata (IMDSv2), and that needs a hop limit of 2. If the assistant reports "No AWS credentials found", run `aws ec2 modify-instance-metadata-options --instance-id <id> --http-put-response-hop-limit 2`.

## 2c. Speech server (interview voice, optional)
Kokoro-82M fp32 speaks and faster-whisper listens, on CPU. Without it, interviews use AWS Polly + Transcribe.

| Instance | Size | Inbound |
| --- | --- | --- |
| speech | **c7i.2xlarge** (8 vCPU, 16 GB, Intel AMX); c7i.xlarge works for 1-2 interviews at once | 8000 from the app server's security group only; 22 from your IP |

```bash
# install Docker (same as worker/setup.sh, first block), then:
sudo mkdir -p /opt/qbank-speech && sudo chown $USER /opt/qbank-speech && cd /opt/qbank-speech
git clone <your repo> /opt/qbank/repo   # or copy infra/speech/ here
cp /opt/qbank/repo/platform/infra/speech/{docker-compose.yml,.env.example} . && cp .env.example .env && nano .env
#   SPEECH_TOKEN = a long random string (the same value goes in the app server's .env)
#   PRIVATE_IP   = this instance's private IP (hostname -I)
echo $GHCR_TOKEN | docker login ghcr.io -u <github-user> --password-stdin
bash /opt/qbank/repo/platform/infra/speech/deploy.sh
```
Then, in the app server's `.env`: `SPEECH_URL=http://<speech private IP>:8000` and the same `SPEECH_TOKEN`.

**AWS fallback:** the IAM user or role the API uses needs `polly:SynthesizeSpeech` and `transcribe:StartStreamTranscription`. Transcribe must also be activated for the account: if the API logs "The AWS Access Key Id needs a subscription for the service", open Amazon Transcribe in the console once (same region) or ask AWS Support to enable it.

Check it in **Admin → Interview → Voice**, which shows whether the speech server is up and which models it runs.

## 3. App instance (app)
```bash
# install Docker, then:
sudo mkdir -p /opt/qbank && sudo chown $USER /opt/qbank && cd /opt/qbank
git clone <your repo> repo
mkdir app && cp repo/platform/infra/app/{docker-compose.yml,Caddyfile,.env.example} app/
cd app && cp .env.example .env && nano .env      # fill in every CHANGE_ME, the domains, and SMTP
echo $GHCR_TOKEN | docker login ghcr.io -u <github-user> --password-stdin
docker compose up -d                              # migrations and content sync run on start
docker compose exec api node dist/cli/seed.js     # first admin and the first invite link
```
Check with `curl https://api.example.com/api/health`.

## 4. Worker instance (worker)
```bash
sudo mkdir -p /opt/qbank && sudo git clone <your repo> /opt/qbank/repo
sudo bash /opt/qbank/repo/platform/infra/worker/setup.sh     # Docker, gVisor, Node 24, systemd unit
sudo cp /opt/qbank/repo/platform/infra/worker/worker.env.example /opt/qbank/worker.env && sudo nano /opt/qbank/worker.env
sudo chown -R qbank:qbank /opt/qbank
sudo -u qbank docker login ghcr.io -u <github-user>
sudo -u qbank bash /opt/qbank/repo/platform/infra/worker/deploy.sh
journalctl -u qbank-worker -f        # should print: [worker] ready ... runtime=runsc
```
To prove the sandbox works on the real machine, run `cd /opt/qbank/repo/platform && CONTENT_DIR=/opt/qbank/repo SANDBOX_RUNTIME=runsc npm test -w @qbank/worker`.

## 5. Web app (Vercel)
- In Vercel, import the repo with root directory `platform/apps/web`.
- Build command: `cd ../.. && npm ci && npm run build -w @qbank/shared && npm run build -w @qbank/web`. Output: `dist`.
- Set the environment variable `VITE_API_URL=https://api.example.com`.
- Add the domain `app.example.com`.

The API's `.env` must then have `APP_URL=https://app.example.com`, `ALLOWED_ORIGINS=https://app.example.com` and `COOKIE_DOMAIN=.example.com`.

**Amplify** uses the same build settings, with an SPA rewrite of `/<*>` to `/index.html` (200).

## 6. CI/CD
- `.github/workflows/ci.yml` runs on every push and pull request:
  - The question bank: every solution passes and every starter fails.
  - Typechecks and builds every workspace.
  - Builds the sandbox image and runs its security self-test.
  - Starts the real stack and runs the smoke test.
  - Builds the Docker images.
- `.github/workflows/deploy.yml` runs after CI passes on `main`:
  - Pushes the API and sandbox images to GHCR, tagged `latest` and with the commit SHA.
  - Deploys over SSH: **the worker first** (the new sandbox image contains new tests), then the API. The API runs migrations and re-syncs content when it starts.
  - Secrets: `APP_HOST`, `WORKER_HOST`, `SSH_USER`, `SSH_KEY`, and `SPEECH_HOST` if you run the speech server (its deploy step is skipped otherwise). You can switch to `aws ssm send-command` so you don't need SSH at all.
- Vercel deploys the web app from its own Git integration.

## Operations checklist
- [ ] `/api/health` is monitored by an uptime checker (UptimeRobot, Better Stack, or Uptime Kuma on the app instance).
- [ ] **Admin → System** shows at least one worker. If none show, check `journalctl -u qbank-worker`.
- [ ] Nightly backups are arriving in S3, and one restore has been tested.
- [ ] The SES domain is verified and out of the sandbox. Signup emails arrive and aren't in spam.
- [ ] Docker logs are capped (`/etc/docker/daemon.json`: `"log-opts": {"max-size": "10m", "max-file": "3"}`).
- [ ] Rotate `REDIS_PASSWORD` and `POSTGRES_PASSWORD` if they're ever shared or exposed.

## Rough monthly cost (ap-south-1, on-demand)
Three t4g.small instances come to about $40 to $45, or about $25 to $30 with Postgres on the app instance. EBS is about $3. SES costs almost nothing at this volume. Vercel Hobby is free. Reserved instances or savings plans cut the EC2 part by about 30 to 40%.
