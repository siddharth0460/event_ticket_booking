import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "../components/common/Button";
import { EmptyState } from "../components/common/EmptyState";
import { ErrorAlert } from "../components/common/ErrorAlert";
import { LoadingSpinner } from "../components/common/LoadingSpinner";
import { Pagination } from "../components/common/Pagination";
import { EventCard } from "../components/events/EventCard";
import {
  DEFAULT_EVENT_FILTERS,
  EventFilters,
  type EventFilterState,
} from "../components/events/EventFilters";
import { useAuth } from "../hooks/useAuth";
import { useDebounce } from "../hooks/useDebounce";
import { fetchEvents } from "../services/eventService";
import type { EventItem, PaginationMeta } from "../types/api.types";
import { getApiErrorMessage } from "../utils/errorParser";

const PAGE_LIMIT = 9;

function getFilterRangeError(filters: EventFilterState): string | null {
  if (
    filters.startDate &&
    filters.endDate &&
    filters.startDate > filters.endDate
  ) {
    return "Start date cannot be after end date.";
  }

  const hasMin = filters.minPrice !== "";
  const hasMax = filters.maxPrice !== "";
  const minVal = hasMin ? Number(filters.minPrice) : 0;
  const maxVal = hasMax ? Number(filters.maxPrice) : 0;

  if ((hasMin && minVal < 0) || (hasMax && maxVal < 0)) {
    return "Price filters cannot be negative.";
  }

  if (hasMin && hasMax && minVal > maxVal) {
    return "Minimum price cannot exceed maximum price.";
  }

  return null;
}

export function EventsDashboardPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  const [filters, setFilters] = useState<EventFilterState>(
    DEFAULT_EVENT_FILTERS
  );
  const [page, setPage] = useState<number>(1);
  const [reloadKey, setReloadKey] = useState<number>(0);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 0,
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const debouncedName = useDebounce(filters.name, 250);
  const debouncedVenue = useDebounce(filters.venue, 250);
  const debouncedMinPrice = useDebounce(filters.minPrice, 250);
  const debouncedMaxPrice = useDebounce(filters.maxPrice, 250);

  const effectiveFilters = useMemo<EventFilterState>(
    () => ({
      ...filters,
      name: debouncedName,
      venue: debouncedVenue,
      minPrice: debouncedMinPrice,
      maxPrice: debouncedMaxPrice,
    }),
    [filters, debouncedName, debouncedVenue, debouncedMinPrice, debouncedMaxPrice]
  );

  const rangeError = useMemo(() => getFilterRangeError(filters), [filters]);

  const handleFilterChange = useCallback(
    <K extends keyof EventFilterState>(
      field: K,
      value: EventFilterState[K]
    ) => {
      setFilters((prev) => ({ ...prev, [field]: value }));
      setPage(1);
    },
    []
  );

  const handleResetFilters = useCallback(() => {
    setFilters(DEFAULT_EVENT_FILTERS);
    setPage(1);
  }, []);

  useEffect(() => {
    if (rangeError) {
      return;
    }

    let isActive = true;
    setIsLoading(true);
    setError(null);

    fetchEvents({
      ...effectiveFilters,
      page,
      limit: PAGE_LIMIT,
    })
      .then((result) => {
        if (!isActive) return;
        setEvents(result.events);
        setMeta(result.meta);
      })
      .catch((err) => {
        if (!isActive) return;
        setError(
          getApiErrorMessage(err, "Unable to load upcoming events right now.")
        );
      })
      .finally(() => {
        if (isActive) {
          setIsLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [effectiveFilters, page, reloadKey, rangeError]);

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Upcoming Events
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Search concerts, conferences, and workshops by venue, category,
            date, or price.
          </p>
        </div>
        {!isLoading && !error && (
          <p className="text-sm font-medium tabular-nums text-slate-600">
            Showing {events.length} of {meta.total} upcoming events
          </p>
        )}
      </div>

      <EventFilters
        filters={filters}
        rangeError={rangeError}
        onChange={handleFilterChange}
        onReset={handleResetFilters}
      />

      {isLoading ? (
        <LoadingSpinner label="Loading upcoming events..." fullPage />
      ) : error ? (
        <div className="space-y-4">
          <ErrorAlert
            title="Could not load events"
            message={error}
            onRetry={() => setReloadKey((k) => k + 1)}
          />
          {!isAuthenticated && (
            <Link to="/login" className="inline-block">
              <Button variant="primary" size="sm">
                Sign In to Browse Events
              </Button>
            </Link>
          )}
        </div>
      ) : events.length === 0 ? (
        <EmptyState
          title="No upcoming events match your criteria"
          description="Try clearing or adjusting your search terms, category, date, or price filters."
          action={
            <Button variant="primary" onClick={handleResetFilters}>
              Reset Filters
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                onSelect={(selected) => navigate(`/events/${selected.id}`)}
              />
            ))}
          </div>

          <Pagination
            page={meta.page}
            totalPages={meta.totalPages}
            total={meta.total}
            onPageChange={(nextPage) => setPage(nextPage)}
          />
        </>
      )}
    </section>
  );
}
