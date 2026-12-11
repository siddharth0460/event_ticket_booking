import type { EventItem } from "../../types/api.types";
import { formatCurrency, formatEventDate } from "../../utils/formatters";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";

export interface EventDetailModalProps {
  event: EventItem | null;
  onClose: () => void;
}

export function EventDetailModal({ event, onClose }: EventDetailModalProps) {
  if (!event) {
    return null;
  }

  const bookedSeats = event.totalSeats - event.availableSeats;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-detail-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Badge tone="indigo">{event.category}</Badge>
              <span className="text-xs font-medium text-slate-400">
                {event.eventCode}
              </span>
            </div>
            <h2
              id="event-detail-modal-title"
              className="mt-2 text-xl font-bold text-slate-900"
            >
              {event.name}
            </h2>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          {event.description}
        </p>

        <dl className="mt-5 grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 text-sm">
          <div>
            <dt className="text-xs font-medium uppercase text-slate-400">
              Venue
            </dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {event.venue}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-slate-400">
              Date &amp; Time
            </dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {formatEventDate(event.eventDate)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-slate-400">
              Ticket Price
            </dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {event.ticketPrice === 0
                ? "Free"
                : formatCurrency(event.ticketPrice)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase text-slate-400">
              Capacity
            </dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {event.availableSeats} available / {event.totalSeats} total (
              {bookedSeats} booked)
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
