import { appEnv } from "../../utils/env";

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:px-6">
        <p>
          &copy; {year} {appEnv.appName}. Event Ticket Booking System.
        </p>
        <p>Built with React, TypeScript, Vite &amp; Tailwind CSS.</p>
      </div>
    </footer>
  );
}
