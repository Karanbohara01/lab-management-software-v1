import { describe, expect, it, vi, beforeEach } from 'vitest';
import reducer, { sessionExpired, login, logout, bootstrapAuth, userRefreshed } from './authSlice';
import type { UnknownAction } from '@reduxjs/toolkit';
import type { CurrentUser } from '@/types/auth';
import { authApi } from '@/api/auth';
import { getStorageScope, setStorageScope } from '@/lib/userScopedStorage';
import { tokenStorage } from './tokenStorage';

vi.mock('@/api/auth', () => ({
  authApi: { login: vi.fn(), me: vi.fn(), logout: vi.fn() },
}));

const initial = reducer(undefined, { type: '@@INIT' });

describe('authSlice', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.clear();
    setStorageScope(null);
  });

  it('starts unauthenticated and idle', () => {
    expect(initial.status).toBe('idle');
    expect(initial.user).toBeNull();
  });

  it('sessionExpired clears the user', () => {
    const authed = { ...initial, status: 'authenticated' as const, user: { id: 1 } as never };
    expect(reducer(authed, sessionExpired()).status).toBe('unauthenticated');
    expect(reducer(authed, sessionExpired()).user).toBeNull();
  });

  it('login.fulfilled stores the user and persists tokens', async () => {
    const user = {
      id: 7,
      username: 'reception',
      email: 'r@x',
      fullName: 'R',
      roles: [],
      permissions: [],
      homeBranchId: null,
      homeBranchName: null,
    };
    vi.mocked(authApi.login).mockResolvedValue({
      accessToken: 'a', refreshToken: 'b', tokenType: 'Bearer', expiresInSeconds: 1800, user,
    });

    const dispatch = vi.fn();
    const thunk = login({ username: 'reception', password: 'x' });
    const result = await thunk(dispatch, () => ({}) as never, undefined);

    expect(result.type).toBe('auth/login/fulfilled');
    expect(tokenStorage.getAccess()).toBe('a');
    expect(reducer(initial, result).user).toEqual(user);
  });

  // The server re-filters a user's permissions by their clinic's enabled modules on every request,
  // but the SPA only ever read that list once, at mount. `/auth/refresh` answers with the freshly
  // filtered payload, and this is how it reaches a tab that has been open since before the change.
  describe('userRefreshed', () => {
    const user = (permissions: string[]): CurrentUser => ({
      id: 7,
      username: 'reception',
      email: 'r@x',
      fullName: 'R',
      roles: ['RECEPTIONIST'],
      permissions,
      homeBranchId: null,
      homeBranchName: null,
    });

    it('replaces the signed-in user with the newly filtered payload', () => {
      const authed = { ...initial, status: 'authenticated' as const, user: user(['PHARMACY_READ']) };
      const next = reducer(authed, userRefreshed(user([])));
      expect(next.user?.permissions).toEqual([]);
      expect(next.status).toBe('authenticated');
    });

    it('is ignored once the session is gone, so a late refresh cannot sign the user back in', () => {
      const next = reducer(initial, userRefreshed(user(['PHARMACY_READ'])));
      expect(next.user).toBeNull();
      expect(next.status).toBe('idle');
    });
  });

  /**
   * Browser-local preferences are namespaced by user id, because every clinic in this deployment
   * is served from one origin and a bare localStorage key is shared by every account that signs in
   * on the machine. `state.user` is the one fact that decides the namespace, so the scope is set
   * wherever this slice sets it — and it has to land in the same tick, before the sidebar reads its
   * pins in a `useState` initialiser. See `lib/userScopedStorage.ts`.
   */
  describe('storage scope', () => {
    const user: CurrentUser = {
      id: 7,
      username: 'reception',
      email: 'r@x',
      fullName: 'R',
      roles: [],
      permissions: [],
      homeBranchId: null,
      homeBranchName: null,
    };

    it('is set by a sign-in', () => {
      reducer(initial, { type: login.fulfilled.type, payload: user });
      expect(getStorageScope()).toBe(7);
    });

    /** The reload path: the user comes back from `/auth/me`, not from a sign-in form. */
    it('is set by a restored session', () => {
      reducer(initial, { type: bootstrapAuth.fulfilled.type, payload: user });
      expect(getStorageScope()).toBe(7);
    });

    it('is cleared when a bootstrap finds no session', () => {
      setStorageScope(7);
      reducer(initial, { type: bootstrapAuth.fulfilled.type, payload: null });
      expect(getStorageScope()).toBeNull();
    });

    const clearing: [string, UnknownAction][] = [
      ['a sign-out', { type: logout.fulfilled.type }],
      ['an expired session', sessionExpired()],
      ['a failed bootstrap', { type: bootstrapAuth.rejected.type }],
    ];

    it.each(clearing)('is cleared by %s', (_label, action) => {
      setStorageScope(7);
      const authed = { ...initial, status: 'authenticated' as const, user };

      reducer(authed, action);

      expect(getStorageScope()).toBeNull();
    });
  });
});
