import { screen } from "@testing-library/react";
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
import { apiClient } from "../services/apiClient";
import type { EventItem } from "../types/api.types";
import { renderWithProviders, renderWithUser } from "./utils/testUtils";

describe("Frontend Infrastructure & Reusable Components", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders MainLayout with Header, Footer, and connected API health status", async () => {
    vi.spyOn(apiClient, "get").mockResolvedValueOnce({
      data: { status: "ok", message: "Event Booking API is running" },
    });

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
        name: /discover upcoming live events/i,
      })
    ).toBeInTheDocument();
    expect(
      await screen.findByText(/event booking api is running/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/event ticket booking system\./i)).toBeInTheDocument();
  });

  it("renders ErrorAlert with retry handler when API health fails", async () => {
    const getSpy = vi
      .spyOn(apiClient, "get")
      .mockRejectedValueOnce(new Error("Network offline"))
      .mockResolvedValueOnce({
        data: { status: "ok", message: "Recovered" },
      });

    const { user } = renderWithProviders(
      <MainLayout>
        <AppRoutes />
      </MainLayout>
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /network offline/i
    );

    await user.click(screen.getByRole("button", { name: /try again/i }));
    expect(getSpy).toHaveBeenCalledTimes(2);
    expect(await screen.findByText(/recovered/i)).toBeInTheDocument();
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
