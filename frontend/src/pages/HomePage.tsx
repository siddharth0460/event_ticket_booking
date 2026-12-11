import { Link } from "react-router-dom";
import { Button } from "../components/common/Button";
import { useAuth } from "../hooks/useAuth";

const platformHighlights = [
  {
    title: "Real-Time Seat Availability",
    description:
      "Browse concerts, conferences, and workshops with live remaining seat counts before you book.",
  },
  {
    title: "Instant Confirmation",
    description:
      "Select your ticket quantity, review your exact total upfront, and receive an immediate booking reference.",
  },
  {
    title: "Flexible Cancellation",
    description:
      "Manage upcoming plans from My Bookings and release seats back automatically before an event begins.",
  },
];

export function HomePage() {
  const { isAuthenticated, isAdmin, user } = useAuth();

  return (
    <div className="space-y-12">
      <section className="rounded-3xl border border-slate-200 bg-white px-6 py-12 shadow-xs sm:px-10 sm:py-16">
        <div className="max-w-2xl">
          <span className="inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-200">
            Live Events &amp; Ticketing
          </span>

          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            {isAuthenticated && user
              ? `Welcome back, ${user.name.split(" ")[0]}. Find your next live experience.`
              : "Discover upcoming events and reserve your seats with confidence."}
          </h1>

          <p className="mt-4 text-base leading-relaxed text-slate-600">
            Explore upcoming concerts, workshops, conferences, and festivals.
            Check live ticket availability, lock in your price at checkout, and
            manage your bookings in one place.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            {isAuthenticated ? (
              <>
                <Link to="/events">
                  <Button variant="primary" size="lg">
                    Browse Upcoming Events
                  </Button>
                </Link>
                <Link to={isAdmin ? "/admin" : "/bookings"}>
                  <Button variant="secondary" size="lg">
                    {isAdmin ? "Open Admin Dashboard" : "View My Bookings"}
                  </Button>
                </Link>
              </>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="primary" size="lg">
                    Sign In to Browse Events
                  </Button>
                </Link>
                <Link to="/register">
                  <Button variant="secondary" size="lg">
                    Create Free Account
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      <section aria-label="Platform highlights" className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {platformHighlights.map((item) => (
          <div
            key={item.title}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
          >
            <h2 className="text-base font-semibold text-slate-900">
              {item.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {item.description}
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}
