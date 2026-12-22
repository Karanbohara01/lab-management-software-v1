/**
 * Browser-local preferences, namespaced to the signed-in user.
 *
 * <p>`localStorage` is scoped to the browser *origin*, and every clinic in this deployment is
 * served from the same origin. A preference stored under a fixed, global key is therefore shared
 * by every account that ever signs in on that browser — which is how a user's pinned sidebar
 * items turned up in a different lab's sidebar. Nothing crosses the server; the bleed is entirely
 * browser-local, and so is the fix.
 *
 * <p>The discriminator is the **user id**, not the organization id:
 * <ul>
 *   <li>User ids are globally unique across tenants, so scoping by user separates clinics as a
 *       side effect of separating people.</li>
 *   <li>It *also* separates two staff sharing a reception PC, which an organization id would not —
 *       the receptionist and the lab tech at the same clinic would still overwrite each other.</li>
 *   <li>`organizationId` is not in the session payload at all. `CurrentUserResponse` exposes
 *       `id`, `username`, `email`, `fullName`, `roles`, `permissions`, `homeBranchId` and
 *       `homeBranchName`. The user id is already there, so this needs no backend change.</li>
 * </ul>
 *
 * <p>The scope lives in a module-level variable rather than React state because `api/client.ts`
 * reads the active branch from inside the axios request interceptor, outside any component. That
 * is the same module-level indirection `registerSessionExpiredHandler` and
 * `registerUserRefreshedHandler` already use, and for the same reason: this module sits underneath
 * both the store and the request path, so it cannot reach into either.
 *
 * <p>Before a session is established the scope is null, and then **reads return the fallback and
 * writes are no-ops**. Nothing should persist before we know whose preference it is — a value
 * written under "no user" is exactly the global key this module exists to get rid of.
 *
 * <p>Every access is wrapped: storage access itself throws in a private window or when site data
 * is blocked, and some of this runs on the request path, where a thrown read would take down every
 * API call. Same precedent as `features/branches/activeBranch.ts`.
 */

/** The id of the signed-in user, or null when signed out. */
let scopeUserId: number | null = null;

/**
 * Legacy, unnamespaced keys left behind by versions before this module existed.
 *
 * <p>They are **deleted, never adopted**. Copying a legacy value into the new namespace would hand
 * whoever signs in first the previous account's state — precisely the data-bleed that was
 * reported. These are all preferences a user re-sets in a click or two, so dropping them costs a
 * pin or a collapsed section, while adopting them would reproduce the bug once more on upgrade.
 */
const LEGACY_KEYS = [
  'lims.sidebar.pinned',
  'lims.sidebar.collapsedSections',
  'lims.sidebar.collapsed',
  'labos.activeBranchId',
  'lims:recent_referrers',
  'lims:signer_credentials',
  'lims:express_checkout_pref',
  'lims:quick_register_pref',
  'labos.report.pageLayout',
  'lims_thermal_label_preset',
  'lims_thermal_label_custom_w',
  'lims_thermal_label_custom_h',
];

/**
 * Points every scoped read and write at `userId`, or at nothing when passed null (signed out).
 *
 * <p>Must be called before anything reads a scoped key — including on a page reload that restores
 * a session, where the restored user arrives from `/auth/me` rather than from a sign-in.
 */
export function setStorageScope(userId: number | null): void {
  scopeUserId = userId;
  purgeLegacyKeys();
}

/** The current scope. Exposed for tests and for callers that need to skip work while signed out. */
export function getStorageScope(): number | null {
  return scopeUserId;
}

function scopedKey(baseKey: string): string | null {
  return scopeUserId == null ? null : `${baseKey}.u${scopeUserId}`;
}

/** Reads a scoped string, or `fallback` when unscoped, unset or unreadable. */
export function readScoped(baseKey: string, fallback: string | null = null): string | null {
  const key = scopedKey(baseKey);
  if (key == null) return fallback;
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Stores a scoped string. A no-op while unscoped or when storage is unavailable. */
export function writeScoped(baseKey: string, value: string): void {
  const key = scopedKey(baseKey);
  if (key == null) return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // A viewer who cannot persist still gets a working session, just not a remembered preference.
  }
}

/** Removes a scoped value. A no-op while unscoped or when storage is unavailable. */
export function removeScoped(baseKey: string): void {
  const key = scopedKey(baseKey);
  if (key == null) return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* nothing to do: the preference simply stays as it was */
  }
}

/** Reads a scoped JSON value, falling back on anything unscoped, unset, unreadable or malformed. */
export function readScopedJson<T>(baseKey: string, fallback: T): T {
  const raw = readScoped(baseKey);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Stores a scoped JSON value. A no-op while unscoped or when storage is unavailable. */
export function writeScopedJson(baseKey: string, value: unknown): void {
  try {
    writeScoped(baseKey, JSON.stringify(value));
  } catch {
    /* a value that will not serialise is not worth failing a click over */
  }
}

/** Deletes the pre-namespace keys. See `LEGACY_KEYS` for why they are dropped and not migrated. */
function purgeLegacyKeys(): void {
  try {
    for (const key of LEGACY_KEYS) window.localStorage.removeItem(key);
  } catch {
    /* unreadable storage holds no legacy values to leak either */
  }
}
