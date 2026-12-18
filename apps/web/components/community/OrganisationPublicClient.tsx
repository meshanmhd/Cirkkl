"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { formatAnnouncementTime } from "@/lib/format-announcement-time";
import {
  ArrowUpRight,
  BellOff,
  Building2,
  Calendar,
  Check,
  Flag,
  Globe,
  Info,
  Link2,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MoreHorizontal,
  Phone,
  Pin,
  Share2,
  Users,
} from "lucide-react";
import {
  siFacebook,
  siGithub,
  siInstagram,
  siYoutube,
} from "simple-icons";
import type {
  AnnouncementItem,
  CommunityDetail,
  CommunityEventItem,
  CoreMemberItem,
} from "@cirkkl/contracts";
import type { Event } from "@/data/events";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import EventCard from "@/components/events/EventCard";
import { api, getErrorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth/context";

interface OrganisationPublicClientProps {
  initialCommunity: CommunityDetail;
  initialEvents: CommunityEventItem[];
  initialAnnouncements?: AnnouncementItem[];
  initialCoreMembers?: CoreMemberItem[];
}

function normalizeUrl(url?: string | null) {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function mapToEventCard(e: CommunityEventItem): Event {
  return {
    id: e.id,
    title: e.title,
    description: e.description || e.title,
    category: e.category || "General",
    organizer: e.organizer || "Organisation",
    organizerLogoUrl: e.organizerLogoUrl ?? null,
    organizerBannerUrl: e.organizerBannerUrl ?? null,
    image: e.image || "/placeholder-event.jpg",
    date: e.date || "",
    time: e.time || "",
    venue: e.location || "",
    location: e.location || "",
    seats: 0,
    seatsAvailable: 0,
    tags: [],
    price: e.price === "paid" ? "paid" : "free",
    featured: Boolean(e.featured),
    visibility: (e.visibility as Event["visibility"]) || "public",
    createdAt: e.createdAt,
  };
}

function BrandSvg({ path, title }: { path: string; title: string }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-label={title}>
      <path d={path} />
    </svg>
  );
}

function LinkedInSvg() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-label="LinkedIn">
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
    </svg>
  );
}

