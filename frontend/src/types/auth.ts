export interface CurrentUser {
  id: number;
  username: string;
  email: string;
  fullName: string;
  roles: string[];
  permissions: string[];
  /** Null = access to every branch (HQ / roaming staff). */
  homeBranchId: number | null;
  homeBranchName: string | null;
}

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresInSeconds: number;
  user: CurrentUser;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}

export interface ChangePasswordRequest {
  /** Proof the sender knows the password, not merely that they hold a live session. */
  currentPassword: string;
  newPassword: string;
}
