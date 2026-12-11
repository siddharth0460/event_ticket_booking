export type Role = "USER" | "ADMIN";

export type EventCategory =
  | "CONCERT"
  | "CONFERENCE"
  | "WORKSHOP"
  | "SPORTS"
  | "THEATER"
  | "COMEDY"
  | "FESTIVAL"
  | "NETWORKING"
  | "OTHER";

export type BookingStatus = "CONFIRMED" | "CANCELLED";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: string;
}

export interface EventItem {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  description: string;
  eventDate: string;
  ticketPrice: number;
  totalSeats: number;
  availableSeats: number;
  createdAt: string;
  updatedAt: string;
}

export interface BookingItem {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  totalPriceDecimal?: string;
  totalPriceCents?: number;
  status: BookingStatus;
  bookedAt: string;
  updatedAt: string;
  event?: Pick<
    EventItem,
    "id" | "eventCode" | "name" | "venue" | "category" | "eventDate" | "ticketPrice"
  > & {
    ticketPriceDecimal?: string;
    ticketPriceCents?: number;
  };
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
}

export interface PaginatedApiResponse<T> extends ApiSuccessResponse<T[]> {
  meta: PaginationMeta;
}

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorPayload {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}
