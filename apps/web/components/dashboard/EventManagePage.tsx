"use client";

import { useState, useRef, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api, getErrorMessage, type OrgPermission } from "@/lib/api";
import {
  ArrowLeft, LayoutDashboard, Users, CheckSquare, Shield,
  Calendar, MapPin, Globe, Tag, Eye, EyeOff,
  Edit, Trash2, Search, Check, X, AlertTriangle, Info, Download, ScanLine, Image as ImageIcon, MoreHorizontal, RefreshCw, ChevronDown, Plus, FileText, CheckCircle2, Clock, Link2
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DotQRCode } from "@/components/ui/DotQRCode";

const SECTIONS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "registration", label: "Registration", icon: Users },
  { id: "attendance", label: "Attendance", icon: CheckSquare },
  { id: "roles", label: "Roles", icon: Shield },
];

const ROLE_OPTIONS = [
  { value: "manager", label: "Manager", desc: "Registration + Attendance" },
  { value: "volunteer", label: "Volunteer", desc: "View Registration + Attendance" },
  { value: "viewer", label: "Viewer", desc: "View Only" },
];

function getInitials(name: string | null) {
  if (!name) return "?";
  return name.split(" ").map((n: string) => n[0]).join("").toUpperCase().substring(0, 2);
}
function formatDate(d: string | null) {
  if (!d) return "-";
  // Ensure YYYY-MM-DD doesn't shift timezones by treating it as local midnight instead of UTC
  const dateObj = d.includes('T') ? new Date(d) : new Date(d + 'T00:00:00');
  return dateObj.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function formatDateTime(d: string | null) {
  if (!d) return "-";
  // If the database string doesn't specify timezone, force it to be UTC so it converts to local correctly
  const dateStr = (d.includes('Z') || d.includes('+')) ? d : `${d}Z`;
  return new Date(dateStr).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
}

function SectionCard({ id, title, subtitle, action, children }: { id: string; title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode; }) {
  return (
    <div id={id} className="bg-white rounded-[20px] border border-[#E5E5EA] scroll-mt-8 w-full min-w-0">
      <div className="px-6 py-4 border-b border-[#E5E5EA] flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-[#111111]">{title}</h2>
          {subtitle && <p className="text-[12px] text-[#6E6E73] mt-0.5">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="p-6 flex flex-col gap-5 min-w-0">{children}</div>
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <div className="bg-[#F7F7F8] rounded-[14px] p-4 flex flex-col gap-1">
      <p className="text-[12px] text-[#6E6E73] font-medium">{label}</p>
      <p className="text-[24px] font-bold" style={{ color: color ?? "#111111" }}>{value}</p>
    </div>
  );
}

interface Props {
  event: any;
  registrations: any[];
  profiles: any[];
  orgMembers: any[];
  eventRoles: any[];
  eventId: string;
  siteUrl?: string;
  userRole?: "owner" | "manager" | "volunteer" | "viewer";
  orgPermissions?: OrgPermission[];
  isOrgOwner?: boolean;
  standalone?: boolean;
  orgAdmin?: { id: string; name: string; email?: string | null; role: "admin" };
  teams?: any[];
  teamMembers?: any[];
}
export function EventManagePage({ event: initialEvent, registrations: initialRegs, profiles, orgMembers, eventRoles: initialRoles, eventId, siteUrl = "https://cirkkl.com", userRole = "owner", orgPermissions, isOrgOwner, standalone = false, orgAdmin, teams: initialTeams = [], teamMembers = [] }: Props) {
  const router = useRouter();
  const permSet = orgPermissions ? new Set<OrgPermission>(orgPermissions) : null;
  const canEdit = permSet ? (Boolean(isOrgOwner) || permSet.has("events.edit")) : userRole === "owner";
  const canDelete = permSet ? (Boolean(isOrgOwner) || permSet.has("events.delete")) : userRole === "owner";
  const canViewRegistrations = true;
  const canEditRegistrations = permSet
    ? (Boolean(isOrgOwner) || permSet.has("events.manage_registrations"))
    : (userRole === "owner" || userRole === "manager");
  const canViewAttendance = true;
  const canMarkAttendance = permSet
    ? (Boolean(isOrgOwner) || permSet.has("events.scan_attendance"))
    : (userRole === "owner" || userRole === "manager" || userRole === "volunteer");
  const canManageRoles = Boolean(isOrgOwner) || userRole === "owner";
  const basePath = standalone ? "/manage-events" : "/dashboard/events";
  const visibleSections = useMemo(
    () =>
      SECTIONS.filter((s) => {
        if (s.id === "registration") return canViewRegistrations;
        if (s.id === "attendance") return canViewAttendance;
        if (s.id === "roles") return canManageRoles;
        return true;
      }),
    [canViewRegistrations, canViewAttendance, canManageRoles]
  );

  const [activeSection, setActiveSection] = useState("overview");
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [event, setEvent] = useState(initialEvent);
  const [regs, setRegs] = useState(initialRegs);
  const [localTeams, setLocalTeams] = useState(initialTeams);
  const [localProfiles, setLocalProfiles] = useState(profiles);
  const [localTeamMembers, setLocalTeamMembers] = useState(teamMembers);
  const [localRolesMembers, setLocalRolesMembers] = useState(orgMembers);
  const [localOrgAdmin, setLocalOrgAdmin] = useState(orgAdmin);
  const [eventRoles, setEventRoles] = useState(() => (initialRoles || []).filter((r: any) => r.role !== "host"));

  useEffect(() => { setEvent(initialEvent); }, [initialEvent]);
  useEffect(() => { setRegs(initialRegs); }, [initialRegs]);
  useEffect(() => { setLocalTeams(initialTeams); }, [initialTeams]);
  useEffect(() => { setLocalProfiles(profiles); }, [profiles]);
  useEffect(() => { setLocalTeamMembers(teamMembers); }, [teamMembers]);
  useEffect(() => { setLocalRolesMembers(orgMembers); }, [orgMembers]);
  useEffect(() => { setLocalOrgAdmin(orgAdmin); }, [orgAdmin]);
  useEffect(() => { setEventRoles((initialRoles || []).filter((r: any) => r.role !== "host")); }, [initialRoles]);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [regSearch, setRegSearch] = useState("");
  const [regFilterStatus, setRegFilterStatus] = useState("all");
  const [attSearch, setAttSearch] = useState("");
  const [addRoleOpen, setAddRoleOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<any>(null);
  const [addRoleMember, setAddRoleMember] = useState<string>("");
  const [memberDropdownOpen, setMemberDropdownOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const [addRoleValue, setAddRoleValue] = useState("viewer");
  const [savingRole, setSavingRole] = useState(false);
  const [roleToDelete, setRoleToDelete] = useState<any>(null);
  const [deletingRole, setDeletingRole] = useState(false);
  const [viewingReg, setViewingReg] = useState<any>(null);
  const [regToDelete, setRegToDelete] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sectionIds = SECTIONS.map(s => s.id);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const profileMap = useMemo(() => {
    const m: Record<string, any> = {};
    localProfiles.forEach(p => { m[p.id] = p; });
    return m;
  }, [localProfiles]);

  const dedupedMembers = useMemo(() => {
    const seen = new Map<string, any>();
    (localRolesMembers || []).forEach((mObj: any) => {
      const uid = mObj.userId || mObj.id;
      if (!uid || seen.has(uid)) return;
      seen.set(uid, {
        ...mObj,
        userId: uid,
        id: uid,
        full_name: mObj.full_name || mObj.name || mObj.email || "Member",
      });
    });
    return Array.from(seen.values());
  }, [localRolesMembers]);

  const memberMap = useMemo(() => {
    const m: Record<string, any> = {};
    dedupedMembers.forEach(mObj => { m[mObj.userId] = mObj; });
    return m;
  }, [dedupedMembers]);

  const availableRoleMembers = useMemo(
    () => dedupedMembers.filter((m) => !eventRoles.some((er: any) => er.user_id === m.userId)),
    [dedupedMembers, eventRoles]
  );

  const filteredRoleMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return availableRoleMembers;
    return availableRoleMembers.filter(
      (m) =>
        (m.full_name || "").toLowerCase().includes(q) ||
        (m.email || "").toLowerCase().includes(q)
    );
  }, [availableRoleMembers, memberSearch]);

  const selectedRoleMember = useMemo(
    () => availableRoleMembers.find((m) => m.userId === addRoleMember) ?? null,
    [availableRoleMembers, addRoleMember]
  );

  const teamMap = useMemo(() => {
    const m: Record<string, any> = {};
    localTeams.forEach(t => { m[t.id] = t; });
    return m;
  }, [localTeams]);

  const teamMembersByTeam = useMemo(() => {
    const m: Record<string, any[]> = {};
    localTeamMembers.forEach(tm => {
      if (!m[tm.team_id]) m[tm.team_id] = [];
      m[tm.team_id].push(tm);
    });
    return m;
  }, [localTeamMembers]);

  const filteredRegs = useMemo(() => regs.filter(r => {
    if (regFilterStatus !== "all" && r.status !== regFilterStatus) return false;
    const p = profileMap[r.user_id];
    const term = regSearch.toLowerCase();
    return !term || p?.full_name?.toLowerCase().includes(term) || p?.email?.toLowerCase().includes(term) || r.ticket_code?.toLowerCase().includes(term);
  }), [regs, regSearch, regFilterStatus, profileMap]);

  const approvedRegs = useMemo(() => regs.filter(r => r.status === "approved"), [regs]);
  const filteredAtt = useMemo(() => regs.filter(r => {
    if (!r.attended) return false;
    const p = profileMap[r.user_id];
    const term = attSearch.toLowerCase();
    return !term || p?.full_name?.toLowerCase().includes(term) || p?.email?.toLowerCase().includes(term) || r.ticket_code?.toLowerCase().includes(term);
  }), [regs, attSearch, profileMap]);

  const attendedCount = regs.filter(r => r.attended).length;
  const isPublished = event.status === "published";

  async function refreshData() {
    setRefreshing(true);
    try {
      const [regsData, rolesData] = await Promise.all([
        api.org.getEventRegistrations(eventId),
        canManageRoles ? api.org.getEventRoles(eventId) : Promise.resolve(null),
      ]);
      const mappedRegs = regsData.items.map(r => ({
        id: r.id,
        user_id: r.userId,
        status: r.status,
        attended: r.attended,
        ticket_code: r.ticketCode,
        team_id: r.teamId,
        created_at: r.createdAt,
        payment_proof_url: r.paymentProofUrl,
        custom_field_values: r.fieldValues,
      }));
      const mappedProfiles = [
        ...regsData.items.map(r => ({
          id: r.userId,
          full_name: r.userName,
          email: r.userEmail,
          phone: r.userPhone,
          ckl_id: r.cklId,
        })),
        ...regsData.items.flatMap(r => r.teamMembers.map(tm => ({
          id: tm.userId,
          full_name: tm.name,
          email: tm.email,
          ckl_id: tm.cklId,
        }))),
      ];
      const mappedTeams = regsData.items.filter(r => r.isTeam && r.teamId).map(r => ({
        id: r.teamId!,
        name: r.teamName || "Team",
        leader_id: r.teamLeaderId,
      }));
      const mappedTeamMembers = regsData.items.flatMap(r => r.teamMembers.map(tm => ({
        id: tm.id,
        team_id: r.teamId,
        user_id: tm.userId,
        status: tm.status,
      })));

      setRegs(mappedRegs);
      setLocalTeams(mappedTeams);
      setLocalProfiles(mappedProfiles);
      setLocalTeamMembers(mappedTeamMembers);
      if (rolesData) {
        setEventRoles(
          rolesData.roles.map(r => ({
            id: r.id,
            user_id: r.userId,
            role: r.role,
            event_id: r.eventId,
            name: r.name,
            email: r.email,
          }))
        );
        if (rolesData.orgAdmin) {
          setLocalOrgAdmin(rolesData.orgAdmin);
        }
        if (rolesData.availableMembers) {
          setLocalRolesMembers(
            rolesData.availableMembers.map(m => ({
              id: m.userId,
              userId: m.userId,
              name: m.name,
              full_name: m.name,
              email: m.email,
              role: m.role,
              avatar_url: m.avatarUrl,
            }))
          );
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setRefreshing(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await api.events.delete(eventId);
      router.push("/dashboard/events");
    } catch (err) {
      alert(getErrorMessage(err));
      setDeleting(false);
    }
  }

  async function togglePublish() {
    setToggling(true);
    const newStatus = isPublished ? "draft" : "published";
    try {
      await api.events.updateStatus(eventId, newStatus);
      setEvent((e: any) => ({ ...e, status: newStatus }));
    } catch (err) {
      alert(getErrorMessage(err));
    } finally {
      setToggling(false);
    }
  }

  async function approveReg(id: string) {
    try {
      await api.org.approveRegistration(eventId, id);
      await refreshData();
    } catch (err) {
      alert(getErrorMessage(err));
      await refreshData();
    }
  }

  async function rejectReg(id: string) {
    try {
      await api.org.rejectRegistration(eventId, id);
      await refreshData();
    } catch (err) {
      alert(getErrorMessage(err));
      await refreshData();
    }
  }

  async function deleteReg(id: string) {
    try {
      await api.org.cancelRegistration(eventId, id);
      await refreshData();
    } catch (err) {
      alert(getErrorMessage(err));
      await refreshData();
    } finally {
      setViewingReg(null);
    }
  }

  function openAddRoleModal() {
    setEditingRole(null);
    setAddRoleMember("");
    setAddRoleValue("viewer");
    setAddRoleOpen(true);
  }

  function openEditRoleModal(roleRow: any, displayName: string, displayEmail: string) {
    setEditingRole({ ...roleRow, displayName, displayEmail });
    setAddRoleMember(roleRow.user_id);
    setAddRoleValue(roleRow.role || "viewer");
    setAddRoleOpen(true);
  }

  async function saveRole() {
    const targetUserId = editingRole ? editingRole.user_id : addRoleMember;
    if (!targetUserId) return;
    setSavingRole(true);
    try {
      await api.org.createEventRole(eventId, targetUserId, addRoleValue);
      setAddRoleOpen(false);
      setEditingRole(null);
      setAddRoleMember("");
      setAddRoleValue("viewer");
      await refreshData();
    } catch (err) {
      alert(getErrorMessage(err));
    } finally {
      setSavingRole(false);
    }
  }

  async function confirmDeleteRole() {
    if (!roleToDelete) return;
    setDeletingRole(true);
    try {
      await api.org.deleteEventRole(eventId, roleToDelete.id);
      setRoleToDelete(null);
      await refreshData();
    } catch (err) {
      alert(getErrorMessage(err));
    } finally {
      setDeletingRole(false);
    }
  }

  async function copyEventLink() {
    const baseUrl = siteUrl.replace(/\/+$/, "");
    const url = `${baseUrl}/events/${event.id || eventId}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const input = document.createElement("textarea");
        input.value = url;
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setCopiedLink(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  function downloadCSV(filename: string, rows: string[][]) {
    const csv = rows
      .map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportCSV() {
    const rows = [
      ["Name", "Email", "Ticket Code", "Status", "Registered At"],
      ...regs.map((r: any) => {
        const p = profileMap[r.user_id];
        return [p?.full_name ?? "-", p?.email ?? "-", r.ticket_code ?? "-", r.status ?? "-", formatDateTime(r.created_at)];
      }),
    ];
    downloadCSV(`${event.title}-registrations.csv`, rows);
  }

  function exportAttendanceCSV() {
    const attendedRows = regs.filter((r: any) => r.attended);
    const rows = [
      ["Name", "Email", "Ticket Code", "Time", "Status"],
      ...attendedRows.map((r: any) => {
        const p = profileMap[r.user_id];
        const checkedTime = r.attended_at ? formatDateTime(r.attended_at) : formatDateTime(r.created_at);
        return [p?.full_name ?? "-", p?.email ?? "-", r.ticket_code ?? "-", checkedTime, "Attended"];
      }),
    ];
    downloadCSV(`${event.title}-attendance.csv`, rows);
  }

  return (
    <div className={`min-h-screen w-full min-w-0 bg-[#F7F7F8] flex flex-col items-center ${standalone ? "" : "-mt-6 md:-mt-8"}`}>
      <div className={`sticky ${standalone ? "top-0" : "top-[56px]"} z-20 w-full max-w-[1400px] mx-auto px-0 sm:px-2 pt-6 pb-2 bg-[#F7F7F8]`}>
        <div className="bg-white rounded-[20px] border border-[#E5E5EA] px-4 py-3 md:py-0 md:h-[64px] flex flex-wrap md:flex-nowrap items-center justify-between gap-3 md:gap-4 shadow-sm">
          <div className="flex items-center gap-3 md:gap-4 min-w-0 flex-1">
            <Link href={standalone ? "/" : "/dashboard/events"} className="flex items-center gap-2 shrink-0 text-[13px] font-medium text-[#6E6E73] hover:text-[#111111] transition-colors">
              <ArrowLeft size={15} strokeWidth={2} />
              {standalone ? "Home" : "Events"}
            </Link>
            <div className="w-px h-4 bg-[#E5E5EA] shrink-0" />
            <p className="text-[14px] font-semibold text-[#111111] truncate min-w-0">{event.title}</p>
            {standalone && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E5E5EA] bg-[#F7F7F8] text-[13px] font-medium text-[#111111] capitalize shrink-0">
                <Shield size={13} className="text-[#6E6E73]" />
                {userRole}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0 max-w-full">
            <button
              type="button"
              onClick={copyEventLink}
              title={copiedLink ? "Link copied!" : "Copy event link"}
              aria-label={copiedLink ? "Link copied" : "Copy event link"}
              className={`w-8 h-8 rounded-[8px] flex items-center justify-center border transition-all ${
                copiedLink
                  ? "border-[#cfe467] bg-[#cfe467]/20 text-[#111111]"
                  : "border-[#E5E5EA] text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#111111]"
              }`}
            >
              {copiedLink ? <Check size={13} /> : <Link2 size={13} />}
            </button>
            <button onClick={refreshData} disabled={refreshing} className="w-8 h-8 rounded-[8px] flex items-center justify-center border border-[#E5E5EA] text-[#6E6E73] hover:bg-[#F5F5F7] transition-all disabled:opacity-50">
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            </button>
            {canMarkAttendance && (
              <Link href={`${basePath}/${eventId}/attendance`} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E5E5EA] text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-all">
                <ScanLine size={13} />
                Mark Attendance
              </Link>
            )}
            {canEdit && (
              <>
                <button onClick={togglePublish} disabled={toggling} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E5E5EA] text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-all disabled:opacity-50">
                  {isPublished ? <EyeOff size={13} /> : <Eye size={13} />}
                  {isPublished ? "Unpublish" : "Publish"}
                </button>
                <Link href={`${basePath}/${eventId}/edit`} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13px] font-semibold text-[#111111] transition-all hover:opacity-90" style={{ background: "linear-gradient(135deg, #cfe467 0%, #c0d955 100%)" }}>
                  <Edit size={13} />
                  Edit
                </Link>
              </>
            )}
            {canDelete && (
              <button onClick={() => setDeleteConfirm(true)} className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#9E9EA7] hover:text-red-500 hover:bg-red-50 transition-all">
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row flex-1 gap-4 lg:gap-6 px-0 sm:px-2 pt-2 pb-4 max-w-[1400px] mx-auto w-full min-w-0">
        {visibleSections.length > 1 && (
          <div className="flex lg:hidden gap-1.5 overflow-x-auto bg-white rounded-2xl border border-[#E5E5EA] p-1.5 shrink-0">
            {visibleSections.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setActiveSection(id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-[13px] font-medium whitespace-nowrap transition-all ${activeSection === id ? "text-[#111111] shadow-sm" : "text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7]"}`}
                style={activeSection === id ? { background: "linear-gradient(135deg, #cfe467 0%, #c8de58 100%)" } : {}}>
                <Icon size={14} strokeWidth={1.8} />
                {label}
              </button>
            ))}
          </div>
        )}
        <aside className="hidden lg:block w-48 shrink-0">
          <div className={`sticky ${standalone ? "top-[104px]" : "top-[160px]"} bg-white rounded-[20px] border border-[#E5E5EA] p-2 flex flex-col gap-0.5`}>
            {visibleSections.map(({ id, label }) => (
              <button key={id} onClick={() => setActiveSection(id)}
                className={`flex items-center px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all text-left ${activeSection === id ? "text-[#111111] shadow-sm" : "text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7]"}`}
                style={activeSection === id ? { background: "linear-gradient(135deg, #cfe467 0%, #c8de58 100%)" } : {}}>
                {label}
              </button>
            ))}
          </div>
        </aside>

        <div className="flex-1 min-w-0 flex flex-col gap-5 pb-20">
          {activeSection === "overview" && (
            <SectionCard id="overview" title="Overview">
              {(event.poster_image || event.image) && (
                <div className="flex gap-4 mb-8 h-[220px]">
                  {event.poster_image && (
                    <div className="h-full aspect-[9/16] rounded-2xl overflow-hidden bg-[#F7F7F8] shrink-0">
                      <img src={event.poster_image} alt={`${event.title} Poster`} className="w-full h-full object-cover" />
                    </div>
                  )}
                  {event.image && (
                    <div className="h-full flex-1 rounded-2xl overflow-hidden bg-[#F7F7F8] relative">
                      <img src={event.image} alt={`${event.title} Banner`} className="w-full h-full object-cover" />
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-8">
                {/* Basic Info */}
                <div>
                  <h3 className="text-[13px] font-bold text-[#111111] border-b border-[#E5E5EA] pb-2 mb-4">Basic Info</h3>
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-col gap-1">
                      <p className="text-[12px] font-semibold text-[#6E6E73]">Title</p>
                      <p className="text-[15px] font-medium text-[#111111]">{event.title}</p>
                    </div>
                    <div className="flex flex-col gap-1">
                      <p className="text-[12px] font-semibold text-[#6E6E73]">Description</p>
                      <p className="text-[14px] text-[#3A3A3C] whitespace-pre-line leading-relaxed">
                        {event.description || <span className="text-[#9E9EA7] italic">No description added yet.</span>}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                        <p className="text-[11.5px] font-semibold text-[#6E6E73]">Category</p>
                        <p className="text-[13.5px] font-medium text-[#111111]">
                          {event.category || <span className="text-[#9E9EA7] italic font-normal">Not set</span>}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                        <p className="text-[11.5px] font-semibold text-[#6E6E73]">Visibility</p>
                        <p className="text-[13.5px] font-medium text-[#111111] capitalize">
                          {event.visibility || <span className="text-[#9E9EA7] italic font-normal">Not set</span>}
                        </p>
                      </div>
                    </div>
                    {Array.isArray(event.tags) && event.tags.length > 0 && (
                      <div className="flex flex-col gap-1.5 pt-1">
                        <p className="text-[12px] font-semibold text-[#6E6E73]">Tags</p>
                        <div className="flex flex-wrap gap-1.5">
                          {event.tags.map((tag: string) => (
                            <span key={tag} className="text-[12px] font-medium px-2.5 py-1 rounded-lg bg-[#FAFAFB] border border-[#EFEFF2] text-[#111111]">
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Date, Time & Location */}
                <div>
                  <h3 className="text-[13px] font-bold text-[#111111] border-b border-[#E5E5EA] pb-2 mb-4">Logistics</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                      <p className="text-[11.5px] font-semibold text-[#6E6E73]">Event Type</p>
                      <p className="text-[13.5px] font-medium text-[#111111] capitalize">
                        {event.location_type || <span className="text-[#9E9EA7] italic font-normal">Not set</span>}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                      <p className="text-[11.5px] font-semibold text-[#6E6E73]">Start Date &amp; Time</p>
                      <p className="text-[13.5px] font-medium text-[#111111]">
                        {event.date
                          ? `${formatDate(event.date)}${event.time ? ` at ${event.time}` : ""}`
                          : <span className="text-[#9E9EA7] italic font-normal">Not set</span>}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                      <p className="text-[11.5px] font-semibold text-[#6E6E73]">End Date &amp; Time</p>
                      <p className="text-[13.5px] font-medium text-[#111111]">
                        {event.end_date
                          ? `${formatDate(event.end_date)}${event.end_time ? ` at ${event.end_time}` : ""}`
                          : <span className="text-[#9E9EA7] italic font-normal">Not set</span>}
                      </p>
                    </div>

                    {(event.location_type === "physical" || event.location_type === "hybrid") && (
                      <>
                        <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                          <p className="text-[11.5px] font-semibold text-[#6E6E73]">Venue Name</p>
                          <p className="text-[13.5px] font-medium text-[#111111] truncate">
                            {event.venue || <span className="text-[#9E9EA7] italic font-normal">Not set</span>}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                          <p className="text-[11.5px] font-semibold text-[#6E6E73]">City</p>
                          <p className="text-[13.5px] font-medium text-[#111111] truncate">
                            {event.city || <span className="text-[#9E9EA7] italic font-normal">Not set</span>}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                          <p className="text-[11.5px] font-semibold text-[#6E6E73]">Location Link</p>
                          {event.location_link || event.location ? (
                            <p className="text-[13.5px] font-medium text-[#111111] truncate">
                              {event.location_link || event.location}
                            </p>
                          ) : (
                            <p className="text-[13px] text-[#9E9EA7] italic">Not set</p>
                          )}
                        </div>
                      </>
                    )}

                    {(event.location_type === "online" || event.location_type === "hybrid") && (
                      <>
                        <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                          <p className="text-[11.5px] font-semibold text-[#6E6E73]">Platform</p>
                          <p className="text-[13.5px] font-medium text-[#111111] truncate">
                            {event.platform || <span className="text-[#9E9EA7] italic font-normal">Not set</span>}
                          </p>
                        </div>
                        <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1 sm:col-span-2">
                          <p className="text-[11.5px] font-semibold text-[#6E6E73]">Meeting Link</p>
                          {event.meeting_link ? (
                            <a href={event.meeting_link} target="_blank" rel="noreferrer" className="text-[13.5px] font-medium text-[#111111] underline decoration-[#D1D1D6] underline-offset-4 hover:decoration-[#111111] truncate w-fit max-w-full">
                              {event.meeting_link}
                            </a>
                          ) : (
                            <p className="text-[13px] text-[#9E9EA7] italic">Not set</p>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Ticketing & Capacity */}
                <div>
                  <h3 className="text-[13px] font-bold text-[#111111] border-b border-[#E5E5EA] pb-2 mb-4">Ticketing &amp; Capacity</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                      <p className="text-[11.5px] font-semibold text-[#6E6E73]">Pricing</p>
                      <p className="text-[13.5px] font-medium text-[#111111] capitalize">
                        {event.price || <span className="text-[#9E9EA7] italic font-normal">Not set</span>}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                      <p className="text-[11.5px] font-semibold text-[#6E6E73]">Total Capacity</p>
                      <p className="text-[13.5px] font-medium text-[#111111]">
                        {event.seats ? `${event.seats} seats` : (event.seats === null ? "Unlimited" : <span className="text-[#9E9EA7] italic font-normal">Not set</span>)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                      <p className="text-[11.5px] font-semibold text-[#6E6E73]">Registration Deadline</p>
                      <p className="text-[13.5px] font-medium text-[#111111]">
                        {event.registration_deadline
                          ? `${formatDate(event.registration_deadline)}${event.registration_end_time ? ` at ${event.registration_end_time.substring(0, 5)}` : ""}`
                          : <span className="text-[#9E9EA7] italic font-normal">Not set</span>}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                      <p className="text-[11.5px] font-semibold text-[#6E6E73]">Approval Required</p>
                      <p className="text-[13.5px] font-medium text-[#111111]">{event.approval_required ? "Yes" : "No"}</p>
                    </div>
                  </div>

                  {event.price === "paid" && (
                    <div className="mt-4">
                      <p className="text-[12px] font-semibold text-[#6E6E73] mb-2">Ticket Tiers</p>
                      {Array.isArray(event.ticket_types) && event.ticket_types.length > 0 ? (
                        <div className="flex flex-col gap-2">
                          {event.ticket_types.map((t: any, i: number) => (
                            <div key={i} className="bg-white px-4 py-3 rounded-xl border border-[#E5E5EA] flex items-center justify-between gap-4">
                              <div>
                                <p className="text-[14px] font-semibold text-[#111111]">{t.name || "Ticket"}</p>
                                <p className="text-[12px] text-[#6E6E73] mt-0.5">
                                  {t.unlimited ? "Unlimited spots" : (t.quantity ? `${t.quantity} spots` : "Not set")}
                                </p>
                              </div>
                              <div className="flex items-center gap-4">
                                {t.qr_code_url && (
                                  <a href={t.qr_code_url} target="_blank" rel="noreferrer" className="shrink-0">
                                    <img src={t.qr_code_url} alt="Payment QR" className="w-10 h-10 rounded-[8px] object-cover border border-[#E5E5EA]" />
                                  </a>
                                )}
                                <p className="text-[14px] font-bold text-[#111111]">₹{t.price || "0"}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[13px] text-[#9E9EA7] italic">No ticket tiers added.</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Policies */}
                <div>
                  <h3 className="text-[13px] font-bold text-[#111111] border-b border-[#E5E5EA] pb-2 mb-4">Policies</h3>
                  <div className="flex flex-col gap-3">
                    <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                      <p className="text-[11.5px] font-semibold text-[#6E6E73]">Cancellation Policy</p>
                      <p className="text-[13.5px] text-[#3A3A3C] whitespace-pre-line leading-relaxed">
                        {event.cancellation_policy || <span className="text-[#9E9EA7] italic">Not set</span>}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                      <p className="text-[11.5px] font-semibold text-[#6E6E73]">Refund Policy</p>
                      <p className="text-[13.5px] text-[#3A3A3C] whitespace-pre-line leading-relaxed">
                        {event.refund_policy || <span className="text-[#9E9EA7] italic">Not set</span>}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-4 py-3 flex flex-col gap-1">
                      <p className="text-[11.5px] font-semibold text-[#6E6E73]">Photography Policy</p>
                      <p className="text-[13.5px] text-[#3A3A3C] whitespace-pre-line leading-relaxed">
                        {event.photography_policy || <span className="text-[#9E9EA7] italic">Not set</span>}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Hosts & Speakers */}
                {(event.hosts?.length > 0 || event.speakers?.length > 0) && (
                  <div>
                    <h3 className="text-[13px] font-bold text-[#111111] border-b border-[#E5E5EA] pb-2 mb-4">Hosts &amp; Speakers</h3>
                    <div className="flex flex-col gap-5">
                      {event.hosts?.length > 0 && (
                        <div>
                          <p className="text-[12px] font-semibold text-[#6E6E73] mb-2.5">Hosts</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {event.hosts.map((hostItem: any, idx: number) => {
                              const hostId = typeof hostItem === "string" ? hostItem : (hostItem?.id || hostItem?.userId);
                              const m = memberMap[hostId] || (typeof hostItem === "object" ? hostItem : null);
                              const displayName = m?.name || m?.full_name || "Unknown";
                              const avatarUrl = m?.avatar_url || m?.avatarUrl;
                              return (
                                <div key={hostId || idx} className="flex items-center gap-3 rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-3.5 py-2.5">
                                  {avatarUrl ? (
                                    <img src={avatarUrl} alt={displayName} className="w-8 h-8 rounded-full object-cover" />
                                  ) : (
                                    <div className="w-8 h-8 rounded-full bg-[#F0F0F3] flex items-center justify-center text-[10px] font-bold text-[#6E6E73]">
                                      {displayName.substring(0, 2).toUpperCase()}
                                    </div>
                                  )}
                                  <span className="text-[13.5px] font-medium text-[#111111]">{displayName}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {event.speakers?.length > 0 && (
                        <div>
                          <p className="text-[12px] font-semibold text-[#6E6E73] mb-2.5">Speakers</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {event.speakers.map((s: any) => (
                              <div key={s.id} className="flex items-center gap-3 rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] px-3.5 py-2.5">
                                {s.imageUrl ? (
                                  <img src={s.imageUrl} alt={s.name} className="w-9 h-9 rounded-full object-cover" />
                                ) : (
                                  <div className="w-9 h-9 rounded-full bg-[#F0F0F3] flex items-center justify-center text-[12px] font-bold text-[#6E6E73]">
                                    {(s.name || "?").substring(0, 2).toUpperCase()}
                                  </div>
                                )}
                                <div>
                                  <p className="text-[13.5px] font-medium text-[#111111]">{s.name}</p>
                                  {s.subtext && <p className="text-[12px] text-[#6E6E73]">{s.subtext}</p>}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </SectionCard>
          )}

          {activeSection === "registration" && canViewRegistrations && (
            <SectionCard id="registration" title="Registration" subtitle="Participants who have registered for this event"
              action={<button onClick={exportCSV} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E5E5EA] text-[12px] font-medium text-[#6E6E73] hover:bg-[#F5F5F7] transition-all"><Download size={12} />Export CSV</button>}>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <StatCard label="Total" value={regs.length} />
                <StatCard label="Approved" value={regs.filter((r: any) => r.status === "approved").length} color="#34C759" />
                <StatCard label="Pending" value={regs.filter((r: any) => r.status === "pending").length} color="#FF9500" />
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9E9EA7] pointer-events-none" style={{ width: "14px", height: "14px" }} />
                  <input placeholder="Search by name, email or ticket code..." value={regSearch} onChange={e => setRegSearch(e.target.value)} className="w-full pl-9 pr-4 py-2 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] text-[#111111] placeholder:text-[#9E9EA7] outline-none focus:border-[#cfe467] focus:ring-1 focus:ring-[#cfe467] transition-all" />
                </div>
                <div className="flex bg-[#F5F5F7] p-1 rounded-[10px] w-full sm:w-[350px]">
                  {["all", "approved", "pending", "cancelled"].map(tab => (
                    <button
                      key={tab}
                      onClick={() => setRegFilterStatus(tab)}
                      className={`flex-1 text-[13px] font-medium py-1.5 rounded-[8px] transition-all capitalize ${regFilterStatus === tab ? 'bg-white text-[#111111] shadow-sm' : 'text-[#6E6E73] hover:text-[#111111]'}`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto rounded-[12px] border border-[#E5E5EA]">
                <table className="w-full">
                  <thead><tr className="border-b border-[#E5E5EA]">{[event.is_team_event ? "TEAM" : "PARTICIPANT", "TICKET CODE", "STATUS", "REGISTERED", ...(canEditRegistrations ? [""] : [])].map(col => (<th key={col} className={`px-5 py-3 text-[11px] font-medium text-[#9E9EA7] tracking-[0.05em] uppercase whitespace-nowrap ${col === "TEAM" || col === "PARTICIPANT" ? "text-left" : "text-center"}`}>{col}</th>))}</tr></thead>
                  <tbody>
                    {filteredRegs.length === 0 ? (
                      <tr><td colSpan={canEditRegistrations ? 5 : 4} className="py-12 text-center text-[13px] text-[#9E9EA7]">No registrations yet</td></tr>
                    ) : filteredRegs.map((r: any, idx: number) => {
                      const p = profileMap[r.user_id];
                      const team = r.team_id ? teamMap[r.team_id] : (event.is_team_event ? localTeams.find((t: any) => t.leader_id === r.user_id) : null);
                      let displayName = p?.full_name ?? "-";
                      let subtitle = p?.email ?? "-";
                      if (event.is_team_event && team) {
                        displayName = team.name;
                        subtitle = `Leader: ${p?.full_name ?? p?.email ?? "-"}`;
                      }
                      const isCancelled = r.status === "cancelled";
                      return (
                        <tr key={r.id} onClick={() => setViewingReg(r)} className={`cursor-pointer border-b border-[#F5F5F7] hover:bg-[#FAFAFA] transition-colors ${idx === filteredRegs.length - 1 ? "border-b-0" : ""} ${isCancelled ? "opacity-60" : ""}`}>
                          <td className="px-5 py-3"><div className="flex items-center gap-2.5"><Avatar className="h-7 w-7 border border-[#E5E5EA] shrink-0">
                            {event.is_team_event && team ? (
                              <AvatarFallback className="text-[10px] font-medium bg-[#cfe467] text-[#4a6000]"><Users size={12} /></AvatarFallback>
                            ) : (
                              <>
                                <AvatarImage src={p?.avatar_url ?? `https://api.dicebear.com/7.x/notionists/svg?seed=${r.user_id}`} />
                                <AvatarFallback className="text-[10px] font-medium bg-[#F5F5F7]">{getInitials(displayName)}</AvatarFallback>
                              </>
                            )}
                          </Avatar><div className="min-w-0"><p className="text-[13px] font-medium text-[#111111] truncate">{displayName}</p><p className="text-[11px] text-[#9E9EA7] truncate">{subtitle}</p></div></div></td>
                          <td className="px-5 py-3 text-center"><span className="text-[13px] text-[#6E6E73]">{r.ticket_code ?? "-"}</span></td>
                          <td className="px-5 py-3 text-center"><span className={`text-[13px] capitalize font-medium ${isCancelled ? 'text-red-500' : 'text-[#6E6E73]'}`}>{r.attended ? "attended" : (r.status ?? "-")}</span></td>
                          <td className="px-5 py-3 text-center"><span className="text-[13px] text-[#6E6E73] whitespace-nowrap">{formatDateTime(r.created_at)}</span></td>
                          {canEditRegistrations && (
                            <td className="px-5 py-3 text-right">
                              <div className="flex items-center justify-end" onClick={e => e.stopPropagation()}>
                                <DropdownMenu>
                                  <DropdownMenuTrigger className="w-8 h-8 flex items-center justify-center rounded-lg text-[#9E9EA7] hover:bg-[#F5F5F7] hover:text-[#111111] transition-all outline-none">
                                    <MoreHorizontal size={16} />
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-48 rounded-xl border-[#E5E5EA] shadow-lg p-1.5 z-[100] bg-white">
                                    <DropdownMenuItem
                                      disabled={Boolean(r.attended || isCancelled)}
                                      onClick={() => {
                                        if (!r.attended && !isCancelled) setRegToDelete(r);
                                      }}
                                      title={
                                        r.attended
                                          ? "Cannot cancel a registration after attendance is marked"
                                          : isCancelled
                                            ? "Registration is already cancelled"
                                            : undefined
                                      }
                                      className="group text-red-500 hover:text-[#111111] focus:text-[#111111] hover:bg-[#F5F5F7] focus:bg-[#F5F5F7] text-[13px] font-medium cursor-pointer flex items-center gap-2 py-2.5 px-3 rounded-lg outline-none transition-colors data-[disabled]:opacity-40 data-[disabled]:cursor-not-allowed data-[disabled]:pointer-events-auto"
                                    >
                                      <Trash2 size={15} className="text-red-500 group-hover:text-[#111111] group-focus:text-[#111111] transition-colors" /> Cancel Registration
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}

          {activeSection === "attendance" && canViewAttendance && (
            <SectionCard id="attendance" title="Attendance" subtitle="Participants checked in by scanning ticket QR"
              action={
                <div className="flex items-center gap-3">
                  <div className="text-[13px] text-[#6E6E73]">
                    <span className="font-bold text-[#111111]">{attendedCount}</span> / {approvedRegs.length} attended
                  </div>
                  <button
                    onClick={exportAttendanceCSV}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E5E5EA] text-[12px] font-medium text-[#6E6E73] hover:bg-[#F5F5F7] transition-all"
                  >
                    <Download size={12} />
                    Export CSV
                  </button>
                </div>
              }>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9E9EA7] pointer-events-none" style={{ width: "14px", height: "14px" }} />
                <input placeholder="Search attendees..." value={attSearch} onChange={e => setAttSearch(e.target.value)} className="w-full pl-9 pr-4 py-2 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] text-[#111111] placeholder:text-[#9E9EA7] outline-none focus:border-[#cfe467] focus:ring-1 focus:ring-[#cfe467] transition-all" />
              </div>
              <div className="overflow-x-auto rounded-[12px] border border-[#E5E5EA]">
                <table className="w-full">
                  <thead><tr className="border-b border-[#E5E5EA]">{["PARTICIPANT", "TICKET CODE", "TIME", "STATUS"].map(col => (<th key={col} className={`px-5 py-3 text-[11px] font-medium text-[#9E9EA7] tracking-[0.05em] uppercase whitespace-nowrap ${col === "PARTICIPANT" ? "text-left" : "text-center"}`}>{col}</th>))}</tr></thead>
                  <tbody>
                    {filteredAtt.length === 0 ? (
                      <tr><td colSpan={4} className="py-12 text-center text-[13px] text-[#9E9EA7]">No attended participants yet</td></tr>
                    ) : filteredAtt.map((r: any, idx: number) => {
                      const p = profileMap[r.user_id];
                      return (
                        <tr key={r.id} className={`border-b border-[#F5F5F7] hover:bg-[#FAFAFA] transition-colors ${idx === filteredAtt.length - 1 ? "border-b-0" : ""}`}>
                          <td className="px-5 py-3"><div className="flex items-center gap-2.5"><Avatar className="h-7 w-7 border border-[#E5E5EA] shrink-0"><AvatarImage src={p?.avatar_url ?? `https://api.dicebear.com/7.x/notionists/svg?seed=${r.user_id}`} /><AvatarFallback className="text-[10px] font-medium bg-[#F5F5F7]">{getInitials(p?.full_name)}</AvatarFallback></Avatar><div className="min-w-0"><p className="text-[13px] font-medium text-[#111111] truncate">{p?.full_name ?? "-"}</p><p className="text-[11px] text-[#9E9EA7] truncate">{p?.email ?? "-"}</p></div></div></td>
                          <td className="px-5 py-3 text-center"><span className="text-[13px] text-[#6E6E73]">{r.ticket_code ?? "-"}</span></td>
                          <td className="px-5 py-3 text-center"><span className="text-[13px] text-[#6E6E73] whitespace-nowrap">{r.attended_at ? formatDateTime(r.attended_at) : formatDateTime(r.created_at)}</span></td>
                          <td className="px-5 py-3 text-center"><span className="text-[13px] font-medium text-[#6E6E73]">Attended</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}

          {activeSection === "roles" && canManageRoles && (
            <SectionCard id="roles" title="Event Roles"
              action={<button onClick={openAddRoleModal} className="inline-flex items-center px-3 py-1.5 rounded-[8px] text-[13px] font-semibold text-[#111111] transition-all hover:opacity-90" style={{ background: "linear-gradient(135deg, #cfe467 0%, #c0d955 100%)" }}>Add Member</button>}>
              <div className="overflow-x-auto rounded-[12px] border border-[#E5E5EA]">
                <table className="w-full">
                  <thead><tr className="border-b border-[#E5E5EA]">{["MEMBER", "ROLE", ""].map(col => (<th key={col} className={`px-5 py-3 text-[11px] font-medium text-[#9E9EA7] tracking-[0.05em] uppercase whitespace-nowrap ${col === "MEMBER" ? "text-left" : "text-center"}`}>{col}</th>))}</tr></thead>
                  <tbody>
                    {(() => {
                      const adminName = localOrgAdmin?.name || event.organizer || "Organisation";
                      const adminEmail = localOrgAdmin?.email || "";
                      return (
                        <tr className={`border-b border-[#F5F5F7] ${eventRoles.length === 0 ? "border-b-0" : ""}`}>
                          <td className="px-5 py-3">
                            <div className="flex items-center gap-2.5">
                              <Avatar className="h-7 w-7 border border-[#E5E5EA] shrink-0">
                                <AvatarFallback className="text-[10px] font-semibold bg-[#F5F5F7] text-[#111111]">
                                  {getInitials(adminName)}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <p className="text-[13px] font-medium text-[#111111] truncate">{adminName}</p>
                                <p className="text-[11px] text-[#9E9EA7] truncate">{adminEmail || "Organisation Owner"}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-3 text-center">
                            <span className="text-[13px] font-medium text-[#111111]">Admin</span>
                          </td>
                          <td className="px-5 py-3 text-right" />
                        </tr>
                      );
                    })()}
                    {eventRoles.map((er: any, idx: number) => {
                      const m = memberMap[er.user_id];
                      const displayName = er.name || m?.full_name || m?.name || "Unknown";
                      const displayEmail = er.email || m?.email || "-";
                      return (
                        <tr key={er.id} className={`border-b border-[#F5F5F7] hover:bg-[#FAFAFA] transition-colors ${idx === eventRoles.length - 1 ? "border-b-0" : ""}`}>
                          <td className="px-5 py-3"><div className="flex items-center gap-2.5"><Avatar className="h-7 w-7 border border-[#E5E5EA] shrink-0"><AvatarImage src={m?.avatar_url ?? `https://api.dicebear.com/7.x/notionists/svg?seed=${er.user_id}`} /><AvatarFallback className="text-[10px] font-medium bg-[#F5F5F7]">{getInitials(displayName)}</AvatarFallback></Avatar><div className="min-w-0"><p className="text-[13px] font-medium text-[#111111] truncate">{displayName}</p><p className="text-[11px] text-[#9E9EA7] truncate">{displayEmail}</p></div></div></td>
                          <td className="px-5 py-3 text-center"><span className="text-[13px] font-medium text-[#111111] capitalize">{er.role}</span></td>
                          <td className="px-5 py-3 text-right">
                            <div className="flex items-center justify-end">
                              <DropdownMenu>
                                <DropdownMenuTrigger className="w-8 h-8 flex items-center justify-center rounded-lg text-[#9E9EA7] hover:bg-[#F5F5F7] hover:text-[#111111] transition-all outline-none">
                                  <MoreHorizontal size={16} />
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-44 rounded-xl border-[#E5E5EA] shadow-lg p-1.5 z-[100] bg-white">
                                  <DropdownMenuItem
                                    onClick={() => openEditRoleModal(er, displayName, displayEmail)}
                                    className="text-[#111111] hover:bg-[#F5F5F7] focus:bg-[#F5F5F7] text-[13px] font-medium cursor-pointer flex items-center gap-2 py-2 px-3 rounded-lg outline-none transition-colors"
                                  >
                                    <Edit size={14} className="text-[#6E6E73]" /> Edit Role
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => setRoleToDelete({ ...er, displayName })}
                                    className="group text-red-500 hover:text-[#111111] focus:text-[#111111] hover:bg-[#F5F5F7] focus:bg-[#F5F5F7] text-[13px] font-medium cursor-pointer flex items-center gap-2 py-2 px-3 rounded-lg outline-none transition-colors"
                                  >
                                    <Trash2 size={14} className="text-red-500 group-hover:text-[#111111] group-focus:text-[#111111] transition-colors" /> Delete Role
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}
        </div>
      </div>

      <Dialog open={deleteConfirm} onOpenChange={setDeleteConfirm}>
        <DialogContent className="max-w-sm rounded-[20px] p-6">
          <DialogHeader>
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-3"><AlertTriangle className="text-red-500" size={22} /></div>
            <DialogTitle className="text-center text-[16px] font-bold text-[#111111]">Delete Event?</DialogTitle>
          </DialogHeader>
          <p className="text-[13px] text-[#6E6E73] text-center mt-1">This will permanently delete this event and all its registrations. This cannot be undone.</p>
          <div className="flex gap-3 mt-5">
            <button onClick={() => setDeleteConfirm(false)} className="flex-1 py-2.5 rounded-[10px] border border-[#E5E5EA] text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-all">Cancel</button>
            <button onClick={handleDelete} disabled={deleting} className="flex-1 py-2.5 rounded-[10px] bg-red-500 text-white text-[13px] font-semibold hover:bg-red-600 transition-all disabled:opacity-50">{deleting ? "Deleting..." : "Delete"}</button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={addRoleOpen}
        onOpenChange={(open) => {
          setAddRoleOpen(open);
          if (!open) {
            setEditingRole(null);
            setMemberDropdownOpen(false);
            setMemberSearch("");
            setRoleDropdownOpen(false);
          }
        }}
      >
        <DialogContent className="max-w-sm rounded-[20px] p-6">
          <DialogHeader><DialogTitle className="text-[16px] font-bold text-[#111111]">{editingRole ? "Edit Role" : "Assign Role"}</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-4 mt-2">
            <div>
              <label className="text-[12px] font-semibold text-[#111111] mb-2 block">Member</label>
              {editingRole ? (
                <div className="px-3 py-2.5 rounded-[10px] border border-[#E5E5EA] bg-[#F7F7F8]">
                  <p className="text-[13px] font-semibold text-[#111111] truncate">{editingRole.displayName}</p>
                  {editingRole.displayEmail && editingRole.displayEmail !== "-" && (
                    <p className="text-[11px] text-[#6E6E73] truncate">{editingRole.displayEmail}</p>
                  )}
                </div>
              ) : (
                <Popover open={memberDropdownOpen} onOpenChange={setMemberDropdownOpen}>
                  <PopoverTrigger
                    type="button"
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] border bg-white text-left outline-none transition-all cursor-pointer ${
                      memberDropdownOpen
                        ? "border-[#cfe467] ring-2 ring-[#cfe467]/20"
                        : "border-[#E5E5EA] hover:border-[#C7C7CC]"
                    }`}
                  >
                    {selectedRoleMember ? (
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="h-7 w-7 border border-[#E5E5EA] shrink-0">
                          <AvatarImage src={selectedRoleMember.avatar_url || undefined} alt={selectedRoleMember.full_name} />
                          <AvatarFallback className="bg-[#F5F5F7] text-[#111111] text-[10px] font-semibold">
                            {getInitials(selectedRoleMember.full_name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium text-[#111111] truncate leading-tight">
                            {selectedRoleMember.full_name}
                          </p>
                          {selectedRoleMember.email && (
                            <p className="text-[11px] text-[#6E6E73] truncate leading-tight mt-0.5">
                              {selectedRoleMember.email}
                            </p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <span className="text-[13px] text-[#9E9EA7]">Select a member...</span>
                    )}
                    <ChevronDown
                      size={15}
                      className={`text-[#6E6E73] shrink-0 transition-transform duration-150 ${
                        memberDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    className="w-(--anchor-width) p-0 rounded-[12px] border border-[#E5E5EA] bg-white shadow-xl overflow-hidden z-[100]"
                  >
                    <div className="flex items-center gap-2 px-3 py-2 border-b border-[#E5E5EA]">
                      <Search size={14} className="text-[#9E9EA7] shrink-0" />
                      <input
                        type="text"
                        value={memberSearch}
                        onChange={(e) => setMemberSearch(e.target.value)}
                        placeholder="Search by name or email..."
                        autoFocus
                        className="w-full text-[13px] text-[#111111] placeholder:text-[#9E9EA7] bg-transparent outline-none"
                      />
                      {memberSearch && (
                        <button
                          type="button"
                          onClick={() => setMemberSearch("")}
                          className="text-[#9E9EA7] hover:text-[#111111] transition-colors shrink-0"
                        >
                          <X size={13} />
                        </button>
                      )}
                    </div>
                    <div className="max-h-56 overflow-y-auto p-1.5 flex flex-col gap-0.5">
                      {availableRoleMembers.length === 0 ? (
                        <p className="px-3 py-4 text-center text-[12px] text-[#6E6E73]">
                          All organisation members already have a role.
                        </p>
                      ) : filteredRoleMembers.length === 0 ? (
                        <p className="px-3 py-4 text-center text-[12px] text-[#6E6E73]">
                          No members found matching &ldquo;{memberSearch}&rdquo;
                        </p>
                      ) : (
                        filteredRoleMembers.map((m) => {
                          const isSelected = addRoleMember === m.userId;
                          return (
                            <button
                              key={m.userId}
                              type="button"
                              onClick={() => {
                                setAddRoleMember(m.userId);
                                setMemberDropdownOpen(false);
                                setMemberSearch("");
                              }}
                              className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[8px] text-left transition-colors ${
                                isSelected
                                  ? "bg-[#cfe467]/15"
                                  : "hover:bg-[#F5F5F7]"
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Avatar className="h-7 w-7 border border-[#E5E5EA] shrink-0">
                                  <AvatarImage src={m.avatar_url || undefined} alt={m.full_name} />
                                  <AvatarFallback className="bg-[#F5F5F7] text-[#111111] text-[10px] font-semibold">
                                    {getInitials(m.full_name)}
                                  </AvatarFallback>
                                </Avatar>
                                <div className="min-w-0">
                                  <p className="text-[13px] font-medium text-[#111111] truncate leading-tight">
                                    {m.full_name}
                                  </p>
                                  {m.email && (
                                    <p className="text-[11px] text-[#6E6E73] truncate leading-tight mt-0.5">
                                      {m.email}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {m.role && (
                                  <span className="text-[10px] font-medium text-[#6E6E73] bg-[#F5F5F7] px-1.5 py-0.5 rounded capitalize">
                                    {m.role}
                                  </span>
                                )}
                                {isSelected && <Check size={14} className="text-[#111111]" />}
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              )}
            </div>
            <div>
              <label className="text-[12px] font-semibold text-[#111111] mb-2 block">Role</label>
              <Popover open={roleDropdownOpen} onOpenChange={setRoleDropdownOpen}>
                <PopoverTrigger
                  type="button"
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-[10px] border bg-white text-left outline-none transition-all cursor-pointer ${
                    roleDropdownOpen
                      ? "border-[#cfe467] ring-2 ring-[#cfe467]/20"
                      : "border-[#E5E5EA] hover:border-[#C7C7CC]"
                  }`}
                >
                  <span className="text-[13px] font-medium text-[#111111]">
                    {ROLE_OPTIONS.find((r) => r.value === addRoleValue)?.label || "Select a role..."}
                  </span>
                  <ChevronDown
                    size={15}
                    className={`text-[#6E6E73] shrink-0 transition-transform duration-150 ${
                      roleDropdownOpen ? "rotate-180" : ""
                    }`}
                  />
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  className="w-(--anchor-width) p-1.5 rounded-[12px] border border-[#E5E5EA] bg-white shadow-xl overflow-visible z-[100]"
                >
                  <div className="flex flex-col gap-0.5">
                    {ROLE_OPTIONS.map((r) => {
                      const isSelected = addRoleValue === r.value;
                      return (
                        <button
                          key={r.value}
                          type="button"
                          onClick={() => {
                            setAddRoleValue(r.value);
                            setRoleDropdownOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[8px] text-left transition-colors ${
                            isSelected ? "bg-[#cfe467]/15" : "hover:bg-[#F5F5F7]"
                          }`}
                        >
                          <span className="text-[13px] font-medium text-[#111111]">{r.label}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className="group/tip relative flex items-center justify-center cursor-help"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Info size={13} className="text-[#9E9EA7] hover:text-[#111111] transition-colors" strokeWidth={2} />
                              <span className="absolute bottom-full right-0 mb-1.5 w-max max-w-[210px] px-2.5 py-1.5 bg-[#111111] text-white text-[11px] font-medium rounded-lg shadow-lg opacity-0 group-hover/tip:opacity-100 transition-opacity pointer-events-none z-50">
                                {r.desc}
                              </span>
                            </span>
                            {isSelected && <Check size={14} className="text-[#111111]" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            <div className="flex gap-3 mt-1">
              <button onClick={() => { setAddRoleOpen(false); setEditingRole(null); }} className="flex-1 py-2.5 rounded-[10px] border border-[#E5E5EA] text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-all">Cancel</button>
              <button onClick={saveRole} disabled={(!editingRole && !addRoleMember) || savingRole} className="flex-1 py-2.5 rounded-[10px] text-[13px] font-semibold text-[#111111] transition-all disabled:opacity-50 hover:opacity-90" style={{ background: "linear-gradient(135deg, #cfe467 0%, #c0d955 100%)" }}>{savingRole ? "Saving..." : (editingRole ? "Save" : "Assign")}</button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Registration Details Modal */}
      <Dialog open={!!viewingReg} onOpenChange={(open) => !open && setViewingReg(null)}>
        <DialogContent className="max-w-sm rounded-[24px] p-0 overflow-hidden border border-[#E5E5EA] bg-white [&>button]:hidden">
          {viewingReg && (
            <div className="flex flex-col max-h-[85vh] bg-white">

              {/* Header */}
              <div className="px-5 py-4 shrink-0 flex items-center justify-between border-b border-[#E5E5EA]">
                <DialogTitle className="text-[15px] font-bold text-[#111111] tracking-tight">Registration Details</DialogTitle>
                <button onClick={() => setViewingReg(null)} className="w-8 h-8 flex items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:bg-[#E5E5EA] transition-colors outline-none">
                  <X size={15} />
                </button>
              </div>

              <div className="overflow-y-auto [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-[#E5E5EA] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent">

                {/* User Info */}
                {(() => {
                  const p = profileMap[viewingReg.user_id];
                  const team = viewingReg.team_id ? teamMap[viewingReg.team_id] : (event.is_team_event ? localTeams.find((t: any) => t.leader_id === viewingReg.user_id) : null);
                  
                  if (event.is_team_event && team) {
                    const members = teamMembersByTeam[team.id] || [];
                    const acceptedCount = members.filter((m: any) => m.status === 'approved').length + 1;
                    
                    return (
                      <div className="flex flex-col">
                        <div className="px-5 py-5 flex flex-col gap-4">
                          <div>
                            <p className="text-[18px] font-bold text-[#111111] leading-tight truncate">{team.name}</p>
                            <div className="flex items-center gap-2 mt-2">
                              <p className="text-[11px] font-semibold text-[#9E9EA7] uppercase tracking-wider">Ticket Code</p>
                              <p className="text-[13px] font-mono font-bold text-[#111111] bg-[#F5F5F7] px-2 py-0.5 rounded-md">{viewingReg.ticket_code ?? "—"}</p>
                            </div>
                          </div>
                          
                          <div className="grid grid-cols-2 gap-3 p-4 rounded-xl border border-[#E5E5EA] bg-[#FAFAFA]">
                            <div className="flex flex-col gap-1">
                              <p className="text-[11px] font-semibold text-[#9E9EA7] uppercase tracking-wider">Status</p>
                              <span className={`text-[13px] font-semibold capitalize inline-flex items-center gap-1.5 ${
                                viewingReg.attended ? "text-emerald-600"
                                : viewingReg.status === "approved" ? "text-[#4a6000]"
                                : viewingReg.status === "pending" ? "text-amber-600"
                                : viewingReg.status === "rejected" ? "text-red-600"
                                : "text-[#6E6E73]"
                              }`}>
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  viewingReg.attended ? "bg-emerald-500"
                                  : viewingReg.status === "approved" ? "bg-[#cfe467]"
                                  : viewingReg.status === "pending" ? "bg-amber-400"
                                  : viewingReg.status === "rejected" ? "bg-red-500"
                                  : "bg-[#D1D1D6]"
                                }`} />
                                {viewingReg.attended ? "Attended" : (viewingReg.status ?? "—")}
                              </span>
                            </div>
                            <div className="flex flex-col gap-1">
                              <p className="text-[11px] font-semibold text-[#9E9EA7] uppercase tracking-wider">Registered</p>
                              <p className="text-[13px] font-medium text-[#111111]">{formatDateTime(viewingReg.created_at)}</p>
                            </div>
                          </div>

                          <div className="flex flex-col gap-3 mt-1">
                             <div className="flex justify-between items-center">
                                <p className="text-[11px] font-semibold text-[#9E9EA7] uppercase tracking-wider">Team Members</p>
                                <p className="text-[11px] text-[#6E6E73] font-medium">{acceptedCount} / {event.team_min_size} approved</p>
                             </div>
                            <div className="flex flex-col gap-2">
                               <div className="flex justify-between items-center p-3 rounded-[12px] bg-[#F5F5F7]">
                                  <span className="text-[13px] font-medium text-[#111111]">{p?.full_name ?? p?.email}</span>
                                  <span className="text-[11px] text-emerald-600 font-bold uppercase tracking-wider">Leader</span>
                               </div>
                               {members.map(m => {
                                 const mp = profileMap[m.user_id];
                                 return (
                                   <div key={m.id} className="flex justify-between items-center p-3 rounded-[12px] border border-[#E5E5EA]">
                                      <span className="text-[13px] font-medium text-[#111111]">{mp?.full_name ?? mp?.email ?? "Unknown"}</span>
                                      <span className={`text-[11px] font-bold uppercase tracking-wider ${m.status === 'approved' ? 'text-emerald-600' : m.status === 'rejected' ? 'text-red-600' : 'text-amber-500'}`}>{m.status}</span>
                                   </div>
                                 )
                               })}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  }
                  
                  return (
                    <>
                      <div className="px-5 py-5 flex items-center gap-4">
                        <Avatar className="h-12 w-12 shrink-0 border border-[#E5E5EA]">
                          <AvatarImage src={p?.avatar_url ?? `https://api.dicebear.com/7.x/notionists/svg?seed=${viewingReg.user_id}`} />
                          <AvatarFallback className="text-[14px] font-semibold bg-[#F5F5F7] text-[#111111]">{getInitials(p?.full_name)}</AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-[15px] font-bold text-[#111111] leading-tight truncate">{p?.full_name ?? "—"}</p>
                          </div>
                          <p className="text-[13px] text-[#6E6E73] font-medium mt-0.5 truncate">{p?.email ?? "—"}</p>
                        </div>
                      </div>

                      <div className="h-px bg-[#E5E5EA] mx-5" />

                      {/* Ticket & Status */}
                      <div className="px-5 py-4 grid grid-cols-2 gap-3">
                        <div className="flex flex-col gap-3">
                          <div className="flex flex-col gap-1">
                            <p className="text-[11px] font-semibold text-[#9E9EA7] uppercase tracking-wider">Ticket Code</p>
                            <p className="text-[13px] font-mono font-bold text-[#111111]">{viewingReg.ticket_code ?? "—"}</p>
                          </div>
                          {viewingReg.ticket_code && (
                            <div className="w-[120px] h-[120px] bg-[#F5F5F7] rounded-[12px] flex items-center justify-center border border-[#E5E5EA] mt-1 shrink-0">
                              <DotQRCode value={viewingReg.ticket_code.toUpperCase()} size={100} />
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col gap-4">
                          <div className="flex flex-col gap-1">
                            <p className="text-[11px] font-semibold text-[#9E9EA7] uppercase tracking-wider">Status</p>
                            <span className={`text-[13px] font-semibold capitalize inline-flex items-center gap-1.5 ${
                              viewingReg.attended ? "text-emerald-600"
                              : viewingReg.status === "approved" ? "text-[#4a6000]"
                              : viewingReg.status === "pending" ? "text-amber-600"
                              : (viewingReg.status === "rejected" || viewingReg.status === "cancelled") ? "text-red-600"
                              : "text-[#6E6E73]"
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                viewingReg.attended ? "bg-emerald-500"
                                : viewingReg.status === "approved" ? "bg-[#cfe467]"
                                : viewingReg.status === "pending" ? "bg-amber-400"
                                : (viewingReg.status === "rejected" || viewingReg.status === "cancelled") ? "bg-red-500"
                                : "bg-[#D1D1D6]"
                              }`} />
                              {viewingReg.attended ? "Attended" : (viewingReg.status ?? "—")}
                            </span>
                          </div>
                          <div className="flex flex-col gap-1">
                            <p className="text-[11px] font-semibold text-[#9E9EA7] uppercase tracking-wider">Registered</p>
                            <p className="text-[13px] font-medium text-[#111111]">{formatDateTime(viewingReg.created_at)}</p>
                          </div>
                        </div>
                      </div>
                    </>
                  );
                })()}

                {/* Payment Details */}
                {viewingReg.transaction_id && (
                  <>
                    <div className="h-px bg-[#E5E5EA] mx-5" />
                    <div className="px-5 py-4 flex flex-col gap-3">
                      <p className="text-[11px] font-semibold text-[#9E9EA7] uppercase tracking-wider">Payment</p>
                      <div className="flex flex-col gap-2">
                        <div className="flex flex-col gap-1">
                          <p className="text-[11px] text-[#9E9EA7] font-medium">Transaction ID</p>
                          <p className="text-[13px] font-mono font-bold text-[#111111]">{viewingReg.transaction_id}</p>
                        </div>
                        {viewingReg.payment_proof_url && (
                          <a href={viewingReg.payment_proof_url} target="_blank" rel="noreferrer"
                            className="flex items-center justify-between p-3 bg-[#F7F7F8] border border-[#E5E5EA] rounded-[12px] hover:bg-[#F0F0F2] transition-colors group mt-1">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-[8px] bg-white border border-[#E5E5EA] flex items-center justify-center shrink-0">
                                <ImageIcon size={14} className="text-[#9E9EA7]" />
                              </div>
                              <span className="text-[13px] font-medium text-[#111111]">Payment Receipt</span>
                            </div>
                            <Eye size={15} className="text-[#9E9EA7] group-hover:text-[#111111] transition-colors" />
                          </a>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {/* Custom Answers */}
                {viewingReg.custom_field_values && Object.keys(viewingReg.custom_field_values).length > 0 && (
                  <>
                    <div className="h-px bg-[#E5E5EA] mx-5" />
                    <div className="px-5 py-4 flex flex-col gap-3">
                      <p className="text-[11px] font-semibold text-[#9E9EA7] uppercase tracking-wider">Responses</p>
                      <div className="flex flex-col gap-2.5">
                        {Object.entries(viewingReg.custom_field_values).map(([q, a]: any) => (
                          <div key={q} className="flex flex-col gap-0.5">
                            <p className="text-[11px] text-[#9E9EA7] font-medium">{q}</p>
                            <p className="text-[13px] font-medium text-[#111111]">{a || "—"}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Approve / Reject Footer */}
              {canEditRegistrations && event.approval_required && viewingReg.status === "pending" && (
                <div className="px-5 py-4 border-t border-[#E5E5EA] bg-white flex items-center gap-3 shrink-0">
                  <button
                    onClick={() => { rejectReg(viewingReg.id); setViewingReg({...viewingReg, status: "rejected"}); }}
                    className="flex-1 py-2.5 bg-white text-[#111111] border border-[#E5E5EA] rounded-[12px] text-[13px] font-semibold hover:bg-[#F5F5F7] transition-colors outline-none"
                  >
                    Reject
                  </button>
                  <button
                    onClick={() => { approveReg(viewingReg.id); setViewingReg({...viewingReg, status: "approved"}); }}
                    className="flex-1 py-2.5 bg-[#111111] text-white rounded-[12px] text-[13px] font-semibold hover:bg-[#222222] transition-colors outline-none"
                  >
                    Approve
                  </button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Role Confirmation Modal */}
      <Dialog open={!!roleToDelete} onOpenChange={(open) => !open && !deletingRole && setRoleToDelete(null)}>
        <DialogContent className="max-w-sm rounded-[24px] p-6 overflow-hidden shadow-xl border border-[#E5E5EA] bg-white text-center flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center shrink-0">
            <Trash2 size={20} className="text-red-500" />
          </div>
          <div>
            <DialogTitle className="text-[17px] font-bold text-[#111111]">Remove Role?</DialogTitle>
            <p className="text-[13px] text-[#6E6E73] mt-2">
              Are you sure you want to remove the <span className="font-semibold text-[#111111] capitalize">{roleToDelete?.role}</span> role from <span className="font-semibold text-[#111111]">{roleToDelete?.displayName || "this member"}</span>?
            </p>
          </div>
          <div className="flex gap-3 w-full mt-2">
            <button
              onClick={() => setRoleToDelete(null)}
              disabled={deletingRole}
              className="flex-1 px-4 py-2.5 bg-white border border-[#E5E5EA] rounded-[10px] text-[13px] font-semibold text-[#111111] hover:bg-[#F5F5F7] transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              onClick={confirmDeleteRole}
              disabled={deletingRole}
              className="flex-1 px-4 py-2.5 bg-red-500 text-white rounded-[10px] text-[13px] font-semibold hover:bg-red-600 transition-colors disabled:opacity-50"
            >
              {deletingRole ? "Removing..." : "Yes, Delete"}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cancel Registration Confirmation Modal */}
      <Dialog open={!!regToDelete} onOpenChange={(open) => !open && setRegToDelete(null)}>
        <DialogContent className="max-w-sm rounded-[24px] p-6 overflow-hidden shadow-xl border border-[#E5E5EA] bg-white text-center flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center shrink-0">
            <Trash2 size={20} className="text-red-500" />
          </div>
          <div>
            <DialogTitle className="text-[17px] font-bold text-[#111111]">Remove Registration?</DialogTitle>
            <p className="text-[13px] text-[#6E6E73] mt-2">
              This action cannot be undone. Are you sure you want to permanently remove this registration?
            </p>
          </div>
          <div className="flex gap-3 w-full mt-2">
            <button
              onClick={() => setRegToDelete(null)}
              className="flex-1 px-4 py-2.5 bg-white border border-[#E5E5EA] rounded-[10px] text-[13px] font-semibold text-[#111111] hover:bg-[#F5F5F7] transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                deleteReg(regToDelete.id);
                setRegToDelete(null);
              }}
              className="flex-1 px-4 py-2.5 bg-red-500 text-white rounded-[10px] text-[13px] font-semibold hover:bg-red-600 transition-colors"
            >
              Yes, Remove
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
