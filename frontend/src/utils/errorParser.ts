import axios from "axios";
import type { ApiErrorPayload } from "../types/api.types";

const TECHNICAL_MESSAGE_PATTERN =
  /missing or invalid authorization header|invalid or expired authentication token|missing authentication token|authentication required|network error|network request failed|axioserror|internal server error|request failed with status code|econnrefused|econnreset|etimedout|^\s*undefined\s*$/i;

function isSafeUserMessage(message: string): boolean {
  const trimmed = message.trim();
  if (!trimmed) {
    return false;
  }
  return !TECHNICAL_MESSAGE_PATTERN.test(trimmed);
}

/**
 * Translates backend API and transport errors into clear, customer-friendly messages
 * without exposing raw authorization headers, stack traces, or framework error strings.
 */
export function getApiErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (import.meta.env.DEV) {
    console.error("[EventPass API Error]", error);
  }

  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const status = error.response?.status;
    const requestUrl = error.config?.url ?? "";
    const apiError = error.response?.data?.error;

    if (!error.response) {
      return "Unable to connect right now. Please check your connection and try again.";
    }

    if (status === 401) {
      if (apiError?.message && isSafeUserMessage(apiError.message)) {
        return apiError.message;
      }
      if (requestUrl.includes("/auth/login")) {
        return "Invalid email or password. Please check your credentials and try again.";
      }
      return "Please sign in to continue.";
    }

    if (status === 403) {
      if (apiError?.message && isSafeUserMessage(apiError.message)) {
        return apiError.message;
      }
      return "You do not have permission to perform this action.";
    }

    if (status === 429) {
      return "Too many attempts right now. Please wait a moment and try again.";
    }

    if (status !== undefined && status >= 500) {
      return "We ran into a temporary issue on our end. Please try again in a moment.";
    }

    if (apiError?.details && apiError.details.length > 0) {
      const joined = apiError.details
        .map((d) => d.message)
        .filter(isSafeUserMessage)
        .join(" ");
      if (joined) {
        return joined;
      }
    }

    if (apiError?.message && isSafeUserMessage(apiError.message)) {
      return apiError.message;
    }

    if (error.message && isSafeUserMessage(error.message)) {
      return error.message;
    }

    return fallback;
  }

  if (error instanceof Error) {
    if (/missing or invalid authorization header|authentication|unauthorized|expired/i.test(error.message)) {
      return "Please sign in to continue.";
    }
    if (/network|timeout|econnrefused/i.test(error.message)) {
      return "Unable to connect right now. Please check your connection and try again.";
    }
    if (isSafeUserMessage(error.message)) {
      return error.message;
    }
  }

  return fallback;
}
