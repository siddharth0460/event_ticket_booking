import type {
  ApiSuccessResponse,
  EventCategory,
  EventItem,
  PaginatedApiResponse,
  PaginationMeta,
} from "../types/api.types";
import { apiClient } from "./apiClient";

export interface EventMutationPayload {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  description: string;
  eventDate: string;
  ticketPrice: number;
  totalSeats: number;
}

export interface FetchEventsResult {
  events: EventItem[];
  meta: PaginationMeta;
}

export async function fetchEvents(
  page = 1,
  limit = 50
): Promise<FetchEventsResult> {
  const response = await apiClient.get<PaginatedApiResponse<EventItem>>(
    "/events",
    {
      params: {
        page,
        limit,
        sortBy: "eventDate",
        sortOrder: "asc",
      },
    }
  );
  return {
    events: response.data.data,
    meta: response.data.meta,
  };
}

export async function createEvent(
  payload: EventMutationPayload
): Promise<EventItem> {
  const response = await apiClient.post<ApiSuccessResponse<EventItem>>(
    "/events",
    payload
  );
  return response.data.data;
}

export async function updateEvent(
  eventId: string,
  payload: Partial<EventMutationPayload>
): Promise<EventItem> {
  const response = await apiClient.put<ApiSuccessResponse<EventItem>>(
    `/events/${eventId}`,
    payload
  );
  return response.data.data;
}

export async function deleteEvent(eventId: string): Promise<void> {
  await apiClient.delete(`/events/${eventId}`);
}

export async function addEventSeats(
  eventId: string,
  additionalSeats: number
): Promise<EventItem> {
  const response = await apiClient.post<ApiSuccessResponse<EventItem>>(
    `/events/${eventId}/add-seats`,
    { additionalSeats }
  );
  return response.data.data;
}
