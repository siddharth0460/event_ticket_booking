import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { EventCard } from "../components/events/EventCard";
import type { EventItem } from "../types/api.types";
import { renderWithUser } from "./utils/testUtils";

function makeEvent(overrides: Partial<EventItem> = {}): EventItem {
  return {
    id: "evt-card-1",
    eventCode: "EVT-CARD-01",
    name: "Cloud Architecture Forum",
    venue: "Grand Ballroom",
    category: "CONFERENCE",
    description: "Deep-dive sessions on distributed systems.",
    eventDate: "2027-08-10T18:00:00.000Z",
    ticketPrice: 60,
    totalSeats: 100,
    availableSeats: 40,
    createdAt: "2026-12-11T00:00:00.000Z",
    updatedAt: "2026-12-11T00:00:00.000Z",
    ...overrides,
  };
}

describe("EventCard Booking Eligibility & States", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("enables booking action for a future event with available seats", async () => {
    const onSelect = vi.fn();
    const event = makeEvent({
      eventDate: new Date(Date.now() + 86_400_000).toISOString(),
      availableSeats: 25,
    });

    const { user } = renderWithUser(
      <EventCard event={event} onSelect={onSelect} />
    );

    const button = screen.getByRole("button", { name: /view event/i });
    expect(button).toBeEnabled();

    await user.click(button);
    expect(onSelect).toHaveBeenCalledWith(event);
  });

  it("disables booking action for a sold-out future event", () => {
    const onSelect = vi.fn();
    const event = makeEvent({
      eventDate: new Date(Date.now() + 86_400_000).toISOString(),
      availableSeats: 0,
    });

    renderWithUser(<EventCard event={event} onSelect={onSelect} />);

    const button = screen.getByRole("button", { name: /sold out/i });
    expect(button).toBeDisabled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("disables booking action for an already-started event even when seats remain", () => {
    const onSelect = vi.fn();
    const event = makeEvent({
      eventDate: new Date(Date.now() - 60_000).toISOString(),
      availableSeats: 35,
    });

    renderWithUser(<EventCard event={event} onSelect={onSelect} />);

    const button = screen.getByRole("button", { name: /event started/i });
    expect(button).toBeDisabled();
    expect(screen.getAllByText(/event started/i).length).toBeGreaterThanOrEqual(
      1
    );
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("disables booking action when an event is both started and sold out", () => {
    const event = makeEvent({
      eventDate: new Date(Date.now() - 60_000).toISOString(),
      availableSeats: 0,
    });

    renderWithUser(<EventCard event={event} onSelect={vi.fn()} />);

    const button = screen.getByRole("button");
    expect(button).toBeDisabled();
  });

  it("treats an event starting at the exact current timestamp as already started", () => {
    const fixedNow = new Date("2027-01-15T12:00:00.000Z").getTime();
    vi.spyOn(Date, "now").mockReturnValue(fixedNow);

    const event = makeEvent({
      eventDate: "2027-01-15T12:00:00.000Z",
      availableSeats: 15,
    });

    renderWithUser(<EventCard event={event} onSelect={vi.fn()} />);

    const button = screen.getByRole("button", { name: /event started/i });
    expect(button).toBeDisabled();
  });
});
