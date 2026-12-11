import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "../components/common/Badge";
import { Button } from "../components/common/Button";
import { ErrorAlert } from "../components/common/ErrorAlert";
import { LoadingSpinner } from "../components/common/LoadingSpinner";
import { fetchApiHealth, type HealthCheckResult } from "../services/healthService";
import { getApiErrorMessage } from "../utils/errorParser";

export function HomePage() {
  const [health, setHealth] = useState<HealthCheckResult | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchApiHealth();
      setHealth(result);
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to reach the booking API."));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  return (
    <section className="space-y-8">
      <div className="rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-700 to-slate-900 px-6 py-12 text-white shadow-lg sm:px-10">
        <Badge tone="indigo" className="bg-white/15 text-white ring-white/25">
          Event Ticket Booking Platform
        </Badge>
        <h1 className="mt-4 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
          Discover upcoming live events and reserve seats with confidence.
        </h1>
        <p className="mt-3 max-w-xl text-sm text-indigo-100 sm:text-base">
          Browse concerts, conferences, and workshops with real-time seat
          availability and instant booking confirmation.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/events">
            <Button variant="secondary" size="lg">
              Browse Upcoming Events
            </Button>
          </Link>
          <Link to="/register">
            <Button
              variant="ghost"
              size="lg"
              className="border border-white/25 text-white hover:bg-white/10"
            >
              Create Account
            </Button>
          </Link>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-slate-900">
            Backend API Connectivity
          </h2>
          {health && <Badge tone="emerald">Connected</Badge>}
        </div>

        <div className="mt-4">
          {isLoading ? (
            <LoadingSpinner label="Checking API health..." />
          ) : error ? (
            <ErrorAlert
              title="API Connection Error"
              message={error}
              onRetry={() => void loadHealth()}
            />
          ) : health ? (
            <p className="text-sm text-slate-600">
              Status: <span className="font-semibold text-slate-900">{health.status}</span>{" "}
              — {health.message}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
