/**
 * The branch a head-office user is working at right now.
 *
 * <p>Kept per browser rather than on the account, because it answers "where am I today", not
 * "what am I allowed to see". Staff pinned to a home branch never set it — the server ignores
 * their selection outright — so this only ever matters for a user with access to every branch.
 *
 * <p>Sent on every request as a header, and the server decides what it means. Nothing here is a
 * security boundary: a user who edits this value can only ever reach branches they were already
 * entitled to.
 *
 * <p>Stored per signed-in user, not per browser: every clinic in this deployment is served from
 * the same origin, so a bare localStorage key is shared by every account that signs in on the
 * machine. Before this was scoped, the branch a user picked became the branch the *next* account
 * started at. See `lib/userScopedStorage.ts`.
 */

import { readScoped, removeScoped, writeScoped } from '@/lib/userScopedStorage';

/** Base key; the signed-in user's id is appended by `userScopedStorage`. */
const STORAGE_KEY = 'labos.activeBranchId';

/** The header the backend reads. Must match ActiveBranch.HEADER on the server. */
export const ACTIVE_BRANCH_HEADER = 'X-Active-Branch';

/**
 * Reads the stored selection. Returns null when nothing is chosen, which the server reads as
 * "every branch I may see" — the same scope the user had before choosing.
 *
 * <p>The helper swallows storage faults, because access itself throws in a private window or when
 * site data is blocked and a thrown read here would take down every API call. It also reads as
 * null before a user is known, which is correct: a request made while signing in has no branch to
 * claim, and the header is simply left off.
 */
export function getActiveBranchId(): number | null {
  const raw = readScoped(STORAGE_KEY);
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/** Stores the selection, or clears it when passed null ("all branches"). */
export function setActiveBranchId(branchId: number | null): void {
  if (branchId == null) {
    removeScoped(STORAGE_KEY);
  } else {
    writeScoped(STORAGE_KEY, String(branchId));
  }
}
