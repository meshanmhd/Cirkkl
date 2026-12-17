import { Plus } from "lucide-react";
import Link from "next/link";
import { EventsTable } from "@/components/dashboard/EventsTable";
import { NoDashboardAccess } from "@/components/dashboard/NoDashboardAccess";
import { api } from "@/lib/api";

export default async function EventsDashboardPage() {
  let canCreate = true;
  try {
    const ctx = await api.org.getContext();
    const perms = new Set(ctx.permissions);
    if (!ctx.isOwner && !perms.has("events.view")) {
      return <NoDashboardAccess />;
    }
    canCreate = ctx.isOwner || perms.has("events.create");
  } catch {
    // Fallback if context fails
  }

  let events: Array<{
    id: string;
    title: string | null;
    date: string | null;
    startDate?: string | null;
    endDate?: string | null;
    time?: string | null;
    endTime?: string | null;
    category: string | null;
    status: string | null;
    visibility: string | null;
    price: string | null;
  }> = [];
  try {
    const res = await api.events.listForOrg();
    events = (res.items || []).map((e) => ({
      id: e.id,
      title: e.title,
      date: e.date,
      startDate: e.startDate ?? e.date,
      endDate: e.endDate ?? null,
      time: e.time ?? null,
      endTime: e.endTime ?? null,
      category: e.category,
      status: e.status,
      visibility: e.visibility,
      price: e.price,
    }));
  } catch (error) {
    console.error('Failed to load events:', error);
  }

  return (
    <div className="flex flex-col gap-6">
      {canCreate && (
        <div className="flex items-center justify-end">
          <Link
            href="/dashboard/events/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] text-[14px] font-semibold text-[#111111] transition-all duration-200 hover:opacity-90 active:scale-[0.98]"
            style={{ background: "linear-gradient(135deg, #cfe467 0%, #c0d955 100%)" }}
          >
            <Plus style={{ width: "16px", height: "16px" }} strokeWidth={2.5} />
            Host Event
          </Link>
        </div>
      )}

      <EventsTable events={events} />
    </div>
  );
}
