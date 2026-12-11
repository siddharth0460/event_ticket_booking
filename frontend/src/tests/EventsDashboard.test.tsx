import { screen, waitFor } from "@testing-library/react";
import { AxiosError, AxiosHeaders } from "axios";
import { describe, expect, it, vi } from "vitest";
import { MainLayout } from "../components/layout/MainLayout";
import { AppRoutes } from "../routes/AppRoutes";
import { apiClient } from "../services/apiClient";
import * as authService from "../services/authService";
import type { EventItem, User } from "../types/api.types";
import { TOKEN_STORAGE_KEY } from "../utils/tokenStorage";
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

const sampleEvents: EventItem[] = [
  {
    id: "evt-1",
    eventCode: "EVT-JAZZ-1",
    name: "Midnight Jazz Live",
    venue: "Blue Note Mumbai",
    category: "CONCERT",
    description: "Evening jazz performances with guest ensembles.",
    eventDate: "2027-06-15T18:00:00.000Z",
    ticketPrice: 45,
    totalSeats: 120,
    availableSeats: 38,
    createdAt: "2026-12-11T00:00:00.000Z",
    updatedAt: "2026-12-11T00:00:00.000Z",
  },
  {
    id: "evt-2",
    eventCode: "EVT-CONF-2",
    name: "Architecture Summit",
    venue: "Bengaluru Convention Centre",
    category: "CONFERENCE",
    description: "Distributed systems and database engineering talks.",
    eventDate: "2027-07-20T09:00:00.000Z",
    ticketPrice: 99.5,
    totalSeats: 200,
    availableSeats: 0,
    createdAt: "2026-12-11T00:00:00.000Z",
    updatedAt: "2026-12-11T00:00:00.000Z",
  },
];

function renderDashboard({ authenticated = true } = {}) {
  if (authenticated) {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, createFakeJwt(3600));
    vi.spyOn(authService, "getCurrentUser").mockResolvedValueOnce(sampleUser);
  } else {
    sessionStorage.clear();
  }

  return renderWithProviders(
    <MainLayout>
      <AppRoutes />
    </MainLayout>,
    { initialEntries: ["/events"] }
  );
}

