export const TOKEN_STORAGE_KEY = "eventpass_auth_token";
const AUTH_NOTICE_KEY = "eventpass_auth_notice";

/**
 * Stores the JWT in sessionStorage (scoped to the active browser tab/session).
 */
export function getStoredToken(): string | null {
  return sessionStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string): void {
  sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function clearStoredToken(): void {
  sessionStorage.removeItem(TOKEN_STORAGE_KEY);
}

export function setAuthNotice(message: string): void {
  sessionStorage.setItem(AUTH_NOTICE_KEY, message);
}

export function consumeAuthNotice(): string | null {
  const value = sessionStorage.getItem(AUTH_NOTICE_KEY);
  if (value) {
    sessionStorage.removeItem(AUTH_NOTICE_KEY);
  }
  return value;
}

/**
 * Decodes the JWT `exp` claim solely for client-side session expiry UX.
 * Backend RBAC and GET /api/auth/me remain the source of truth.
 */
export function isTokenExpired(token: string): boolean {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) {
      return true;
    }

    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };

    if (typeof payload.exp !== "number") {
      return true;
    }

    return payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}
