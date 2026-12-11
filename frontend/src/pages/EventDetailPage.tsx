import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { BookingPanel } from "../components/bookings/BookingPanel";
import { Badge } from "../components/common/Badge";
import { Button } from "../components/common/Button";
import { EmptyState } from "../components/common/EmptyState";
import { ErrorAlert } from "../components/common/ErrorAlert";
import { LoadingSpinner } from "../components/common/LoadingSpinner";
import { useAuth } from "../hooks/useAuth";
import { fetchEventById } from "../services/eventService";
import type { EventItem } from "../types/api.types";
import { getApiErrorMessage } from "../utils/errorParser";
import { formatEventDate } from "../utils/formatters";

export function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();

  const [event, setEvent] = useState<EventItem | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadEvent = useCallback(
    async (silent = false) => {
      if (!id) {
        setError("Missing event identifier.");
        setIsLoading(false);
        return;
      }

      if (!silent) {
        setIsLoading(true);
      }
      setError(null);

      try {
        const fetched = await fetchEventById(id);
        setEvent(fetched);
      } catch (err) {
        if (!silent) {
          setError(
            getApiErrorMessage(err, "Unable to load event details.")
          );
        }
      } finally {
        if (!silent) {
          setIsLoading(false);
        }
      }
    },
    [id]
  );

  useEffect(() => {
    void loadEvent(false);
  }, [loadEvent]);

  if (isLoading) {
    return <LoadingSpinner fullPage label="Loading event details..." />;
  }

  if (error) {
    return (
      <div className="space-y-4">
        <ErrorAlert
          title="Could not load event"
          message={error}
          onRetry={() => void loadEvent(false)}
        />
        <div className="flex flex-wrap gap-3">
          {!isAuthenticated && (
            <Link to="/login">
              <Button variant="primary" size="sm">
                Sign In to View Event
              </Button>
            </Link>
          )}
          <Link to="/events">
            <Button variant="secondary" size="sm">
              Back to Events
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!event) {
    return (
      <EmptyState
        title="Event not found"
        description="The event you are looking for does not exist."
        action={
          <Link to="/events">
            <Button variant="primary">Browse Events</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/events"
          className="inline-flex items-center gap-1 rounded-md text-sm font-medium text-indigo-700 hover:text-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          &larr; Back to Upcoming Events
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <article className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-2 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone="indigo">{event.category}</Badge>
            <span className="font-mono text-xs font-medium text-slate-500">
              {event.eventCode}
            </span>
          </div>

          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {event.name}
            </h1>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              {event.description}
            </p>
          </div>

          <dl className="grid grid-cols-1 gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Date &amp; Time
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {formatEventDate(event.eventDate)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Venue
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {event.venue}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Available Seats
              </dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums text-slate-900">
                {event.availableSeats} / {event.totalSeats}
              </dd>
            </div>
          </dl>
        </article>

        <div>
          <BookingPanel
            event={event}
            onBookingSuccess={() => loadEvent(true)}
            onConflictRefresh={() => loadEvent(true)}
          />
        </div>
      </div>
    </div>
  );
}
