import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BookingCard } from "../components/bookings/BookingCard";
import { Badge } from "../components/common/Badge";
import { Button } from "../components/common/Button";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { EmptyState } from "../components/common/EmptyState";
import { ErrorAlert } from "../components/common/ErrorAlert";
import { LoadingSpinner } from "../components/common/LoadingSpinner";
import { Pagination } from "../components/common/Pagination";
import { cancelBooking, fetchMyBookingsPage } from "../services/bookingService";
import { fetchEventById } from "../services/eventService";
import type { BookingItem, PaginationMeta } from "../types/api.types";
import { getApiErrorMessage } from "../utils/errorParser";

const BOOKINGS_PAGE_SIZE = 10;

export function MyBookingsPage() {
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [page, setPage] = useState<number>(1);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: BOOKINGS_PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [pendingCancel, setPendingCancel] = useState<BookingItem | null>(null);
  const [isCancelling, setIsCancelling] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const loadBookings = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoading(true);
      }
      setLoadError(null);

      try {
        const result = await fetchMyBookingsPage({
          page,
          limit: BOOKINGS_PAGE_SIZE,
        });
        setBookings(result.bookings);
        setMeta(result.meta);
      } catch (err) {
        if (!silent) {
          setLoadError(
            getApiErrorMessage(err, "Unable to load your booking history.")
          );
        }
      } finally {
        if (!silent) {
          setIsLoading(false);
        }
      }
    },
    [page]
  );

  useEffect(() => {
    void loadBookings(false);
  }, [loadBookings]);

  const confirmedBookings = useMemo(
    () => bookings.filter((b) => b.status === "CONFIRMED"),
    [bookings]
  );

  const cancelledBookings = useMemo(
    () => bookings.filter((b) => b.status === "CANCELLED"),
    [bookings]
  );

  async function handleConfirmCancellation() {
    if (!pendingCancel) {
      return;
    }

    const target = pendingCancel;
    setIsCancelling(true);
    setActionError(null);
    setSuccessNotice(null);

    try {
      await cancelBooking(target.id);
      await loadBookings(true);

      let availabilityMessage = `${target.tickets} ${
        target.tickets === 1 ? "ticket" : "tickets"
      } restored.`;

      try {
        const refreshedEvent = await fetchEventById(target.eventId);
        availabilityMessage = `${refreshedEvent.name} now has ${refreshedEvent.availableSeats} of ${refreshedEvent.totalSeats} seats available.`;
      } catch {
        // Event details refresh is informational; cancellation already succeeded.
      }

      setSuccessNotice(
        `Booking ${target.id} cancelled successfully. ${availabilityMessage}`
      );
      setPendingCancel(null);
    } catch (err) {
      setActionError(
        getApiErrorMessage(err, "Unable to cancel this booking.")
      );
      setPendingCancel(null);
      await loadBookings(true);
    } finally {
      setIsCancelling(false);
    }
  }

  return (
    <section className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Review your confirmed tickets and cancelled reservations.
          </p>
        </div>

        <Link to="/events">
          <Button variant="secondary" size="sm">
            Browse Upcoming Events
          </Button>
        </Link>
      </div>

      {actionError && (
        <ErrorAlert title="Cancellation failed" message={actionError} />
      )}

      {successNotice && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900"
        >
          <span>{successNotice}</span>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Dismiss notice"
            onClick={() => setSuccessNotice(null)}
          >
            Dismiss
          </Button>
        </div>
      )}

      {isLoading ? (
        <LoadingSpinner fullPage label="Loading your bookings..." />
      ) : loadError ? (
        <ErrorAlert
          title="Could not load bookings"
          message={loadError}
          onRetry={() => void loadBookings(false)}
        />
      ) : bookings.length === 0 ? (
        <EmptyState
          title="No bookings yet"
          description="You haven't booked any event tickets yet. Explore upcoming events to reserve your seats."
          action={
            <Link to="/events">
              <Button variant="primary">Explore Events</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-8">
          <section aria-labelledby="confirmed-bookings-heading" className="space-y-4">
            <div className="flex items-center gap-2">
              <h2
                id="confirmed-bookings-heading"
                className="text-lg font-semibold text-slate-900"
              >
                Confirmed Bookings
              </h2>
              <Badge tone="emerald">{confirmedBookings.length}</Badge>
            </div>

            {confirmedBookings.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
                You have no active confirmed bookings.
              </p>
            ) : (
              <div className="space-y-4">
                {confirmedBookings.map((booking) => (
                  <BookingCard
                    key={booking.id}
                    booking={booking}
                    onRequestCancel={(selected) => setPendingCancel(selected)}
                  />
                ))}
              </div>
            )}
          </section>

          <section aria-labelledby="cancelled-bookings-heading" className="space-y-4">
            <div className="flex items-center gap-2">
              <h2
                id="cancelled-bookings-heading"
                className="text-lg font-semibold text-slate-900"
              >
                Cancelled Bookings
              </h2>
              <Badge tone="neutral">{cancelledBookings.length}</Badge>
            </div>

            {cancelledBookings.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
                No cancelled bookings.
              </p>
            ) : (
              <div className="space-y-4">
                {cancelledBookings.map((booking) => (
                  <BookingCard key={booking.id} booking={booking} />
                ))}
              </div>
            )}
          </section>

          {meta.totalPages > 1 && (
            <Pagination
              page={meta.page}
              totalPages={meta.totalPages}
              total={meta.total}
              itemLabel="bookings"
              onPageChange={(nextPage) => setPage(nextPage)}
            />
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(pendingCancel)}
        title="Cancel this booking?"
        description={
          pendingCancel
            ? `Are you sure you want to cancel ${pendingCancel.tickets} ${
                pendingCancel.tickets === 1 ? "ticket" : "tickets"
              } for "${pendingCancel.event?.name ?? "this event"}"? The seats will be released back to the event.`
            : ""
        }
        confirmLabel="Yes, Cancel Booking"
        cancelLabel="Keep Booking"
        isConfirming={isCancelling}
        onConfirm={() => void handleConfirmCancellation()}
        onCancel={() => {
          if (!isCancelling) {
            setPendingCancel(null);
          }
        }}
      />
    </section>
  );
}
