import type { ApiSuccessResponse, BookingItem } from "../types/api.types";
import { apiClient } from "./apiClient";

export async function bookTickets(
  eventId: string,
  tickets: number
): Promise<BookingItem> {
  const response = await apiClient.post<ApiSuccessResponse<BookingItem>>(
    `/events/${eventId}/book`,
    { tickets }
  );
  return response.data.data;
}

export async function fetchMyBookings(): Promise<BookingItem[]> {
  const response =
    await apiClient.get<ApiSuccessResponse<BookingItem[]>>("/bookings/me");
  return response.data.data;
}

export async function cancelBooking(bookingId: string): Promise<BookingItem> {
  const response = await apiClient.post<ApiSuccessResponse<BookingItem>>(
    `/bookings/${bookingId}/cancel`
  );
  return response.data.data;
}
