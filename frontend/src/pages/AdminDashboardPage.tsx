import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "../components/common/Badge";
import { Button } from "../components/common/Button";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { EmptyState } from "../components/common/EmptyState";
import { ErrorAlert } from "../components/common/ErrorAlert";
import { LoadingSpinner } from "../components/common/LoadingSpinner";
import { AddSeatsModal } from "../components/events/AddSeatsModal";
import { EventDetailModal } from "../components/events/EventDetailModal";
import { EventFormModal } from "../components/events/EventFormModal";
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  fetchEvents,
  updateEvent,
  type EventMutationPayload,
} from "../services/eventService";
import type { EventItem } from "../types/api.types";
import { getApiErrorMessage } from "../utils/errorParser";
import { formatCurrency, formatEventDate } from "../utils/formatters";

export function AdminDashboardPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [notification, setNotification] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [viewingEvent, setViewingEvent] = useState<EventItem | null>(null);
  const [addSeatsTarget, setAddSeatsTarget] = useState<EventItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const loadEvents = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoading(true);
    }
    setLoadError(null);

    try {
      const result = await fetchEvents({ page: 1, limit: 50 });
      setEvents(result.events);
    } catch (err) {
      if (!silent) {
        setLoadError(
          getApiErrorMessage(err, "Unable to load events for management.")
        );
      }
    } finally {
      if (!silent) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadEvents(false);
  }, [loadEvents]);

  const metrics = useMemo(() => {
    const totalEvents = events.length;
    const totalCapacity = events.reduce((sum, evt) => sum + evt.totalSeats, 0);
    const totalAvailable = events.reduce(
      (sum, evt) => sum + evt.availableSeats,
      0
    );
    const soldOutCount = events.filter((evt) => evt.availableSeats <= 0).length;
    return { totalEvents, totalCapacity, totalAvailable, soldOutCount };
  }, [events]);

  function openCreateModal() {
    setActionError(null);
    setNotification(null);
    setEditingEvent(null);
    setIsFormOpen(true);
  }

  function openEditModal(event: EventItem) {
    setActionError(null);
    setNotification(null);
    setEditingEvent(event);
    setIsFormOpen(true);
  }

  async function handleSaveEvent(payload: EventMutationPayload) {
    if (editingEvent) {
      const updated = await updateEvent(editingEvent.id, payload);
      setNotification(`Event "${updated.name}" updated successfully.`);
    } else {
      const created = await createEvent(payload);
      setNotification(`Event "${created.name}" created successfully.`);
    }
    setIsFormOpen(false);
    setEditingEvent(null);
    await loadEvents(true);
  }

  async function handleAddSeats(eventId: string, additionalSeats: number) {
    const updated = await addEventSeats(eventId, additionalSeats);
    setNotification(
      `Added ${additionalSeats} seats to "${updated.name}" (${updated.availableSeats}/${updated.totalSeats} available).`
    );
    setAddSeatsTarget(null);
    await loadEvents(true);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) {
      return;
    }

    const target = deleteTarget;
    setIsDeleting(true);
    setActionError(null);
    setNotification(null);

    try {
      await deleteEvent(target.id);
      setNotification(`Event "${target.name}" deleted successfully.`);
      setDeleteTarget(null);
      await loadEvents(true);
    } catch (err) {
      setActionError(
        getApiErrorMessage(err, `Failed to delete "${target.name}".`)
      );
      setDeleteTarget(null);
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Admin Event Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Create, edit, delete, and manage seat capacity for upcoming events.
          </p>
        </div>

        <Button variant="primary" size="md" onClick={openCreateModal}>
          + Create Event
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-600">
            Total Events
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
            {metrics.totalEvents}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-600">
            Total Capacity
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
            {metrics.totalCapacity}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-600">
            Available Seats
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">
            {metrics.totalAvailable}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-600">
            Sold-Out Events
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-rose-700">
            {metrics.soldOutCount}
          </p>
        </div>
      </div>

      {notification && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900"
        >
          <span>{notification}</span>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Dismiss notification"
            onClick={() => setNotification(null)}
          >
            Dismiss
          </Button>
        </div>
      )}

      {actionError && (
        <ErrorAlert title="Action failed" message={actionError} />
      )}

      {isLoading ? (
        <LoadingSpinner fullPage label="Loading events..." />
      ) : loadError ? (
        <ErrorAlert
          title="Could not load events"
          message={loadError}
          onRetry={() => void loadEvents(false)}
        />
      ) : events.length === 0 ? (
        <EmptyState
          title="No upcoming events"
          description="Create your first event to start accepting ticket bookings."
          action={
            <Button variant="primary" onClick={openCreateModal}>
              Create Event
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th scope="col" className="min-w-[200px] px-4 py-3.5">
                  Event
                </th>
                <th scope="col" className="min-w-[180px] px-4 py-3.5">
                  Venue &amp; Date
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                  Price
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3.5">
                  Available / Capacity
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3.5 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((event) => (
                <tr key={event.id} className="hover:bg-slate-50/75">
                  <td className="px-4 py-4">
                    <div className="font-semibold text-slate-900">
                      {event.name}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <Badge tone="indigo">{event.category}</Badge>
                      <span className="font-mono text-xs text-slate-500">
                        {event.eventCode}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="font-medium text-slate-800">
                      {event.venue}
                    </div>
                    <div className="text-xs text-slate-600">
                      {formatEventDate(event.eventDate)}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 font-semibold tabular-nums text-slate-900">
                    {event.ticketPrice === 0
                      ? "Free"
                      : formatCurrency(event.ticketPrice)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-4 tabular-nums">
                    <span
                      className={`font-semibold ${
                        event.availableSeats <= 0
                          ? "text-rose-700"
                          : "text-emerald-700"
                      }`}
                    >
                      {event.availableSeats} / {event.totalSeats}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-4">
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`View ${event.name}`}
                        onClick={() => setViewingEvent(event)}
                      >
                        View
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Edit ${event.name}`}
                        onClick={() => openEditModal(event)}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Add seats to ${event.name}`}
                        onClick={() => {
                          setActionError(null);
                          setAddSeatsTarget(event);
                        }}
                      >
                        Add Seats
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        aria-label={`Delete ${event.name}`}
                        onClick={() => {
                          setActionError(null);
                          setDeleteTarget(event);
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <EventFormModal
        isOpen={isFormOpen}
        initialEvent={editingEvent}
        onClose={() => {
          setIsFormOpen(false);
          setEditingEvent(null);
        }}
        onSubmit={handleSaveEvent}
      />

      <EventDetailModal
        event={viewingEvent}
        onClose={() => setViewingEvent(null)}
      />

      <AddSeatsModal
        event={addSeatsTarget}
        onClose={() => setAddSeatsTarget(null)}
        onConfirmAddSeats={handleAddSeats}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete this event?"
        description={
          deleteTarget
            ? `Are you sure you want to permanently delete "${deleteTarget.name}" (${deleteTarget.eventCode})? Events with existing bookings cannot be deleted.`
            : ""
        }
        confirmLabel="Yes, Delete Event"
        cancelLabel="Cancel"
        confirmVariant="danger"
        isConfirming={isDeleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!isDeleting) {
            setDeleteTarget(null);
          }
        }}
      />
    </section>
  );
}
