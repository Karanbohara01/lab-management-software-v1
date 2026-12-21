import { describe, expect, it, vi, beforeEach } from 'vitest';
import reducer, { sessionExpired, login, userRefreshed } from './authSlice';
import type { CurrentUser } from '@/types/auth';
import { authApi } from '@/api/auth';
import { tokenStorage } from './tokenStorage';

vi.mock('@/api/auth', () => ({
  authApi: { login: vi.fn(), me: vi.fn(), logout: vi.fn() },
}));

const initial = reducer(undefined, { type: '@@INIT' });

describe('authSlice', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tokenStorage.clear();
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
});
