import type {
  ApiSuccessResponse,
  BookingItem,
  BookingStatus,
  PaginatedApiResponse,
  PaginationMeta,
} from "../types/api.types";
import { apiClient } from "./apiClient";

export interface MyBookingsQuery {
  status?: BookingStatus;
  page?: number;
  limit?: number;
}

export interface FetchBookingsResult {
  bookings: BookingItem[];
  meta: PaginationMeta;
}

export async function bookTickets(
  eventId: string,
  tickets: number,
  idempotencyKey?: string
): Promise<BookingItem> {
  const response = await apiClient.post<ApiSuccessResponse<BookingItem>>(
    `/events/${eventId}/book`,
    { tickets },
    idempotencyKey
      ? { headers: { "Idempotency-Key": idempotencyKey } }
      : undefined
  );
  return response.data.data;
}

export async function fetchMyBookingsPage(
  query: MyBookingsQuery = {}
): Promise<FetchBookingsResult> {
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const params: Record<string, string | number> = { page, limit };

  if (query.status) {
    params.status = query.status;
  }

  const response = await apiClient.get<
    PaginatedApiResponse<BookingItem> | ApiSuccessResponse<BookingItem[]>
  >("/bookings/me", { params });

  const bookings = response.data.data;
  const meta =
    "meta" in response.data && response.data.meta
      ? response.data.meta
      : {
          page,
          limit,
          total: bookings.length,
          totalPages: 1,
        };

  return { bookings, meta };
}

export async function fetchMyBookings(
  query: MyBookingsQuery = {}
): Promise<BookingItem[]> {
  const result = await fetchMyBookingsPage(query);
  return result.bookings;
}

export async function cancelBooking(bookingId: string): Promise<BookingItem> {
  const response = await apiClient.post<ApiSuccessResponse<BookingItem>>(
    `/bookings/${bookingId}/cancel`
  );
  return response.data.data;
}
