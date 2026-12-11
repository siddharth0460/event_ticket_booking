import { screen, waitFor } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { describe, expect, it, vi } from "vitest";
import { BookingPanel } from "../components/bookings/BookingPanel";
import { MainLayout } from "../components/layout/MainLayout";
import { AppRoutes } from "../routes/AppRoutes";
import { apiClient } from "../services/apiClient";
import * as authService from "../services/authService";
import type { BookingItem, EventItem, User } from "../types/api.types";
import { TOKEN_STORAGE_KEY } from "../utils/tokenStorage";
import { renderWithProviders, renderWithUser } from "./utils/testUtils";

function createFakeJwt(expOffsetSeconds = 3600): string {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(
    JSON.stringify({
      sub: "usr-1",
      exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
    })
  );
  return `${header}.${payload}.signature`;
}

const sampleUser: User = {
  id: "usr-1",
  name: "Alice Johnson",
  email: "alice@example.com",
  role: "USER",
  createdAt: "2026-12-11T00:00:00.000Z",
};

function createFutureEvent(overrides: Partial<EventItem> = {}): EventItem {
  return {
    id: "evt-123",
    eventCode: "EVT-CONF-2027",
    name: "Architecture Summit 2027",
    venue: "Bengaluru International Centre",
    category: "CONFERENCE",
    description: "Annual software architecture conference.",
    eventDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    ticketPrice: 49.99,
    totalSeats: 10,
    availableSeats: 10,
    createdAt: "2026-12-11T00:00:00.000Z",
    updatedAt: "2026-12-11T00:00:00.000Z",
    ...overrides,
  };
}

