import { useEffect, useState, type FormEvent } from "react";
import type { EventMutationPayload } from "../../services/eventService";
import type { EventCategory, EventItem } from "../../types/api.types";
import { getApiErrorMessage } from "../../utils/errorParser";
import { Button } from "../common/Button";
import { ErrorAlert } from "../common/ErrorAlert";
import { Input } from "../common/Input";

const EVENT_CATEGORIES: EventCategory[] = [
  "CONCERT",
  "CONFERENCE",
  "WORKSHOP",
  "SPORTS",
  "THEATER",
  "COMEDY",
  "FESTIVAL",
  "NETWORKING",
  "OTHER",
];

interface FormValues {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  description: string;
  eventDate: string;
  ticketPrice: string;
  totalSeats: string;
}

type FormErrors = Partial<Record<keyof FormValues, string>>;

function toDateTimeLocalValue(iso?: string): string {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function buildInitialValues(event: EventItem | null): FormValues {
  if (!event) {
    return {
      eventCode: "",
      name: "",
      venue: "",
      category: "CONFERENCE",
      description: "",
      eventDate: "",
      ticketPrice: "0",
      totalSeats: "100",
    };
  }

  return {
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    description: event.description,
    eventDate: toDateTimeLocalValue(event.eventDate),
    ticketPrice: String(event.ticketPrice),
    totalSeats: String(event.totalSeats),
  };
}

function validateEventForm(values: FormValues): FormErrors {
  const errors: FormErrors = {};

  if (values.eventCode.trim().length < 2) {
    errors.eventCode = "Event code must be at least 2 characters";
  }
  if (values.name.trim().length < 2) {
    errors.name = "Event name must be at least 2 characters";
  }
  if (values.venue.trim().length < 2) {
    errors.venue = "Venue must be at least 2 characters";
  }
  if (values.description.trim().length < 5) {
    errors.description = "Description must be at least 5 characters";
  }

  const parsedDate = new Date(values.eventDate);
  if (!values.eventDate || Number.isNaN(parsedDate.getTime())) {
    errors.eventDate = "Valid event date and time is required";
  } else if (parsedDate.getTime() <= Date.now()) {
    errors.eventDate = "Event date must be in the future";
  }

  const price = Number(values.ticketPrice);
  if (values.ticketPrice.trim() === "" || !Number.isFinite(price) || price < 0) {
    errors.ticketPrice = "Ticket price cannot be negative";
  } else if (Math.abs(Math.round(price * 100) - price * 100) >= 1e-6) {
    errors.ticketPrice = "Ticket price can have at most 2 decimal places";
  }

  const seats = Number(values.totalSeats);
  if (
    values.totalSeats.trim() === "" ||
    !Number.isInteger(seats) ||
    seats < 1
  ) {
    errors.totalSeats = "Total seats must be a positive whole number";
  }

  return errors;
}

export interface EventFormModalProps {
  isOpen: boolean;
  initialEvent: EventItem | null;
  onClose: () => void;
  onSubmit: (payload: EventMutationPayload) => Promise<void>;
}

export function EventFormModal({
  isOpen,
  initialEvent,
  onClose,
  onSubmit,
}: EventFormModalProps) {
  const isEditing = Boolean(initialEvent);

  const [values, setValues] = useState<FormValues>(() =>
    buildInitialValues(initialEvent)
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setValues(buildInitialValues(initialEvent));
      setErrors({});
      setApiError(null);
    }
  }, [isOpen, initialEvent]);

  if (!isOpen) {
    return null;
  }

  function updateField<K extends keyof FormValues>(
    field: K,
    value: FormValues[K]
  ) {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setApiError(null);

    const validationErrors = validateEventForm(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    const payload: EventMutationPayload = {
      eventCode: values.eventCode.trim().toUpperCase(),
      name: values.name.trim(),
      venue: values.venue.trim(),
      category: values.category,
      description: values.description.trim(),
      eventDate: new Date(values.eventDate).toISOString(),
      ticketPrice: Number(values.ticketPrice),
      totalSeats: Number(values.totalSeats),
    };

    setIsSubmitting(true);
    try {
      await onSubmit(payload);
    } catch (err) {
      setApiError(getApiErrorMessage(err, "Failed to save event."));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-form-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <h2
            id="event-form-modal-title"
            className="text-xl font-bold text-slate-900"
          >
            {isEditing ? "Edit Event" : "Create New Event"}
          </h2>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Close event form"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Close
          </Button>
        </div>

        {apiError && (
          <div className="mt-4">
            <ErrorAlert title="Unable to save event" message={apiError} />
          </div>
        )}

        <form noValidate onSubmit={handleFormSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Event code"
              name="eventCode"
              placeholder="EVT-2027-001"
              value={values.eventCode}
              onChange={(e) => updateField("eventCode", e.target.value)}
              error={errors.eventCode}
            />

            <Input
              label="Event name"
              name="name"
              placeholder="Architecture Summit"
              value={values.name}
              onChange={(e) => updateField("name", e.target.value)}
              error={errors.name}
            />

            <Input
              label="Venue"
              name="venue"
              placeholder="Bengaluru Convention Centre"
              value={values.venue}
              onChange={(e) => updateField("venue", e.target.value)}
              error={errors.venue}
            />

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="event-category"
                className="text-sm font-medium text-slate-700"
              >
                Category
              </label>
              <select
                id="event-category"
                name="category"
                value={values.category}
                onChange={(e) =>
                  updateField("category", e.target.value as EventCategory)
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
              >
                {EVENT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <Input
              label="Event date & time"
              type="datetime-local"
              name="eventDate"
              value={values.eventDate}
              onChange={(e) => updateField("eventDate", e.target.value)}
              error={errors.eventDate}
            />

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Ticket price ($)"
                type="number"
                name="ticketPrice"
                min="0"
                step="0.01"
                value={values.ticketPrice}
                onChange={(e) => updateField("ticketPrice", e.target.value)}
                error={errors.ticketPrice}
              />

              <Input
                label="Total seats"
                type="number"
                name="totalSeats"
                min="1"
                step="1"
                value={values.totalSeats}
                onChange={(e) => updateField("totalSeats", e.target.value)}
                error={errors.totalSeats}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="event-description"
              className="text-sm font-medium text-slate-700"
            >
              Description
            </label>
            <textarea
              id="event-description"
              name="description"
              rows={3}
              placeholder="Describe the event schedule, speakers, or highlights..."
              value={values.description}
              onChange={(e) => updateField("description", e.target.value)}
              aria-invalid={errors.description ? true : undefined}
              className={`w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                errors.description
                  ? "border-rose-500 focus:border-rose-500 focus:ring-rose-200"
                  : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-200"
              }`}
            />
            {errors.description && (
              <p role="alert" className="text-xs font-medium text-rose-600">
                {errors.description}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <Button
              variant="secondary"
              size="md"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" size="md" isLoading={isSubmitting}>
              {isSubmitting
                ? isEditing
                  ? "Saving..."
                  : "Creating..."
                : isEditing
                  ? "Save Changes"
                  : "Create Event"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
