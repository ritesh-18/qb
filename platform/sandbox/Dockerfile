# Sandbox image: Node + Vitest + every question's tests (and Bug Squash hidden checks).
# No starter code, no reference solutions. Build from the practice/ root:
#   docker build -f platform/sandbox/Dockerfile -t qbank-sandbox:local .
FROM node:24-alpine

RUN addgroup -S runner && adduser -S -G runner -h /tmp runner

# Toolchains for non-TypeScript submissions (DSA: Python, Java, C++; AI: Python). JavaScript runs on Node directly.
RUN apk add --no-cache python3 g++ openjdk21-jdk \
 && python3 --version && g++ --version | head -1 && javac -version
ENV PYTHONDONTWRITEBYTECODE=1

WORKDIR /bank
RUN npm init -y >/dev/null && npm install --no-audit --no-fund vitest@4.1.12 typescript@5.9.3 && npm cache clean --force

COPY sde ./sde
COPY ai ./ai
COPY dsa ./dsa
COPY bug-squash ./bug-squash
COPY platform/sandbox/runner.mjs platform/sandbox/vitest.config.mjs /runner/
COPY platform/sandbox/bridge/runtime /runner/bridge/
# The Java half of the bridge is compiled once; each run compiles only the learner's files and the generated glue.
RUN mkdir -p /runner/bridge/java/classes && javac -encoding UTF-8 -nowarn -d /runner/bridge/java/classes /runner/bridge/java/Qb.java \
 && cd /runner/bridge/cpp && g++ -std=gnu++20 -O2 -pipe -w -fno-diagnostics-color -c qb_runtime.cpp -o qb_runtime.o && ar rcs libqb.a qb_runtime.o && rm qb_runtime.o \
 && g++ -std=gnu++20 -O2 -pipe -w -fno-diagnostics-color -x c++-header qb_pch.hpp -o qb_pch.hpp.gch

# Everything is read-only for the runner user; it can only write to the tmpfs mounts (/work, /tmp).
RUN chmod -R a-w /bank /runner

USER runner
ENV HOME=/tmp NODE_ENV=test
WORKDIR /work
ENTRYPOINT ["node", "/runner/runner.mjs"]
