import { Event } from "../ports/domain";

/**
 * Formats a Date or date-like string into YYYY-MM-DD using local calendar components
 * for Date instances so UTC+05:30 and similar offsets do not shift dates back by a day.
 */
export function parseDateStr(d: unknown): string | null {
  if (!d) return null;
  if (d instanceof Date) {
    if (isNaN(d.getTime())) return null;
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  const s = String(d).trim();
  if (!s) return null;
  return s.includes("T") ? s.split("T")[0] : s.slice(0, 10);
}

export function parseTimeStr(t: unknown): string | null {
  if (!t) return null;
  const s = String(t).trim().slice(0, 5);
  return s || null;
}

export function padTime(t: string): string {
  return t.length === 5 ? `${t}:00` : t;
}

export function buildLocalDateTime(
  dateStr: string,
  timeStr?: string | null,
  defaultTime: string = "00:00:00"
): Date {
  const t = timeStr ? padTime(timeStr) : defaultTime;
  return new Date(`${dateStr}T${t}`);
}

/**
 * Computes effective local start and end timestamps (in ms) for an event,
 * respecting both date and time/endTime fields.
 */
export function getEventTimeBounds(event: Event): { startMs: number; endMs: number } {
  const startDateStr = parseDateStr(event.startDate);
  let startMs = event.startDate.getTime();
  if (startDateStr && event.time) {
    startMs = buildLocalDateTime(startDateStr, event.time).getTime();
  }

  let endMs: number;
  if (event.endDate) {
    const endDateStr = parseDateStr(event.endDate);
    if (endDateStr && event.endTime) {
      endMs = buildLocalDateTime(endDateStr, event.endTime).getTime();
    } else if (
      endDateStr &&
      event.endDate.getHours() === 0 &&
      event.endDate.getMinutes() === 0 &&
      event.endDate.getSeconds() === 0
    ) {
      endMs = buildLocalDateTime(endDateStr, "23:59:59").getTime();
    } else {
      endMs = event.endDate.getTime();
    }
  } else if (startDateStr && event.endTime) {
    endMs = buildLocalDateTime(startDateStr, event.endTime).getTime();
  } else if (startDateStr) {
    endMs = buildLocalDateTime(startDateStr, "23:59:59").getTime();
  } else {
    endMs = startMs;
  }

  return { startMs, endMs };
}

export function filterAndSortPublicEvents(
  events: Event[],
  filters: {
    category?: string;
    timeFilter?: "upcoming" | "past" | "all";
    cursor?: string;
    limit?: number;
  },
  nowMs: number = Date.now()
): { items: Event[]; nextCursor: string | null } {
  let list = events;

  if (filters.category && filters.category.toLowerCase() !== "all") {
    const targetCat = filters.category.trim().toLowerCase();
    list = list.filter((e) => (e.category || "").trim().toLowerCase() === targetCat);
  }

  const withBounds = list.map((event) => ({
    event,
    ...getEventTimeBounds(event),
  }));

  const timeFilter = filters.timeFilter ?? "upcoming";
  let ordered: typeof withBounds;

  if (timeFilter === "upcoming") {
    ordered = withBounds
      .filter((item) => item.endMs >= nowMs)
      .sort((a, b) => a.startMs - b.startMs || a.event.id.localeCompare(b.event.id));
  } else if (timeFilter === "past") {
    ordered = withBounds
      .filter((item) => item.endMs < nowMs)
      .sort(
        (a, b) =>
          b.endMs - a.endMs ||
          b.startMs - a.startMs ||
          a.event.id.localeCompare(b.event.id)
      );
  } else {
    const upcoming = withBounds
      .filter((item) => item.endMs >= nowMs)
      .sort((a, b) => a.startMs - b.startMs || a.event.id.localeCompare(b.event.id));
    const past = withBounds
      .filter((item) => item.endMs < nowMs)
      .sort(
        (a, b) =>
          b.endMs - a.endMs ||
          b.startMs - a.startMs ||
          a.event.id.localeCompare(b.event.id)
      );
    ordered = [...upcoming, ...past];
  }

  let sortedEvents = ordered.map((item) => item.event);

  if (filters.cursor) {
    const idx = sortedEvents.findIndex((e) => e.id === filters.cursor);
    if (idx !== -1) {
      sortedEvents = sortedEvents.slice(idx + 1);
    }
  }

  const limit = filters.limit ?? 20;
  const items = sortedEvents.slice(0, limit);
  const nextCursor = sortedEvents.length > limit ? items[items.length - 1].id : null;

  return { items, nextCursor };
}
