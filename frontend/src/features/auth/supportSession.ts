import { tokenStorage } from './tokenStorage';

const SUPPORT_KEY = 'lims.supportSession';

export interface ActiveSupportSession {
  organizationId: number;
  organizationName: string;
  actingAsUsername: string;
  impersonatedBy: string;
  expiresAt: string;
  savedAccessToken: string;
  savedRefreshToken: string;
}

export const supportSession = {
  get(): ActiveSupportSession | null {
    try {
      const raw = window.sessionStorage.getItem(SUPPORT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as ActiveSupportSession;
      if (parsed.expiresAt && Date.now() > new Date(parsed.expiresAt).getTime()) {
        this.exit(false);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  },

  enter(payload: {
    accessToken: string;
    expiresInSeconds: number;
    organizationId: number;
    organizationName: string;
    actingAsUsername: string;
    impersonatedBy: string;
  }): void {
    const savedAccessToken = tokenStorage.getAccess() ?? '';
    const savedRefreshToken = tokenStorage.getRefresh() ?? '';
    const session: ActiveSupportSession = {
      organizationId: payload.organizationId,
      organizationName: payload.organizationName,
      actingAsUsername: payload.actingAsUsername,
      impersonatedBy: payload.impersonatedBy,
      expiresAt: new Date(Date.now() + payload.expiresInSeconds * 1000).toISOString(),
      savedAccessToken,
      savedRefreshToken,
    };
    window.sessionStorage.setItem(SUPPORT_KEY, JSON.stringify(session));
    tokenStorage.set(payload.accessToken, '');
    window.location.assign('/app');
  },

  exit(redirect = true): void {
    try {
      const raw = window.sessionStorage.getItem(SUPPORT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ActiveSupportSession;
        if (parsed.savedAccessToken || parsed.savedRefreshToken) {
          tokenStorage.set(parsed.savedAccessToken, parsed.savedRefreshToken);
        }
      }
      window.sessionStorage.removeItem(SUPPORT_KEY);
    } catch {
      /* ignore */
    }
    if (redirect) {
      window.location.assign('/app/platform');
    }
  },
};
