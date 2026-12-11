import { useId, useState, type InputHTMLAttributes } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
  showPasswordToggle?: boolean;
}

export function Input({
  label,
  error,
  hint,
  id,
  type = "text",
  showPasswordToggle = false,
  className = "",
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const [isRevealed, setIsRevealed] = useState(false);

  const canTogglePassword = showPasswordToggle && type === "password";
  const resolvedType = canTogglePassword && isRevealed ? "text" : type;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={inputId}
        className="text-sm font-medium text-slate-700"
      >
        {label}
      </label>

      <div className="relative">
        <input
          id={inputId}
          type={resolvedType}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-500 transition focus:outline-none focus:ring-2 ${
            canTogglePassword ? "pr-16" : ""
          } ${
            error
              ? "border-rose-500 focus:border-rose-500 focus:ring-rose-200"
              : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-200"
          } disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 ${className}`}
          {...rest}
        />

        {canTogglePassword && (
          <button
            type="button"
            onClick={() => setIsRevealed((prev) => !prev)}
            aria-label={isRevealed ? "Hide secret value" : "Show secret value"}
            aria-pressed={isRevealed}
            className="absolute inset-y-0 right-0 flex items-center rounded-r-lg px-3 text-xs font-semibold text-slate-600 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            {isRevealed ? "Hide" : "Show"}
          </button>
        )}
      </div>

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-slate-600">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
