"use client";

import Link from "next/link";
import { Building2, Calendar, Lock, Users } from "lucide-react";
import type { PublicCommunityItem } from "@cirkkl/contracts";

interface CommunityCardProps {
  community: PublicCommunityItem;
  href?: string;
  openInNewTab?: boolean;
}

export default function CommunityCard({ community, href, openInNewTab }: CommunityCardProps) {
  const summary =
    community.tagline?.trim() ||
    community.description?.trim() ||
    "Community organisation on Cirkkl.";

  return (
    <Link
      href={href || `/organisations/${community.id}`}
      target={openInNewTab ? "_blank" : undefined}
      rel={openInNewTab ? "noopener noreferrer" : undefined}
      className="group block h-full w-full"
    >
      <article className="relative h-full rounded-[16px] bg-white border border-[#E5E5EA] hover:border-[#C7C7CC] overflow-hidden transition-colors duration-200 flex flex-col">
        {/* Banner */}
        <div className="relative h-36 sm:h-40 w-full bg-[#F5F5F7] overflow-hidden shrink-0">
          {community.bannerUrl ? (
            <img
              src={community.bannerUrl}
              alt={`${community.name} banner`}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#F5F5F7] via-[#EFEFF4] to-[#E5E5EA]/70" />
          )}
        </div>

        {/* Round Profile Picture anchored to the left below banner */}
        <div className="px-5 -mt-8 mb-3.5 relative z-10 flex items-start justify-between gap-3">
          <div className="w-16 h-16 rounded-full bg-white border-2 border-white ring-1 ring-[#E5E5EA] overflow-hidden flex items-center justify-center shrink-0">
            {community.logoUrl ? (
              <img
                src={community.logoUrl}
                alt={community.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <Building2 size={22} className="text-[#6E6E73]" strokeWidth={1.6} />
            )}
          </div>

          <div className="mt-11 flex items-center gap-1.5">
            {community.visibility === "private" && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#E5E5EA] bg-[#F5F5F7] text-[11px] font-medium text-[#111111] whitespace-nowrap">
                <Lock size={10} />
                Private
              </span>
            )}
            {community.category && (
              <span className="px-2.5 py-0.5 rounded-md border border-[#E5E5EA] bg-white text-[11px] font-medium text-[#6E6E73] whitespace-nowrap">
                {community.category}
              </span>
            )}
          </div>
        </div>

        {/* Details */}
        <div className="px-5 pb-5 flex-1 flex flex-col">
          <div className="flex items-center gap-1 min-w-0">
            <h3 className="text-[16px] font-bold text-[#111111] leading-snug truncate">
              {community.name}
            </h3>
            {community.cklVerified && (
              <span
                className="relative inline-flex items-center shrink-0 group/verify"
                title="Verified by Cirkkl"
                aria-label="Verified by Cirkkl"
              >
                <img
                  src="/cklverify.svg"
                  alt="Verified by Cirkkl"
                  className="w-5 h-5 shrink-0"
                />
                <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded-md bg-[#111111] text-white text-[11px] font-medium whitespace-nowrap opacity-0 group-hover/verify:opacity-100 transition-opacity duration-150 shadow-sm z-20">
                  Verified by Cirkkl
                </span>
              </span>
            )}
          </div>
          <p className="text-[13px] text-[#6E6E73] leading-[21px] h-[84px] line-clamp-4 mt-2 text-justify hyphens-auto">
            {summary}
          </p>

          <div className="mt-6 pt-4 border-t border-[#F0F0F3] flex items-center justify-between gap-3 text-[12px] text-[#6E6E73]">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#111111]">
              <Users size={13} className="text-[#6E6E73]" strokeWidth={1.75} />
              {community.memberCount} {community.memberCount === 1 ? "member" : "members"}
            </span>

            <span className="inline-flex items-center gap-1.5 font-medium text-[#6E6E73]">
              <Calendar size={13} className="text-[#9E9EA7]" strokeWidth={1.75} />
              {community.eventCount} {community.eventCount === 1 ? "event" : "events"}
            </span>
          </div>
        </div>
      </article>
    </Link>
  );
}
