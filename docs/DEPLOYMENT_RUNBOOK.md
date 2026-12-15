# Deployment runbook — limssoftwarenepal.com

Operational notes for this specific production deployment, written up after the first
real deploy. For what every env var does, see `docs/ENVIRONMENT.md`. For the general
`docker compose` command, see the README's Deployment section.

## Quick deploy (one command)

Shipping a code change to production is one command, run from the repo root:

```bash
bash deploy.sh
```

This builds both Docker images locally, ships them to the server, and restarts the
stack there — it is `deploy.sh`'s own automation of the manual "Redeploy procedure"
below; read that section if you need to understand or finish a step by hand.

**Before running it:**
- Have your changes **committed** (not required by the script — it builds whatever is
  in your working tree right now, committed or not — but do it anyway so the commit
  history matches what's actually live, and so a failed deploy mid-way doesn't leave you
  unsure what you shipped).
- **Docker Desktop must be running** on your machine (not the server — see "Deploying
  from source is NOT possible on this box" below for why the server can't do this part).
- The deploy key must be at `~/.ssh/datahub-lims.pem` (i.e.
  `C:\Users\<you>\.ssh\datahub-lims.pem` on Windows), `chmod 600`.
- Run it from the repo root — it checks for `backend/` and `frontend/` and refuses to
  run anywhere else.

**What it does, in order:** builds `lims-backend:latest` and `lims-frontend:latest`
from your working tree → saves and gzips both images → checks the server's free disk
(see "Disk space" below — it's chronically near-full, this is just a heads-up printed
to the console, not a hard gate) → transfers both images over `scp` → **on the
server**: removes the running `backend`/`frontend` containers, drops their old image
tags, loads the two new images, `compose up -d` — run detached via `setsid nohup` and
watched via a marker file rather than streamed into the live SSH session, specifically
so a dropped connection costs only visibility, not the deploy itself → polls until the
backend container reports Docker-healthy → **separately** checks every `lims-*`
container is actually running, not just the backend (a half-started stack used to pass
silently) → a real smoke test against `https://limssoftwarenepal.com/` and a
deliberately-wrong login against `/api/auth/login` (`200` and `401` respectively are
the healthy answers — anything else, or no answer, fails the script).

**Reading the result:**
- `==> Done.` with `Frontend: HTTP 200` / `Backend: HTTP 401` — it worked, nothing else
  to do.
- Anything else, or the script exiting non-zero partway — it tells you which step failed
  and the exact command to inspect it with (e.g. `docker logs -f lims-backend-prod`);
  the matching section below ("Disk space", "Health checks worth knowing") has the
  deeper context for the failure modes seen so far. The restart step is idempotent
  (`compose up -d` again is always safe), so for most mid-way failures the fix is
  re-running `bash deploy.sh` once whatever it flagged (usually disk space) is cleared.

This only ships `backend/` and `frontend/`. A schema change still needs its own Flyway
migration file committed alongside the code that needs it (see "Known incident" below
for why an already-shipped migration must never be edited in place) — `deploy.sh`
doesn't touch the database directly; the backend container runs pending migrations
itself on startup, which is part of what the health-check wait above is waiting through.

## Infrastructure

- **Host**: DataHub Cloud (CloudStack-based Nepali VPS provider), cheapest plan, Ubuntu,
  **2GB RAM / 8GB disk** — tight for this stack (MySQL + JVM backend + nginx + Caddy).
  A swap file was added for headroom; see `/etc/fstab` on the host.
- **Public IP**: `202.51.83.217` (DataHub requires a separate "Acquire new Public IP" +
  Static NAT step — it is not auto-assigned with the instance).
- **Firewall**: DataHub's Basic Network denies all inbound by default even with Static
  NAT — explicit TCP ingress rules for 22/80/443 from 0.0.0.0/0 are required.
- **SSH**: key-based only, private key kept local-only (never in this repo) at
  `~/.ssh/datahub-lims.pem` on the operator's machine, `chmod 600`. User: `ubuntu`.
- **Domain registrar**: बबाल.host (WHMCS-based) — has a Nameservers page but **no DNS
  records editor** for this domain, so it only ever points at an external DNS host.
- **DNS host**: **deSEC.io** (`ns1.desec.io` / `ns2.desec.org`) — free, no account
  "draft" state, activates immediately on correct delegation. Two `A` records:
  `limssoftwarenepal.com` and `www` → `202.51.83.217`.
  - **Not Cloudflare.** The zone was first set up on Cloudflare's free tier and got
    permanently stuck in a "draft" onboarding state for 3+ days — `.com` registry
    delegation was correct the whole time, but Cloudflare's own nameservers kept
    returning `REFUSED` and the dashboard's "Remove from Cloudflare" action was itself
    disabled with "this domain is still a draft, choose a plan" (even though Free was
    already shown as the current plan). No self-service fix existed. Moved to deSEC
    instead and it worked within minutes. If this ever needs to move off deSEC, avoid
    Cloudflare's free-tier zone onboarding or be prepared for the same failure mode.
- **TLS**: Caddy (`docker-compose.prod.yml`'s `caddy` service) gets and renews its own
  Let's Encrypt certificate automatically — no certbot/cron. It retries on its own with
  exponential backoff (up to 30 days) if DNS isn't ready yet, **but the backoff can grow
  to hours** after repeated failures — if you fix DNS and don't want to wait for the next
  scheduled retry, `docker restart lims-caddy-prod` forces an immediate new attempt.

## Deploying from source is NOT possible on this box

The root disk is too small to `docker compose build` this stack from source — Maven's
full dependency resolution (incl. `testcontainers`) plus the npm build plus Docker's
layer cache reliably exhausts the ~8GB disk mid-build, even right after cleanup. This
isn't transient; don't retry a from-source build here. Deploy pre-built images instead
(below). It also means `docker-compose.prod.yml` as committed won't work as-is on this
host — the server has a **local-only, uncommitted** `docker-compose.images.yml`
override next to it on the server (not in this repo) that replaces the two `build:`
blocks with `image: lims-backend:latest` / `image: lims-frontend:latest` via the
`build: !reset null` YAML merge-key idiom:

```yaml
services:
  backend:
    build: !reset null
    image: lims-backend:latest
  frontend:
    build: !reset null
    image: lims-frontend:latest
```

Every `docker compose` invocation on the server needs both `-f` files:
```bash
docker compose -f docker-compose.prod.yml -f docker-compose.images.yml --env-file .env.prod <cmd>
```

No Docker registry is used anywhere in this flow (no Docker Hub login) — images are
built locally and copied over directly.

## Redeploy procedure (code change → live)

Run from the repo root on the machine that has Docker Desktop (NOT the server):

```bash
# 1. Build both images locally (only rebuild what changed)
docker build -t lims-backend:latest ./backend
docker build -t lims-frontend:latest ./frontend

# 2. Save + compress
mkdir -p .deploy-tmp && cd .deploy-tmp
docker save lims-backend:latest  | gzip > lims-backend.tar.gz
docker save lims-frontend:latest | gzip > lims-frontend.tar.gz

# 3. Check server has room first (see Disk space below), then transfer
scp -i ~/.ssh/datahub-lims.pem lims-backend.tar.gz lims-frontend.tar.gz ubuntu@202.51.83.217:~/

# 4. On the server: free the old images, load the new ones, restart
ssh -i ~/.ssh/datahub-lims.pem ubuntu@202.51.83.217
  cd ~/lims
  docker compose -f docker-compose.prod.yml -f docker-compose.images.yml --env-file .env.prod rm -fs backend frontend
  docker rmi lims-backend:latest lims-frontend:latest
  gunzip -c ~/lims-backend.tar.gz  | docker load   # NOTE: use ~/ absolute path, not relative —
  gunzip -c ~/lims-frontend.tar.gz | docker load   # a `cd ~/lims` earlier in the same session will
  rm ~/lims-backend.tar.gz ~/lims-frontend.tar.gz  # otherwise make the relative path miss the file
  docker compose -f docker-compose.prod.yml -f docker-compose.images.yml --env-file .env.prod up -d

# 5. Clean up locally
rm -rf .deploy-tmp

# 6. Watch it come up
docker logs -f lims-backend-prod   # watch for "Started LimsBackendApplication" or "FAILED TO START"
```

### Disk space

The server's 8GB disk fills up fast with old images sitting around. Before loading new
images, stop + remove the old containers (`rm -fs`, not just `stop`, or `docker rmi`
fails with "must be forced") and `docker rmi` the old `lims-backend`/`lims-frontend`
tags to reclaim space before transferring new ones in. `docker system df` shows what's
using space; `docker builder prune -af` reclaims build cache that `docker system prune
-af --volumes` sometimes doesn't fully clear on this box.

## Known incident: don't edit a shipped Flyway migration in place

`V94__fix_narcotic_log_organization_id.sql` was originally written to patch a column
that `V92` was *supposed* to be missing — but `V92` itself got hand-edited after it had
already been committed, and the edited version already included that column. Result:
`V94`'s unconditional `ADD COLUMN organization_id` failed with "Duplicate column name"
on first boot of this very deployment, crashing the backend outright. Fixed by making
`V94` idempotent (check `INFORMATION_SCHEMA.COLUMNS` before altering). **Lesson: once a
migration is committed, never rewrite its contents — ship a new version instead.** If a
migration fails on a real database, the fix is:
```sql
-- on the prod DB, via `docker exec lims-mysql-prod mysql -uroot -p... `
DELETE FROM lims.flyway_schema_history WHERE version='<N>' AND success=0;
```
then redeploy a fixed (not rewritten-in-place) migration file.

## First admin account (no seed data in production)

`DevDataSeeder` (the `superadmin`/`labadmin`/... accounts) only runs under the
`local`/`dev` Spring profile — production correctly starts with zero users. To bootstrap
the first real account:

1. `POST /public/signup` (unauthenticated, no login needed) with organization + admin
   details — creates the org, a 14-day trial subscription, and an admin user with role
   `LAB_ADMINISTRATOR`. See `PlatformService.selfSignup()` /
   `PublicSignupController`. Requires a `planCode` matching a seeded
   `subscription_plan` (`STARTER` / `PROFESSIONAL` / `ENTERPRISE`, from `V31`).
2. Log in as that user, then `PUT /users/{ownUserId}` with
   `{"roleNames": ["SUPER_ADMIN"]}` — `LAB_ADMINISTRATOR` already has `USER_WRITE`,
   which is all `AdminService.resolveRoles()` checks; there's currently no narrower
   `ROLE_WRITE` gate on self-role-escalation. (Flagged during review as likely an
   unintended RBAC gap, not a designed feature — but it's the only working path today.)
3. Re-login to pick up the new role's authorities.

## Health checks worth knowing

- `/actuator/health` can return 503 even when the app is fine — its Mail health
  indicator fails whenever `MAIL_ENABLED=false`, which is expected in this deployment.
  Don't use it alone as a liveness check; check the backend logs or hit a real endpoint.
- To test the app before/without going through Caddy's domain routing, exec into any
  container on the `lims` network and hit the others directly, e.g.
  `docker exec lims-caddy-prod wget -qO- -S http://frontend:8080/` or
  `http://backend:8080/api/...` — bypasses DNS/TLS entirely.

## Release: remediation/system-audit (V116–V122) — pre-deploy checks

Run these on the production database **before** starting the new backend image.
They are read-only; record the counts in the deployment log.

**1. IPD bed charges mis-attributed to organization 1 (V118 corrects them).**
The old nightly bed-tariff job ran with no tenant set and stamped every
charge it created with organization 1. V118 re-points each `ipd_charge` at
its admission's organization. This query is the only evidence of the leak
once the migration has run, so capture it first:

```sql
SELECT COUNT(*)
FROM ipd_charge c
JOIN ipd_admission a ON a.id = c.admission_id
WHERE c.organization_id <> a.organization_id;
```

**2. Duplicate pharmacy document numbers (V121 adds per-org unique keys).**
The old transfer/indent numbers ended in four random hex characters and may
have collided. V121 renames any duplicate beyond the first in its group to
`<number>-D<id>` before adding the key, so it cannot fail — but know what it
will rename:

```sql
SELECT organization_id, transfer_number, COUNT(*) FROM pharmacy_stock_transfer
GROUP BY organization_id, transfer_number HAVING COUNT(*) > 1;
SELECT organization_id, indent_number, COUNT(*) FROM pharmacy_ward_indent
GROUP BY organization_id, indent_number HAVING COUNT(*) > 1;
```

After the deploy, `SELECT ... WHERE transfer_number LIKE '%-D%'` lists what
was renamed. V122 does the same for `dental_visit` / `dental_treatment_session`.

**3. New operator-tunable properties** (all have defaults; see
`backend/src/main/resources/application.yml`): `APP_TIME_ZONE`,
`SCHEDULER_POOL_SIZE`, `BACKUP_RETENTION_DAYS`, `BACKUP_KEEP_MINIMUM`,
`IPD_BED_CHARGE_CRON`, `REFRESH_DENYLIST_PURGE_CRON`. The scheduler now takes a
row lock in `scheduler_lock` (V117) per job, so running two backend replicas no
longer runs each nightly job twice.
