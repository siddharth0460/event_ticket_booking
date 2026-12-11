import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../components/common/Button";
import { EmptyState } from "../components/common/EmptyState";
import { ErrorAlert } from "../components/common/ErrorAlert";
import { Input } from "../components/common/Input";
import { LoadingSpinner } from "../components/common/LoadingSpinner";
import { Modal } from "../components/common/Modal";
import { EventCard } from "../components/events/EventCard";
import {
  DEFAULT_EVENT_FILTERS,
  EventFilters,
} from "../components/events/EventFilters";
import { MainLayout } from "../components/layout/MainLayout";
import { AppRoutes } from "../routes/AppRoutes";
import type { EventItem } from "../types/api.types";
import { getApiErrorMessage } from "../utils/errorParser";
import { renderWithProviders, renderWithUser } from "./utils/testUtils";

describe("Frontend Infrastructure & Reusable Components", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("renders customer-facing HomePage without developer diagnostic cards or raw stack copy", () => {
    renderWithProviders(
      <MainLayout>
        <AppRoutes />
      </MainLayout>
    );

    expect(
      screen.getByRole("navigation", { name: /primary navigation/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: /discover upcoming events/i,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /sign in to browse events/i })
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/backend api connectivity/i)
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/status:\s*ok/i)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/built with react/i)
    ).not.toBeInTheDocument();

    // Footer verification
    const footer = screen.getByRole("contentinfo");
    expect(
      within(footer).getByText(/discover events\. book your experience\./i)
    ).toBeInTheDocument();
    expect(
      within(footer).getByRole("link", { name: /^home$/i })
    ).toHaveAttribute("href", "/");
    expect(
      within(footer).getByRole("link", { name: /explore events/i })
    ).toHaveAttribute("href", "/events");
    expect(
      within(footer).getByRole("link", { name: /my bookings/i })
    ).toHaveAttribute("href", "/bookings");
    expect(
      within(footer).getByRole("link", { name: /^sign in$/i })
    ).toHaveAttribute("href", "/login");
    expect(
      within(footer).getByRole("link", { name: /^create account$/i })
    ).toHaveAttribute("href", "/register");
    expect(
      within(footer).getByText(/© 2026 eventpass\. all rights reserved\./i)
    ).toBeInTheDocument();
    expect(
      within(footer).queryByRole("link", { name: /contact|help center/i })
    ).not.toBeInTheDocument();
  });

  it("translates technical backend and network errors into friendly customer messages", () => {
    expect(
      getApiErrorMessage(new Error("Missing or invalid Authorization header"))
    ).toMatch(/please sign in to continue/i);
    expect(
      getApiErrorMessage(new Error("Internal server error"), "Fallback")
    ).toBe("Fallback");
    expect(
      getApiErrorMessage(new Error("Network offline"))
    ).toMatch(/unable to connect right now/i);
    expect(getApiErrorMessage(new Error("AxiosError"), "Try again")).toBe(
      "Try again"
    );
  });

  it("redirects unauthenticated users from protected /bookings route to /login", () => {
    renderWithProviders(
      <MainLayout>
        <AppRoutes />
      </MainLayout>,
      { initialEntries: ["/bookings"] }
    );

    expect(
      screen.getByRole("heading", { name: /sign in to your account/i })
    ).toBeInTheDocument();
  });

  it("renders accessible Input, Button, LoadingSpinner, EmptyState, ErrorAlert, and EventCard", async () => {
    const onSelect = vi.fn();
    const sampleEvent: EventItem = {
      id: "evt-1",
      eventCode: "EVT-101",
      name: "React Summit",
      venue: "Tech Hall",
      category: "CONFERENCE",
      description: "Frontend architecture conference.",
      eventDate: "2027-06-15T10:00:00.000Z",
      ticketPrice: 49.99,
      totalSeats: 100,
      availableSeats: 25,
      createdAt: "2026-12-11T00:00:00.000Z",
      updatedAt: "2026-12-11T00:00:00.000Z",
    };

    const { user } = renderWithUser(
      <div>
        <Input label="Email" error="Email is required" />
        <Button isLoading>Saving</Button>
        <LoadingSpinner label="Fetching events" />
        <ErrorAlert message="Failed to load" />
        <EmptyState title="No events" description="Check back soon." />
        <EventCard event={sampleEvent} onSelect={onSelect} />
      </div>
    );

    expect(screen.getByLabelText(/email/i)).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    expect(screen.getByRole("button", { name: /saving/i })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(/fetching events/i);
    expect(screen.getByText(/no events/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /view event/i }));
    expect(onSelect).toHaveBeenCalledWith(sampleEvent);
  });

  it("toggles responsive mobile navigation menu and renders 404 NotFoundPage for unknown routes", async () => {
    const { user } = renderWithProviders(
      <MainLayout>
        <AppRoutes />
      </MainLayout>,
      { initialEntries: ["/does-not-exist"] }
    );

    expect(
      screen.getByRole("heading", { name: /page not found/i })
    ).toBeInTheDocument();

    const menuButton = screen.getByRole("button", {
      name: /toggle navigation menu/i,
    });
    expect(menuButton).toHaveAttribute("aria-expanded", "false");

    await user.click(menuButton);
    expect(menuButton).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("navigation", { name: /mobile navigation/i })
    ).toBeInTheDocument();
  });

  it("renders Skip to main content link, Escape-dismissible Modal, Limited Seats badge, and active filter count", async () => {
    const onClose = vi.fn();
    const { user } = renderWithProviders(
      <MainLayout>
        <div>
          <EventCard
            event={{
              id: "evt-low",
              eventCode: "EVT-LOW",
              name: "Intimate Chamber Concert",
              venue: "City Recital Hall",
              category: "CONCERT",
              description: "Low seat count showcase.",
              eventDate: "2027-07-01T18:00:00.000Z",
              ticketPrice: 35,
              totalSeats: 100,
              availableSeats: 10,
              createdAt: "2026-12-11T00:00:00.000Z",
              updatedAt: "2026-12-11T00:00:00.000Z",
            }}
          />
          <EventFilters
            filters={{ ...DEFAULT_EVENT_FILTERS, category: "CONCERT" }}
            rangeError={null}
            onChange={vi.fn()}
            onReset={vi.fn()}
          />
          <Modal isOpen titleId="sample-modal-title" onClose={onClose}>
            <h2 id="sample-modal-title">Sample Dialog</h2>
          </Modal>
        </div>
      </MainLayout>
    );

    expect(
      screen.getByRole("link", { name: /skip to main content/i })
    ).toHaveAttribute("href", "#main-content");
    expect(screen.getByText(/limited seats/i)).toBeInTheDocument();
    expect(screen.getByText(/1 filter active/i)).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
