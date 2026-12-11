import type { EventCategory } from "../../types/api.types";
import type { EventSortBy, SortOrder } from "../../services/eventService";
import { Badge } from "../common/Badge";
import { Button } from "../common/Button";
import { Input } from "../common/Input";

export interface EventFilterState {
  name: string;
  venue: string;
  category: EventCategory | "";
  startDate: string;
  endDate: string;
  minPrice: string;
  maxPrice: string;
  sortBy: EventSortBy;
  sortOrder: SortOrder;
}

export const DEFAULT_EVENT_FILTERS: EventFilterState = {
  name: "",
  venue: "",
  category: "",
  startDate: "",
  endDate: "",
  minPrice: "",
  maxPrice: "",
  sortBy: "eventDate",
  sortOrder: "asc",
};

const EVENT_CATEGORIES: EventCategory[] = [
  "CONCERT",
  "CONFERENCE",
  "WORKSHOP",
  "SPORTS",
  "THEATER",
  "COMEDY",
  "FESTIVAL",
  "NETWORKING",
  "OTHER",
];

export interface EventFiltersProps {
  filters: EventFilterState;
  rangeError: string | null;
  onChange: <K extends keyof EventFilterState>(
    field: K,
    value: EventFilterState[K]
  ) => void;
  onReset: () => void;
}

export function EventFilters({
  filters,
  rangeError,
  onChange,
  onReset,
}: EventFiltersProps) {
  const sortValue = `${filters.sortBy}:${filters.sortOrder}`;
  const activeFilterCount = [
    filters.name.trim(),
    filters.venue.trim(),
    filters.category,
    filters.startDate,
    filters.endDate,
    filters.minPrice.trim(),
    filters.maxPrice.trim(),
  ].filter(Boolean).length;

  function handleSortChange(combined: string) {
    const [sortBy, sortOrder] = combined.split(":") as [EventSortBy, SortOrder];
    onChange("sortBy", sortBy);
    onChange("sortOrder", sortOrder);
  }

  return (
    <section
      aria-label="Event filters"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Input
          label="Search by event name"
          type="search"
          name="name"
          placeholder="e.g. Jazz, Summit..."
          value={filters.name}
          onChange={(e) => onChange("name", e.target.value)}
        />

        <Input
          label="Search by venue"
          type="search"
          name="venue"
          placeholder="e.g. Mumbai, Arena..."
          value={filters.venue}
          onChange={(e) => onChange("venue", e.target.value)}
        />

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="filter-category"
            className="text-sm font-medium text-slate-700"
          >
            Category
          </label>
          <select
            id="filter-category"
            name="category"
            value={filters.category}
            onChange={(e) =>
              onChange("category", e.target.value as EventCategory | "")
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          >
            <option value="">All Categories</option>
            {EVENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="filter-sort"
            className="text-sm font-medium text-slate-700"
          >
            Sort by
          </label>
          <select
            id="filter-sort"
            name="sort"
            value={sortValue}
            onChange={(e) => handleSortChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          >
            <option value="eventDate:asc">Date: Soonest first</option>
            <option value="eventDate:desc">Date: Latest first</option>
            <option value="ticketPrice:asc">Price: Low to High</option>
            <option value="ticketPrice:desc">Price: High to Low</option>
          </select>
        </div>

        <Input
          label="Start date"
          type="date"
          name="startDate"
          value={filters.startDate}
          onChange={(e) => onChange("startDate", e.target.value)}
        />

        <Input
          label="End date"
          type="date"
          name="endDate"
          value={filters.endDate}
          onChange={(e) => onChange("endDate", e.target.value)}
        />

        <Input
          label="Min price ($)"
          type="number"
          name="minPrice"
          min="0"
          step="0.01"
          placeholder="0"
          value={filters.minPrice}
          onChange={(e) => onChange("minPrice", e.target.value)}
        />

        <Input
          label="Max price ($)"
          type="number"
          name="maxPrice"
          min="0"
          step="0.01"
          placeholder="500"
          value={filters.maxPrice}
          onChange={(e) => onChange("maxPrice", e.target.value)}
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <div className="flex min-h-[20px] flex-wrap items-center gap-2">
          {activeFilterCount > 0 && (
            <Badge tone="indigo">
              {activeFilterCount}{" "}
              {activeFilterCount === 1 ? "filter active" : "filters active"}
            </Badge>
          )}
          {rangeError && (
            <p role="alert" className="text-xs font-medium text-rose-600">
              {rangeError}
            </p>
          )}
        </div>
        <Button variant="secondary" size="sm" onClick={onReset}>
          Reset Filters
        </Button>
      </div>
    </section>
  );
}
