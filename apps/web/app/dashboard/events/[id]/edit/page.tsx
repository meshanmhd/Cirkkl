import { api } from "@/lib/api";
import { EventEditClient } from "@/components/dashboard/EventEditClient";
import { NoDashboardAccess } from "@/components/dashboard/NoDashboardAccess";

export const dynamic = "force-dynamic";

export default async function EditEventPage() {
  try {
    const ctx = await api.org.getContext();
    if (!ctx.isOwner && !ctx.permissions.includes("events.edit")) {
      return <NoDashboardAccess />;
    }
  } catch {
    // Fallback if context fails
  }

  return <EventEditClient basePath="/dashboard/events" />;
}