describe("Events Dashboard", () => {
  it("1 & 8. renders upcoming events from API and clearly displays sold-out events", async () => {
    const getSpy = vi.spyOn(apiClient, "get").mockResolvedValueOnce({
      data: {
        success: true,
        data: sampleEvents,
        meta: { page: 1, limit: 9, total: 2, totalPages: 1 },
      },
    });

    renderDashboard();

    expect(await screen.findByText("Midnight Jazz Live")).toBeInTheDocument();
    expect(screen.getByText("Blue Note Mumbai")).toBeInTheDocument();
    expect(screen.getByText("$45.00")).toBeInTheDocument();
    expect(screen.getByText("38 / 120 seats left")).toBeInTheDocument();

    // Sold-out event display
    expect(screen.getByText("Architecture Summit")).toBeInTheDocument();
    expect(screen.getByText("Sold out (0 seats left)")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /sold out/i })
    ).toBeDisabled();

    expect(getSpy).toHaveBeenCalledWith("/events", {
      params: {
        page: 1,
        limit: 9,
        sortBy: "eventDate",
        sortOrder: "asc",
      },
    });
  });

  it("2. displays skeleton loading state while fetching events", async () => {
    vi.spyOn(apiClient, "get").mockReturnValueOnce(new Promise(() => {}));

    renderDashboard();

    expect(
      await screen.findByText(/loading upcoming events/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      /loading upcoming events/i
    );
  });

  it("3. displays friendly error state on API failure and retries when Try Again is clicked", async () => {
    const getSpy = vi
      .spyOn(apiClient, "get")
      .mockRejectedValueOnce(new Error("We couldn't load events right now."))
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: [sampleEvents[0]],
          meta: { page: 1, limit: 9, total: 1, totalPages: 1 },
        },
      });

    const { user } = renderDashboard();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /we couldn't load events right now/i
    );

    await user.click(screen.getByRole("button", { name: /try again/i }));

    expect(await screen.findByText("Midnight Jazz Live")).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledTimes(2);
  });

  it("4. searches by event name and venue using /events/search", async () => {
    const getSpy = vi.spyOn(apiClient, "get").mockResolvedValue({
      data: {
        success: true,
        data: [sampleEvents[0]],
        meta: { page: 1, limit: 9, total: 1, totalPages: 1 },
      },
    });

    const { user } = renderDashboard();
    await screen.findByText("Midnight Jazz Live");

    await user.type(screen.getByLabelText(/search by event name/i), "Jazz");
    await user.type(screen.getByLabelText(/search by venue/i), "Mumbai");

    await waitFor(() => {
      expect(getSpy).toHaveBeenLastCalledWith("/events/search", {
        params: expect.objectContaining({
          name: "Jazz",
          venue: "Mumbai",
          page: 1,
          limit: 9,
        }),
      });
    });
  });

  it("5. applies category, date range, price range, sorting, and reset filters together", async () => {
    const getSpy = vi.spyOn(apiClient, "get").mockResolvedValue({
      data: {
        success: true,
        data: [sampleEvents[0]],
        meta: { page: 1, limit: 9, total: 1, totalPages: 1 },
      },
    });

    const { user } = renderDashboard();
    await screen.findByText("Midnight Jazz Live");

    await user.selectOptions(screen.getByLabelText(/category/i), "CONCERT");
    await user.selectOptions(
      screen.getByLabelText(/sort by/i),
      "ticketPrice:desc"
    );
    await user.type(screen.getByLabelText(/start date/i), "2027-06-01");
    await user.type(screen.getByLabelText(/end date/i), "2027-06-30");
    await user.type(screen.getByLabelText(/min price/i), "20");
    await user.type(screen.getByLabelText(/max price/i), "150");

    await waitFor(() => {
      expect(getSpy).toHaveBeenLastCalledWith("/events/search", {
        params: {
          category: "CONCERT",
          startDate: "2027-06-01T00:00:00.000Z",
          endDate: "2027-06-30T23:59:59.999Z",
          minPrice: 20,
          maxPrice: 150,
          sortBy: "ticketPrice",
          sortOrder: "desc",
          page: 1,
          limit: 9,
        },
      });
    });

    await user.click(screen.getByRole("button", { name: /reset filters/i }));

    await waitFor(() => {
      expect(getSpy).toHaveBeenLastCalledWith("/events", {
        params: {
          page: 1,
          limit: 9,
          sortBy: "eventDate",
          sortOrder: "asc",
        },
      });
    });
  });

  it("6. supports pagination across pages", async () => {
    const getSpy = vi
      .spyOn(apiClient, "get")
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: [sampleEvents[0]],
          meta: { page: 1, limit: 9, total: 12, totalPages: 2 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: [sampleEvents[1]],
          meta: { page: 2, limit: 9, total: 12, totalPages: 2 },
        },
      });

    const { user } = renderDashboard();
    await screen.findByText("Midnight Jazz Live");

    expect(screen.getByRole("button", { name: /previous/i })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /next/i }));

    expect(await screen.findByText("Architecture Summit")).toBeInTheDocument();
    expect(getSpy).toHaveBeenLastCalledWith("/events", {
      params: {
        page: 2,
        limit: 9,
        sortBy: "eventDate",
        sortOrder: "asc",
      },
    });
  });

  it("7. displays empty state when no events match and allows resetting filters", async () => {
    const getSpy = vi
      .spyOn(apiClient, "get")
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: [sampleEvents[0]],
          meta: { page: 1, limit: 9, total: 1, totalPages: 1 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: [],
          meta: { page: 1, limit: 9, total: 0, totalPages: 0 },
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: [sampleEvents[0]],
          meta: { page: 1, limit: 9, total: 1, totalPages: 1 },
        },
      });

    const { user } = renderDashboard();
    await screen.findByText("Midnight Jazz Live");

    await user.selectOptions(screen.getByLabelText(/category/i), "COMEDY");

    expect(
      await screen.findByText(/no upcoming events match your criteria/i)
    ).toBeInTheDocument();

    const resetButtons = screen.getAllByRole("button", {
      name: /reset filters/i,
    });
    await user.click(resetButtons[resetButtons.length - 1]);

    expect(await screen.findByText("Midnight Jazz Live")).toBeInTheDocument();
    expect(getSpy).toHaveBeenLastCalledWith("/events", {
      params: {
        page: 1,
        limit: 9,
        sortBy: "eventDate",
        sortOrder: "asc",
      },
    });
  });

  it("8b. displays inline range validation error and avoids invalid API queries when minPrice > maxPrice", async () => {
    const getSpy = vi.spyOn(apiClient, "get").mockResolvedValue({
      data: {
        success: true,
        data: [sampleEvents[0]],
        meta: { page: 1, limit: 9, total: 1, totalPages: 1 },
      },
    });

    const { user } = renderDashboard();
    await screen.findByText("Midnight Jazz Live");

    await user.type(screen.getByLabelText(/min price/i), "200");
    await user.type(screen.getByLabelText(/max price/i), "50");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /minimum price cannot exceed maximum price/i
    );
    expect(getSpy).not.toHaveBeenCalledWith("/events/search", {
      params: expect.objectContaining({ minPrice: 200, maxPrice: 50 }),
    });
  });

  it("9. redirects unauthenticated visitors on /events to login with friendly message instead of hitting API", () => {
    const getSpy = vi.spyOn(apiClient, "get");

    renderDashboard({ authenticated: false });

    expect(
      screen.getByRole("heading", { name: /sign in to your account/i })
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      /please sign in to continue/i
    );
    expect(getSpy).not.toHaveBeenCalled();
  });

  it("10. translates 500 server errors cleanly and verifies Authorization Bearer interceptor", async () => {
    const serverError = new AxiosError(
      "Request failed with status code 500",
      "ERR_BAD_RESPONSE",
      undefined,
      undefined,
      {
        status: 500,
        statusText: "Internal Server Error",
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          success: false,
          error: {
            code: "INTERNAL_SERVER_ERROR",
            message: "Internal server error",
          },
        },
      }
    );

    vi.spyOn(apiClient, "get").mockRejectedValueOnce(serverError);

    renderDashboard();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/temporary issue on our end/i);
    expect(alert).not.toHaveTextContent(/internal server error/i);

    // Request interceptor attaches Bearer token cleanly
    const token = createFakeJwt(3600);
    sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    const handler = apiClient.interceptors.request as unknown as {
      handlers: Array<{
        fulfilled: (cfg: { headers: Record<string, string> }) => {
          headers: Record<string, string>;
        };
      }>;
    };
    const updatedConfig = handler.handlers[0].fulfilled({ headers: {} });
    expect(updatedConfig.headers.Authorization).toBe(`Bearer ${token}`);
  });

  it("11. displays empty catalog state when no upcoming events exist without filters", async () => {
    vi.spyOn(apiClient, "get").mockResolvedValueOnce({
      data: {
        success: true,
        data: [],
        meta: { page: 1, limit: 9, total: 0, totalPages: 0 },
      },
    });

    renderDashboard();

    expect(
      await screen.findByText(/no events are available at the moment/i)
    ).toBeInTheDocument();
  });
});
