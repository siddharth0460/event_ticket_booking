import axios from "axios";
import type { ApiErrorPayload } from "../types/api.types";

export function getApiErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const apiError = error.response?.data?.error;
    if (apiError?.details && apiError.details.length > 0) {
      return apiError.details.map((d) => d.message).join(" ");
    }
    if (apiError?.message) {
      return apiError.message;
    }
    if (error.message) {
      return error.message;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}
