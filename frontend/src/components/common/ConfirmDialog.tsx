import { Button } from "./Button";
import { Modal } from "./Modal";

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmVariant?: "danger" | "primary";
  isConfirming?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  isOpen,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  confirmVariant = "danger",
  isConfirming = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      isOpen={isOpen}
      titleId="confirm-dialog-title"
      maxWidthClass="max-w-md"
      isBusy={isConfirming}
      onClose={onCancel}
    >
      <h2
        id="confirm-dialog-title"
        className="text-lg font-semibold text-slate-900"
      >
        {title}
      </h2>
      <p className="mt-2 text-sm text-slate-600">{description}</p>

      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <Button
          variant="secondary"
          size="sm"
          disabled={isConfirming}
          onClick={onCancel}
        >
          {cancelLabel}
        </Button>
        <Button
          variant={confirmVariant}
          size="sm"
          isLoading={isConfirming}
          onClick={onConfirm}
        >
          {isConfirming ? "Processing..." : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
