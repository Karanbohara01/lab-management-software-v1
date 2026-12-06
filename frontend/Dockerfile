# syntax=docker/dockerfile:1

# ---- build stage -----------------------------------------------------------
FROM node:20-alpine AS build
WORKDIR /app

# Cache npm install separately from source.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---- runtime stage -----------------------------------------------------------
# nginx-unprivileged rather than plain nginx: the master process runs as the `nginx` user
# (uid 101) instead of root, so a bug in nginx or a hostile upload can't get root inside the
# container. The image ships its own /etc/nginx/nginx.conf that already listens on 8080 and keeps
# the pid file and temp dirs under /tmp (the only writable place for a non-root process) — our
# nginx.conf is just the server block in conf.d, so it needs nothing beyond `listen 8080`, which
# it already had. Files COPY'd in below are root-owned but world-readable, which is all nginx
# needs to serve them; it never writes to the web root.
FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Same port Caddy proxies to (docker-compose.prod.yml) — nothing publishes it to the host.
EXPOSE 8080

# Mirrors the compose healthcheck so the image is self-describing when run outside compose.
# busybox wget is in the alpine base; no curl needed.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/ || exit 1
