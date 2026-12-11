#!/usr/bin/env bash
# Builds both images locally, ships them to the production VPS, and restarts it there.
# Collapses the manual sequence in docs/DEPLOYMENT_RUNBOOK.md's "Redeploy procedure" into one
# script. Run from the repo root, on the machine that has Docker Desktop (not the server) and
# the deploy key at ~/.ssh/datahub-lims.pem.
set -euo pipefail

SERVER_USER=ubuntu
SERVER_HOST=202.51.83.217
SSH_KEY=~/.ssh/datahub-lims.pem

# A function, not a command string: the key path contains a space on a typical Windows home
# ("/c/Users/First Last/.ssh/..."), and an unquoted "$SSH" word-splits it into a bad -i argument
# and a hostname made of the remainder.
ssh_run() {
  ssh -i "$SSH_KEY" "$SERVER_USER@$SERVER_HOST" "$@"
}

if [[ ! -d backend || ! -d frontend ]]; then
  echo "Run this from the repo root (backend/ and frontend/ not found here)." >&2
  exit 1
fi

echo "==> Building backend image..."
docker build -t lims-backend:latest ./backend

echo "==> Building frontend image..."
docker build -t lims-frontend:latest ./frontend

echo "==> Saving and compressing images..."
rm -rf .deploy-tmp && mkdir -p .deploy-tmp
docker save lims-backend:latest  | gzip > .deploy-tmp/lims-backend.tar.gz
docker save lims-frontend:latest | gzip > .deploy-tmp/lims-frontend.tar.gz
ls -lh .deploy-tmp

echo "==> Server disk space before transfer:"
ssh_run "df -h /"

echo "==> Transferring images..."
scp -i "$SSH_KEY" .deploy-tmp/lims-backend.tar.gz .deploy-tmp/lims-frontend.tar.gz "$SERVER_USER@$SERVER_HOST:~/"

echo "==> Restarting on the server..."
# Order matters: the containers must be removed before the old lims-backend/lims-frontend tags
# can be dropped (an in-use tag can't be removed), and the tags must be dropped before loading
# the new ones or the old layers just go dangling and silently eat the 8GB disk (see the runbook's
# "Disk space" section) instead of being reclaimed.
ssh_run bash -s <<'REMOTE'
set -euo pipefail
cd ~/lims
docker compose -f docker-compose.prod.yml -f docker-compose.images.yml --env-file .env.prod rm -fs backend frontend
docker rmi lims-backend:latest lims-frontend:latest 2>/dev/null || true
gunzip -c ~/lims-backend.tar.gz  | docker load
gunzip -c ~/lims-frontend.tar.gz | docker load
rm ~/lims-backend.tar.gz ~/lims-frontend.tar.gz
docker compose -f docker-compose.prod.yml -f docker-compose.images.yml --env-file .env.prod up -d
REMOTE

echo "==> Waiting for the backend to report healthy..."
for i in $(seq 1 20); do
  status=$(ssh_run "docker inspect -f '{{.State.Health.Status}}' lims-backend-prod" 2>/dev/null || echo "starting")
  echo "  backend: $status"
  [[ "$status" == "healthy" ]] && break
  [[ "$status" == "unhealthy" ]] && { echo "Backend reported unhealthy — check: ssh -i \"$SSH_KEY\" $SERVER_USER@$SERVER_HOST docker logs lims-backend-prod" >&2; exit 1; }
  sleep 5
done

echo "==> Cleaning up local temp files..."
rm -rf .deploy-tmp

echo "==> Smoke test..."
curl -s -o /dev/null -w "Frontend: HTTP %{http_code}\n" https://limssoftwarenepal.com/
curl -s -o /dev/null -w "Backend:  HTTP %{http_code}\n" https://limssoftwarenepal.com/api/auth/login \
  -X POST -H "Content-Type: application/json" -d '{"username":"x","password":"y"}'

echo "==> Done. Tail logs with: ssh -i \"$SSH_KEY\" $SERVER_USER@$SERVER_HOST docker logs -f lims-backend-prod"
