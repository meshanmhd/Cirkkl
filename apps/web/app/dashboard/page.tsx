import { redirect } from "next/navigation";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  try {
    const ctx = await api.org.getContext();
    const perms = new Set(ctx.permissions);
    if (ctx.isOwner || perms.has("events.view")) {
      redirect("/dashboard/events");
    }
    if (perms.has("announcements.view")) {
      redirect("/dashboard/announcements");
    }
    if (perms.has("members.view")) {
      redirect("/dashboard/members");
    }
    if (perms.has("community.edit_about")) {
      redirect("/dashboard/about");
    }
    if (ctx.isOwner || perms.has("community.manage_settings")) {
      redirect("/dashboard/settings");
    }
    redirect("/profile");
  } catch {
    redirect("/dashboard/events");
  }
}
