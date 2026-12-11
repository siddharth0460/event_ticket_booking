import { screen, waitFor, within } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MainLayout } from "../components/layout/MainLayout";
import { AppRoutes } from "../routes/AppRoutes";
import { apiClient } from "../services/apiClient";
import type { BookingItem, EventItem, User } from "../types/api.types";
import { setStoredToken } from "../utils/tokenStorage";
import { renderWithProviders } from "./utils/testUtils";

function createFakeJwt(expOffsetSeconds = 3600): string {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(
    JSON.stringify({
      sub: "user-1",
      exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
    })
  );
  return `${header}.${payload}.signature`;
}

const sampleUser: User = {
  id: "user-1",
  name: "Alice Johnson",
  email: "alice@example.com",
  role: "USER",
  createdAt: "2026-12-11T00:00:00.000Z",
};

const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

const confirmedBooking: BookingItem = {
  id: "bkg-confirmed-1",
  userId: "user-1",
  eventId: "evt-1",
  tickets: 2,
  totalPrice: 99.98,
  status: "CONFIRMED",
  bookedAt: "2026-12-11T04:00:00.000Z",
  updatedAt: "2026-12-11T04:00:00.000Z",
  event: {
    id: "evt-1",
    eventCode: "EVT-CONF-1",
    name: "Architecture Summit",
    venue: "Bengaluru Centre",
    category: "CONFERENCE",
    eventDate: futureDate,
    ticketPrice: 49.99,
  },
};

const startedEventBooking: BookingItem = {
  id: "bkg-started-2",
  userId: "user-1",
  eventId: "evt-2",
  tickets: 1,
  totalPrice: 30,
  status: "CONFIRMED",
  bookedAt: "2026-12-01T04:00:00.000Z",
  updatedAt: "2026-12-01T04:00:00.000Z",
  event: {
    id: "evt-2",
    eventCode: "EVT-PAST-2",
    name: "Started Workshop",
    venue: "Pune Hub",
    category: "WORKSHOP",
    eventDate: pastDate,
    ticketPrice: 30,
  },
};

const cancelledBooking: BookingItem = {
  id: "bkg-cancelled-3",
  userId: "user-1",
  eventId: "evt-3",
  tickets: 3,
  totalPrice: 120,
  status: "CANCELLED",
  bookedAt: "2026-12-05T04:00:00.000Z",
  updatedAt: "2026-12-06T04:00:00.000Z",
  event: {
    id: "evt-3",
    eventCode: "EVT-JAZZ-3",
    name: "Jazz Night",
    venue: "Blue Note Mumbai",
    category: "CONCERT",
    eventDate: futureDate,
    ticketPrice: 40,
  },
};

function renderMyBookings() {
  return renderWithProviders(
    <MainLayout>
      <AppRoutes />
    </MainLayout>,
    { initialEntries: ["/bookings"] }
  );
}

