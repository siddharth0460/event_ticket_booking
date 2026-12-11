import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import * as authService from "../services/authService";
import type { LoginPayload, RegisterPayload } from "../services/authService";
import type { User } from "../types/api.types";
import {
  clearStoredToken,
  getStoredToken,
  isTokenExpired,
  setStoredToken,
} from "../utils/tokenStorage";

export interface AuthContextValue {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isLoading: boolean;
  login: (payload: LoginPayload) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  setSession: (user: User, token: string) => void;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | undefined>(
  undefined
);

function getInitialValidToken(): string | null {
  const existing = getStoredToken();
  if (!existing) {
    return null;
  }
  if (isTokenExpired(existing)) {
    clearStoredToken();
    return null;
  }
  return existing;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(getInitialValidToken);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() =>
    Boolean(getInitialValidToken())
  );

  const logout = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setUser(null);
    setIsLoading(false);
  }, []);

  const setSession = useCallback((nextUser: User, nextToken: string) => {
    setStoredToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
    setIsLoading(false);
  }, []);

  const login = useCallback(
    async (payload: LoginPayload): Promise<User> => {
      const result = await authService.loginUser(payload);
      setSession(result.user, result.token);
      return result.user;
    },
    [setSession]
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<User> => {
      const result = await authService.registerUser(payload);
      setSession(result.user, result.token);
      return result.user;
    },
    [setSession]
  );

  useEffect(() => {
    const handleUnauthorized = () => {
      logout();
    };
    window.addEventListener("auth:unauthorized", handleUnauthorized);
    return () => {
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
    };
  }, [logout]);

  useEffect(() => {
    if (!token) {
      setIsLoading(false);
      return;
    }

    if (isTokenExpired(token)) {
      logout();
      return;
    }

    if (user) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;
    setIsLoading(true);

    authService
      .getCurrentUser()
      .then((serverUser) => {
        if (isMounted) {
          setUser(serverUser);
        }
      })
      .catch(() => {
        if (isMounted) {
          logout();
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [token, user, logout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token && !isTokenExpired(token)),
      isAdmin: user?.role === "ADMIN",
      isLoading,
      login,
      register,
      setSession,
      logout,
    }),
    [user, token, isLoading, login, register, setSession, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
