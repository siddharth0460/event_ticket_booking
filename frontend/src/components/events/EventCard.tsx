import type { EventItem } from "../../types/api.types";
import { formatCurrency, formatEventDate } from "../../utils/formatters";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";

export interface EventCardProps {
  event: EventItem;
  onSelect?: (event: EventItem) => void;
}

export function EventCard({ event, onSelect }: EventCardProps) {
  const isSoldOut = event.availableSeats <= 0;
  const priceLabel =
    event.ticketPrice === 0 ? "Free" : formatCurrency(event.ticketPrice);
  const seatRatio =
    event.totalSeats > 0
      ? Math.min(100, Math.max(0, (event.availableSeats / event.totalSeats) * 100))
      : 0;
  const isLowSeats = !isSoldOut && seatRatio <= 20;

  return (
    <article
      className={`group flex flex-col justify-between rounded-2xl border p-5 shadow-xs transition ${
        isSoldOut
          ? "border-slate-200 bg-slate-50/90"
          : "border-slate-200 bg-white hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
      }`}
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="indigo">{event.category}</Badge>
            {isSoldOut ? (
              <Badge tone="rose">Sold Out</Badge>
            ) : isLowSeats ? (
              <Badge tone="amber">Limited Seats</Badge>
            ) : null}
          </div>
          <span className="font-mono text-xs font-medium text-slate-500">
            {event.eventCode}
          </span>
        </div>

        <h3 className="mt-3 line-clamp-2 text-lg font-semibold text-slate-900 group-hover:text-indigo-700">
          {event.name}
        </h3>

        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600">
          {event.description}
        </p>

        <dl className="mt-4 space-y-2 text-sm text-slate-600">
          <div className="flex items-center justify-between gap-3">
            <dt className="shrink-0 font-medium text-slate-500">Date</dt>
            <dd className="text-right font-medium text-slate-800">
              {formatEventDate(event.eventDate)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="shrink-0 font-medium text-slate-500">Venue</dt>
            <dd className="min-w-0 truncate font-medium text-slate-800">
              {event.venue}
            </dd>
          </div>
        </dl>

        <div className="mt-4">
          <div
            aria-hidden="true"
            className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
          >
            <div
              className={`h-full rounded-full transition-all ${
                isSoldOut
                  ? "bg-rose-400"
                  : isLowSeats
                    ? "bg-amber-500"
                    : "bg-emerald-500"
              }`}
              style={{ width: `${seatRatio}%` }}
            />
          </div>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <div className="min-w-0">
          <p className="text-lg font-bold tabular-nums text-slate-900">
            {priceLabel}
          </p>
          <p
            className={`text-xs font-medium tabular-nums ${
              isSoldOut
                ? "text-rose-700"
                : isLowSeats
                  ? "text-amber-700"
                  : "text-emerald-700"
            }`}
          >
            {isSoldOut
              ? "Sold out (0 seats left)"
              : `${event.availableSeats} / ${event.totalSeats} seats left`}
          </p>
        </div>

        {onSelect && (
          <Button
            size="sm"
            variant={isSoldOut ? "secondary" : "primary"}
            disabled={isSoldOut}
            className="shrink-0"
            onClick={() => onSelect(event)}
          >
            {isSoldOut ? "Sold Out" : "View Event"}
          </Button>
        )}
      </div>
    </article>
  );
}
