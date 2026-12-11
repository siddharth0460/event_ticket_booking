import type {
  ApiSuccessResponse,
  EventCategory,
  EventItem,
  PaginatedApiResponse,
  PaginationMeta,
} from "../types/api.types";
import { apiClient } from "./apiClient";

export type EventSortBy = "eventDate" | "ticketPrice" | "createdAt";
export type SortOrder = "asc" | "desc";

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: EventCategory | "";
  startDate?: string;
  endDate?: string;
  minPrice?: string;
  maxPrice?: string;
  sortBy?: EventSortBy;
  sortOrder?: SortOrder;
  page?: number;
  limit?: number;
}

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

function toIsoBoundary(dateStr: string, boundary: "start" | "end"): string {
  if (dateStr.includes("T")) {
    return dateStr;
  }
  return boundary === "start"
    ? `${dateStr}T00:00:00.000Z`
    : `${dateStr}T23:59:59.999Z`;
}

export function hasActiveEventFilters(filters: EventSearchFilters): boolean {
  return Boolean(
    filters.name?.trim() ||
      filters.venue?.trim() ||
      filters.category ||
      filters.startDate ||
      filters.endDate ||
      (filters.minPrice !== undefined && filters.minPrice !== "") ||
      (filters.maxPrice !== undefined && filters.maxPrice !== "")
  );
}

export async function fetchEvents(
  filters: EventSearchFilters = {}
): Promise<FetchEventsResult> {
  const params: Record<string, string | number> = {
    page: filters.page ?? 1,
    limit: filters.limit ?? 9,
    sortBy: filters.sortBy ?? "eventDate",
    sortOrder: filters.sortOrder ?? "asc",
  };

  if (filters.name?.trim()) {
    params.name = filters.name.trim();
  }
  if (filters.venue?.trim()) {
    params.venue = filters.venue.trim();
  }
  if (filters.category) {
    params.category = filters.category;
  }
  if (filters.startDate) {
    params.startDate = toIsoBoundary(filters.startDate, "start");
  }
  if (filters.endDate) {
    params.endDate = toIsoBoundary(filters.endDate, "end");
  }
  if (filters.minPrice !== undefined && filters.minPrice !== "") {
    params.minPrice = Number(filters.minPrice);
  }
  if (filters.maxPrice !== undefined && filters.maxPrice !== "") {
    params.maxPrice = Number(filters.maxPrice);
  }

  const endpoint = hasActiveEventFilters(filters)
    ? "/events/search"
    : "/events";

  const response = await apiClient.get<PaginatedApiResponse<EventItem>>(
    endpoint,
    { params }
  );

  return {
    events: response.data.data,
    meta: response.data.meta,
  };
}

export async function fetchEventById(eventId: string): Promise<EventItem> {
  const response = await apiClient.get<ApiSuccessResponse<EventItem>>(
    `/events/${eventId}`
  );
  return response.data.data;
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
