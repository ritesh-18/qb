# Web image: the built React app served by Caddy, which also proxies /api to the API.
# One origin for site + API, so cookies and CORS need no extra setup.
# Build from platform/:  docker build -f infra/aws/web.Dockerfile -t qbank-web .
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
RUN npm ci -w @qbank/shared -w @qbank/web --include-workspace-root --no-audit --no-fund
COPY packages/shared packages/shared
COPY apps/web apps/web
# VITE_API_URL stays empty: the site calls /api on its own origin.
RUN npm run build -w @qbank/shared && npm run build -w @qbank/web

FROM caddy:2-alpine
COPY --from=build /app/apps/web/dist /srv
COPY infra/aws/Caddyfile /etc/caddy/Caddyfile
