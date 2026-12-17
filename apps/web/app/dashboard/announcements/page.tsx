import { AnnouncementsManager } from "@/components/dashboard/AnnouncementsManager";
import { api } from "@/lib/api";
import type { AnnouncementItem } from "@cirkkl/contracts";

export default async function AnnouncementsDashboardPage() {
  let announcements: AnnouncementItem[] = [];
  try {
    const res = await api.org.listAnnouncements();
    announcements = res.items || [];
  } catch (error) {
    console.error("Failed to load announcements:", error);
  }

  return <AnnouncementsManager initialAnnouncements={announcements} />;
}
