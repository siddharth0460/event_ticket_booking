import type { BookingItem } from "../../types/api.types";
import { formatCurrency, formatEventDate } from "../../utils/formatters";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";

export interface BookingCardProps {
  booking: BookingItem;
  onRequestCancel?: (booking: BookingItem) => void;
}

export function BookingCard({ booking, onRequestCancel }: BookingCardProps) {
  const isConfirmed = booking.status === "CONFIRMED";
  const eventDateIso = booking.event?.eventDate;
  const hasEventStarted = eventDateIso
    ? new Date(eventDateIso).getTime() <= Date.now()
    : false;

  return (
    <article
      className={`rounded-2xl border border-slate-200 border-l-4 bg-white p-5 shadow-xs ${
        isConfirmed ? "border-l-emerald-500" : "border-l-slate-300"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="min-w-0">
          <p className="break-all font-mono text-xs font-medium text-slate-500">
            Booking ID: {booking.id}
          </p>
          <h3 className="mt-1 text-lg font-semibold text-slate-900">
            {booking.event?.name ?? "Event"}
          </h3>
          <p className="mt-0.5 text-sm text-slate-600">
            {booking.event?.venue ?? "Venue unavailable"}
          </p>
        </div>

        <Badge tone={isConfirmed ? "emerald" : "neutral"}>
          {booking.status}
        </Badge>
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Event Date
          </dt>
          <dd className="mt-0.5 font-medium text-slate-800">
            {eventDateIso ? formatEventDate(eventDateIso) : "TBD"}
          </dd>
        </div>

        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Ticket Quantity
          </dt>
          <dd className="mt-0.5 font-medium tabular-nums text-slate-800">
            {booking.tickets} {booking.tickets === 1 ? "ticket" : "tickets"}
          </dd>
        </div>

        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Total Price
          </dt>
          <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
            {formatCurrency(booking.totalPrice, booking.totalPriceCents)}
          </dd>
        </div>

        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Booked On
          </dt>
          <dd className="mt-0.5 font-medium text-slate-800">
            {formatEventDate(booking.bookedAt)}
          </dd>
        </div>
      </dl>

      {isConfirmed && onRequestCancel && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          {hasEventStarted ? (
            <p className="text-xs font-medium text-amber-800">
              Event has already started — cancellation is closed.
            </p>
          ) : (
            <p className="text-xs text-slate-600">
              Eligible for cancellation before event start.
            </p>
          )}

          <Button
            variant="danger"
            size="sm"
            disabled={hasEventStarted}
            onClick={() => onRequestCancel(booking)}
          >
            {hasEventStarted ? "Cancellation Closed" : "Cancel Booking"}
          </Button>
        </div>
      )}
    </article>
  );
}
