import axios from "axios";
import { useRef, useState, type FormEvent } from "react";
import { bookTickets } from "../../services/bookingService";
import type { BookingItem, EventItem } from "../../types/api.types";
import { getApiErrorMessage } from "../../utils/errorParser";
import { formatCurrency } from "../../utils/formatters";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";
import { ErrorAlert } from "../common/ErrorAlert";
import { Input } from "../common/Input";

export interface BookingPanelProps {
  event: EventItem;
  onBookingSuccess?: (booking: BookingItem) => Promise<void> | void;
  onConflictRefresh?: () => Promise<void> | void;
}

function parseQuantity(raw: string): number | null {
  if (!raw.trim()) {
    return null;
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    return null;
  }
  return num;
}

function getQuantityError(raw: string, availableSeats: number): string | null {
  const qty = parseQuantity(raw);
  if (qty === null) {
    return "Enter a valid ticket quantity";
  }
  if (!Number.isInteger(qty)) {
    return "Ticket quantity must be a whole number";
  }
  if (qty < 1) {
    return "Minimum ticket quantity is 1";
  }
  if (qty > availableSeats) {
    return availableSeats === 1
      ? "Only 1 seat is currently available"
      : `Only ${availableSeats} seats are currently available`;
  }
  return null;
}

function createIdempotencyKey(): string {
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `bkg-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function BookingPanel({
  event,
  onBookingSuccess,
  onConflictRefresh,
}: BookingPanelProps) {
  const [quantityInput, setQuantityInput] = useState<string>("1");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingItem | null>(
    null
  );
  const pendingAttemptRef = useRef<{
    eventId: string;
    tickets: number;
    key: string;
  } | null>(null);

  const hasStarted = new Date(event.eventDate).getTime() <= Date.now();
  const isSoldOut = event.availableSeats <= 0;
  const isBookingDisabled = hasStarted || isSoldOut;

  const quantityError = isBookingDisabled
    ? null
    : getQuantityError(quantityInput, event.availableSeats);

  const parsedQty = parseQuantity(quantityInput);
  const validQtyForEstimate =
    parsedQty !== null && Number.isInteger(parsedQty) && parsedQty >= 1
      ? parsedQty
      : 0;

  const estimatedTotal =
    (Math.round(event.ticketPrice * 100) * validQtyForEstimate) / 100;

  function adjustQuantity(delta: number) {
    pendingAttemptRef.current = null;
    setBookingError(null);
    setConfirmedBooking(null);
    const current = parsedQty && Number.isInteger(parsedQty) ? parsedQty : 1;
    const next = Math.min(
      Math.max(1, current + delta),
      Math.max(1, event.availableSeats)
    );
    setQuantityInput(String(next));
  }

  async function handleConfirmBooking(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isSubmitting || isBookingDisabled || quantityError || parsedQty === null) {
      return;
    }

    const reusableAttempt =
      pendingAttemptRef.current &&
      pendingAttemptRef.current.eventId === event.id &&
      pendingAttemptRef.current.tickets === parsedQty
        ? pendingAttemptRef.current
        : null;

    const idempotencyKey = reusableAttempt?.key ?? createIdempotencyKey();
    pendingAttemptRef.current = {
      eventId: event.id,
      tickets: parsedQty,
      key: idempotencyKey,
    };

    setBookingError(null);
    setConfirmedBooking(null);
    setIsSubmitting(true);

    try {
      const booking = await bookTickets(event.id, parsedQty, idempotencyKey);
      pendingAttemptRef.current = null;
      setConfirmedBooking(booking);
      if (onBookingSuccess) {
        await onBookingSuccess(booking);
      }
    } catch (err) {
      if (
        axios.isAxiosError(err) &&
        err.response &&
        err.response.status >= 400 &&
        err.response.status < 500
      ) {
        // Definitive 4xx rejection means the request was not committed; use a fresh key next time.
        pendingAttemptRef.current = null;
      }

      setBookingError(
        getApiErrorMessage(err, "Unable to complete your booking.")
      );

      if (
        axios.isAxiosError(err) &&
        (err.response?.status === 409 || err.response?.status === 400) &&
        onConflictRefresh
      ) {
        await onConflictRefresh();
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <aside
      aria-label="Ticket booking panel"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Ticket Price
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">
            {event.ticketPrice === 0
              ? "Free"
              : formatCurrency(event.ticketPrice)}
          </p>
        </div>

        {hasStarted ? (
          <Badge tone="amber">Event Started</Badge>
        ) : isSoldOut ? (
          <Badge tone="rose">Sold Out</Badge>
        ) : (
          <Badge tone="emerald">
            {event.availableSeats} of {event.totalSeats} seats left
          </Badge>
        )}
      </div>

      {hasStarted && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900"
        >
          This event has already started or passed. Ticket booking is closed.
        </div>
      )}

      {!hasStarted && isSoldOut && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
        >
          This event is currently sold out. Check back later if seats are added
          or released.
        </div>
      )}

      {bookingError && (
        <div className="mt-4">
          <ErrorAlert title="Booking failed" message={bookingError} />
        </div>
      )}

      {confirmedBooking && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold">Booking Confirmed!</p>
            <Badge tone="emerald">{confirmedBooking.status}</Badge>
          </div>
          <p className="mt-1 text-emerald-800">
            Reserved{" "}
            <span className="font-semibold">{confirmedBooking.tickets}</span>{" "}
            {confirmedBooking.tickets === 1 ? "ticket" : "tickets"} for{" "}
            <span className="font-semibold">
              {formatCurrency(
                confirmedBooking.totalPrice,
                confirmedBooking.totalPriceCents
              )}
            </span>
            .
          </p>
          <p className="mt-1 text-xs text-emerald-700">
            Reference ID: {confirmedBooking.id}
          </p>
        </div>
      )}

      <form noValidate onSubmit={handleConfirmBooking} className="mt-5 space-y-4">
        <div className="flex items-end gap-2">
          <Button
            type="button"
            variant="secondary"
            size="md"
            aria-label="Decrease ticket quantity"
            disabled={isBookingDisabled || isSubmitting || validQtyForEstimate <= 1}
            onClick={() => adjustQuantity(-1)}
          >
            -
          </Button>

          <div className="flex-1">
            <Input
              label="Ticket quantity"
              type="number"
              name="tickets"
              min={1}
              max={Math.max(1, event.availableSeats)}
              step={1}
              disabled={isBookingDisabled || isSubmitting}
              value={quantityInput}
              onChange={(e) => {
                pendingAttemptRef.current = null;
                setQuantityInput(e.target.value);
                setBookingError(null);
                setConfirmedBooking(null);
              }}
              error={quantityError ?? undefined}
            />
          </div>

          <Button
            type="button"
            variant="secondary"
            size="md"
            aria-label="Increase ticket quantity"
            disabled={
              isBookingDisabled ||
              isSubmitting ||
              validQtyForEstimate >= event.availableSeats
            }
            onClick={() => adjustQuantity(1)}
          >
            +
          </Button>
        </div>

        <div className="rounded-xl bg-slate-50 p-4">
          <div className="flex items-center justify-between text-sm text-slate-600">
            <span>Estimated total</span>
            <span
              data-testid="estimated-total"
              className="text-lg font-bold tabular-nums text-slate-900"
            >
              {formatCurrency(estimatedTotal)}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Final seat availability and total price are confirmed by the server
            at checkout.
          </p>
        </div>

        <Button
          type="submit"
          size="lg"
          isLoading={isSubmitting}
          disabled={isBookingDisabled || Boolean(quantityError)}
          className="w-full"
        >
          {isSubmitting
            ? "Confirming booking..."
            : hasStarted
              ? "Booking Closed"
              : isSoldOut
                ? "Sold Out"
                : "Confirm Booking"}
        </Button>
      </form>
    </aside>
  );
}
