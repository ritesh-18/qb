# Sandbox image: Node + Vitest + every question's tests (and Bug Squash hidden checks).
# No starter code, no reference solutions. Build from the practice/ root:
#   docker build -f platform/sandbox/Dockerfile -t qbank-sandbox:local .
FROM node:24-alpine

RUN addgroup -S runner && adduser -S -G runner -h /tmp runner

WORKDIR /bank
RUN npm init -y >/dev/null && npm install --no-audit --no-fund vitest@4.1.12 && npm cache clean --force

COPY sde ./sde
COPY ai ./ai
COPY dsa ./dsa
COPY bug-squash ./bug-squash
COPY platform/sandbox/runner.mjs platform/sandbox/vitest.config.mjs /runner/

# Everything is read-only for the runner user; it can only write to the tmpfs mounts (/work, /tmp).
RUN chmod -R a-w /bank /runner

USER runner
ENV HOME=/tmp NODE_ENV=test
WORKDIR /work
ENTRYPOINT ["node", "/runner/runner.mjs"]
