import { notFound, redirect } from "next/navigation";
import { api } from "@/lib/api";
import AttendanceScanner from "@/app/dashboard/events/[id]/attendance/AttendanceScanner";

export const dynamic = "force-dynamic";

export default async function StandaloneAttendancePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let event;
  try {
    event = await api.events.getForOrg(id);
  } catch {
    notFound();
  }

  const userRole = event.myRole ?? "viewer";
  if (userRole === "viewer") {
    redirect(`/manage-events/${id}`);
  }

  return (
    <AttendanceScanner
      eventId={id}
      eventTitle={event.title}
      backHref={`/manage-events/${id}`}
      fullWidth
    />
  );
}