describe("Ticket Booking Interface (BookingPanel & EventDetailPage)", () => {
  it("1 & 3. updates ticket quantity via stepper/input and calculates estimated total", async () => {
    const event = createFutureEvent({ ticketPrice: 49.99, availableSeats: 10 });
    const { user } = renderWithUser(<BookingPanel event={event} />);

    expect(screen.getByTestId("estimated-total")).toHaveTextContent("$49.99");

    await user.click(
      screen.getByRole("button", { name: /increase ticket quantity/i })
    );
    expect(screen.getByLabelText(/^ticket quantity$/i)).toHaveValue(2);
    expect(screen.getByTestId("estimated-total")).toHaveTextContent("$99.98");

    await user.click(
      screen.getByRole("button", { name: /increase ticket quantity/i })
    );
    expect(screen.getByTestId("estimated-total")).toHaveTextContent("$149.97");

    await user.click(
      screen.getByRole("button", { name: /decrease ticket quantity/i })
    );
    expect(screen.getByLabelText(/^ticket quantity$/i)).toHaveValue(2);
    expect(screen.getByTestId("estimated-total")).toHaveTextContent("$99.98");
  });

  it("2. validates invalid quantities (0, negative, decimal, > availableSeats) and prevents submission", async () => {
    const postSpy = vi.spyOn(apiClient, "post");
    const event = createFutureEvent({ availableSeats: 4 });
    const { user } = renderWithUser(<BookingPanel event={event} />);

    const qtyInput = screen.getByLabelText(/^ticket quantity$/i);
    const submitBtn = screen.getByRole("button", { name: /confirm booking/i });

    await user.clear(qtyInput);
    await user.type(qtyInput, "0");
    expect(screen.getByText(/minimum ticket quantity is 1/i)).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();

    await user.clear(qtyInput);
    await user.type(qtyInput, "-2");
    expect(screen.getByText(/minimum ticket quantity is 1/i)).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();

    await user.clear(qtyInput);
    await user.type(qtyInput, "1.5");
    expect(
      screen.getByText(/ticket quantity must be a whole number/i)
    ).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();

    await user.clear(qtyInput);
    await user.type(qtyInput, "5");
    expect(
      screen.getByText(/only 4 seats are currently available/i)
    ).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();

    expect(postSpy).not.toHaveBeenCalled();
  });

  it("4. disables booking controls for sold-out events", () => {
    const soldOutEvent = createFutureEvent({ availableSeats: 0 });
    renderWithUser(<BookingPanel event={soldOutEvent} />);

    expect(
      screen.getByText(/this event is currently sold out/i)
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^ticket quantity$/i)).toBeDisabled();
    expect(screen.getByRole("button", { name: /sold out/i })).toBeDisabled();
  });

  it("5. disables booking controls for events that have already started", () => {
    const startedEvent = createFutureEvent({
      eventDate: new Date(Date.now() - 60_000).toISOString(),
      availableSeats: 20,
    });
    renderWithUser(<BookingPanel event={startedEvent} />);

    expect(
      screen.getByText(/this event has already started or passed/i)
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^ticket quantity$/i)).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /booking closed/i })
    ).toBeDisabled();
  });

  it("6 & 8. confirms booking via POST /api/events/:id/book, displays server totalPrice, and refreshes event availability", async () => {
    const initialEvent = createFutureEvent({ availableSeats: 10 });
    const refreshedEvent = createFutureEvent({ availableSeats: 8 });

    const bookingResponse: BookingItem = {
      id: "bkg-999",
      userId: "usr-1",
      eventId: initialEvent.id,
      tickets: 2,
      totalPrice: 99.98,
      status: "CONFIRMED",
      bookedAt: "2026-12-11T06:00:00.000Z",
      updatedAt: "2026-12-11T06:00:00.000Z",
    };

    const getSpy = vi
      .spyOn(apiClient, "get")
      .mockResolvedValueOnce({ data: { success: true, data: initialEvent } })
      .mockResolvedValueOnce({ data: { success: true, data: refreshedEvent } });

    const postSpy = vi.spyOn(apiClient, "post").mockResolvedValueOnce({
      data: { success: true, data: bookingResponse },
    });

    sessionStorage.setItem(TOKEN_STORAGE_KEY, createFakeJwt(3600));
    vi.spyOn(authService, "getCurrentUser").mockResolvedValueOnce(sampleUser);

    const { user } = renderWithProviders(
      <MainLayout>
        <AppRoutes />
      </MainLayout>,
      { initialEntries: [`/events/${initialEvent.id}`] }
    );

    expect(
      await screen.findByRole("heading", { name: /architecture summit 2027/i })
    ).toBeInTheDocument();
    expect(screen.getByText("10 of 10 seats left")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /increase ticket quantity/i })
    );
    await user.click(screen.getByRole("button", { name: /confirm booking/i }));

    expect(postSpy).toHaveBeenCalledWith(
      `/events/${initialEvent.id}/book`,
      { tickets: 2 },
      {
        headers: {
          "Idempotency-Key": expect.any(String),
        },
      }
    );

    expect(await screen.findByText(/booking confirmed!/i)).toBeInTheDocument();
    expect(screen.getByText(/reference id: bkg-999/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByText("8 of 10 seats left")).toBeInTheDocument();
    });
  });

  it("7 & 8. handles simultaneous booking conflict (409) gracefully and refreshes latest seat availability", async () => {
    const initialEvent = createFutureEvent({ availableSeats: 3 });
    const postConflictEvent = createFutureEvent({ availableSeats: 1 });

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
            message: "Insufficient seats available. Requested 2, remaining 1",
          },
        },
      }
    );

    const getSpy = vi
      .spyOn(apiClient, "get")
      .mockResolvedValueOnce({ data: { success: true, data: initialEvent } })
      .mockResolvedValueOnce({
        data: { success: true, data: postConflictEvent },
      });

    vi.spyOn(apiClient, "post").mockRejectedValueOnce(conflictError);

    sessionStorage.setItem(TOKEN_STORAGE_KEY, createFakeJwt(3600));
    vi.spyOn(authService, "getCurrentUser").mockResolvedValueOnce(sampleUser);

    const { user } = renderWithProviders(
      <MainLayout>
        <AppRoutes />
      </MainLayout>,
      { initialEntries: [`/events/${initialEvent.id}`] }
    );

    await screen.findByText("3 of 10 seats left");

    await user.click(
      screen.getByRole("button", { name: /increase ticket quantity/i })
    );
    await user.click(screen.getByRole("button", { name: /confirm booking/i }));

    expect(
      await screen.findByText(
        /insufficient seats available\. requested 2, remaining 1/i
      )
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByText("1 of 10 seats left")).toBeInTheDocument();
    });
  });

  it("9. reuses the same Idempotency-Key across transient network failure retries, then rotates on success", async () => {
    const event = createFutureEvent({ availableSeats: 10 });
    const confirmedBooking: BookingItem = {
      id: "bkg-retry-1",
      userId: "usr-1",
      eventId: event.id,
      tickets: 1,
      totalPrice: 49.99,
      status: "CONFIRMED",
      bookedAt: "2026-12-11T06:00:00.000Z",
      updatedAt: "2026-12-11T06:00:00.000Z",
    };

    const networkErr = new AxiosError("Network Error", "ERR_NETWORK");
    const postSpy = vi
      .spyOn(apiClient, "post")
      .mockRejectedValueOnce(networkErr)
      .mockResolvedValueOnce({ data: { success: true, data: confirmedBooking } })
      .mockResolvedValueOnce({ data: { success: true, data: confirmedBooking } });

    const { user } = renderWithUser(<BookingPanel event={event} />);
    const submitBtn = screen.getByRole("button", { name: /confirm booking/i });

    await user.click(submitBtn);
    expect(
      await screen.findByText(/unable to connect right now/i)
    ).toBeInTheDocument();

    // Retrying after a network error must send the exact same Idempotency-Key.
    await user.click(submitBtn);
    expect(await screen.findByText(/booking confirmed!/i)).toBeInTheDocument();

    const firstKey = (
      postSpy.mock.calls[0]?.[2] as { headers?: Record<string, string> }
    )?.headers?.["Idempotency-Key"];
    const retryKey = (
      postSpy.mock.calls[1]?.[2] as { headers?: Record<string, string> }
    )?.headers?.["Idempotency-Key"];

    expect(firstKey).toEqual(expect.any(String));
    expect(retryKey).toBe(firstKey);

    // Submitting a brand-new booking afterwards must use a fresh Idempotency-Key.
    await user.click(submitBtn);
    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledTimes(3);
    });

    const nextKey = (
      postSpy.mock.calls[2]?.[2] as { headers?: Record<string, string> }
    )?.headers?.["Idempotency-Key"];
    expect(nextKey).toEqual(expect.any(String));
    expect(nextKey).not.toBe(firstKey);
  });
});
