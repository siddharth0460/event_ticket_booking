const rawApiBaseUrl = (import.meta.env.VITE_API_BASE_URL || "/api").trim();

export const appEnv = {
  apiBaseUrl: rawApiBaseUrl.replace(/\/+$/, "") || "/api",
  appName: (import.meta.env.VITE_APP_NAME || "EventPass").trim(),
} as const;
