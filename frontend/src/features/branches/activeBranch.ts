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
 */

const STORAGE_KEY = 'labos.activeBranchId';

/** The header the backend reads. Must match ActiveBranch.HEADER on the server. */
export const ACTIVE_BRANCH_HEADER = 'X-Active-Branch';

/**
 * Reads the stored selection. Returns null when nothing is chosen, which the server reads as
 * "every branch I may see" — the same scope the user had before choosing.
 *
 * <p>Wrapped because storage access itself throws in a private window or when site data is
 * blocked, and a thrown read here would take down every API call.
 */
export function getActiveBranchId(): number | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

/** Stores the selection, or clears it when passed null ("all branches"). */
export function setActiveBranchId(branchId: number | null): void {
  try {
    if (branchId == null) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, String(branchId));
    }
  } catch {
    // A viewer who cannot persist still gets a working session, just not a remembered branch.
  }
}
