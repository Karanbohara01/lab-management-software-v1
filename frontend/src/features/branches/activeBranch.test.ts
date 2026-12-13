import { afterEach, describe, expect, it, vi } from 'vitest';
import { getActiveBranchId, setActiveBranchId, ACTIVE_BRANCH_HEADER } from './activeBranch';

/**
 * The branch selection is a convenience, never a security boundary — the server ignores it for
 * anyone pinned to a home branch. So the bar here is that it survives a reload, clears cleanly,
 * and never throws: these functions run inside the axios request interceptor, where an exception
 * would take down every API call in the app rather than just losing a preference.
 */
describe('activeBranch', () => {
  afterEach(() => {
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
    window.localStorage.setItem('labos.activeBranchId', 'not-a-number');
    expect(getActiveBranchId()).toBeNull();

    window.localStorage.setItem('labos.activeBranchId', '-3');
    expect(getActiveBranchId()).toBeNull();

    window.localStorage.setItem('labos.activeBranchId', '0');
    expect(getActiveBranchId()).toBeNull();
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
