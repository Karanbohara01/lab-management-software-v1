import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setStorageScope } from '@/lib/userScopedStorage';
import { getActiveBranchId, setActiveBranchId, ACTIVE_BRANCH_HEADER } from './activeBranch';

/**
 * The branch selection is a convenience, never a security boundary — the server ignores it for
 * anyone pinned to a home branch. So the bar here is that it survives a reload, clears cleanly,
 * stays with the user who chose it, and never throws: these functions run inside the axios request
 * interceptor, where an exception would take down every API call in the app rather than just
 * losing a preference.
 */
describe('activeBranch', () => {
  /** Every clinic shares this origin, so nothing is stored until a user owns it. */
  beforeEach(() => {
    setStorageScope(7);
  });

  afterEach(() => {
    setStorageScope(null);
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('remembers the branch across a reload', () => {
    setActiveBranchId(8);

    expect(getActiveBranchId()).toBe(8);
  });

  it('clears back to all branches', () => {
    setActiveBranchId(8);
    setActiveBranchId(null);

    expect(getActiveBranchId()).toBeNull();
  });

  it('reads as all branches when nothing was ever chosen', () => {
    expect(getActiveBranchId()).toBeNull();
  });

  /**
   * A stale or hand-edited value must degrade to "all branches" — the scope the user already had
   * — rather than being sent to the server as nonsense.
   */
  it('ignores a stored value that is not a branch id', () => {
    window.localStorage.setItem('labos.activeBranchId.u7', 'not-a-number');
    expect(getActiveBranchId()).toBeNull();

    window.localStorage.setItem('labos.activeBranchId.u7', '-3');
    expect(getActiveBranchId()).toBeNull();

    window.localStorage.setItem('labos.activeBranchId.u7', '0');
    expect(getActiveBranchId()).toBeNull();
  });

  /**
   * The reported bug: every clinic is served from one origin, so a bare key handed the next
   * account to sign in on the machine whatever the last one had chosen. Two user ids must not see
   * each other's selection — which also covers two staff sharing a reception PC at one clinic,
   * something an organization-scoped key would not.
   */
  it("keeps one user's branch away from another user", () => {
    setActiveBranchId(8);

    setStorageScope(99);
    expect(getActiveBranchId()).toBeNull();

    setActiveBranchId(3);
    expect(getActiveBranchId()).toBe(3);

    setStorageScope(7);
    expect(getActiveBranchId()).toBe(8);
  });

  /** Nothing is written before we know whose preference it is, and nothing is read back either. */
  it('stores nothing while signed out', () => {
    setStorageScope(null);

    setActiveBranchId(8);

    expect(getActiveBranchId()).toBeNull();
    expect(window.localStorage.length).toBe(0);
  });

  /**
   * A value left by a version before the keys were namespaced is dropped, never adopted: handing
   * it to whoever signs in first is exactly the cross-clinic bleed that was reported, and a branch
   * choice costs one click to re-make.
   */
  it('discards a pre-namespace value instead of adopting it', () => {
    setStorageScope(null);
    window.localStorage.setItem('labos.activeBranchId', '42');

    setStorageScope(7);

    expect(getActiveBranchId()).toBeNull();
    expect(window.localStorage.getItem('labos.activeBranchId')).toBeNull();
  });

  /** A private window or blocked site data throws on access; every request must still go out. */
  it('survives storage being unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('access denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('access denied');
    });

    expect(() => setActiveBranchId(8)).not.toThrow();
    expect(getActiveBranchId()).toBeNull();
  });

  /** Must match ActiveBranch.HEADER on the server, or the selection silently does nothing. */
  it('uses the header name the backend reads', () => {
    expect(ACTIVE_BRANCH_HEADER).toBe('X-Active-Branch');
  });
});
