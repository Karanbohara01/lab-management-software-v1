#!/usr/bin/env bash
#
# Fail if any already-committed Flyway migration was modified, deleted or renamed.
#
# Why this exists: V92__pharmacy_narcotics_schedule_h_register.sql was hand-edited after
# it had shipped (it originally created `tenant_id`; the edit changed it to
# `organization_id`). V94 was then written against the *original* V92 and added that
# column unconditionally. Databases that had run the old V92 were fine; the production
# box, which first booted on the edited V92, hit "Duplicate column name" and the backend
# crashed outright on deploy. V94 is now idempotent (see its header), but the real fix is
# to never rewrite a migration once it is committed — Flyway checksums them, and two
# environments that applied different contents under the same version number can no
# longer be reasoned about. Ship a new V<N+1> instead. Full write-up: the "Known incident"
# section of docs/DEPLOYMENT_RUNBOOK.md.
#
# Usage: check-migrations-immutable.sh [BASE_REF]
#   BASE_REF defaults to origin/main. In CI it is the PR base branch; the checkout must
#   not be shallow (fetch-depth: 0) or the merge-base lookup fails.
#
# New migration files are always allowed; only M(odified), D(eleted) and R(enamed)
# entries under the migration directory fail the check.

set -euo pipefail

BASE_REF="${1:-origin/main}"
MIGRATION_DIR="backend/src/main/resources/db/migration/"

if ! git rev-parse --verify --quiet "${BASE_REF}^{commit}" >/dev/null; then
  echo "error: base ref '${BASE_REF}' is not a known commit (shallow clone? run with fetch-depth: 0)" >&2
  exit 2
fi

# Diff against the merge-base, not the tip of the base branch, so a PR that is merely
# behind main is not blamed for migrations that landed on main after it branched.
MERGE_BASE="$(git merge-base "${BASE_REF}" HEAD)"

# Renames show up as "R100<TAB>old<TAB>new"; print both paths so the offender is obvious.
offenders="$(git diff --name-status --diff-filter=MDR "${MERGE_BASE}" HEAD -- "${MIGRATION_DIR}" || true)"

if [[ -z "${offenders}" ]]; then
  echo "ok: no shipped migration under ${MIGRATION_DIR} was modified, deleted or renamed (base ${BASE_REF} @ ${MERGE_BASE:0:12})"
  exit 0
fi

echo "error: committed Flyway migrations must never change; the following were modified (M), deleted (D) or renamed (R) relative to ${BASE_REF}:" >&2
echo >&2
while IFS=$'\t' read -r status path newpath; do
  if [[ -n "${newpath:-}" ]]; then
    echo "  ${status:0:1}  ${path} -> ${newpath}" >&2
  else
    echo "  ${status:0:1}  ${path}" >&2
  fi
done <<< "${offenders}"
echo >&2
echo "Revert the change and ship the fix as a new V<next>__*.sql instead. If a migration has already" >&2
echo "failed on a real database, follow 'Known incident: don't edit a shipped Flyway migration in place'" >&2
echo "in docs/DEPLOYMENT_RUNBOOK.md." >&2
exit 1
