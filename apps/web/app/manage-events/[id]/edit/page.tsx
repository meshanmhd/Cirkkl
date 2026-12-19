import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { api } from "@/lib/api";
import { EventEditClient } from "@/components/dashboard/EventEditClient";

export const dynamic = "force-dynamic";

export default async function StandaloneEditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let event;
  try {
    event = await api.events.getForOrg(id);
  } catch {
    notFound();
  }

  const userRole = event.myRole ?? "viewer";
  if (userRole !== "owner") {
    redirect(`/manage-events/${id}`);
  }

  return (
    <div className="min-h-screen bg-[#F7F7F8] px-4 sm:px-6 md:px-8 py-6">
      <div className="max-w-6xl mx-auto mb-4">
        <div className="bg-white rounded-[20px] border border-[#E5E5EA] px-4 h-[56px] flex items-center gap-4 shadow-sm">
          <Link
            href={`/manage-events/${id}`}
            className="flex items-center gap-2 text-[13px] font-medium text-[#6E6E73] hover:text-[#111111] transition-colors shrink-0"
          >
            <ArrowLeft size={15} strokeWidth={2} />
            Back to Event
          </Link>
          <div className="w-px h-4 bg-[#E5E5EA]" />
          <p className="text-[14px] font-semibold text-[#111111] truncate">{event.title}</p>
        </div>
      </div>
      <EventEditClient basePath="/manage-events" />
    </div>
  );
}
