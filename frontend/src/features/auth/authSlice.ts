import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { authApi } from '@/api/auth';
import { ApiError } from '@/types/api';
import type { CurrentUser, LoginRequest } from '@/types/auth';
import { setStorageScope } from '@/lib/userScopedStorage';
import { clearOfflineReadCache } from '@/lib/offline/offlineSync';
import { tokenStorage } from './tokenStorage';

type AuthStatus = 'idle' | 'bootstrapping' | 'authenticated' | 'unauthenticated';

interface AuthState {
  status: AuthStatus;
  user: CurrentUser | null;
  loginPending: boolean;
  loginError: string | null;
}

/**
 * Points browser-local preferences at whoever is signed in, and at nothing once they are not.
 *
 * <p>Called from the reducers rather than from a component, because the scope has to be in place
 * before anything reads a scoped key — the sidebar reads its pins in a `useState` initialiser the
 * moment `status` flips to `authenticated`, which is this same tick. Doing it in an effect would
 * leave the first render reading an unscoped fallback and then persisting it back under the wrong
 * name. A side effect in a reducer is the precedent this slice already sets with
 * `tokenStorage.clear()` on a failed bootstrap, and for the same reason: `state.user` is the one
 * fact that decides it.
 *
 * <p>See `lib/userScopedStorage.ts` for why the user id, and not the organization id, is the
 * discriminator.
 */
function scopeTo(user: CurrentUser | null): void {
  setStorageScope(user?.id ?? null);
}

const initialState: AuthState = {
  status: 'idle',
  user: null,
  loginPending: false,
  loginError: null,
};

/** Restore a session on app start when tokens are present. */
export const bootstrapAuth = createAsyncThunk('auth/bootstrap', async () => {
  if (!tokenStorage.getAccess() && !tokenStorage.getRefresh()) {
    return null;
  }
  return authApi.me();
});

export const login = createAsyncThunk<
  CurrentUser,
  LoginRequest,
  { rejectValue: string }
>('auth/login', async (payload, { rejectWithValue }) => {
  try {
    const res = await authApi.login(payload);
    tokenStorage.set(res.accessToken, res.refreshToken);
    return res.user;
  } catch (err) {
    const message = err instanceof ApiError ? err.message : 'Unable to sign in';
    return rejectWithValue(message);
  }
});

export const logout = createAsyncThunk('auth/logout', async () => {
  try {
    await authApi.logout();
  } finally {
    tokenStorage.clear();
    clearOfflineReadCache().catch(() => undefined);
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionExpired(state) {
      state.status = 'unauthenticated';
      state.user = null;
      scopeTo(null);
    },
    /**
     * A freshly server-filtered copy of the signed-in user, as `/auth/refresh` answers with on
     * token rotation. The permissions in it are the user's role permissions intersected with their
     * clinic's enabled modules, so this is how a module a platform admin switched off reaches an
     * already-open tab — `bootstrapAuth()` runs once at mount and would otherwise leave the sidebar
     * advertising a module whose every click 403s until a full reload.
     *
     * Ignored unless a session is actually in place: a refresh that lands after `sessionExpired`
     * (or after a logout) must not put a user back into a signed-out store.
     */
    userRefreshed(state, action: PayloadAction<CurrentUser>) {
      if (state.status !== 'authenticated') return;
      state.user = action.payload;
      scopeTo(action.payload);
    },
    clearLoginError(state) {
      state.loginError = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(bootstrapAuth.pending, (state) => {
        state.status = 'bootstrapping';
      })
      .addCase(bootstrapAuth.fulfilled, (state, action: PayloadAction<CurrentUser | null>) => {
        state.user = action.payload;
        state.status = action.payload ? 'authenticated' : 'unauthenticated';
        scopeTo(action.payload);
      })
      .addCase(bootstrapAuth.rejected, (state, action) => {
        const isOfflineError =
          (typeof navigator !== 'undefined' && !navigator.onLine) ||
          action.error.message?.includes('Unable to reach the server') ||
          action.error.message?.includes('Network Error');
        if (!isOfflineError) {
          tokenStorage.clear();
        }
        state.status = 'unauthenticated';
        state.user = null;
        scopeTo(null);
      })
      .addCase(login.pending, (state) => {
        state.loginPending = true;
        state.loginError = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.loginPending = false;
        state.user = action.payload;
        state.status = 'authenticated';
        scopeTo(action.payload);
      })
      .addCase(login.rejected, (state, action) => {
        state.loginPending = false;
        state.loginError = action.payload ?? 'Unable to sign in';
      })
      .addCase(logout.fulfilled, (state) => {
        state.status = 'unauthenticated';
        state.user = null;
        scopeTo(null);
      });
  },
});

export const { sessionExpired, clearLoginError, userRefreshed } = authSlice.actions;
export default authSlice.reducer;
