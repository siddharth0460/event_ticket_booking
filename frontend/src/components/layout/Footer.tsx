import { Link } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { appEnv } from "../../utils/env";

const footerLinkClass =
  "inline-block rounded text-sm text-slate-300 transition-colors hover:text-white active:text-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900";

export function Footer() {
  const { isAuthenticated } = useAuth();

  return (
    <footer className="border-t border-slate-800 bg-slate-900 text-slate-300">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="space-y-3 md:col-span-5">
            <div className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white shadow-xs">
                EP
              </span>
              <span>{appEnv.appName}</span>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-slate-400">
              Discover events. Book your experience.
            </p>
          </div>

          <div className="md:col-span-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Quick Links
            </h2>
            <nav aria-label="Footer navigation" className="mt-3 flex flex-col gap-2.5">
              <Link to="/" className={footerLinkClass}>
                Home
              </Link>
              <Link to="/events" className={footerLinkClass}>
                Explore Events
              </Link>
              <Link to="/bookings" className={footerLinkClass}>
                My Bookings
              </Link>
            </nav>
          </div>

          <div className="md:col-span-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Account
            </h2>
            {isAuthenticated ? (
              <p className="mt-3 max-w-xs text-sm leading-relaxed text-slate-400">
                Manage your reservations anytime or browse upcoming live events.
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-transparent px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 hover:text-white active:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-indigo-500 active:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
                >
                  Create Account
                </Link>
              </div>
            )}
          </div>
        </div>

        <div className="mt-8 border-t border-slate-800 pt-6 text-xs text-slate-400">
          <p>&copy; 2026 {appEnv.appName}. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
