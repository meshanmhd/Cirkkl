"use client";

import { useState } from "react";
import { CalendarPlus, Check, Copy, Flag, MoreHorizontal, Share2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface EventActionsMenuProps {
  eventId: string;
  title: string;
  date?: string | null;
  time?: string | null;
  endDate?: string | null;
  endTime?: string | null;
  location?: string | null;
  description?: string | null;
}

export default function EventActionsMenu({
  eventId,
  title,
  date,
  time,
  endDate,
  endTime,
  location,
  description,
}: EventActionsMenuProps) {
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const getEventUrl = () =>
    typeof window !== "undefined" ? window.location.href : `https://cirkkl.com/events/${eventId}`;

  async function handleShare() {
    const url = getEventUrl();
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // Fall back to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 1500);
    } catch {
      // Ignore clipboard errors
    }
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(getEventUrl());
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1500);
    } catch {
      // Ignore clipboard errors
    }
  }

  function handleAddToCalendar() {
    if (!date) return;
    const startDt = new Date(`${date}T${time ? time.substring(0, 5) : "09:00"}:00`);
    const endDt = endDate
      ? new Date(`${endDate}T${endTime ? endTime.substring(0, 5) : "18:00"}:00`)
      : new Date(startDt.getTime() + 2 * 60 * 60 * 1000);

    const fmt = (d: Date) =>
      d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

    const params = new URLSearchParams({
      action: "TEMPLATE",
      text: title,
      dates: `${fmt(startDt)}/${fmt(endDt)}`,
      details: description || "",
      location: location || "",
    });
    window.open(
      `https://calendar.google.com/calendar/render?${params.toString()}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="w-10 h-10 rounded-xl border border-[#E5E5EA] bg-white/95 backdrop-blur-sm text-[#111111] hover:bg-white transition-colors flex items-center justify-center focus:outline-none shadow-xs"
        aria-label="Event options"
      >
        <MoreHorizontal size={18} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="end"
        sideOffset={-40}
        className="w-52 rounded-2xl border border-[#E5E5EA] bg-white p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.12)]"
      >
        <DropdownMenuItem
          onClick={handleShare}
          className="gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-medium text-[#111111] cursor-pointer focus:bg-[#F5F5F7]"
        >
          {copiedShare ? (
            <Check size={15} className="text-emerald-600" />
          ) : (
            <Share2 size={15} className="text-[#6E6E73]" />
          )}
          <span>{copiedShare ? "Link copied" : "Share event"}</span>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={handleCopyLink}
          className="gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-medium text-[#111111] cursor-pointer focus:bg-[#F5F5F7]"
        >
          {copiedLink ? (
            <Check size={15} className="text-emerald-600" />
          ) : (
            <Copy size={15} className="text-[#6E6E73]" />
          )}
          <span>{copiedLink ? "Copied!" : "Copy link"}</span>
        </DropdownMenuItem>
        {date && (
          <DropdownMenuItem
            onClick={handleAddToCalendar}
            className="gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-medium text-[#111111] cursor-pointer focus:bg-[#F5F5F7]"
          >
            <CalendarPlus size={15} className="text-[#6E6E73]" />
            <span>Add to calendar</span>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator className="my-1 bg-[#F0F0F3]" />
        <DropdownMenuItem
          variant="destructive"
          className="gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-medium text-red-600 cursor-pointer hover:bg-red-50 hover:text-red-700 focus:bg-red-50 focus:text-red-700 transition-colors"
        >
          <Flag size={15} />
          <span>Report event</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
