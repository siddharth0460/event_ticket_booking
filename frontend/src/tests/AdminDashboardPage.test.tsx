import { screen, waitFor, within } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MainLayout } from "../components/layout/MainLayout";
import { AppRoutes } from "../routes/AppRoutes";
import { apiClient } from "../services/apiClient";
import type { EventItem, User } from "../types/api.types";
import { setStoredToken } from "../utils/tokenStorage";
import { renderWithProviders } from "./utils/testUtils";

function createFakeJwt(expOffsetSeconds = 3600): string {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(
    JSON.stringify({
      sub: "admin-1",
      exp: Math.floor(Date.now() / 1000) + expOffsetSeconds,
    })
  );
  return `${header}.${payload}.signature`;
}

const adminUser: User = {
  id: "admin-1",
  name: "System Admin",
  email: "admin@example.com",
  role: "ADMIN",
  createdAt: "2026-12-11T00:00:00.000Z",
};

const normalUser: User = {
  id: "user-1",
  name: "Normal User",
  email: "user@example.com",
  role: "USER",
  createdAt: "2026-12-11T00:00:00.000Z",
};

const sampleEvents: EventItem[] = [
  {
    id: "evt-1",
    eventCode: "EVT-CONF-1",
    name: "Architecture Summit",
    venue: "Bengaluru Centre",
    category: "CONFERENCE",
    description: "Annual architecture conference.",
    eventDate: "2027-06-15T10:00:00.000Z",
    ticketPrice: 99.99,
    totalSeats: 200,
    availableSeats: 150,
    createdAt: "2026-12-11T00:00:00.000Z",
    updatedAt: "2026-12-11T00:00:00.000Z",
  },
  {
    id: "evt-2",
    eventCode: "EVT-JAZZ-2",
    name: "Midnight Jazz",
    venue: "Blue Note Mumbai",
    category: "CONCERT",
    description: "Live jazz evening.",
    eventDate: "2027-07-10T18:30:00.000Z",
    ticketPrice: 45,
    totalSeats: 100,
    availableSeats: 0,
    createdAt: "2026-12-11T00:00:00.000Z",
    updatedAt: "2026-12-11T00:00:00.000Z",
  },
];

function renderAdminDashboard() {
  return renderWithProviders(
    <MainLayout>
      <AppRoutes />
    </MainLayout>,
    { initialEntries: ["/admin"] }
  );
}

