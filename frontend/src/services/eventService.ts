import type { ApiSuccessResponse, EventItem } from "../types/api.types";
import { apiClient } from "./apiClient";

export async function fetchEventById(eventId: string): Promise<EventItem> {
  const response = await apiClient.get<ApiSuccessResponse<EventItem>>(
    `/events/${eventId}`
  );
  return response.data.data;
}

