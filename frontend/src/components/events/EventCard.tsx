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

  return (
    <article
      className={`group flex flex-col justify-between rounded-2xl border p-5 shadow-xs transition ${
        isSoldOut
          ? "border-slate-200 bg-slate-50/75"
          : "border-slate-200 bg-white hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge tone="indigo">{event.category}</Badge>
            {isSoldOut && <Badge tone="rose">Sold Out</Badge>}
          </div>
          <span className="text-xs font-medium text-slate-400">
            {event.eventCode}
          </span>
        </div>

        <h3 className="mt-3 line-clamp-2 text-lg font-semibold text-slate-900 group-hover:text-indigo-600">
          {event.name}
        </h3>

        <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">
          {event.description}
        </p>

        <dl className="mt-4 space-y-1.5 text-sm text-slate-600">
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-400">Date</dt>
            <dd className="font-medium text-slate-700">
              {formatEventDate(event.eventDate)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-400">Venue</dt>
            <dd className="truncate font-medium text-slate-700">
              {event.venue}
            </dd>
          </div>
        </dl>
      </div>

      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
        <div>
          <p className="text-lg font-bold text-slate-900">{priceLabel}</p>
          <p
            className={`text-xs font-medium ${
              isSoldOut ? "text-rose-600" : "text-emerald-600"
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
            onClick={() => onSelect(event)}
          >
            {isSoldOut ? "Sold Out" : "View Event"}
          </Button>
        )}
      </div>
    </article>
  );
}