describe("Admin Dashboard", () => {
  beforeEach(() => {
    setStoredToken(createFakeJwt(3600));
  });

  it("1. renders admin dashboard with events table, capacity metrics, and event details modal", async () => {
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/auth/me") {
        return { data: { success: true, data: adminUser } };
      }
      if (url === "/events") {
        return {
          data: {
            success: true,
            data: sampleEvents,
            meta: { page: 1, limit: 50, total: 2, totalPages: 1 },
          },
        };
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    const { user } = renderAdminDashboard();

    expect(
      await screen.findByRole("heading", { name: /admin event dashboard/i })
    ).toBeInTheDocument();
    expect(await screen.findByText("Architecture Summit")).toBeInTheDocument();
    expect(screen.getByText("150 / 200")).toBeInTheDocument();
    expect(screen.getByText("0 / 100")).toBeInTheDocument();
    expect(screen.getByText("300")).toBeInTheDocument(); // Total capacity

    // View event details modal
    await user.click(
      screen.getByRole("button", { name: /view architecture summit/i })
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/annual architecture conference/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/50 booked/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: /close/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("2. creates a new event via POST /api/events and refreshes the table", async () => {
    let created = false;
    const createdEvent: EventItem = {
      id: "evt-3",
      eventCode: "EVT-NEW-3",
      name: "React Workshop",
      venue: "Pune Hub",
      category: "WORKSHOP",
      description: "Hands-on React and TypeScript training.",
      eventDate: "2027-08-12T10:00:00.000Z",
      ticketPrice: 75,
      totalSeats: 80,
      availableSeats: 80,
      createdAt: "2026-12-11T00:00:00.000Z",
      updatedAt: "2026-12-11T00:00:00.000Z",
    };

    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/auth/me") {
        return { data: { success: true, data: adminUser } };
      }
      return {
        data: {
          success: true,
          data: created ? [...sampleEvents, createdEvent] : sampleEvents,
          meta: {
            page: 1,
            limit: 50,
            total: created ? 3 : 2,
            totalPages: 1,
          },
        },
      };
    });

    const postSpy = vi.spyOn(apiClient, "post").mockImplementation(async () => {
      created = true;
      return { data: { success: true, data: createdEvent } };
    });

    const { user } = renderAdminDashboard();
    await screen.findByText("Architecture Summit");

    await user.click(screen.getByRole("button", { name: /\+ create event/i }));
    const dialog = screen.getByRole("dialog");

    await user.type(within(dialog).getByLabelText(/event code/i), "evt-new-3");
    await user.type(
      within(dialog).getByLabelText(/event name/i),
      "React Workshop"
    );
    await user.type(within(dialog).getByLabelText(/venue/i), "Pune Hub");
    await user.selectOptions(
      within(dialog).getByLabelText(/category/i),
      "WORKSHOP"
    );
    await user.type(
      within(dialog).getByLabelText(/event date & time/i),
      "2027-08-12T10:00"
    );
    const priceInput = within(dialog).getByLabelText(/ticket price/i);
    await user.clear(priceInput);
    await user.type(priceInput, "75");
    const seatsInput = within(dialog).getByLabelText(/total seats/i);
    await user.clear(seatsInput);
    await user.type(seatsInput, "80");
    await user.type(
      within(dialog).getByLabelText(/description/i),
      "Hands-on React and TypeScript training."
    );

    await user.click(
      within(dialog).getByRole("button", { name: /create event/i })
    );

    expect(postSpy).toHaveBeenCalledWith(
      "/events",
      expect.objectContaining({
        eventCode: "EVT-NEW-3",
        name: "React Workshop",
        venue: "Pune Hub",
        category: "WORKSHOP",
        ticketPrice: 75,
        totalSeats: 80,
      })
    );

    expect(await screen.findByRole("status")).toHaveTextContent(
      /event "react workshop" created successfully/i
    );
    expect(await screen.findByText("React Workshop")).toBeInTheDocument();
  });

  it("3. edits an existing event via PUT /api/events/:id", async () => {
    const updatedEvent: EventItem = {
      ...sampleEvents[0],
      name: "Architecture Summit Updated",
      ticketPrice: 125,
    };

    let edited = false;
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/auth/me") {
        return { data: { success: true, data: adminUser } };
      }
      return {
        data: {
          success: true,
          data: edited ? [updatedEvent, sampleEvents[1]] : sampleEvents,
          meta: { page: 1, limit: 50, total: 2, totalPages: 1 },
        },
      };
    });

    const putSpy = vi.spyOn(apiClient, "put").mockImplementation(async () => {
      edited = true;
      return { data: { success: true, data: updatedEvent } };
    });

    const { user } = renderAdminDashboard();
    await screen.findByText("Architecture Summit");

    await user.click(
      screen.getByRole("button", { name: /edit architecture summit/i })
    );
    const dialog = screen.getByRole("dialog");

    const nameInput = within(dialog).getByLabelText(/event name/i);
    await user.clear(nameInput);
    await user.type(nameInput, "Architecture Summit Updated");

    const priceInput = within(dialog).getByLabelText(/ticket price/i);
    await user.clear(priceInput);
    await user.type(priceInput, "125");

    await user.click(
      within(dialog).getByRole("button", { name: /save changes/i })
    );

    expect(putSpy).toHaveBeenCalledWith(
      "/events/evt-1",
      expect.objectContaining({
        name: "Architecture Summit Updated",
        ticketPrice: 125,
      })
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      /event "architecture summit updated" updated successfully/i
    );
  });

  it("4. asks confirmation before deleting an event and deletes via DELETE /api/events/:id", async () => {
    let deleted = false;
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/auth/me") {
        return { data: { success: true, data: adminUser } };
      }
      return {
        data: {
          success: true,
          data: deleted ? [sampleEvents[0]] : sampleEvents,
          meta: { page: 1, limit: 50, total: deleted ? 1 : 2, totalPages: 1 },
        },
      };
    });

    const deleteSpy = vi
      .spyOn(apiClient, "delete")
      .mockImplementation(async () => {
        deleted = true;
        return { data: { success: true } };
      });

    const { user } = renderAdminDashboard();
    await screen.findByText("Midnight Jazz");

    // Cancel confirmation -> does not call DELETE
    await user.click(
      screen.getByRole("button", { name: /delete midnight jazz/i })
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /cancel/i }));
    expect(deleteSpy).not.toHaveBeenCalled();

    // Confirm delete
    await user.click(
      screen.getByRole("button", { name: /delete midnight jazz/i })
    );
    await user.click(
      screen.getByRole("button", { name: /yes, delete event/i })
    );

    expect(deleteSpy).toHaveBeenCalledWith("/events/evt-2");
    expect(await screen.findByRole("status")).toHaveTextContent(
      /event "midnight jazz" deleted successfully/i
    );
    await waitFor(() => {
      expect(screen.queryByText("Midnight Jazz")).not.toBeInTheDocument();
    });
  });

  it("5. requires confirmation before adding seats via POST /api/events/:id/add-seats", async () => {
    const updatedEvent: EventItem = {
      ...sampleEvents[1],
      totalSeats: 140,
      availableSeats: 40,
    };

    let seatsAdded = false;
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/auth/me") {
        return { data: { success: true, data: adminUser } };
      }
      return {
        data: {
          success: true,
          data: seatsAdded
            ? [sampleEvents[0], updatedEvent]
            : sampleEvents,
          meta: { page: 1, limit: 50, total: 2, totalPages: 1 },
        },
      };
    });

    const postSpy = vi.spyOn(apiClient, "post").mockImplementation(async () => {
      seatsAdded = true;
      return { data: { success: true, data: updatedEvent } };
    });

    const { user } = renderAdminDashboard();
    await screen.findByText("Midnight Jazz");

    await user.click(
      screen.getByRole("button", { name: /add seats to midnight jazz/i })
    );
    const dialog = screen.getByRole("dialog");

    const seatsInput = within(dialog).getByLabelText(/additional seats/i);
    await user.clear(seatsInput);
    await user.type(seatsInput, "40");

    // Step 1 -> Continue to confirmation
    await user.click(within(dialog).getByRole("button", { name: /continue/i }));
    expect(postSpy).not.toHaveBeenCalled();
    expect(dialog).toHaveTextContent(/confirm adding 40 seats/i);

    // Step 2 -> Confirm Add Seats
    await user.click(
      within(dialog).getByRole("button", { name: /confirm add seats/i })
    );

    expect(postSpy).toHaveBeenCalledWith("/events/evt-2/add-seats", {
      additionalSeats: 40,
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      /added 40 seats to "midnight jazz"/i
    );
    expect(await screen.findByText("40 / 140")).toBeInTheDocument();
  });

  it("6. validates invalid form inputs before calling the API", async () => {
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/auth/me") {
        return { data: { success: true, data: adminUser } };
      }
      return {
        data: {
          success: true,
          data: sampleEvents,
          meta: { page: 1, limit: 50, total: 2, totalPages: 1 },
        },
      };
    });
    const postSpy = vi.spyOn(apiClient, "post");

    const { user } = renderAdminDashboard();
    await screen.findByText("Architecture Summit");

    await user.click(screen.getByRole("button", { name: /\+ create event/i }));
    const dialog = screen.getByRole("dialog");

    const priceInput = within(dialog).getByLabelText(/ticket price/i);
    await user.clear(priceInput);
    await user.type(priceInput, "-5");

    const seatsInput = within(dialog).getByLabelText(/total seats/i);
    await user.clear(seatsInput);
    await user.type(seatsInput, "0");

    await user.click(
      within(dialog).getByRole("button", { name: /create event/i })
    );

    expect(
      within(dialog).getByText(/event code must be at least 2 characters/i)
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/ticket price cannot be negative/i)
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/total seats must be a positive whole number/i)
    ).toBeInTheDocument();
    expect(postSpy).not.toHaveBeenCalled();
  });

  it("7. displays meaningful API error notifications when delete or load fails", async () => {
    vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/auth/me") {
        return { data: { success: true, data: adminUser } };
      }
      return {
        data: {
          success: true,
          data: sampleEvents,
          meta: { page: 1, limit: 50, total: 2, totalPages: 1 },
        },
      };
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
            message: "Cannot delete event that has existing bookings",
          },
        },
      }
    );

    vi.spyOn(apiClient, "delete").mockRejectedValueOnce(conflictError);

    const { user } = renderAdminDashboard();
    await screen.findByText("Architecture Summit");

    await user.click(
      screen.getByRole("button", { name: /delete architecture summit/i })
    );
    await user.click(
      screen.getByRole("button", { name: /yes, delete event/i })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /cannot delete event that has existing bookings/i
    );
  });

  it("8. blocks normal USER from accessing the admin interface", async () => {
    const getSpy = vi.spyOn(apiClient, "get").mockImplementation(async (url) => {
      if (url === "/auth/me") {
        return { data: { success: true, data: normalUser } };
      }
      throw new Error(`Unexpected GET ${url}`);
    });

    renderAdminDashboard();

    expect(
      await screen.findByRole("heading", { name: /access denied/i })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /admin event dashboard/i })
    ).not.toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledTimes(1); // Only /auth/me, never /events
  });
});
