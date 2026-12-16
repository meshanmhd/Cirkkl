"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { ArrowUpDown, ArrowUpRight, Ticket } from "lucide-react";
import type { MyActivityItem } from "@cirkkl/contracts";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SearchBar from "@/components/events/SearchBar";
import { LoadingAnimation } from "@/components/ui/LoadingAnimation";
import { api } from "@/lib/api";

type SortOption = "recent" | "oldest" | "alphabetical" | "reverse_alphabetical";
type ActivityFilter = "all" | "attended" | "organised";

const SORT_LABELS: Record<SortOption, string> = {
  recent: "Most recent",
  oldest: "Oldest first",
  alphabetical: "Name (A–Z)",
  reverse_alphabetical: "Name (Z–A)",
};

function formatActivityDate(value?: string | null): string {
  if (!value) return "Date TBA";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return format(parsed, "MMM d, yyyy");
}

export default function ProfileActivitiesSection() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("recent");
  const [activities, setActivities] = useState<MyActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchActivities = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.registrations.myActivities({
        filter,
        search: search.trim() || undefined,
        sort: sortBy,
      });
      setActivities(res.items || []);
    } catch {
      setActivities([]);
    } finally {
      setLoading(false);
    }
  }, [filter, search, sortBy]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchActivities();
    }, 200);
    return () => clearTimeout(timer);
  }, [fetchActivities]);

  const emptyTitle = search
    ? `No events matching "${search}"`
    : filter === "organised"
      ? "No organised events yet"
      : filter === "attended"
        ? "No attended events yet"
        : "No activity yet";

  const emptySubtitle =
    filter === "organised"
      ? "Events you organise will appear here."
      : filter === "attended"
        ? "Events where your attendance is marked will appear here."
        : "Events you organise or have attended will appear here.";

  return (
    <div className="w-full flex-1 min-h-[70vh] lg:min-h-0 flex flex-col bg-white rounded-t-[20px] rounded-b-none border border-b-0 border-[#E5E5EA] overflow-hidden">
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-6 pt-6 pb-4">
        <Tabs
          value={filter}
          onValueChange={(v) => setFilter(v as ActivityFilter)}
          className="w-full sm:w-auto"
        >
          <TabsList className="inline-flex w-full sm:w-auto bg-[#F5F5F7] p-1 rounded-xl">
            <TabsTrigger
              value="all"
              className="flex-1 sm:flex-initial px-4 rounded-lg data-active:bg-white data-active:text-[#111111] data-active:shadow-sm"
            >
              All
            </TabsTrigger>
            <TabsTrigger
              value="attended"
              className="flex-1 sm:flex-initial px-4 rounded-lg data-active:bg-white data-active:text-[#111111] data-active:shadow-sm"
            >
              Attended
            </TabsTrigger>
            <TabsTrigger
              value="organised"
              className="flex-1 sm:flex-initial px-4 rounded-lg data-active:bg-white data-active:text-[#111111] data-active:shadow-sm"
            >
              Organised
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
          <div className="w-full sm:w-[240px]">
            <SearchBar
              value={search}
              onChange={setSearch}
              placeholder="Search events..."
            />
          </div>

          <div className="relative self-end sm:self-auto">
            <button
              type="button"
              onClick={() => {
                const menu = document.getElementById("profile-activity-sort-menu");
                if (menu) menu.classList.toggle("hidden");
              }}
              onBlur={(e) => {
                if (!e.currentTarget.parentElement?.contains(e.relatedTarget)) {
                  document.getElementById("profile-activity-sort-menu")?.classList.add("hidden");
                }
              }}
              className="flex h-12 w-12 items-center justify-center rounded-xl border-[1.5px] border-[#E5E5EA] bg-white text-[#111111] hover:bg-[#F5F5F7] transition-colors focus:outline-none shrink-0"
              aria-label="Sort activities"
              title="Sort activities"
            >
              <ArrowUpDown size={17} className="text-[#111111]" />
            </button>
            <div
              id="profile-activity-sort-menu"
              className="hidden absolute top-full right-0 mt-2 w-44 z-50 overflow-hidden rounded-xl border border-[#E5E5EA] bg-white shadow-md"
            >
              <div className="p-1">
                {(Object.keys(SORT_LABELS) as SortOption[]).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      setSortBy(option);
                      document.getElementById("profile-activity-sort-menu")?.classList.add("hidden");
                    }}
                    className={`w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-[#F5F5F7] transition-colors ${
                      sortBy === option ? "font-semibold bg-[#F5F5F7]" : ""
                    }`}
                  >
                    {SORT_LABELS[option]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-6 flex flex-col">
        {loading ? (
          <div className="flex-1 flex justify-center items-center py-20">
            <LoadingAnimation width={260} height={260} />
          </div>
        ) : activities.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F5F5F7] flex items-center justify-center mb-4">
              <Ticket size={20} className="text-[#6E6E73]" strokeWidth={1.5} />
            </div>
            <h2 className="text-[15px] font-bold text-[#111111] mb-1">{emptyTitle}</h2>
            <p className="text-[13px] text-[#6E6E73] max-w-sm mb-4">{emptySubtitle}</p>
            {!search && (
              <Link
                href="/events"
                className="px-4 py-2 rounded-xl border border-[#E5E5EA] bg-white text-[13px] font-semibold text-[#111111] hover:bg-[#F5F5F7] transition-colors"
              >
                Explore Events
              </Link>
            )}
          </div>
        ) : (
          <div className="rounded-[16px] border border-[#E5E5EA] bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-[#E5E5EA]">
                    {["EVENT", "DATE", "ROLE"].map((col) => (
                      <th
                        key={col}
                        className={`px-6 py-4 text-[12px] font-medium text-[#9E9EA7] tracking-[0.05em] uppercase whitespace-nowrap ${
                          col === "EVENT" ? "text-left" : "text-center"
                        }`}
                      >
                        {col}
                      </th>
                    ))}
                    <th className="w-10" />
                  </tr>
                </thead>
                <tbody>
                  {activities.map((item, idx) => (
                    <tr
                      key={`${item.activityType}-${item.id}`}
                      onClick={() => router.push(`/events/${item.slug || item.id}`)}
                      className={`cursor-pointer border-b border-[#F5F5F7] hover:bg-[#FAFAFA] transition-colors duration-150 ${
                        idx === activities.length - 1 ? "border-b-0" : ""
                      }`}
                    >
                      <td className="px-6 py-4">
                        <p className="text-[13px] font-medium text-[#111111] truncate max-w-[280px]">
                          {item.title}
                        </p>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-[13px] text-[#111111] whitespace-nowrap">
                          {formatActivityDate(item.date)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="inline-block px-2.5 py-0.5 rounded-md border border-[#E5E5EA] bg-white text-[11px] font-medium text-[#6E6E73] whitespace-nowrap">
                          {item.activityType === "organised" ? "Organised" : "Attended"}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <ArrowUpRight size={15} className="text-[#9E9EA7] inline-block" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
