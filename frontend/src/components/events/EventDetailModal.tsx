import type { EventItem } from "../../types/api.types";
import { formatCurrency, formatEventDate } from "../../utils/formatters";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

export interface EventDetailModalProps {
  event: EventItem | null;
  onClose: () => void;
}

export function EventDetailModal({ event, onClose }: EventDetailModalProps) {
  const bookedSeats = event ? event.totalSeats - event.availableSeats : 0;

  return (
    <Modal
      isOpen={Boolean(event)}
      titleId="event-detail-modal-title"
      maxWidthClass="max-w-lg"
      onClose={onClose}
    >
      {event && (
        <>
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="indigo">{event.category}</Badge>
                <span className="text-xs font-medium text-slate-500">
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

          <dl className="mt-5 grid grid-cols-1 gap-4 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Venue
              </dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {event.venue}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Date &amp; Time
              </dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {formatEventDate(event.eventDate)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Ticket Price
              </dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                {event.ticketPrice === 0
                  ? "Free"
                  : formatCurrency(event.ticketPrice)}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Capacity
              </dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-slate-900">
                {event.availableSeats} available / {event.totalSeats} total (
                {bookedSeats} booked)
              </dd>
            </div>
          </dl>
        </>
      )}
    </Modal>
  );
}