describe("My Bookings Page", () => {
  beforeEach(() => {
    setStoredToken(createFakeJwt(3600));
  });

  it("1 & 8. displays booking list separated into Confirmed and Cancelled sections with all required details and disables cancel for started events", async () => {
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/auth/me") {
        return { data: { success: true, data: sampleUser } };
      }
      if (url === "/bookings/me") {
        return {
          data: {
            success: true,
            data: [confirmedBooking, startedEventBooking, cancelledBooking],
          },
        };
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    renderMyBookings();

    const confirmedSection = await screen.findByRole("region", {
      name: /confirmed bookings/i,
    });
    const cancelledSection = screen.getByRole("region", {
      name: /cancelled bookings/i,
    });

    expect(within(confirmedSection).getByText("Architecture Summit")).toBeInTheDocument();
    expect(within(confirmedSection).getByText(/bkg-confirmed-1/i)).toBeInTheDocument();
    expect(within(confirmedSection).getByText("Bengaluru Centre")).toBeInTheDocument();
    expect(within(confirmedSection).getByText("2 tickets")).toBeInTheDocument();
    expect(within(confirmedSection).getByText("$99.98")).toBeInTheDocument();

    // Started event booking cannot be cancelled
    expect(within(confirmedSection).getByText("Started Workshop")).toBeInTheDocument();
    expect(
      within(confirmedSection).getByRole("button", {
        name: /cancellation closed/i,
      })
    ).toBeDisabled();

    // Cancelled booking section has no cancel button
    expect(within(cancelledSection).getByText("Jazz Night")).toBeInTheDocument();
    expect(within(cancelledSection).getByText(/bkg-cancelled-3/i)).toBeInTheDocument();
    expect(
      within(cancelledSection).queryByRole("button", { name: /cancel/i })
    ).not.toBeInTheDocument();
  });

  it("2. displays empty booking history state when user has no bookings", async () => {
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/auth/me") {
        return { data: { success: true, data: sampleUser } };
      }
      return { data: { success: true, data: [] } };
    });

    renderMyBookings();

    expect(await screen.findByText(/no bookings yet/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /explore events/i })
    ).toBeInTheDocument();
  });

  it("3. displays loading state while fetching bookings", async () => {
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/auth/me") {
        return { data: { success: true, data: sampleUser } };
      }
      return new Promise(() => {});
    });

    renderMyBookings();

    expect(
      await screen.findByText(/loading your bookings/i)
    ).toBeInTheDocument();
  });

  it("4. displays error state on API failure and retries when Try Again is clicked", async () => {
    let bookingsCallCount = 0;
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/auth/me") {
        return { data: { success: true, data: sampleUser } };
      }
      bookingsCallCount += 1;
      if (bookingsCallCount === 1) {
        throw new Error("Database connection failed");
      }
      return { data: { success: true, data: [confirmedBooking] } };
    });

    const { user } = renderMyBookings();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /database connection failed/i
    );

    await user.click(screen.getByRole("button", { name: /try again/i }));

    expect(await screen.findByText("Architecture Summit")).toBeInTheDocument();
    expect(bookingsCallCount).toBe(2);
  });

  it("5 & 6. asks for confirmation, cancels booking on confirm, refreshes list, and shows restored event availability", async () => {
    let cancelled = false;
    const restoredEvent: EventItem = {
      id: "evt-1",
      eventCode: "EVT-CONF-1",
      name: "Architecture Summit",
      venue: "Bengaluru Centre",
      category: "CONFERENCE",
      description: "Conf",
      eventDate: futureDate,
      ticketPrice: 49.99,
      totalSeats: 50,
      availableSeats: 42,
      createdAt: "2026-12-11T00:00:00.000Z",
      updatedAt: "2026-12-11T00:00:00.000Z",
    };

    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/auth/me") {
        return { data: { success: true, data: sampleUser } };
      }
      if (url === "/bookings/me") {
        return {
          data: {
            success: true,
            data: [
              cancelled
                ? { ...confirmedBooking, status: "CANCELLED" }
                : confirmedBooking,
            ],
          },
        };
      }
      if (url === "/events/evt-1") {
        return { data: { success: true, data: restoredEvent } };
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    const postSpy = vi.spyOn(apiClient, "post").mockImplementation(async () => {
      cancelled = true;
      return {
        data: {
          success: true,
          data: { ...confirmedBooking, status: "CANCELLED" },
        },
      };
    });

    const { user } = renderMyBookings();

    await screen.findByText("Architecture Summit");

    // Step 1: Open dialog and dismiss via Keep Booking -> API not called
    await user.click(screen.getByRole("button", { name: /cancel booking/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /keep booking/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(postSpy).not.toHaveBeenCalled();

    // Step 2: Re-open dialog and confirm cancellation
    await user.click(screen.getByRole("button", { name: /cancel booking/i }));
    await user.click(
      screen.getByRole("button", { name: /yes, cancel booking/i })
    );

    expect(postSpy).toHaveBeenCalledWith(
      `/bookings/${confirmedBooking.id}/cancel`
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      /architecture summit now has 42 of 50 seats available/i
    );

    await waitFor(() => {
      const cancelledSection = screen.getByRole("region", {
        name: /cancelled bookings/i,
      });
      expect(
        within(cancelledSection).getByText("Architecture Summit")
      ).toBeInTheDocument();
    });
  });

  it("7. displays meaningful error message when cancellation fails on the backend", async () => {
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/auth/me") {
        return { data: { success: true, data: sampleUser } };
      }
      return { data: { success: true, data: [confirmedBooking] } };
    });

    const conflictError = new AxiosError(
      "Conflict",
      "ERR_BAD_REQUEST",
      undefined,
      undefined,
      {
        status: 409,
        statusText: "Conflict",
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          success: false,
          error: {
            code: "CONFLICT",
            message: "Cannot cancel booking after event has started",
          },
        },
      }
    );

    vi.spyOn(apiClient, "post").mockRejectedValueOnce(conflictError);

    const { user } = renderMyBookings();
    await screen.findByText("Architecture Summit");

    await user.click(screen.getByRole("button", { name: /cancel booking/i }));
    await user.click(
      screen.getByRole("button", { name: /yes, cancel booking/i })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /cannot cancel booking after event has started/i
    );
  });

  it("9. paginates multi-page booking history and formats exact totalPriceCents", async () => {
    const exactCentsBooking: BookingItem = {
      ...confirmedBooking,
      id: "bkg-cents-1",
      totalPrice: 149.96,
      totalPriceDecimal: "149.97",
      totalPriceCents: 14997,
    };
    const page2Booking: BookingItem = {
      ...cancelledBooking,
      id: "bkg-page2-1",
      totalPrice: 40,
      totalPriceDecimal: "40.00",
      totalPriceCents: 4000,
    };

    const getSpy = vi.spyOn(apiClient, "get").mockImplementation(async (url, config) => {
      if (url === "/auth/me") {
        return { data: { success: true, data: sampleUser } };
      }
      if (url === "/bookings/me") {
        const page = (config as { params?: { page?: number } } | undefined)?.params?.page ?? 1;
        return {
          data: {
            success: true,
            data: page === 2 ? [page2Booking] : [exactCentsBooking],
            meta: {
              page,
              limit: 10,
              total: 11,
              totalPages: 2,
            },
          },
        };
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    const { user } = renderMyBookings();

    expect(await screen.findByText("$149.97")).toBeInTheDocument();
    expect(screen.getByText(/11 bookings/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^next$/i }));

    expect(await screen.findByText(/bkg-page2-1/i)).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledWith("/bookings/me", {
      params: { page: 2, limit: 10 },
    });
  });
});
