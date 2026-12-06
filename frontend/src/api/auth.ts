import { httpClient } from './client';
import { tokenStorage } from '@/features/auth/tokenStorage';
import type { CurrentUser, ForgotPasswordRequest, LoginRequest, ResetPasswordRequest, TokenResponse } from '@/types/auth';

export const authApi = {
  login: (payload: LoginRequest) =>
    httpClient.post<TokenResponse>('/auth/login', payload).then((r) => r.data),

  me: () => httpClient.get<CurrentUser>('/auth/me').then((r) => r.data),

  // Send the refresh token so the server can revoke it; the body is optional server-side.
  logout: () =>
    httpClient.post<void>('/auth/logout', { refreshToken: tokenStorage.getRefresh() }).then(() => undefined),

  forgotPassword: (payload: ForgotPasswordRequest) =>
    httpClient.post<void>('/auth/forgot-password', payload).then(() => undefined),

  resetPassword: (payload: ResetPasswordRequest) =>
    httpClient.post<void>('/auth/reset-password', payload).then(() => undefined),
};
