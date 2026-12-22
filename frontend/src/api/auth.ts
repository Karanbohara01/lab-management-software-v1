import { httpClient } from './client';
import { tokenStorage } from '@/features/auth/tokenStorage';
import type {
  ChangePasswordRequest,
  CurrentUser,
  ForgotPasswordRequest,
  LoginRequest,
  ResetPasswordRequest,
  TokenResponse,
} from '@/types/auth';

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

  /**
   * Changes the signed-in user's own password. The server revokes every refresh token for the
   * account, this client's included, so the caller must sign in again afterwards — see
   * `AuthService.changePassword`.
   */
  changePassword: (payload: ChangePasswordRequest) =>
    httpClient.post<void>('/auth/change-password', payload).then(() => undefined),
};
