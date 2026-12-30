# Build context: the monorepo root.
#   docker build -f apps/web/Dockerfile -t qbank-web .

# ─── Build stage ───────────────────────────────────────────────────────────
FROM node:22-alpine AS build
WORKDIR /repo

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
RUN npm ci -w @qbank/web -w @qbank/shared --include-workspace-root=false --no-audit --no-fund

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN npm run build -w @qbank/shared && npm run build -w @qbank/web

# ─── Runtime stage ─────────────────────────────────────────────────────────
FROM nginx:alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
