export const appEnv = {
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || "/api",
  appName: import.meta.env.VITE_APP_NAME || "EventPass",
} as const;
