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
# Staged to a file and run detached, rather than streamed into an open SSH session. The restart
# used to execute inside the connection, so losing the link killed it partway through: on 14 Dec
# that left the backend up and the frontend created-but-never-started. Now the connection only
# kicks it off and watches for a marker, so a dropped link costs visibility, never the deploy.
ssh_run "cat > ~/lims/.deploy-step.sh" <<'REMOTE'
set -euo pipefail
cd ~/lims
COMPOSE="docker compose -f docker-compose.prod.yml -f docker-compose.images.yml --env-file .env.prod"
$COMPOSE rm -fs backend frontend
docker rmi lims-backend:latest lims-frontend:latest 2>/dev/null || true
gunzip -c ~/lims-backend.tar.gz  | docker load
gunzip -c ~/lims-frontend.tar.gz | docker load
rm -f ~/lims-backend.tar.gz ~/lims-frontend.tar.gz
$COMPOSE up -d
REMOTE

ssh_run "rm -f ~/lims/.deploy-step.done; setsid nohup bash -c 'bash ~/lims/.deploy-step.sh > ~/lims/.deploy-step.log 2>&1; echo \$? > ~/lims/.deploy-step.done' < /dev/null > /dev/null 2>&1 &" || true

echo "==> Waiting for the restart to finish on the server..."
step_code=""
for i in $(seq 1 60); do
  step_code=$(ssh_run "cat ~/lims/.deploy-step.done 2>/dev/null || true" 2>/dev/null || echo "")
  [[ -n "$step_code" ]] && break
  sleep 5
done
if [[ -z "$step_code" ]]; then
  echo "Could not confirm the restart finished; it may still be running on the server." >&2
  echo "Check:  ssh -i \"$SSH_KEY\" $SERVER_USER@$SERVER_HOST 'tail ~/lims/.deploy-step.log'" >&2
  exit 1
fi
if [[ "$step_code" != "0" ]]; then
  echo "The restart failed on the server (exit $step_code). Last lines:" >&2
  ssh_run "tail -20 ~/lims/.deploy-step.log" >&2 || true
  exit 1
fi

echo "==> Waiting for the backend to report healthy..."
for i in $(seq 1 20); do
  status=$(ssh_run "docker inspect -f '{{.State.Health.Status}}' lims-backend-prod" 2>/dev/null || echo "unreachable")
  echo "  backend: $status"
  [[ "$status" == "healthy" ]] && break
  [[ "$status" == "unhealthy" ]] && { echo "Backend reported unhealthy — check: ssh -i \"$SSH_KEY\" $SERVER_USER@$SERVER_HOST docker logs lims-backend-prod" >&2; exit 1; }
  sleep 5
done

# The check that was missing. Only the backend was ever inspected, so a half-started stack passed
# silently: on 14 Dec a dropped SSH left the frontend created-but-never-started and production
# served 502 for two hours while this script reported success. `compose up -d` is idempotent, so
# the cheapest cure for anything not running is simply to run it again.
echo "==> Verifying every container is running..."
for attempt in 1 2; do
  stopped=$(ssh_run "docker ps -a --filter name=lims- --filter status=created --filter status=exited --format '{{.Names}}'" 2>/dev/null || echo "unreachable")
  [[ -z "$stopped" ]] && { echo "  all containers running"; break; }
  if [[ "$attempt" == "1" ]]; then
    echo "  not running: $stopped — starting them" >&2
    ssh_run "cd ~/lims && docker compose -f docker-compose.prod.yml -f docker-compose.images.yml --env-file .env.prod up -d" >/dev/null 2>&1 || true
    sleep 10
  else
    echo "Containers still not running after a retry: $stopped" >&2
    exit 1
  fi
done

echo "==> Cleaning up local temp files..."
rm -rf .deploy-tmp

echo "==> Smoke test..."
# Printed but never checked before, so a 502 scrolled past and the script still exited 0.
fe=$(curl -s -o /dev/null -w "%{http_code}" --max-time 20 https://limssoftwarenepal.com/ || echo 000)
be=$(curl -s -o /dev/null -w "%{http_code}" --max-time 20 https://limssoftwarenepal.com/api/auth/login \
  -X POST -H "Content-Type: application/json" -d '{"username":"x","password":"y"}' || echo 000)
echo "Frontend: HTTP $fe"
echo "Backend:  HTTP $be"
# 401 is the healthy answer to a deliberately wrong login; 5xx or unreachable is not.
if [[ "$fe" != "200" || "$be" == "000" || "$be" == 5* ]]; then
  echo "Smoke test failed - the site is not serving correctly." >&2
  exit 1
fi

echo "==> Done. Tail logs with: ssh -i \"$SSH_KEY\" $SERVER_USER@$SERVER_HOST docker logs -f lims-backend-prod"
