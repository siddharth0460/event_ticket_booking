import axios from "axios";
import { appEnv } from "../utils/env";
import {
  clearStoredToken,
  getStoredToken,
  isTokenExpired,
  setAuthNotice,
} from "../utils/tokenStorage";

export const apiClient = axios.create({
  baseURL: appEnv.apiBaseUrl,
  timeout: 10_000,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    if (isTokenExpired(token)) {
      clearStoredToken();
      setAuthNotice("Your session has expired. Please sign in again.");
      window.dispatchEvent(new Event("auth:unauthorized"));
    } else {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      const requestUrl = error.config?.url ?? "";
      const isCredentialSubmit =
        requestUrl.includes("/auth/login") ||
        requestUrl.includes("/auth/register");

      if (!isCredentialSubmit) {
        clearStoredToken();
        setAuthNotice("Your session has expired. Please sign in again.");
        window.dispatchEvent(new Event("auth:unauthorized"));
      }
    }
    return Promise.reject(error);
  }
);
