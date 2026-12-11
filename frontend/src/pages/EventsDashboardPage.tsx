import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../components/common/Button";
import { EmptyState } from "../components/common/EmptyState";
import { ErrorAlert } from "../components/common/ErrorAlert";
import { Pagination } from "../components/common/Pagination";
import { EventCard } from "../components/events/EventCard";
import {
  DEFAULT_EVENT_FILTERS,
  EventFilters,
  type EventFilterState,
} from "../components/events/EventFilters";
import { useAuth } from "../hooks/useAuth";
import { useDebounce } from "../hooks/useDebounce";
import { fetchEvents, hasActiveEventFilters } from "../services/eventService";
import type { EventItem, PaginationMeta } from "../types/api.types";
import { getApiErrorMessage } from "../utils/errorParser";

const PAGE_LIMIT = 9;

function EventsSkeletonGrid() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading upcoming events..."
      className="space-y-4"
    >
      <p className="sr-only">Loading upcoming events...</p>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <div className="h-5 w-24 rounded-full bg-slate-200" />
              <div className="h-4 w-16 rounded bg-slate-100" />
            </div>
            <div className="mt-4 h-6 w-3/4 rounded bg-slate-200" />
            <div className="mt-2 h-4 w-full rounded bg-slate-100" />
            <div className="mt-1 h-4 w-2/3 rounded bg-slate-100" />
            <div className="mt-5 space-y-2">
              <div className="h-4 w-1/2 rounded bg-slate-100" />
              <div className="h-4 w-2/3 rounded bg-slate-100" />
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
              <div className="h-6 w-20 rounded bg-slate-200" />
              <div className="h-8 w-24 rounded-lg bg-slate-200" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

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
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();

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
    if (isAuthLoading || !isAuthenticated || rangeError) {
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
          getApiErrorMessage(
            err,
            "We couldn't load events right now. Please try again."
          )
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
  }, [
    isAuthLoading,
    isAuthenticated,
    effectiveFilters,
    page,
    reloadKey,
    rangeError,
  ]);

  const filtersActive = hasActiveEventFilters(filters);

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
        <EventsSkeletonGrid />
      ) : error ? (
        <ErrorAlert
          title="Could not load events"
          message={error}
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      ) : events.length === 0 ? (
        filtersActive ? (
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
          <EmptyState
            title="No events are available at the moment."
            description="Check back soon for upcoming concerts, workshops, and conferences."
          />
        )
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
