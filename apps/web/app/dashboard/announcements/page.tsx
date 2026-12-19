import { AnnouncementsManager } from "@/components/dashboard/AnnouncementsManager";
import { NoDashboardAccess } from "@/components/dashboard/NoDashboardAccess";
import { api } from "@/lib/api";
import type { AnnouncementItem } from "@cirkkl/contracts";

export default async function AnnouncementsDashboardPage() {
  try {
    const ctx = await api.org.getContext();
    if (!ctx.isOwner && !ctx.permissions.includes("announcements.view")) {
      return <NoDashboardAccess />;
    }
  } catch {
    // Fallback if context fails
  }

  let announcements: AnnouncementItem[] = [];
  try {
    const res = await api.org.listAnnouncements();
    announcements = res.items || [];
  } catch (error) {
    console.error("Failed to load announcements:", error);
  }

  return <AnnouncementsManager initialAnnouncements={announcements} />;
}
