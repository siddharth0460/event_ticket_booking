import { useEffect, useState, type FormEvent } from "react";
import type { EventItem } from "../../types/api.types";
import { getApiErrorMessage } from "../../utils/errorParser";
import { Button } from "../common/Button";
import { ErrorAlert } from "../common/ErrorAlert";
import { Input } from "../common/Input";

export interface AddSeatsModalProps {
  event: EventItem | null;
  onClose: () => void;
  onConfirmAddSeats: (eventId: string, additionalSeats: number) => Promise<void>;
}

export function AddSeatsModal({
  event,
  onClose,
  onConfirmAddSeats,
}: AddSeatsModalProps) {
  const [seatsInput, setSeatsInput] = useState<string>("25");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isConfirmStep, setIsConfirmStep] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (event) {
      setSeatsInput("25");
      setValidationError(null);
      setApiError(null);
      setIsConfirmStep(false);
      setIsSubmitting(false);
    }
  }, [event]);

  if (!event) {
    return null;
  }

  const parsedSeats = Number(seatsInput);
  const isValidSeats =
    seatsInput.trim() !== "" &&
    Number.isInteger(parsedSeats) &&
    parsedSeats >= 1;

  function handleReviewSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setApiError(null);

    if (!isValidSeats) {
      setValidationError("Additional seats must be a positive whole number");
      return;
    }

    setValidationError(null);
    setIsConfirmStep(true);
  }

  async function handleConfirm() {
    if (!event || !isValidSeats) {
      return;
    }

    setApiError(null);
    setIsSubmitting(true);
    try {
      await onConfirmAddSeats(event.id, parsedSeats);
    } catch (err) {
      setApiError(getApiErrorMessage(err, "Failed to add seats."));
      setIsConfirmStep(false);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-seats-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <h2
          id="add-seats-modal-title"
          className="text-lg font-bold text-slate-900"
        >
          Add Seats — {event.name}
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Current capacity: {event.availableSeats} available /{" "}
          {event.totalSeats} total seats.
        </p>

        {apiError && (
          <div className="mt-4">
            <ErrorAlert title="Could not add seats" message={apiError} />
          </div>
        )}

        {!isConfirmStep ? (
          <form noValidate onSubmit={handleReviewSubmit} className="mt-5 space-y-4">
            <Input
              label="Additional seats"
              type="number"
              name="additionalSeats"
              min="1"
              step="1"
              value={seatsInput}
              onChange={(e) => {
                setSeatsInput(e.target.value);
                setValidationError(null);
              }}
              error={validationError ?? undefined}
            />

            {isValidSeats && (
              <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                New capacity preview:{" "}
                <span className="font-semibold text-slate-900">
                  {event.availableSeats + parsedSeats} available /{" "}
                  {event.totalSeats + parsedSeats} total seats
                </span>
              </p>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="secondary" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                Continue
              </Button>
            </div>
          </form>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-950">
              Confirm adding{" "}
              <span className="font-bold">{parsedSeats}</span> seats to{" "}
              <span className="font-semibold">{event.name}</span>? Existing
              bookings will not be affected.
            </div>

            <div className="flex justify-end gap-3">
              <Button
                variant="secondary"
                size="sm"
                disabled={isSubmitting}
                onClick={() => setIsConfirmStep(false)}
              >
                Back
              </Button>
              <Button
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
                onClick={() => void handleConfirm()}
              >
                {isSubmitting ? "Adding seats..." : "Confirm Add Seats"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
