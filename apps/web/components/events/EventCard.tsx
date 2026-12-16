"use client";

import Link from "next/link";
import { Calendar, Clock, MapPin, Lock } from "lucide-react";
import type { Event } from "@/data/events";

interface EventCardProps {
  event: Event;
}

export default function EventCard({ event }: EventCardProps) {
  return (
    <Link href={`/events/${event.id}`} className="group block h-full">
      <article className="relative h-full rounded-[16px] bg-white overflow-hidden transition-colors duration-200 border border-[#E5E5EA] hover:border-[#C7C7CC]">
        {/* Image & Overlays */}
        <div className="relative aspect-[16/9] overflow-hidden bg-[#F5F5F7]">
          <img
            src={event.image}
            alt={event.title}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/0 to-black/15 opacity-75 group-hover:opacity-90 transition-opacity duration-300" />

          {/* Free/Paid Badge */}
          <div
            className={`absolute top-3 right-3 px-2.5 py-1 rounded-lg backdrop-blur-sm shadow-xs flex items-center justify-center ${
              event.price === "paid"
                ? "bg-[#111111]/90 text-white border border-white/10"
                : "bg-white/95 text-[#111111] border border-[#E5E5EA]/80"
            }`}
          >
            <span className="text-[11px] font-semibold tracking-wide leading-none">
              {event.price === "paid" ? "Paid" : "Free"}
            </span>
          </div>
        </div>

        {/* Details */}
        <div className="p-5 flex flex-col gap-5">
          {/* Title with left accent border */}
          <div className="relative pl-3.5 flex flex-col justify-center min-h-[46px]">
            <div className="absolute left-0 top-1 bottom-1 w-1 bg-[#cfe467] rounded-full" />
            <div className="flex items-center gap-1.5 mb-0.5">
              {event.visibility === "private" && (
                <Lock size={11} className="text-[#6E6E73] shrink-0" />
              )}
              {event.organizer && (
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#6E6E73] truncate">
                  {event.organizer}
                </span>
              )}
            </div>
            <h3 className="font-bold text-[16px] leading-snug text-[#111111] truncate">
              {event.title}
            </h3>
          </div>

          <div className="flex flex-col gap-3.5">
            {/* Time */}
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-[10px] border border-[#E5E5EA] bg-white flex items-center justify-center shrink-0">
                <Clock size={16} className="text-[#111111]" strokeWidth={1.5} />
              </div>
              <div className="flex flex-col justify-center min-h-[40px]">
                <span className="text-[12px] font-medium text-[#6E6E73] mb-0.5">Time</span>
                <span className="text-[13px] font-medium text-[#111111]">{event.time}</span>
              </div>
            </div>

            {/* Date */}
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-[10px] border border-[#E5E5EA] bg-white flex items-center justify-center shrink-0">
                <Calendar size={16} className="text-[#111111]" strokeWidth={1.5} />
              </div>
              <div className="flex flex-col justify-center min-h-[40px]">
                <span className="text-[12px] font-medium text-[#6E6E73] mb-0.5">Date</span>
                <span className="text-[13px] font-medium text-[#111111]">{event.date}</span>
              </div>
            </div>

            {/* Location */}
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-[10px] border border-[#E5E5EA] bg-white flex items-center justify-center shrink-0">
                <MapPin size={16} className="text-[#111111]" strokeWidth={1.5} />
              </div>
              <div className="flex flex-col justify-center min-h-[40px]">
                <span className="text-[12px] font-medium text-[#6E6E73] mb-0.5">Venue</span>
                <span className="text-[13px] font-medium text-[#111111] line-clamp-1">{event.location || event.venue}</span>
              </div>
            </div>
          </div>
        </div>
      </article>
    </Link>
  );
}
