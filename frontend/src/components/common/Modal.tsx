import { useEffect, type MouseEvent, type ReactNode } from "react";

export interface ModalProps {
  isOpen: boolean;
  titleId: string;
  maxWidthClass?: "max-w-md" | "max-w-lg" | "max-w-xl" | "max-w-2xl";
  isBusy?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Accessible dialog backdrop + container with Escape-key dismissal,
 * backdrop click dismissal (unless busy), and mobile viewport scrolling.
 */
export function Modal({
  isOpen,
  titleId,
  maxWidthClass = "max-w-lg",
  isBusy = false,
  onClose,
  children,
}: ModalProps) {
  useEffect(() => {
    if (!isOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isBusy) {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, isBusy, onClose]);

  if (!isOpen) {
    return null;
  }

  function handleBackdropClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !isBusy) {
      onClose();
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
    >
      <div
        className={`max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl ${maxWidthClass}`}
      >
        {children}
      </div>
    </div>
  );
}
