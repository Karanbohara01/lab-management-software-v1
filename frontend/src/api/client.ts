import axios, {
  AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from 'axios';
import { ApiError, type ApiErrorBody } from '@/types/api';
import { tokenStorage } from '@/features/auth/tokenStorage';
import { ACTIVE_BRANCH_HEADER, getActiveBranchId } from '@/features/branches/activeBranch';
import type { CurrentUser, TokenResponse } from '@/types/auth';

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api';

let onSessionExpired: (() => void) | null = null;
export function registerSessionExpiredHandler(handler: () => void): void {
  onSessionExpired = handler;
}

let onUserRefreshed: ((user: CurrentUser) => void) | null = null;
/**
 * How the store hears about the user payload a token refresh answers with. Registered by `App`,
 * the same indirection `registerSessionExpiredHandler` uses and for the same reason: this module
 * sits underneath the store (the store's slices import it), so it cannot dispatch directly.
 *
 * Why it exists at all: the server filters a user's permissions by their clinic's enabled modules
 * on every request, but the SPA's copy of that list was only ever read once, by `bootstrapAuth()`
 * at mount. A module switched off therefore narrowed the server's answer immediately and left
 * every already-open tab showing the module in the sidebar, every click 403ing, until a full
 * reload. `/auth/refresh` returns the freshly filtered payload, so handing it over here is what
 * makes the change actually reach a signed-in tab.
 */
export function registerUserRefreshedHandler(handler: (user: CurrentUser) => void): void {
  onUserRefreshed = handler;
}

export const httpClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

httpClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = tokenStorage.getAccess();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  // Which branch the user is working at. Ignored by the server for anyone pinned to a home
  // branch, so this can never widen what a restricted user sees.
  const branchId = getActiveBranchId();
  if (branchId != null) config.headers.set(ACTIVE_BRANCH_HEADER, String(branchId));
  return config;
});

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

let refreshPromise: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  const refreshToken = tokenStorage.getRefresh();
  if (!refreshToken) throw new Error('No refresh token');
  const { data } = await axios.post<TokenResponse>(`${BASE_URL}/auth/refresh`, { refreshToken });
  tokenStorage.set(data.accessToken, data.refreshToken);
  // Refresh answers with the same server-filtered payload `/auth/me` does — permissions already
  // intersected with the clinic's enabled modules — so this is the one place a long-lived tab can
  // learn that a module was switched off without being reloaded. Guarded because the handler is
  // only registered once `App` has mounted, and because an older server may answer without a user.
  if (data.user) onUserRefreshed?.(data.user);
  return data.accessToken;
}

function isRateLimited(err: unknown): err is AxiosError<ApiErrorBody> {
  return axios.isAxiosError(err) && err.response?.status === 429;
}

function rateLimitedError(err: AxiosError<ApiErrorBody>, path: string | undefined): ApiError {
  const body = err.response?.data;
  if (body?.code) return new ApiError(body);
  const retryAfter = err.response?.headers?.['retry-after'];
  const seconds = typeof retryAfter === 'string' ? parseInt(retryAfter, 10) : NaN;
  return new ApiError({
    code: 'RATE_LIMITED',
    message: Number.isFinite(seconds)
      ? `Too many requests. Please try again in ${seconds} second${seconds === 1 ? '' : 's'}.`
      : 'Too many requests. Please try again shortly.',
    status: 429,
    path: path ?? '',
    timestamp: new Date().toISOString(),
  });
}

httpClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorBody>) => {
    const original = error.config as RetriableConfig | undefined;
    const status = error.response?.status;
    const isAuthEndpoint = original?.url?.includes('/auth/');

    if (status === 401 && original && !original._retry && !isAuthEndpoint && tokenStorage.getRefresh()) {
      original._retry = true;
      try {
        refreshPromise ??= refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
        const newToken = await refreshPromise;
        original.headers.set('Authorization', `Bearer ${newToken}`);
        return httpClient(original);
      } catch (refreshError) {
        // A rate-limited refresh is not an invalid session: keep the tokens, surface the 429 and
        // let the caller retry after the window instead of logging the user out.
        if (isRateLimited(refreshError)) {
          return Promise.reject(rateLimitedError(refreshError, original?.url));
        }
        tokenStorage.clear();
        onSessionExpired?.();
        return Promise.reject(new ApiError(sessionExpiredBody(original?.url)));
      }
    }

    if (error.response?.data?.code) {
      return Promise.reject(new ApiError(error.response.data));
    }
    return Promise.reject(
      new ApiError({
        code: 'NETWORK_ERROR',
        message: error.message || 'Unable to reach the server',
        status: status ?? 0,
        path: original?.url ?? '',
        timestamp: new Date().toISOString(),
      }),
    );
  },
);

function sessionExpiredBody(path?: string): ApiErrorBody {
  return {
    code: 'AUTHENTICATION_REQUIRED',
    message: 'Your session has expired. Please sign in again.',
    status: 401,
    path: path ?? '',
    timestamp: new Date().toISOString(),
  };
}