const SECTIONS = [
  { id: "announcements", label: "Announcements" },
  { id: "events", label: "Events" },
  { id: "core-members", label: "Core Members" },
  { id: "about", label: "About" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

export default function OrganisationPublicClient({
  initialCommunity,
  initialEvents,
  initialAnnouncements = [],
  initialCoreMembers = [],
}: OrganisationPublicClientProps) {
  const router = useRouter();
  const { user } = useAuth();
  const [community, setCommunity] = useState<CommunityDetail>(initialCommunity);
  const [joining, setJoining] = useState(false);
  const [confirmUnjoinOpen, setConfirmUnjoinOpen] = useState(false);
  const [joinError, setJoinError] = useState("");
  const [copied, setCopied] = useState(false);
  const [showStatsTip, setShowStatsTip] = useState(false);
  const [activeSection, setActiveSection] = useState<SectionId>("announcements");

  function handleSelectSection(id: SectionId) {
    const currentY = typeof window !== "undefined" ? window.scrollY : 0;
    setActiveSection(id);
    if (typeof window !== "undefined") {
      requestAnimationFrame(() => {
        window.scrollTo({ top: currentY, behavior: "instant" as ScrollBehavior });
      });
    }
  }

  const isOwner = community.membershipRole === "owner";
  const isManaging = Boolean(
    community.isMember &&
      !isOwner &&
      community.membershipRole &&
      community.membershipRole.toLowerCase() !== "member"
  );

  async function handleJoinToggle() {
    if (!user) {
      router.push(`/login?redirectTo=${encodeURIComponent(`/organisations/${community.id}`)}`);
      return;
    }
    if (isOwner || joining) return;

    if (community.isMember) {
      setConfirmUnjoinOpen(true);
      return;
    }

    setJoining(true);
    setJoinError("");
    try {
      const res = await api.communities.join(community.id);
      if (res.joined) {
        setCommunity((prev) => ({
          ...prev,
          isMember: true,
          membershipRole: res.role ?? "member",
          joinRequestStatus: res.requestStatus ?? prev.joinRequestStatus,
          memberCount: prev.memberCount + 1,
        }));
        router.refresh();
      } else if (res.requestStatus === "pending") {
        setCommunity((prev) => ({
          ...prev,
          joinRequestStatus: "pending",
        }));
      }
    } catch (err) {
      setJoinError(getErrorMessage(err, "Unable to update membership."));
    } finally {
      setJoining(false);
    }
  }

  async function handleConfirmUnjoin() {
    if (isOwner || joining) return;
    setJoining(true);
    setJoinError("");
    try {
      await api.communities.leave(community.id);
      setCommunity((prev) => ({
        ...prev,
        isMember: false,
        membershipRole: null,
        memberCount: Math.max(0, prev.memberCount - 1),
      }));
      setConfirmUnjoinOpen(false);
      router.refresh();
    } catch (err) {
      setJoinError(getErrorMessage(err, "Unable to update membership."));
      setConfirmUnjoinOpen(false);
    } finally {
      setJoining(false);
    }
  }

  async function handleShare() {
    const shareUrl =
      typeof window !== "undefined" ? window.location.href : `/organisations/${community.id}`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: community.name, url: shareUrl });
        return;
      } catch {
        // Fall back to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard errors
    }
  }

  const shortDescription =
    community.tagline?.trim() ||
    community.description?.trim() ||
    "Community organisation on Cirkkl.";

  const metaLine = [community.category, community.location]
    .map((v) => v?.trim())
    .filter(Boolean)
    .join(" | ");

  const socialCircleItems = [
    community.website
      ? {
          key: "website",
          label: "Website",
          url: community.website,
          color: "#111111",
          hoverClass: "hover:text-[#111111] hover:border-[#111111] hover:bg-[#111111]/5",
          icon: <Globe size={16} strokeWidth={1.75} />,
        }
      : null,
    community.instagramUrl
      ? {
          key: "instagram",
          label: "Instagram",
          url: community.instagramUrl,
          color: "#E4405F",
          hoverClass: "hover:text-[#E4405F] hover:border-[#E4405F]/50 hover:bg-[#E4405F]/10",
          icon: <BrandSvg path={siInstagram.path} title="Instagram" />,
        }
      : null,
    community.linkedinUrl
      ? {
          key: "linkedin",
          label: "LinkedIn",
          url: community.linkedinUrl,
          color: "#0A66C2",
          hoverClass: "hover:text-[#0A66C2] hover:border-[#0A66C2]/50 hover:bg-[#0A66C2]/10",
          icon: <LinkedInSvg />,
        }
      : null,
    community.githubUrl
      ? {
          key: "github",
          label: "GitHub",
          url: community.githubUrl,
          color: "#111111",
          hoverClass: "hover:text-[#111111] hover:border-[#111111] hover:bg-[#111111]/5",
          icon: <BrandSvg path={siGithub.path} title="GitHub" />,
        }
      : null,
    community.youtubeUrl
      ? {
          key: "youtube",
          label: "YouTube",
          url: community.youtubeUrl,
          color: "#FF0000",
          hoverClass: "hover:text-[#FF0000] hover:border-[#FF0000]/50 hover:bg-[#FF0000]/10",
          icon: <BrandSvg path={siYoutube.path} title="YouTube" />,
        }
      : null,
    community.facebookUrl
      ? {
          key: "facebook",
          label: "Facebook",
          url: community.facebookUrl,
          color: "#1877F2",
          hoverClass: "hover:text-[#1877F2] hover:border-[#1877F2]/50 hover:bg-[#1877F2]/10",
          icon: <BrandSvg path={siFacebook.path} title="Facebook" />,
        }
      : null,
  ].filter(Boolean) as Array<{
    key: string;
    label: string;
    url: string;
    color: string;
    hoverClass: string;
    icon: React.ReactNode;
  }>;

  const isPendingRequest = !community.isMember && community.joinRequestStatus === "pending";
  const isJoinBlocked =
    !community.isMember &&
    (community.registrationsEnabled === false ||
      (community.joiningMethod === "request" && community.joinRequestsEnabled === false));

  const renderJoinButton = (fullWidth = false) =>
    isOwner ? (
      <Link
        href="/dashboard/events"
        className={`h-10 px-5 rounded-xl text-[13px] font-semibold text-[#111111] shadow-xs hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 ${
          fullWidth ? "w-full" : ""
        }`}
        style={{ background: "linear-gradient(135deg, #cfe467 0%, #c8de58 100%)" }}
      >
        Manage Community
      </Link>
    ) : (
      <button
        type="button"
        onClick={handleJoinToggle}
        disabled={joining || isPendingRequest || isJoinBlocked}
        className={`h-10 px-5 rounded-xl text-[13px] font-semibold transition-all inline-flex items-center justify-center gap-2 disabled:opacity-60 ${
          fullWidth ? "w-full" : ""
        } ${
          community.isMember || isPendingRequest || isJoinBlocked
            ? "border border-[#E5E5EA] bg-white text-[#111111] hover:bg-[#F5F5F7]"
            : "text-[#111111] shadow-xs hover:opacity-95"
        }`}
        style={
          community.isMember || isPendingRequest || isJoinBlocked
            ? undefined
            : { background: "linear-gradient(135deg, #cfe467 0%, #c8de58 100%)" }
        }
      >
        {joining && <Loader2 size={15} className="animate-spin" />}
        {community.isMember
          ? isManaging
            ? "Joined & Managing"
            : "Joined"
          : isPendingRequest
          ? "Request Pending"
          : isJoinBlocked
          ? "Registrations Closed"
          : community.joiningMethod === "request"
          ? "Request to Join"
          : "Join Community"}
      </button>
    );

  const renderMoreMenu = () => (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="w-10 h-10 shrink-0 rounded-xl border border-[#E5E5EA] bg-white text-[#111111] hover:bg-[#F5F5F7] transition-colors flex items-center justify-center focus:outline-none"
        aria-label="More options"
      >
        <MoreHorizontal size={17} />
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
          {copied ? (
            <Check size={15} className="text-emerald-600" />
          ) : (
            <Share2 size={15} className="text-[#6E6E73]" />
          )}
          <span>{copied ? "Link copied" : "Share community"}</span>
        </DropdownMenuItem>
        <DropdownMenuItem className="gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-medium text-[#111111] cursor-pointer focus:bg-[#F5F5F7]">
          <BellOff size={15} className="text-[#6E6E73]" />
          <span>Mute notifications</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator className="my-1 bg-[#F0F0F3]" />
        <DropdownMenuItem
          variant="destructive"
          className="gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-medium text-red-600 cursor-pointer hover:bg-red-50 hover:text-red-700 focus:bg-red-50 focus:text-red-700 transition-colors"
        >
          <Flag size={15} />
          <span>Report</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col gap-6">
      {/* ─── TOP SOCIAL-MEDIA-STYLE HEADER CARD ─── */}
      <section className="bg-white rounded-[20px] border border-[#E5E5EA]">
        {/* Cover Banner */}
        <div className="relative h-44 sm:h-52 w-full bg-[#F5F5F7] rounded-t-[20px] overflow-hidden">
          {community.bannerUrl ? (
            <img
              src={community.bannerUrl}
              alt={`${community.name} banner`}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className="w-full h-full"
              style={{
                background: "linear-gradient(135deg, #F5F5F7 0%, #EBF2C2 100%)",
              }}
            />
          )}
        </div>

        {/* Avatar (with bottom-right verified badge) + Join Community & Dropdown */}
        <div className="px-6 sm:px-8 -mt-12 sm:-mt-14 relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0">
            <div className="w-full h-full rounded-full bg-white border-4 border-white ring-1 ring-[#E5E5EA] overflow-hidden flex items-center justify-center shadow-xs">
              {community.logoUrl ? (
                <img
                  src={community.logoUrl}
                  alt={community.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Building2 size={32} className="text-[#6E6E73]" strokeWidth={1.6} />
              )}
            </div>
            {community.cklVerified && (
              <span
                className="absolute bottom-0.5 right-0.5 w-6 h-6 rounded-full bg-white flex items-center justify-center shadow-sm ring-1 ring-[#E5E5EA] overflow-hidden"
                title="Verified by Cirkkl"
                aria-label="Verified by Cirkkl"
              >
                <img src="/cklverify.svg" alt="Verified by Cirkkl" className="w-full h-full scale-110" />
              </span>
            )}
          </div>

          <div className="hidden sm:flex items-center gap-2 pt-16 pb-1">
            {renderJoinButton(false)}
            {renderMoreMenu()}
          </div>
        </div>

        {/* Org Details */}
        <div className="px-6 sm:px-8 pt-4 pb-6">
          {joinError && (
            <div className="mb-3 px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 text-red-600 text-[12px] font-medium">
              {joinError}
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 flex items-center gap-2.5">
              <h1 className="truncate text-xl sm:text-[26px] font-bold text-[#111111] tracking-tight">
                {community.name}
              </h1>
              {community.visibility === "private" && (
                <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F5F5F7] border border-[#E5E5EA] text-[12px] font-medium text-[#111111]">
                  <Lock size={12} />
                  Private
                </span>
              )}
            </div>
            <div className="sm:hidden shrink-0">{renderMoreMenu()}</div>
          </div>

          {/* Plain text counts with platform-only tooltip */}
          <div className="mt-2 relative inline-flex items-center gap-5 text-[14px] group/stats">
            <span>
              <span className="font-semibold text-[#111111]">{community.memberCount}</span>{" "}
              <span className="text-[#6E6E73]">
                {community.memberCount === 1 ? "member" : "members"}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span>
                <span className="font-semibold text-[#111111]">{community.eventCount}</span>{" "}
                <span className="text-[#6E6E73]">
                  {community.eventCount === 1 ? "event" : "events"}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setShowStatsTip((prev) => !prev)}
                onBlur={() => setShowStatsTip(false)}
                className="text-[#9E9EA7] hover:text-[#111111] transition-colors inline-flex items-center justify-center translate-y-[0.5px] focus:outline-none"
                aria-label="About member and event counts"
              >
                <Info size={14} />
              </button>
            </span>
            <span
              role="tooltip"
              className={`pointer-events-none absolute bottom-full left-0 mb-2 w-64 sm:w-72 px-3 py-2 rounded-xl bg-[#111111] text-white text-[11px] font-medium leading-snug shadow-md z-50 transition-all duration-150 ${
                showStatsTip
                  ? "visible opacity-100"
                  : "invisible opacity-0 group-hover/stats:visible group-hover/stats:opacity-100"
              }`}
            >
              Counts reflect members and events listed on Cirkkl only, not official organisation totals outside the platform.
            </span>
          </div>

          {/* Short Description */}
          <p className="mt-3 text-[14px] text-[#48484A] leading-relaxed max-w-2xl">
            {shortDescription}
          </p>

          {/* Category | Address */}
          {metaLine && (
            <p className="mt-2 text-[13px] text-[#6E6E73]">{metaLine}</p>
          )}

          {/* Circular Social Media & Website Icons */}
          {socialCircleItems.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              {socialCircleItems.map((item) => (
                <a
                  key={item.key}
                  href={normalizeUrl(item.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={item.label}
                  aria-label={item.label}
                  className={`w-10 h-10 rounded-full border border-[#E5E5EA] bg-white text-[#111111] transition-colors flex items-center justify-center ${item.hoverClass}`}
                >
                  {item.icon}
                </a>
              ))}
            </div>
          )}

          {/* Mobile Join Button below social links */}
          <div className="sm:hidden mt-4">{renderJoinButton(true)}</div>
        </div>
      </section>

      {/* ─── SIDEBAR NAVIGATION + DYNAMIC CONTENT ─── */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        <aside className="w-full lg:w-[240px] shrink-0 lg:sticky lg:top-6">
          <div className="bg-white rounded-[20px] border border-[#E5E5EA] p-2 flex lg:flex-col gap-1 overflow-x-auto">
            {SECTIONS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectSection(id)}
                className={`px-3.5 py-2.5 rounded-xl text-[13px] font-medium transition-all text-left whitespace-nowrap ${
                  activeSection === id
                    ? "text-[#111111] shadow-sm"
                    : "text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7]"
                }`}
                style={
                  activeSection === id
                    ? { background: "linear-gradient(135deg, #cfe467 0%, #c8de58 100%)" }
                    : {}
                }
              >
                {label}
              </button>
            ))}
          </div>
        </aside>

        <div className="flex-1 min-w-0 w-full min-h-[520px]">
          {community.visibility === "private" && !community.isMember && activeSection !== "about" ? (
            <div className="bg-white rounded-[20px] border border-[#E5E5EA] p-12 text-center flex flex-col items-center justify-center">
              <div className="w-12 h-12 rounded-2xl bg-[#F5F5F7] flex items-center justify-center mb-4">
                <Lock size={20} className="text-[#111111]" strokeWidth={1.6} />
              </div>
              <h2 className="text-[16px] font-bold text-[#111111] mb-1">
                This community is private
              </h2>
              <p className="text-[13px] text-[#6E6E73] max-w-md">
                Only approved members can view {community.name}&apos;s internal
                announcements, events, and member list.
              </p>
            </div>
          ) : (
            <>
              {activeSection === "announcements" &&
            (initialAnnouncements.length === 0 ? (
              <div className="bg-white rounded-[20px] border border-[#E5E5EA] p-12 text-center flex flex-col items-center justify-center">
                <Image
                  src="/noNotification.png"
                  alt="No announcements"
                  width={200}
                  height={200}
                  className="mb-4 opacity-90"
                />
                <h2 className="text-[15px] font-bold text-[#111111] mb-1">No announcements yet</h2>
                <p className="text-[13px] text-[#6E6E73] max-w-sm">
                  Updates and announcements from {community.name} will appear here.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {initialAnnouncements.map((item) => (
                  <article
                    key={item.id}
                    className="bg-white rounded-[20px] border border-[#E5E5EA] p-6"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2 flex-wrap min-w-0 pt-0.5">
                        <h3 className="text-[16px] font-bold text-[#111111] tracking-tight">
                          {item.title}
                        </h3>
                        {item.isPinned && (
                          <span
                            title="Pinned"
                            aria-label="Pinned"
                            className="inline-flex items-center justify-center text-[#8E8E93] shrink-0"
                          >
                            <Pin size={16} className="fill-[#8E8E93] text-[#8E8E93] rotate-45" />
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[12px] text-[#9E9EA7]">
                          {item.isEdited
                            ? `Edited | ${formatAnnouncementTime(item.updatedAt || item.createdAt)}`
                            : formatAnnouncementTime(item.createdAt)}
                        </span>
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            className="w-8 h-8 -mr-1.5 rounded-full text-[#9E9EA7] hover:text-[#111111] hover:bg-[#F0F0F3] transition-colors flex items-center justify-center shrink-0 focus:outline-none"
                            aria-label="Announcement options"
                          >
                            <MoreHorizontal size={16} />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            side="bottom"
                            align="end"
                            sideOffset={-32}
                            className="w-40 rounded-2xl border border-[#E5E5EA] bg-white p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.12)]"
                          >
                            <DropdownMenuItem
                              variant="destructive"
                              className="gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-red-600 cursor-pointer hover:bg-red-50 hover:text-red-700 focus:bg-red-50 focus:text-red-700 transition-colors"
                            >
                              <Flag size={14} />
                              <span>Report</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                    <p className="mt-2 text-[14px] text-[#3A3A3C] leading-relaxed whitespace-pre-line">
                      {item.body}
                    </p>
                    {item.links && item.links.length > 0 && (
                      <div className="mt-3 flex flex-col gap-1.5">
                        {item.links.map((link, idx) => (
                          <a
                            key={idx}
                            href={normalizeUrl(link)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group inline-flex items-center gap-1.5 text-[13px] font-medium text-[#111111] w-fit max-w-full"
                          >
                            <Link2 size={13} className="text-[#6E6E73] group-hover:text-[#111111] shrink-0 transition-colors" />
                            <span className="truncate underline decoration-[#D1D1D6] underline-offset-4 group-hover:decoration-[#111111] transition-colors">
                              {link.replace(/^https?:\/\/(www\.)?/i, "")}
                            </span>
                            <ArrowUpRight size={13} className="text-[#9E9EA7] group-hover:text-[#111111] shrink-0 transition-colors" />
                          </a>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            ))}

          {activeSection === "events" &&
            (initialEvents.length === 0 ? (
              <div className="bg-white rounded-[20px] border border-[#E5E5EA] p-12 text-center flex flex-col items-center justify-center">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4"
                  style={{ background: "linear-gradient(135deg, #F5F5F7 0%, #EBF2C2 100%)" }}
                >
                  <Calendar size={20} className="text-[#111111]" strokeWidth={1.6} />
                </div>
                <h2 className="text-[15px] font-bold text-[#111111] mb-1">No events yet</h2>
                <p className="text-[13px] text-[#6E6E73] max-w-sm">
                  Published events hosted by {community.name} will appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {initialEvents.map((ev) => (
                  <EventCard key={ev.id} event={mapToEventCard(ev)} />
                ))}
              </div>
            ))}

          {activeSection === "core-members" &&
            (initialCoreMembers.length === 0 ? (
              <div className="bg-white rounded-[20px] border border-[#E5E5EA] p-12 text-center flex flex-col items-center justify-center">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4"
                  style={{ background: "linear-gradient(135deg, #F5F5F7 0%, #EBF2C2 100%)" }}
                >
                  <Users size={20} className="text-[#111111]" strokeWidth={1.6} />
                </div>
                <h2 className="text-[15px] font-bold text-[#111111] mb-1">
                  No core members yet
                </h2>
                <p className="text-[13px] text-[#6E6E73] max-w-sm">
                  Executive team members of {community.name} will appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {initialCoreMembers.map((member) => (
                  <article
                    key={member.id}
                    className="rounded-[16px] bg-white border border-[#E5E5EA] overflow-hidden flex flex-col"
                  >
                    {/* Banner */}
                    <div className="relative h-24 sm:h-28 w-full bg-[#F5F5F7] overflow-hidden shrink-0">
                      {member.bannerUrl ? (
                        <img
                          src={member.bannerUrl}
                          alt={`${member.name} banner`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div
                          className="w-full h-full"
                          style={{
                            background:
                              "linear-gradient(135deg, #F5F5F7 0%, #EFEFF4 55%, #EBF2C2 100%)",
                          }}
                        />
                      )}
                    </div>

                    {/* Centered Profile Avatar */}
                    <div className="px-5 -mt-10 mb-3 relative z-10 flex justify-center">
                      <div className="w-20 h-20 rounded-full bg-white border-4 border-white ring-1 ring-[#E5E5EA] overflow-hidden flex items-center justify-center shrink-0">
                        {member.avatarUrl ? (
                          <img
                            src={member.avatarUrl}
                            alt={member.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <img
                            src={`https://api.dicebear.com/7.x/notionists/svg?seed=${member.userId}`}
                            alt={member.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                    </div>

                    {/* Centered Name, Role & Social Icons */}
                    <div className="px-5 pb-6 text-center flex flex-col items-center">
                      <h3 className="text-[16px] font-bold text-[#111111] leading-snug truncate max-w-full">
                        {member.name}
                      </h3>
                      <p className="mt-1 text-[13px] font-medium text-[#6E6E73]">
                        {member.role}
                      </p>
                      {member.bio?.trim() && (
                        <p className="mt-2 text-[12px] text-[#6E6E73] leading-relaxed line-clamp-3">
                          {member.bio}
                        </p>
                      )}
                      <div className="mt-3.5 flex items-center justify-center gap-2">
                        {member.linkedinUrl?.trim() ? (
                          <a
                            href={normalizeUrl(member.linkedinUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${member.name} LinkedIn`}
                            className="w-8 h-8 rounded-full border border-[#E5E5EA] bg-white text-[#111111] hover:text-[#0A66C2] hover:border-[#0A66C2]/50 hover:bg-[#0A66C2]/10 transition-colors flex items-center justify-center"
                          >
                            <LinkedInSvg />
                          </a>
                        ) : (
                          <span
                            aria-disabled="true"
                            title="LinkedIn not added"
                            className="w-8 h-8 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] text-[#9E9EA7] opacity-50 cursor-not-allowed flex items-center justify-center"
                          >
                            <LinkedInSvg />
                          </span>
                        )}
                        {member.githubUrl?.trim() ? (
                          <a
                            href={normalizeUrl(member.githubUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${member.name} GitHub`}
                            className="w-8 h-8 rounded-full border border-[#E5E5EA] bg-white text-[#111111] hover:border-[#111111] hover:bg-[#111111]/5 transition-colors flex items-center justify-center"
                          >
                            <BrandSvg path={siGithub.path} title="GitHub" />
                          </a>
                        ) : (
                          <span
                            aria-disabled="true"
                            title="GitHub not added"
                            className="w-8 h-8 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] text-[#9E9EA7] opacity-50 cursor-not-allowed flex items-center justify-center"
                          >
                            <BrandSvg path={siGithub.path} title="GitHub" />
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ))}
            </>
          )}

          {activeSection === "about" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Description, Mission, Vision */}
              <div className="lg:col-span-7 bg-white rounded-[20px] border border-[#E5E5EA] overflow-hidden">
                <div className="px-6 py-4 border-b border-[#E5E5EA]">
                  <h2 className="text-[14px] font-bold text-[#111111]">
                    About {community.name}
                  </h2>
                </div>
                <div className="p-6 flex flex-col gap-6">
                  <p className="text-[14px] text-[#48484A] leading-relaxed whitespace-pre-line">
                    {community.description?.trim() || shortDescription}
                  </p>

                  {(community.mission || community.vision) && (
                    <div className="flex flex-col gap-5 pt-5 border-t border-[#F0F0F3]">
                      {community.mission && (
                        <div>
                          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] mb-1.5">
                            Mission
                          </h3>
                          <p className="text-[14px] text-[#48484A] leading-relaxed">
                            {community.mission}
                          </p>
                        </div>
                      )}
                      {community.vision && (
                        <div>
                          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] mb-1.5">
                            Vision
                          </h3>
                          <p className="text-[14px] text-[#48484A] leading-relaxed">
                            {community.vision}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Contact & Links Card matching ProfilePage SectionCard */}
              <div className="lg:col-span-5 bg-white rounded-[20px] border border-[#E5E5EA] overflow-hidden">
                <div className="px-6 py-4 border-b border-[#E5E5EA]">
                  <h2 className="text-[14px] font-bold text-[#111111]">Contact & Links</h2>
                </div>
                <div className="p-6 flex flex-col gap-5">
                  {community.contactEmail || community.phone || community.location ? (
                    <div className="flex flex-col gap-4">
                      {community.contactEmail && (
                        <a
                          href={`mailto:${community.contactEmail}`}
                          className="flex items-start gap-3 group"
                        >
                          <div className="w-9 h-9 rounded-[10px] border border-[#E5E5EA] bg-[#FAFAFB] flex items-center justify-center shrink-0 mt-0.5">
                            <Mail size={15} className="text-[#6E6E73]" strokeWidth={1.8} />
                          </div>
                          <div className="flex flex-col gap-0.5 min-w-0">
                            <p className="text-[12px] font-semibold text-[#6E6E73]">Email</p>
                            <p className="text-[13px] font-medium text-[#111111] group-hover:underline break-all">
                              {community.contactEmail}
                            </p>
                          </div>
                        </a>
                      )}
                      {community.phone && (
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 rounded-[10px] border border-[#E5E5EA] bg-[#FAFAFB] flex items-center justify-center shrink-0 mt-0.5">
                            <Phone size={15} className="text-[#6E6E73]" strokeWidth={1.8} />
                          </div>
                          <div className="flex flex-col gap-0.5 min-w-0">
                            <p className="text-[12px] font-semibold text-[#6E6E73]">Phone</p>
                            <p className="text-[13px] font-medium text-[#111111]">
                              {community.phone}
                            </p>
                          </div>
                        </div>
                      )}
                      {community.location && (
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 rounded-[10px] border border-[#E5E5EA] bg-[#FAFAFB] flex items-center justify-center shrink-0 mt-0.5">
                            <MapPin size={15} className="text-[#6E6E73]" strokeWidth={1.8} />
                          </div>
                          <div className="flex flex-col gap-0.5 min-w-0">
                            <p className="text-[12px] font-semibold text-[#6E6E73]">Location</p>
                            <p className="text-[13px] font-medium text-[#111111]">
                              {community.location}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-[13px] text-[#6E6E73]">No contact details added.</p>
                  )}

                  {socialCircleItems.length > 0 && (
                    <div className="pt-4 border-t border-[#F0F0F3] flex flex-col gap-1">
                      {socialCircleItems.map((item) => (
                        <a
                          key={item.key}
                          href={normalizeUrl(item.url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="-mx-2 px-2 py-2 rounded-xl flex items-center justify-between gap-3 hover:bg-[#F7F7F8] transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className="w-9 h-9 rounded-[10px] bg-[#F5F5F7] flex items-center justify-center shrink-0"
                              style={{ color: item.color }}
                            >
                              {item.icon}
                            </div>
                            <div className="min-w-0">
                              <p className="text-[13px] font-semibold text-[#111111]">
                                {item.label}
                              </p>
                              <p className="text-[11px] text-[#6E6E73] truncate">
                                {item.url.replace(/^https?:\/\/(www\.)?/i, "")}
                              </p>
                            </div>
                          </div>
                          <ArrowUpRight size={13} className="text-[#9E9EA7] shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <Dialog
        open={confirmUnjoinOpen}
        onOpenChange={(open) => !joining && setConfirmUnjoinOpen(open)}
      >
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-[420px] p-6 rounded-[18px]"
        >
          <DialogTitle className="text-[16px] font-bold text-[#111111]">
            Leave {community.name}?
          </DialogTitle>
          <p className="text-[13px] text-[#6E6E73] mt-2 leading-relaxed">
            {isManaging ? (
              <>
                Are you sure you want to leave{" "}
                <span className="font-semibold text-[#111111]">
                  {community.name}
                </span>
                ? If you leave, you will be removed from your{" "}
                <span className="font-semibold text-[#111111] capitalize">
                  {community.membershipRole}
                </span>{" "}
                role and lose management access.
              </>
            ) : (
              <>
                Are you sure you want to leave{" "}
                <span className="font-semibold text-[#111111]">
                  {community.name}
                </span>
                ?
              </>
            )}
          </p>
          <div className="flex justify-end gap-2 mt-5">
            <button
              type="button"
              disabled={joining}
              onClick={() => setConfirmUnjoinOpen(false)}
              className="px-4 py-2 rounded-[10px] border border-[#E5E5EA] text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={joining}
              onClick={handleConfirmUnjoin}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-red-600 text-white text-[13px] font-medium hover:bg-red-700 disabled:opacity-60"
            >
              {joining && <Loader2 size={14} className="animate-spin" />}
              Leave Community
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
