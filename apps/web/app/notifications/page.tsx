"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/context";
import {
  Loader2, Check, Users, Search,
  AlertCircle, Ticket, Trash2, Calendar, RefreshCw, Building2, ArrowUpRight, Eye
} from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import Navbar from "@/components/layout/Navbar";
import { api, NotificationItem, getErrorMessage } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";

function formatRelativeTime(dateInput: string | Date): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const timestamp = date.getTime();
  if (Number.isNaN(timestamp)) return "";

  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSeconds < 60) return "just now";

  const minutes = Math.floor(diffSeconds / 60);
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ${days === 1 ? "day" : "days"} ago`;

  const weeks = Math.floor(days / 7);
  if (days < 30) return `${weeks} ${weeks === 1 ? "week" : "weeks"} ago`;

  const months = Math.max(1, Math.floor(days / 30));
  if (days < 365) return `${months} ${months === 1 ? "month" : "months"} ago`;

  const years = Math.floor(days / 365);
  return `${years} ${years === 1 ? "year" : "years"} ago`;
}

export default function NotificationsPage() {
  const { user, loading: authLoading } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  
  const [activeTab, setActiveTab] = useState<"all" | "invites" | "general">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [successDialogOpen, setSuccessDialogOpen] = useState(false);
  const [successDialogMessage, setSuccessDialogMessage] = useState("");
  const [infoDialog, setInfoDialog] = useState<{ title: string; message: string } | null>(null);
  const [notLoggedIn, setNotLoggedIn] = useState(false);
  const [inviteToAccept, setInviteToAccept] = useState<NotificationItem | null>(null);
  const [inviteToReject, setInviteToReject] = useState<NotificationItem | null>(null);
  const [activeOrgInvite, setActiveOrgInvite] = useState<NotificationItem | null>(null);
  const [activeTeamInvite, setActiveTeamInvite] = useState<NotificationItem | null>(null);

  const loadNotifications = async () => {
    if (!user) {
      if (!authLoading) {
        setNotLoggedIn(true);
        setLoading(false);
      }
      return;
    }

    try {
      const res = await api.notifications.list({ filter: "all" });
      setNotifications(res.items);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | undefined;

    if (user) {
      setNotLoggedIn(false);
      api.notifications
        .list({ filter: "all" })
        .then((res) => {
          if (mounted) setNotifications(res.items);
        })
        .catch(console.error)
        .finally(() => {
          if (mounted) setLoading(false);
        });

      unsubscribe = api.notifications.stream(() => {
        if (mounted) {
          api.notifications
            .list({ filter: "all" })
            .then((res) => {
              if (mounted) setNotifications(res.items);
            })
            .catch(console.error);
        }
      });
    } else if (!authLoading) {
      setNotLoggedIn(true);
      setLoading(false);
    }

    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, [user, authLoading]);

  const notifyBellSync = () => {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("cirkkl:notifications-updated"));
    }
  };

  const handleRefresh = async () => {
    setLoading(true);
    await loadNotifications();
  };

  const markAllAsRead = async () => {
    try {
      await api.notifications.markAllRead();
      setNotifications(prev => prev.map(n =>
        ((n.type === 'team_invite' || n.type === 'org_invite') && (!n.inviteStatus || n.inviteStatus === 'pending'))
          ? n
          : { ...n, isRead: true }
      ));
      notifyBellSync();
    } catch (error) {
      console.error(error);
    }
  };

  const markSingleAsRead = async (id: string) => {
    try {
      await api.notifications.markRead(id);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, isRead: true } : n));
      notifyBellSync();
    } catch (error) {
      console.error(error);
    }
  };

  const handleOrgInviteError = (notif: NotificationItem, err: unknown, action: "join" | "decline") => {
    const msg = getErrorMessage(err);
    const lower = msg.toLowerCase();
    const orgLabel = notif.orgName || "this organisation";

    if (lower.includes("already been approved") || lower.includes("already a member")) {
      setNotifications(prev =>
        prev.map(n =>
          n.id === notif.id
            ? { ...n, inviteStatus: "approved", isRead: true }
            : n.type === "org_invite" && notif.orgId && n.orgId === notif.orgId
              ? { ...n, isRead: true }
              : n
        )
      );
      notifyBellSync();
      loadNotifications();
      setInfoDialog({
        title: "Already Joined",
        message: `You have already joined ${orgLabel}.`,
      });
      return;
    }

    if (lower.includes("already been rejected") || lower.includes("already been declined")) {
      setNotifications(prev =>
        prev.map(n =>
          n.id === notif.id
            ? { ...n, inviteStatus: "rejected", isRead: true }
            : n.type === "org_invite" && notif.orgId && n.orgId === notif.orgId
              ? { ...n, isRead: true }
              : n
        )
      );
      notifyBellSync();
      loadNotifications();
      setInfoDialog({
        title: "Already Declined",
        message: `You have already declined the invite from ${orgLabel}.`,
      });
      return;
    }

    if (lower.includes("not found") || lower.includes("no longer")) {
      setNotifications(prev =>
        prev.map(n =>
          n.id === notif.id || (n.type === "org_invite" && notif.orgId && n.orgId === notif.orgId)
            ? { ...n, isRead: true }
            : n
        )
      );
      notifyBellSync();
      loadNotifications();
      setInfoDialog({
        title: "Invite Unavailable",
        message: "This invite is no longer active or has already been handled.",
      });
      return;
    }

    setInfoDialog({
      title: action === "join" ? "Failed to Join Organisation" : "Failed to Reject Invite",
      message: msg,
    });
  };

  const handleAcceptOrgInvite = async (notif: NotificationItem) => {
    if (!notif.inviteId) return;
    setProcessingId(notif.id);
    try {
      const res = await api.org.acceptInvite(notif.inviteId);
      await api.notifications.markRead(notif.id);
      setNotifications(prev => prev.map(n =>
        n.id === notif.id
          ? { ...n, inviteStatus: 'approved', isRead: true }
          : n.type === 'org_invite' && notif.orgId && n.orgId === notif.orgId
            ? { ...n, isRead: true }
            : n
      ));
      notifyBellSync();
      setSuccessDialogMessage(`You have joined ${res.orgName} as a ${res.role}.`);
      setSuccessDialogOpen(true);
    } catch (err) {
      handleOrgInviteError(notif, err, "join");
    } finally {
      setProcessingId(null);
      setInviteToAccept(null);
      setActiveOrgInvite(null);
    }
  };

  const confirmAccept = async () => {
    if (!inviteToAccept) return;
    if (inviteToAccept.type === "org_invite") {
      await handleAcceptOrgInvite(inviteToAccept);
      return;
    }

    if (!inviteToAccept.teamId || !inviteToAccept.eventId) return;
    const { id, teamId, eventId, teamName, message } = inviteToAccept;
    setProcessingId(id);
    try {
      await api.registrations.acceptTeamInvite(teamId, eventId);
      await api.notifications.markRead(id);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, inviteStatus: 'approved', isRead: true } : n));
      notifyBellSync();
      const targetTeam = teamName || message.match(/join team (.+?) for/)?.[1] || "the team";
      setSuccessDialogMessage(`You have joined the team ${targetTeam}, for any query contact the team leader.`);
      setSuccessDialogOpen(true);
    } catch (err) {
      alert("Failed to accept invite: " + getErrorMessage(err));
    } finally {
      setProcessingId(null);
      setInviteToAccept(null);
    }
  };

  const confirmDecline = async () => {
    if (!inviteToReject) return;
    if (inviteToReject.type === "org_invite") {
      if (!inviteToReject.inviteId) return;
      const { id, inviteId } = inviteToReject;
      setProcessingId(id);
      try {
        await api.org.declineInvite(inviteId);
        await api.notifications.markRead(id);
        setNotifications(prev => prev.map(n =>
          n.id === id
            ? { ...n, inviteStatus: 'rejected', isRead: true }
            : n.type === 'org_invite' && inviteToReject.orgId && n.orgId === inviteToReject.orgId
              ? { ...n, isRead: true }
              : n
        ));
        notifyBellSync();
      } catch (err) {
        handleOrgInviteError(inviteToReject, err, "decline");
      } finally {
        setProcessingId(null);
        setInviteToReject(null);
        setActiveOrgInvite(null);
      }
      return;
    }

    if (!inviteToReject.teamId || !inviteToReject.eventId) return;
    const { id, teamId, eventId } = inviteToReject;
    setProcessingId(id);
    try {
      await api.registrations.declineTeamInvite(teamId, eventId);
      await api.notifications.markRead(id);
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, inviteStatus: 'rejected', isRead: true } : n));
      notifyBellSync();
    } catch (err) {
      alert("Failed to decline invite: " + getErrorMessage(err));
    } finally {
      setProcessingId(null);
      setInviteToReject(null);
    }
  };

  const getTitleDesc = (n: NotificationItem) => {
    if (n.type === 'team_invite') {
      const teamName = n.teamName || n.message.match(/join team (.+?) for/)?.[1] || "the team";
      const eventTitle = n.eventTitle || "the event";
      if (n.inviteStatus === 'approved') {
        return {
          title: "Team Invite Accepted",
          desc: `You joined ${teamName} for the event ${eventTitle}.`
        };
      }
      if (n.inviteStatus === 'rejected') {
        return {
          title: "Team Invite Rejected",
          desc: `You declined the invite to join ${teamName} for the event ${eventTitle}.`
        };
      }
      return {
        title: n.title || "Team Invite received",
        desc: n.message || `${n.senderName || 'Someone'} invited you to join ${teamName} for the event ${eventTitle}.`
      };
    }
    if (n.type === 'org_invite') {
      const orgName = n.orgName || "an organisation";
      const roleName = n.inviteRole || "member";
      if (n.inviteStatus === 'approved') {
        return {
          title: `Joined ${orgName}`,
          desc: `You joined ${orgName} as ${roleName}.`
        };
      }
      if (n.inviteStatus === 'rejected') {
        return {
          title: "Organisation Invite Declined",
          desc: `You declined the invite to join ${orgName}.`
        };
      }
      return {
        title: n.title || `Invite to join ${orgName}`,
        desc: n.message || `${orgName} invited you to join as ${roleName}.`
      };
    }
    return {
      title: n.title,
      desc: n.message
    };
  };

  const getBadgeInfo = (type: string) => {
    switch(type) {
      case 'team_invite':
        return { icon: Users, text: "Team Invite", color: "text-[#111111]" };
      case 'org_invite':
        return { icon: Building2, text: "Org Invite", color: "text-[#111111]" };
      case 'registration_approved':
      case 'registration_rejected':
        return { icon: Ticket, text: "Registration", color: "text-[#111111]" };
      case 'event_update':
        return { icon: Calendar, text: "Event Update", color: "text-[#111111]" };
      default:
        return { icon: AlertCircle, text: "System", color: "text-[#111111]" };
    }
  };

  const filtered = notifications.filter(n => {
    const isInvite = n.type === 'team_invite' || n.type === 'org_invite';
    if (activeTab === "invites" && !isInvite) return false;
    if (activeTab === "general" && isInvite) return false;
    if (searchQuery) {
       const search = searchQuery.toLowerCase();
       const { title, desc } = getTitleDesc(n);
       if (!title.toLowerCase().includes(search) && !desc.toLowerCase().includes(search)) return false;
    }
    return true;
  });

  const unreadTotal = notifications.filter(n => !n.isRead).length;

  return (
    <div className="min-h-screen bg-white font-geist">
      <Navbar />
      <div className="pt-24 pb-20 px-4 sm:px-8 max-w-6xl w-full mx-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
          <div>
            <h1 className="text-[24px] font-bold text-[#111111] tracking-[-0.02em]">Notifications</h1>
            {unreadTotal > 0 && (
              <p className="text-[13px] text-[#6E6E73] mt-0.5">
                {unreadTotal} unread {unreadTotal === 1 ? "notification" : "notifications"}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-[260px]">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9E9EA7] pointer-events-none" />
              <input
                type="text"
                placeholder="Search notifications..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full h-9 pl-9 pr-4 bg-white border border-[#E5E5EA] rounded-[10px] text-[13px] text-[#111111] placeholder:text-[#9E9EA7] focus:outline-none focus:border-[#9E9EA7] transition-colors"
              />
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              className="h-9 w-9 flex items-center justify-center bg-white border border-[#E5E5EA] rounded-[10px] text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7] transition-colors shrink-0"
              title="Refresh"
              aria-label="Refresh notifications"
            >
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            </button>
            <button
              type="button"
              onClick={markAllAsRead}
              disabled={unreadTotal === 0}
              className="h-9 px-3.5 flex items-center justify-center bg-white border border-[#E5E5EA] rounded-[10px] text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
            >
              Mark all as read
            </button>
          </div>
        </div>

        <div className="mb-5">
          <div className="flex bg-[#F5F5F7] p-1 rounded-[10px] w-full sm:w-[280px]">
            {(["All", "Invites", "General"] as const).map(tab => {
              const key = tab.toLowerCase() as "all" | "invites" | "general";
              return (
                <button
                  type="button"
                  key={tab}
                  onClick={() => setActiveTab(key)}
                  className={`flex-1 py-1.5 rounded-[8px] text-[13px] font-medium transition-all ${
                    activeTab === key
                      ? "bg-white text-[#111111] shadow-xs"
                      : "text-[#6E6E73] hover:text-[#111111]"
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </div>

        {notLoggedIn ? (
          <div className="py-20 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-full bg-[#F5F5F7] flex items-center justify-center mb-4">
              <Users size={28} className="text-[#9E9EA7]" />
            </div>
            <h2 className="text-lg font-bold text-[#111111]">Login Required</h2>
            <p className="text-[14px] text-[#6E6E73] mt-2 max-w-sm leading-relaxed mb-6">
              You need to be logged in to view your notifications and invites.
            </p>
            <Link href="/login" className="px-6 py-2.5 bg-[#cfe467] hover:bg-[#b8cc58] text-[#111111] text-[13px] font-bold rounded-[10px] transition-colors">
              Log in to continue
            </Link>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 size={32} className="animate-spin text-[#cfe467]" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-20 flex flex-col items-center justify-center text-center">
            <Image src="/noNotification.png" alt="No notifications" width={240} height={240} className="mb-4 opacity-90" />
            <h2 className="text-lg font-bold text-[#111111]">No notifications here</h2>
            <p className="text-[14px] text-[#6E6E73] mt-2 max-w-sm leading-relaxed">
              You&apos;re all caught up! Check back later for updates.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-[#E5E5EA] rounded-[16px] overflow-hidden divide-y divide-[#F0F0F3]">
            {filtered.map(notif => {
              const { title, desc } = getTitleDesc(notif);
              const badge = getBadgeInfo(notif.type);
              const isPendingOrgInvite = notif.type === 'org_invite' && (!notif.inviteStatus || notif.inviteStatus === 'pending') && !notif.isRead;
              const isPendingTeamInvite = notif.type === 'team_invite' && (!notif.inviteStatus || notif.inviteStatus === 'pending') && !notif.isRead;
              const hasInviteAction = isPendingOrgInvite || isPendingTeamInvite;
              const isRemovedNotif =
                title.toLowerCase().includes("removed from") ||
                desc.toLowerCase().includes("removed from");
              const openInviteModal = () => {
                if (isPendingOrgInvite) {
                  setActiveOrgInvite(notif);
                } else if (isPendingTeamInvite) {
                  setActiveTeamInvite(notif);
                }
              };
              return (
                <div
                  key={notif.id}
                  onClick={() => {
                    if (hasInviteAction) {
                      openInviteModal();
                      return;
                    }
                    if (!notif.isRead && notif.type !== 'team_invite' && notif.type !== 'org_invite') {
                      markSingleAsRead(notif.id);
                    }
                  }}
                  className={`flex items-center justify-between gap-4 px-5 py-4 transition-colors cursor-pointer ${
                    !notif.isRead
                      ? isRemovedNotif
                        ? 'bg-red-50/80 hover:bg-red-100/70'
                        : 'bg-[#cfe467]/12 hover:bg-[#cfe467]/20'
                      : 'bg-white hover:bg-[#FAFAFB]'
                  }`}
                >
                  <div className="flex items-center gap-3.5 flex-1 min-w-0">
                    <div className="w-2.5 shrink-0 flex items-center justify-center">
                      {!notif.isRead && (
                        <div className={`w-2 h-2 rounded-full ${isRemovedNotif ? 'bg-red-500' : 'bg-[#9ab82c]'}`} />
                      )}
                    </div>
                    <div className="flex flex-col min-w-0 flex-1">
                      <p className="text-[14px] font-semibold text-[#111111] truncate leading-5">{title}</p>
                      <p className="text-[13px] text-[#6E6E73] truncate leading-5 mt-0.5">{desc}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-5 justify-end shrink-0">
                    <div className="hidden md:flex items-center shrink-0 w-28">
                      <span className={`text-[13px] truncate ${badge.color}`}>{badge.text}</span>
                    </div>

                    <span className="w-[120px] sm:w-[140px] text-[13px] text-[#6E6E73] text-right whitespace-nowrap shrink-0 tabular-nums">
                      {formatRelativeTime(notif.createdAt)}
                    </span>

                    <div className="w-8 flex items-center justify-end shrink-0">
                      {hasInviteAction && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openInviteModal();
                          }}
                          disabled={processingId === notif.id}
                          title="View invite"
                          aria-label="View invite"
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-[#6E6E73] hover:text-[#111111] hover:bg-[#EFEFF2] transition-colors disabled:opacity-50"
                        >
                          <Eye size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <Dialog open={successDialogOpen} onOpenChange={setSuccessDialogOpen}>
          <DialogContent
            showCloseButton={false}
            className="sm:max-w-sm max-w-sm rounded-[24px] p-6 overflow-hidden shadow-xl border border-[#E5E5EA] bg-white text-center flex flex-col items-center gap-4"
          >
            <div className="w-12 h-12 rounded-full bg-[#cfe467]/30 border border-[#cfe467]/70 flex items-center justify-center shrink-0">
              <Check className="text-[#111111]" size={20} strokeWidth={2.5} />
            </div>
            <div className="space-y-1.5">
              <DialogTitle className="text-[17px] font-bold text-[#111111]">Joined Successfully</DialogTitle>
              <p className="text-[13px] text-[#6E6E73] leading-relaxed">{successDialogMessage}</p>
            </div>
            <button
              type="button"
              onClick={() => setSuccessDialogOpen(false)}
              className="w-full h-10 mt-1 rounded-[10px] bg-[#cfe467] hover:bg-[#c0d955] text-[#111111] text-[13px] font-semibold transition-colors"
            >
              Done
            </button>
          </DialogContent>
        </Dialog>

        <Dialog open={!!infoDialog} onOpenChange={(open) => !open && setInfoDialog(null)}>
          <DialogContent
            showCloseButton={false}
            className="sm:max-w-sm max-w-sm rounded-[24px] p-6 overflow-hidden shadow-xl border border-[#E5E5EA] bg-white text-center flex flex-col items-center gap-4"
          >
            <div className="w-12 h-12 rounded-full bg-[#F5F5F7] border border-[#E5E5EA] flex items-center justify-center shrink-0">
              <AlertCircle className="text-[#111111]" size={20} />
            </div>
            <div className="space-y-1.5">
              <DialogTitle className="text-[17px] font-bold text-[#111111]">{infoDialog?.title}</DialogTitle>
              <p className="text-[13px] text-[#6E6E73] leading-relaxed">{infoDialog?.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setInfoDialog(null)}
              className="w-full h-10 mt-1 rounded-[10px] bg-[#111111] hover:bg-[#2a2a2e] text-white text-[13px] font-semibold transition-colors"
            >
              OK
            </button>
          </DialogContent>
        </Dialog>
        <Dialog open={!!inviteToReject} onOpenChange={(open) => !open && setInviteToReject(null)}>
          <DialogContent showCloseButton={false} className="max-w-sm rounded-[24px] p-6 overflow-hidden shadow-xl border border-[#E5E5EA] bg-white text-center flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center shrink-0">
              <Trash2 size={20} className="text-red-500" />
            </div>
            <div>
              <DialogTitle className="text-[17px] font-bold text-[#111111]">Reject Invite?</DialogTitle>
              <p className="text-[13px] text-[#6E6E73] mt-2">
                {inviteToReject?.type === "org_invite" ? (
                  <>
                    Are you sure you want to reject the invite to join{" "}
                    <span className="font-semibold text-[#111111]">{inviteToReject.orgName || "this organisation"}</span>?
                  </>
                ) : (
                  <>
                    Are you sure you want to reject the invite to join the team{" "}
                    <span className="font-semibold text-[#111111]">{inviteToReject?.teamName || inviteToReject?.message.match(/join team (.+?) for/)?.[1] || "the team"}</span>?
                  </>
                )}
              </p>
            </div>
            <div className="flex gap-3 w-full mt-2">
              <button
                onClick={() => setInviteToReject(null)}
                className="flex-1 px-4 py-2.5 bg-white border border-[#E5E5EA] rounded-[10px] text-[13px] font-semibold text-[#111111] hover:bg-[#F5F5F7] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmDecline}
                className="flex-1 px-4 py-2.5 bg-red-500 text-white rounded-[10px] text-[13px] font-semibold hover:bg-red-600 transition-colors"
              >
                Reject
              </button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={!!inviteToAccept} onOpenChange={(open) => !open && setInviteToAccept(null)}>
          <DialogContent showCloseButton={false} className="max-w-sm rounded-[24px] p-6 overflow-hidden shadow-xl border border-[#E5E5EA] bg-white text-center flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-[#cfe467]/30 flex items-center justify-center shrink-0">
              <Check size={20} className="text-[#111111]" />
            </div>
            <div>
              <DialogTitle className="text-[17px] font-bold text-[#111111]">Accept Invite?</DialogTitle>
              <p className="text-[13px] text-[#6E6E73] mt-2">
                Are you sure you want to join the team <span className="font-semibold text-[#111111]">{inviteToAccept?.teamName || inviteToAccept?.message.match(/join team (.+?) for/)?.[1] || "the team"}</span>?
              </p>
            </div>
            <div className="flex gap-3 w-full mt-2">
              <button
                onClick={() => setInviteToAccept(null)}
                className="flex-1 px-4 py-2.5 bg-white border border-[#E5E5EA] rounded-[10px] text-[13px] font-semibold text-[#111111] hover:bg-[#F5F5F7] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmAccept}
                className="flex-1 px-4 py-2.5 bg-[#cfe467] text-[#111111] rounded-[10px] text-[13px] font-semibold hover:bg-[#b8cc58] transition-colors"
              >
                Accept
              </button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Organisation Invite Popup Dialog (View Org, Reject, Join) */}
        <Dialog open={!!activeOrgInvite} onOpenChange={(open) => !open && setActiveOrgInvite(null)}>
          <DialogContent showCloseButton={false} className="max-w-sm rounded-[24px] p-6 overflow-hidden shadow-xl border border-[#E5E5EA] bg-white text-center flex flex-col items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-[#F5F5F7] border border-[#E5E5EA] flex items-center justify-center overflow-hidden shrink-0">
              {activeOrgInvite?.orgLogoUrl ? (
                <img src={activeOrgInvite.orgLogoUrl} alt={activeOrgInvite.orgName || "Organisation"} className="w-full h-full object-cover" />
              ) : (
                <Building2 size={22} className="text-[#6E6E73]" />
              )}
            </div>
            <div>
              <DialogTitle className="text-[17px] font-bold text-[#111111]">
                {activeOrgInvite?.orgName || "Organisation Invite"}
              </DialogTitle>
              <p className="text-[13px] text-[#6E6E73] mt-1.5 leading-relaxed">
                You have been invited to join as{" "}
                <span className="font-semibold text-[#111111] capitalize">
                  {activeOrgInvite?.inviteRole || "member"}
                </span>.
              </p>
            </div>

            {activeOrgInvite?.orgId && (
              <div className="w-full text-center">
                <Link
                  href={`/organisations/${activeOrgInvite.orgId}`}
                  onClick={() => setActiveOrgInvite(null)}
                  className="inline-flex items-center gap-1 text-[13px] font-medium text-[#111111] underline underline-offset-4 decoration-[#D1D1D6] hover:decoration-[#111111] transition-colors"
                >
                  View organisation page
                  <ArrowUpRight size={13} className="text-[#6E6E73]" />
                </Link>
              </div>
            )}

            <div className="flex gap-3 w-full">
              <button
                type="button"
                disabled={processingId === activeOrgInvite?.id}
                onClick={() => {
                  const target = activeOrgInvite;
                  setActiveOrgInvite(null);
                  if (target) setInviteToReject(target);
                }}
                className="flex-1 px-4 py-2.5 bg-white border border-[#E5E5EA] rounded-[10px] text-[13px] font-semibold text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
              >
                Reject
              </button>
              <button
                type="button"
                disabled={processingId === activeOrgInvite?.id}
                onClick={() => activeOrgInvite && handleAcceptOrgInvite(activeOrgInvite)}
                className="flex-1 px-4 py-2.5 bg-[#cfe467] text-[#111111] rounded-[10px] text-[13px] font-semibold hover:bg-[#b8cc58] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
              >
                {processingId === activeOrgInvite?.id ? <Loader2 size={14} className="animate-spin" /> : null}
                Join
              </button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={!!activeTeamInvite} onOpenChange={(open) => !open && setActiveTeamInvite(null)}>
          <DialogContent className="sm:max-w-[420px] rounded-[20px] border-[#E5E5EA] bg-white p-6 gap-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-[#F5F5F7] text-[#111111] flex items-center justify-center shrink-0">
                <Users size={18} />
              </div>
              <DialogHeader className="text-left space-y-1">
                <DialogTitle className="text-base font-bold text-[#111111]">Team Invitation</DialogTitle>
                <p className="text-[13px] text-[#6E6E73]">
                  {activeTeamInvite ? getTitleDesc(activeTeamInvite).desc : ''}
                </p>
              </DialogHeader>
            </div>

            <div className="flex gap-3 w-full">
              <button
                type="button"
                disabled={processingId === activeTeamInvite?.id}
                onClick={() => {
                  const target = activeTeamInvite;
                  setActiveTeamInvite(null);
                  if (target) setInviteToReject(target);
                }}
                className="flex-1 px-4 py-2.5 bg-white border border-[#E5E5EA] rounded-[10px] text-[13px] font-semibold text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
              >
                Reject
              </button>
              <button
                type="button"
                disabled={processingId === activeTeamInvite?.id}
                onClick={() => {
                  const target = activeTeamInvite;
                  setActiveTeamInvite(null);
                  if (target) setInviteToAccept(target);
                }}
                className="flex-1 px-4 py-2.5 bg-[#cfe467] text-[#111111] rounded-[10px] text-[13px] font-semibold hover:bg-[#b8cc58] transition-colors disabled:opacity-50"
              >
                Accept
              </button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
