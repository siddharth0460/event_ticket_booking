export const TOKEN_STORAGE_KEY = "eventpass_auth_token";

/**
 * Stores the JWT in sessionStorage (scoped to the active browser tab/session).
 * Note: Because the backend returns Bearer JWTs in JSON rather than HttpOnly
 * cookies, sessionStorage avoids indefinite cross-session persistence while
 * relying on React XSS escaping and CSP headers for protection.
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

/**
 * Decodes the JWT `exp` claim solely for client-side session expiry UX.
 * Never trust client-decoded claims for authorization; backend RBAC and
 * GET /api/auth/me remain the source of truth.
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
