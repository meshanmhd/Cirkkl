"use client";

import { useState, useEffect, useRef } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuGroup,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DotQRCode } from "@/components/ui/DotQRCode";
import { useAuth } from "@/lib/auth/context";
import { signOutAction } from "@/app/actions/auth";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, ChevronLeft, Bell, ExternalLink } from "lucide-react";
import { getUserTickets } from "@/app/actions/registration";
import { api, ManagedEventItem, NotificationItem } from "@/lib/api";

interface EventRegistration {
  ticket_code: string;
  event_id: string;
  event_title: string;
  status?: string;
  start_date?: string | null;
  end_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  date_str?: string | null;
  created_at?: string | null;
}

function formatEventShortDate(rawDate?: string | null): string | null {
  if (!rawDate) return null;
  const d = new Date(rawDate.includes("T") ? rawDate : `${rawDate}T00:00:00`);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getEventEndTime(ticket: EventRegistration): number | null {
  const dateStr = ticket.end_date || ticket.date_str || ticket.start_date;
  if (!dateStr) return null;

  const datePart = dateStr.includes("T") ? dateStr.split("T")[0] : dateStr;
  const timePart = ticket.end_time || ticket.start_time;

  if (timePart) {
    const normalizedTime = timePart.length === 5 ? `${timePart}:00` : timePart;
    const parsed = new Date(`${datePart}T${normalizedTime}`);
    if (!isNaN(parsed.getTime())) {
      return parsed.getTime();
    }
  }

  const endOfDay = new Date(`${datePart}T23:59:59.999`);
  if (!isNaN(endOfDay.getTime())) {
    return endOfDay.getTime();
  }

  const fallback = new Date(dateStr);
  return isNaN(fallback.getTime()) ? null : fallback.getTime();
}

function isTicketActive(ticket: EventRegistration): boolean {
  const now = Date.now();
  if (ticket.created_at) {
    const regTime = new Date(ticket.created_at).getTime();
    if (!isNaN(regTime) && now < regTime) {
      return false;
    }
  }

  const endTimestamp = getEventEndTime(ticket);
  if (endTimestamp !== null && now > endTimestamp) {
    return false;
  }

  return true;
}

type NotificationBellPriority = "high" | "medium" | "low";

const PRIORITY_RANK: Record<NotificationBellPriority, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

function getNotificationPriority(notif: NotificationItem): NotificationBellPriority {
  const title = (notif.title || "").toLowerCase();
  const message = (notif.message || "").toLowerCase();

  if (
    notif.type === "org_invite" ||
    notif.type === "team_invite" ||
    title.includes("invite") ||
    title.includes("assigned as") ||
    title.includes("removed from") ||
    message.includes("removed from")
  ) {
    return "high";
  }

  if (
    notif.type === "registration_approved" ||
    notif.type === "registration_rejected" ||
    title.includes("accepted") ||
    title.includes("rejected") ||
    title.includes("approved") ||
    title.includes("declined") ||
    message.includes("accepted") ||
    message.includes("rejected")
  ) {
    return "medium";
  }

  return "low";
}

function getSeenIdsStorageKey(userId: string) {
  return `cirkkl_notif_bell_seen_${userId}`;
}

function readSeenNotificationIds(userId: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(getSeenIdsStorageKey(userId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((v): v is string => typeof v === "string"))
      : new Set();
  } catch {
    return new Set();
  }
}

function writeSeenNotificationIds(userId: string, ids: Iterable<string>) {
  if (typeof window === "undefined") return;
  try {
    const unique = Array.from(new Set(ids)).slice(-200);
    window.localStorage.setItem(getSeenIdsStorageKey(userId), JSON.stringify(unique));
  } catch {
    // Ignore storage quota errors
  }
}

function isPendingInviteNotification(notif: NotificationItem): boolean {
  return (
    (notif.type === "org_invite" || notif.type === "team_invite") &&
    (!notif.inviteStatus || notif.inviteStatus === "pending") &&
    !notif.isRead
  );
}

function computeBellPriority(
  items: NotificationItem[],
  userId: string
): NotificationBellPriority | null {
  const seenIds = readSeenNotificationIds(userId);
  let best: NotificationBellPriority | null = null;

  for (const notif of items) {
    const isPendingInvite = isPendingInviteNotification(notif);
    if (!isPendingInvite && (notif.isRead || seenIds.has(notif.id))) {
      continue;
    }
    const priority = getNotificationPriority(notif);
    if (!best || PRIORITY_RANK[priority] > PRIORITY_RANK[best]) {
      best = priority;
      if (best === "high") break;
    }
  }

  return best;
}

interface MenuUser {
  id: string;
  email?: string | null;
  qrCode?: string | null;
  user_metadata?: {
    full_name?: string;
    [key: string]: unknown;
  };
}

export function ProfileMenu({ initialUser = null, initialRole = "user", initialQrCode = null }: { initialUser?: MenuUser | null, initialRole?: string, initialQrCode?: string | null }) {
  const { user: authUser, role: authRole, loading: authLoading } = useAuth();
  const [user, setUser] = useState<MenuUser | null>(initialUser);
  const [role, setRole] = useState<string>(initialRole);
  const [qrCode, setQrCode] = useState<string | null>(initialQrCode);
  const [qrLoading, setQrLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  
  const [qrOpen, setQrOpen] = useState(false);
  const [selectedTicket, setSelectedTicket] = useState<EventRegistration | null>(null);
  
  const [menuOpen, setMenuOpen] = useState(false);
  const [eventsView, setEventsView] = useState(false);
  const [manageEventsView, setManageEventsView] = useState(false);
  
  const [myEvents, setMyEvents] = useState<EventRegistration[]>([]);
  const [managedEvents, setManagedEvents] = useState<ManagedEventItem[]>([]);
  const [managingOrgId, setManagingOrgId] = useState<string | null>(null);
  const [bellPriority, setBellPriority] = useState<NotificationBellPriority | null>(null);
  const bellNotificationsRef = useRef<NotificationItem[]>([]);
  const bellDismissPendingRef = useRef(false);

  const activeTickets = myEvents.filter(isTicketActive);
  
  const router = useRouter();

  const fetchRole = async () => {
    setQrLoading(true);
    try {
      const { profile } = await api.profile.get();
      if (profile) {
        setRole(profile.role);
        setQrCode(profile.cklId?.trim() || null);
      }
    } catch (err) {
      console.error("[ProfileMenu] Failed to load profile QR:", err);
    } finally {
      setQrLoading(false);
    }
  };

  const fetchMyEvents = async () => {
    try {
      const tickets = await getUserTickets();
      setMyEvents(tickets);
    } catch (err) {
      console.error("Error fetching registrations:", err);
    }
  };

  const fetchManagedEvents = async () => {
    try {
      const res = await api.events.listManaged();
      setManagedEvents(res.items || []);
    } catch {
      setManagedEvents([]);
    }
  };

  const fetchManagingOrgs = async () => {
    try {
      const res = await api.communities.mine({ relation: "managing", sort: "recent", limit: 1 });
      setManagingOrgId(res.items?.[0]?.id ?? null);
    } catch {
      setManagingOrgId(null);
    }
  };

  const fetchBellStatus = async (userId: string) => {
    try {
      const res = await api.notifications.list({ filter: "all", limit: 50 });
      bellNotificationsRef.current = res.items || [];
      if (bellDismissPendingRef.current) {
        bellDismissPendingRef.current = false;
        const existingSeen = readSeenNotificationIds(userId);
        writeSeenNotificationIds(userId, [
          ...existingSeen,
          ...bellNotificationsRef.current
            .filter((n) => !isPendingInviteNotification(n))
            .map((n) => n.id),
        ]);
      }
      setBellPriority(computeBellPriority(bellNotificationsRef.current, userId));
    } catch {
      setBellPriority(null);
    }
  };

  const handleBellClick = () => {
    if (!user?.id) {
      setBellPriority(null);
      return;
    }

    const existingSeen = readSeenNotificationIds(user.id);
    if (bellNotificationsRef.current.length > 0) {
      writeSeenNotificationIds(user.id, [
        ...existingSeen,
        ...bellNotificationsRef.current
          .filter((n) => !isPendingInviteNotification(n))
          .map((n) => n.id),
      ]);
      bellDismissPendingRef.current = false;
      setBellPriority(computeBellPriority(bellNotificationsRef.current, user.id));
    } else {
      bellDismissPendingRef.current = true;
      setBellPriority(null);
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("cirkkl:notifications-bell-seen", { detail: { userId: user.id } })
      );
    }
  };

  useEffect(() => {
    let mounted = true;
    let unsubStream: (() => void) | undefined;

    const handleBellSeenEvent = (e: Event) => {
      const custom = e as CustomEvent<{ userId?: string }>;
      if (authUser?.id && custom.detail?.userId === authUser.id) {
        if (bellNotificationsRef.current.length > 0) {
          setBellPriority(computeBellPriority(bellNotificationsRef.current, authUser.id));
        } else {
          setBellPriority(null);
        }
      }
    };

    const handleNotificationsUpdated = () => {
      if (authUser?.id) {
        void fetchBellStatus(authUser.id);
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("cirkkl:notifications-bell-seen", handleBellSeenEvent);
      window.addEventListener("cirkkl:notifications-updated", handleNotificationsUpdated);
    }

    if (authUser && !authLoading) {
      setUser(authUser);
      if (authRole) setRole(authRole);
      if (authUser.qrCode) {
        setQrCode((prev) => prev || authUser.qrCode?.trim() || null);
      }
      
      const isOrg = authRole === "organisation" || authRole === "organiser";
      const tasks = isOrg
        ? [fetchBellStatus(authUser.id)]
        : [fetchRole(), fetchMyEvents(), fetchManagedEvents(), fetchManagingOrgs(), fetchBellStatus(authUser.id)];

      Promise.all(tasks).finally(() => {
        if (mounted) setLoading(false);
      });

      unsubStream = api.notifications.stream((event, data) => {
        if (!mounted) return;
        if (event === "notification" && data && typeof data === "object" && "id" in data) {
          const incoming = data as NotificationItem;
          const current = bellNotificationsRef.current;
          if (!current.some((n) => n.id === incoming.id)) {
            const next = [incoming, ...current].slice(0, 50);
            bellNotificationsRef.current = next;
            bellDismissPendingRef.current = false;
            setBellPriority(computeBellPriority(next, authUser.id));
          }
        } else {
          void fetchBellStatus(authUser.id);
        }
      });
    } else if (!authLoading && !authUser && !initialUser) {
      setUser(null);
      setRole("user");
      setMyEvents([]);
      setManagedEvents([]);
      setManagingOrgId(null);
      bellNotificationsRef.current = [];
      setBellPriority(null);
      setLoading(false);
    } else if (authLoading && !initialUser) {
      setLoading(true);
    }

    return () => {
      mounted = false;
      unsubStream?.();
      if (typeof window !== "undefined") {
        window.removeEventListener("cirkkl:notifications-bell-seen", handleBellSeenEvent);
        window.removeEventListener("cirkkl:notifications-updated", handleNotificationsUpdated);
      }
    };
  }, [authUser, authRole, authLoading, initialUser]);

  useEffect(() => {
    if (initialUser && !user) {
      setUser(initialUser);
      if (initialRole) setRole(initialRole);
    }
  }, [initialUser, initialRole, user]);

  const handleSignOut = async () => {
    await signOutAction();
    router.push("/login");
  };

  if (loading || authLoading) {
    return <div className="w-8 h-8 rounded-full bg-gray-200 animate-pulse shrink-0"></div>;
  }

  if (!user) {
    return (
      <div className="flex items-center gap-3 shrink-0">
        <Link
          href="/login"
          className="px-4 py-2 rounded-lg text-sm font-medium text-[#111111] hover:bg-[#E5E5EA]/60 transition-all duration-200"
        >
          Log in
        </Link>
        <Link
          href="/signup"
          className="px-4 py-2 rounded-lg text-sm font-semibold text-[#111111] transition-all duration-200 hover:opacity-90 hover:scale-[1.02] active:scale-[0.98]"
          style={{ background: "#cfe467" }}
        >
          Sign Up
        </Link>
      </div>
    );
  }

  const getInitials = (name: string) => {
    return name
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .substring(0, 2) || "U";
  };

  const fullName = user.user_metadata?.full_name || user.email?.split("@")[0] || "User";

  return (
    <div className="flex items-center gap-2.5">
      <Link
        href="/notifications"
        onClick={handleBellClick}
        className="relative w-9 h-9 rounded-[10px] flex items-center justify-center text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7] transition-all duration-200 shrink-0"
      >
        <Bell style={{ width: "18px", height: "18px" }} strokeWidth={1.8} />
        {bellPriority && (
          <span
            aria-label="New notification"
            className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ring-1 ring-white ${
              bellPriority === "high"
                ? "bg-red-500"
                : bellPriority === "medium"
                  ? "bg-orange-500"
                  : "bg-green-500"
            }`}
          />
        )}
      </Link>
      
      <div className="relative shrink-0">
        <DropdownMenu 
          open={menuOpen} 
          onOpenChange={(open) => {
            setMenuOpen(open);
            if (open && user && !["organisation", "organiser"].includes(role)) {
              void fetchManagedEvents();
              void fetchManagingOrgs();
            }
            // Reset to profile view when closing
            if (!open) {
              setTimeout(() => {
                setEventsView(false);
                setManageEventsView(false);
              }, 200);
            }
          }}
        >
          <DropdownMenuTrigger className="rounded-full shrink-0 overflow-hidden outline-none ring-2 ring-transparent focus-visible:ring-[#cfe467] transition-all">
            <Avatar className="h-9 w-9 border border-[#E5E5EA]">
              <AvatarImage src={user.user_metadata?.avatar_url || (user as any).avatar_url || (user as any).avatarUrl || `https://api.dicebear.com/7.x/notionists/svg?seed=${user.id}`} alt={fullName} />
              <AvatarFallback className="bg-[#F5F5F7] text-[#111111] font-medium text-xs">
                {getInitials(fullName)}
              </AvatarFallback>
            </Avatar>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className={`${manageEventsView || eventsView ? "w-96" : "w-72"} rounded-xl border-[#E5E5EA] shadow-xl p-2 bg-white transition-all duration-200`}
          >
            {!eventsView && !manageEventsView ? (
              <>
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="font-normal px-2 py-2">
                    <div className="flex flex-col space-y-1">
                      <p className="text-sm font-semibold text-[#111111]">{fullName}</p>
                      <p className="text-xs leading-none text-[#6E6E73] truncate">{user.email}</p>
                    </div>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator className="bg-[#E5E5EA] my-1" />
                {["organisation", "organiser"].includes(role) ? (
                  <DropdownMenuItem
                    className="cursor-pointer rounded-lg px-2 py-2 text-sm text-[#111111] hover:bg-[#F5F5F7] focus:bg-[#F5F5F7]"
                    onClick={() => router.push("/dashboard/events")}
                  >
                    Dashboard
                  </DropdownMenuItem>
                ) : (
                  <>
                    <DropdownMenuItem
                      className="cursor-pointer rounded-lg px-2 py-2 text-sm text-[#111111] hover:bg-[#F5F5F7] focus:bg-[#F5F5F7]"
                      onClick={() => {
                        setQrOpen(true);
                        if (!qrCode) {
                          void fetchRole();
                        }
                      }}
                    >
                      My QR
                    </DropdownMenuItem>
                    
                    <DropdownMenuItem
                      className="cursor-pointer rounded-lg px-2 py-2 text-sm text-[#111111] hover:bg-[#F5F5F7] focus:bg-[#F5F5F7] flex items-center justify-between"
                      closeOnClick={false}
                      onClick={(e) => {
                        e.preventDefault();
                        setEventsView(true);
                      }}
                    >
                      <span>My tickets</span>
                      <ChevronRight size={14} className="text-[#6E6E73]" />
                    </DropdownMenuItem>

                    {managedEvents.length > 0 && (
                      <DropdownMenuItem
                        className="cursor-pointer rounded-lg px-2 py-2 text-sm text-[#111111] hover:bg-[#F5F5F7] focus:bg-[#F5F5F7] flex items-center justify-between"
                        closeOnClick={false}
                        onClick={(e) => {
                          e.preventDefault();
                          setManageEventsView(true);
                        }}
                      >
                        <span>Manage Events</span>
                        <ChevronRight size={14} className="text-[#6E6E73]" />
                      </DropdownMenuItem>
                    )}

                    {managingOrgId && (
                      <DropdownMenuItem
                        className="cursor-pointer rounded-lg px-2 py-2 text-sm text-[#111111] hover:bg-[#F5F5F7] focus:bg-[#F5F5F7] flex items-center justify-between"
                        onClick={() => {
                          window.open(
                            `/dashboard?orgId=${encodeURIComponent(managingOrgId)}`,
                            "_blank",
                            "noopener,noreferrer"
                          );
                        }}
                      >
                        <span>Cirkkl Hub</span>
                        <ExternalLink className="size-3.5 text-[#6E6E73] opacity-0 group-hover/dropdown-menu-item:opacity-100 group-focus/dropdown-menu-item:opacity-100 transition-opacity" />
                      </DropdownMenuItem>
                    )}
                    
                    <DropdownMenuItem
                      className="cursor-pointer rounded-lg px-2 py-2 text-sm text-[#111111] hover:bg-[#F5F5F7] focus:bg-[#F5F5F7]"
                      onClick={() => router.push("/profile")}
                    >
                      Profile
                    </DropdownMenuItem>
                    <DropdownMenuItem className="cursor-pointer rounded-lg px-2 py-2 text-sm text-[#111111] hover:bg-[#F5F5F7] focus:bg-[#F5F5F7]">
                      Settings
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuSeparator className="bg-[#E5E5EA] my-1" />
                <DropdownMenuItem
                  className="cursor-pointer rounded-lg px-2 py-2 text-sm text-red-600 hover:bg-red-50 focus:bg-red-50 focus:text-red-600"
                  onClick={handleSignOut}
                >
                  Log out
                </DropdownMenuItem>
              </>
            ) : manageEventsView ? (
              <>
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="font-normal px-2 py-1.5">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setManageEventsView(false);
                        }}
                        className="w-6 h-6 rounded-md flex items-center justify-center bg-[#F5F5F7] text-[#6E6E73] hover:bg-[#E5E5EA] hover:text-[#111111] transition-colors shrink-0 cursor-pointer"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <p className="text-sm font-semibold text-[#111111]">Manage Events</p>
                    </div>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator className="bg-[#E5E5EA] my-1.5" />
                {managedEvents.length === 0 ? (
                  <p className="px-3 py-5 text-xs text-[#6E6E73] text-center">No events assigned</p>
                ) : (
                  <div className="max-h-72 overflow-y-auto flex flex-col gap-1 py-0.5">
                    {managedEvents.map((ev) => {
                      const formattedDate = formatEventShortDate(ev.startDate || ev.date);

                      return (
                        <DropdownMenuItem
                          key={ev.id}
                          className="cursor-pointer rounded-lg px-3 py-2.5 hover:bg-[#F5F5F7] focus:bg-[#F5F5F7] flex flex-col items-stretch gap-1 transition-colors"
                          onClick={() => {
                            setMenuOpen(false);
                            setManageEventsView(false);
                            window.open(`/manage-events/${ev.id}`, "_blank", "noopener,noreferrer");
                          }}
                        >
                          <p className="text-[13px] font-semibold text-[#111111] truncate leading-snug">
                            {ev.title}
                          </p>
                          <div className="flex items-center gap-1.5 text-[12px] text-[#6E6E73]">
                            <span className="capitalize font-medium">{ev.role}</span>
                            {formattedDate && (
                              <>
                                <span className="text-[#D1D1D6]">|</span>
                                <span className="text-[#9E9EA7]">{formattedDate}</span>
                              </>
                            )}
                          </div>
                        </DropdownMenuItem>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <>
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="font-normal px-2 py-1.5">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setEventsView(false);
                        }}
                        className="w-6 h-6 rounded-md flex items-center justify-center bg-[#F5F5F7] text-[#6E6E73] hover:bg-[#E5E5EA] transition-colors shrink-0 cursor-pointer"
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <p className="text-sm font-semibold text-[#111111]">My tickets</p>
                    </div>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator className="bg-[#E5E5EA] my-1.5" />
                {activeTickets.length === 0 ? (
                  <p className="px-3 py-5 text-xs text-[#6E6E73] text-center">No tickets found</p>
                ) : (
                  <div className="max-h-72 overflow-y-auto flex flex-col gap-1 py-0.5">
                    {activeTickets.map((reg) => {
                      const formattedDate = formatEventShortDate(reg.start_date || reg.date_str || reg.end_date);
                      return (
                        <DropdownMenuItem
                          key={reg.event_id}
                          className="cursor-pointer rounded-lg px-3 py-2.5 hover:bg-[#F5F5F7] focus:bg-[#F5F5F7] flex flex-col items-stretch gap-1 transition-colors"
                          onClick={() => {
                            setMenuOpen(false);
                            setEventsView(false);
                            setSelectedTicket(reg);
                          }}
                        >
                          <p className="text-[13px] font-semibold text-[#111111] truncate leading-snug">
                            {reg.event_title}
                          </p>
                          {(reg.ticket_code || formattedDate) && (
                            <div className="flex items-center gap-1.5 text-[12px] text-[#6E6E73]">
                              {reg.ticket_code && (
                                <span className="font-medium uppercase">{reg.ticket_code}</span>
                              )}
                              {reg.ticket_code && formattedDate && (
                                <span className="text-[#D1D1D6]">|</span>
                              )}
                              {formattedDate && (
                                <span className="text-[#9E9EA7]">{formattedDate}</span>
                              )}
                            </div>
                          )}
                        </DropdownMenuItem>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Profile QR Dialog */}
      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent
          className="sm:max-w-sm rounded-[32px] p-0 bg-white border border-[#E5E5EA] overflow-hidden [&>button]:right-6 [&>button]:top-6 [&>button]:text-[#6E6E73] hover:[&>button]:text-[#111111]"
          style={{
            maskImage: "radial-gradient(circle at left calc(100% - 340px), transparent 16px, black 17px, black 100%), radial-gradient(circle at right calc(100% - 340px), transparent 16px, black 17px, black 100%)",
            maskSize: "51% 100%",
            maskPosition: "left, right",
            maskRepeat: "no-repeat",
            WebkitMaskImage: "radial-gradient(circle at left calc(100% - 340px), transparent 16px, black 17px, black 100%), radial-gradient(circle at right calc(100% - 340px), transparent 16px, black 17px, black 100%)",
            WebkitMaskSize: "51% 100%",
            WebkitMaskPosition: "left, right",
            WebkitMaskRepeat: "no-repeat",
          }}
        >
          <div className="relative flex flex-col items-center p-8 bg-gradient-to-b from-[#F5F5F7]/80 to-white">
            <div className="absolute top-[-10%] right-[-10%] w-64 h-64 bg-[#cfe467]/20 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute left-6 right-6 top-[calc(100%-340px)] border-t-[2px] border-dotted border-[#E5E5EA] z-0" />
            <DialogHeader className="w-full relative z-10 mb-8 mt-2">
              <DialogTitle className="text-center text-sm font-bold text-[#6E6E73] uppercase tracking-[0.2em]">Digital Pass</DialogTitle>
            </DialogHeader>
            {qrCode ? (
              <div className="relative z-10 flex flex-col items-center w-full">
                <div className="flex flex-col items-center mb-8">
                  <Avatar className="h-20 w-20 border-[3px] border-white shadow-sm mb-4 ring-1 ring-[#E5E5EA]">
                    <AvatarImage src={`https://api.dicebear.com/7.x/notionists/svg?seed=${user.id}`} alt={fullName} />
                    <AvatarFallback className="bg-[#cfe467] text-[#111111] font-bold text-xl">
                      {getInitials(fullName)}
                    </AvatarFallback>
                  </Avatar>
                  <h3 className="text-2xl font-bold text-[#111111] tracking-tight text-center">{fullName}</h3>
                  <p className="text-sm font-medium text-[#6E6E73] capitalize mt-1">
                    {role === "user" ? "Member" : role}
                  </p>
                </div>
                <div className="bg-white p-5 rounded-[28px] border border-[#E5E5EA] w-full max-w-[220px] aspect-square flex items-center justify-center relative">
                  <DotQRCode value={qrCode.toUpperCase()} size={180} />
                </div>
                <div className="mt-5 flex flex-col items-center">
                  <div className="bg-[#F5F5F7] rounded-2xl px-6 py-2.5 border border-[#E5E5EA]/60">
                    <p className="text-xl font-mono font-bold text-[#111111] tracking-[0.15em]">{qrCode.toUpperCase()}</p>
                  </div>
                </div>
              </div>
            ) : qrLoading ? (
              <div className="w-[200px] h-[200px] bg-[#F5F5F7] rounded-2xl flex items-center justify-center border border-[#E5E5EA] mt-12 animate-pulse">
                <p className="text-sm text-[#6E6E73] font-medium px-4 text-center">Loading QR pass…</p>
              </div>
            ) : (
              <div className="w-[200px] h-[200px] bg-[#F5F5F7] rounded-2xl flex items-center justify-center border-2 border-dashed border-[#E5E5EA] mt-12">
                <p className="text-sm text-[#6E6E73] font-medium px-4 text-center">No QR code found for this profile.</p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Event Ticket Dialog */}
      <Dialog open={!!selectedTicket} onOpenChange={(open) => { if (!open) setSelectedTicket(null); }}>
        <DialogContent
          className="sm:max-w-sm rounded-[32px] p-0 bg-white border border-[#E5E5EA] overflow-hidden [&>button]:right-6 [&>button]:top-6 [&>button]:text-[#6E6E73] hover:[&>button]:text-[#111111]"
          style={{
            maskImage: "radial-gradient(circle at left calc(100% - 260px), transparent 16px, black 17px, black 100%), radial-gradient(circle at right calc(100% - 260px), transparent 16px, black 17px, black 100%)",
            maskSize: "51% 100%",
            maskPosition: "left, right",
            maskRepeat: "no-repeat",
            WebkitMaskImage: "radial-gradient(circle at left calc(100% - 260px), transparent 16px, black 17px, black 100%), radial-gradient(circle at right calc(100% - 260px), transparent 16px, black 17px, black 100%)",
            WebkitMaskSize: "51% 100%",
            WebkitMaskPosition: "left, right",
            WebkitMaskRepeat: "no-repeat",
          }}
        >
          <div className="relative flex flex-col items-center p-8 bg-gradient-to-b from-[#F5F5F7]/80 to-white">
            <div className="absolute top-[-10%] left-[-10%] w-64 h-64 bg-[#cfe467]/20 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute left-6 right-6 top-[calc(100%-260px)] border-t-[2px] border-dotted border-[#E5E5EA] z-0" />
            <DialogHeader className="w-full relative z-10 mb-8 mt-2">
              <DialogTitle className="text-center text-sm font-bold text-[#6E6E73] uppercase tracking-[0.2em]">Event Ticket</DialogTitle>
            </DialogHeader>
            {selectedTicket && (
              <div className="relative z-10 flex flex-col items-center w-full">
                {isTicketActive(selectedTicket) ? (
                  <div className="bg-white p-5 rounded-[28px] border border-[#E5E5EA] w-full max-w-[220px] aspect-square flex items-center justify-center relative">
                    <DotQRCode value={selectedTicket.ticket_code.toUpperCase()} size={180} />
                  </div>
                ) : (
                  <div className="w-[200px] h-[200px] bg-[#F5F5F7] rounded-2xl flex items-center justify-center border-2 border-dashed border-[#E5E5EA]">
                    <p className="text-sm text-[#6E6E73] font-medium px-4 text-center">Ticket expired</p>
                  </div>
                )}
                <div className="mt-6 flex flex-col items-center gap-1">
                  <h3 className="text-lg font-bold text-[#111111] tracking-tight text-center leading-snug">
                    {selectedTicket.event_title}
                  </h3>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
