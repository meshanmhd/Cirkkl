"use client";

import { useState, useMemo } from "react";
import { updateMemberRole } from "@/app/actions/members";
import { api, getErrorMessage, MemberInviteCandidate, OrgMemberInviteItem, OrgRoleItem } from "@/lib/api";
import { useDashboardPermissions } from "./DashboardPermissionsContext";
import { Search, MoreHorizontal, UserCheck, Users, Loader2, Check, Mail, X, RefreshCw } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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

type MemberRow = {
  id: string;
  user_id?: string | null;
  ckl_id?: string | null;
  full_name: string | null;
  avatar_url: string | null;
  email: string | null;
  role: string | null;
  joined_at: string | null;
  department: string | null;
  college?: string | null;
  academic_year?: string | null;
  phone_number?: string | null;
  linkedin_url?: string | null;
  github_url?: string | null;
  bio?: string | null;
};

function getInitials(name: string | null) {
  if (!name) return "M";
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .substring(0, 2);
}

function formatDate(dateStr: string | null) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

interface MembersTableProps {
  members: MemberRow[];
  initialInvites?: OrgMemberInviteItem[];
  orgRoles?: OrgRoleItem[];
}

const DEPARTMENTS = [
  "All Departments",
  "AI & DS",
  "CE",
  "CSE",
  "CSE (CS)",
  "EEE",
  "ECE",
  "ME",
  "FT",
  "AE",
  "BME",
];

const DEFAULT_INVITE_ROLES = [
  { value: "member", label: "Member" },
  { value: "co-lead", label: "Co-Lead" },
  { value: "lead", label: "Lead" },
  { value: "ceo", label: "CEO" },
];

export function MembersTable({ members: initialMembers, initialInvites = [], orgRoles = [] }: MembersTableProps) {
  const { hasPermission } = useDashboardPermissions();
  const canInvite = hasPermission("members.invite");
  const canManageRoles = hasPermission("members.manage_roles");
  const canRemove = hasPermission("members.remove");
  const assignableRoles = useMemo(() => {
    const custom = orgRoles
      .filter((r) => r.slug.toLowerCase() !== "owner")
      .map((r) => ({ value: r.slug.toLowerCase(), label: r.name }));
    return custom.length > 0 ? custom : DEFAULT_INVITE_ROLES;
  }, [orgRoles]);
  const ROLES = useMemo(
    () => ["All Roles", ...assignableRoles.map((r) => r.label)],
    [assignableRoles]
  );
  const [members, setMembers] = useState<MemberRow[]>(initialMembers);
  const [invites, setInvites] = useState<OrgMemberInviteItem[]>(initialInvites);
  const [search, setSearch] = useState("");
  const [activeDepartment, setActiveDepartment] = useState("All Departments");
  const [activeRole, setActiveRole] = useState("All Roles");

  const [roleModalMember, setRoleModalMember] = useState<MemberRow | null>(null);
  const [editingRole, setEditingRole] = useState("member");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [lookupMode, setLookupMode] = useState<"ckl" | "email">("ckl");
  const [identifier, setIdentifier] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [candidate, setCandidate] = useState<MemberInviteCandidate | null>(null);
  const [inviteRole, setInviteRole] = useState<string>("member");
  const [inviting, setInviting] = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState("");

  const [pendingModalOpen, setPendingModalOpen] = useState(false);
  const [pendingRoleFilter, setPendingRoleFilter] = useState("All Roles");
  const [inviteToCancel, setInviteToCancel] = useState<OrgMemberInviteItem | null>(null);
  const [cancellingInvite, setCancellingInvite] = useState(false);
  const [refreshingMembers, setRefreshingMembers] = useState(false);
  const [refreshingInvites, setRefreshingInvites] = useState(false);
  const [profileModalMember, setProfileModalMember] = useState<MemberRow | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<MemberRow | null>(null);
  const [removingMember, setRemovingMember] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const resetInviteModal = () => {
    setLookupMode("ckl");
    setIdentifier("");
    setLookupLoading(false);
    setLookupError("");
    setCandidate(null);
    setInviteRole("member");
  };

  const buildLookupQuery = () => {
    const trimmed = identifier.trim();
    if (!trimmed) return "";
    if (lookupMode === "ckl") {
      const normalized = trimmed.toUpperCase().replace(/^CKL-/, "");
      return `CKL-${normalized}`;
    }
    return trimmed;
  };

  const handleLookup = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const query = buildLookupQuery();
    if (!query || (lookupMode === "ckl" && query === "CKL-")) {
      setLookupError(
        lookupMode === "ckl"
          ? "Enter the user's CKL number."
          : "Enter the user's email address."
      );
      return;
    }

    setLookupLoading(true);
    setLookupError("");
    setCandidate(null);
    try {
      const res = await api.org.lookupMemberCandidate(query);
      if (!res.found || !res.candidate) {
        setLookupError(
          lookupMode === "ckl"
            ? "No user found with that CKL ID."
            : "No user found with that email address."
        );
        return;
      }
      setCandidate(res.candidate);
    } catch (err) {
      setLookupError(getErrorMessage(err, "Failed to search for user."));
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSendInvite = async () => {
    if (!candidate || candidate.alreadyMember || candidate.invitePending) return;
    setInviting(true);
    setLookupError("");
    try {
      const res = await api.org.inviteMember({
        identifier: candidate.cklId || candidate.email || buildLookupQuery(),
        role: inviteRole,
      });
      setInvites((prev) => [res.invite, ...prev]);
      setInviteSuccess(`Invite sent to ${res.invite.name}.`);
      setInviteOpen(false);
      resetInviteModal();
      setTimeout(() => setInviteSuccess(""), 3500);
    } catch (err) {
      setLookupError(getErrorMessage(err, "Failed to send invite."));
    } finally {
      setInviting(false);
    }
  };

  const confirmCancelInvite = async () => {
    if (!inviteToCancel) return;
    const targetId = inviteToCancel.id;
    setCancellingInvite(true);
    try {
      await api.org.cancelMemberInvite(targetId);
      setInvites((prev) => prev.filter((inv) => inv.id !== targetId));
      setInviteToCancel(null);
    } catch (err) {
      setSaveError(getErrorMessage(err, "Failed to cancel invite."));
    } finally {
      setCancellingInvite(false);
    }
  };

  const confirmRemoveMember = async () => {
    if (!memberToRemove) return;
    const target = memberToRemove;
    setRemovingMember(true);
    setRemoveError(null);
    try {
      await api.org.removeMember(target.id);
      setMembers((prev) =>
        prev.filter((m) => m.id !== target.id && (!target.user_id || m.user_id !== target.user_id))
      );
      setMemberToRemove(null);
    } catch (err) {
      setRemoveError(getErrorMessage(err, "Failed to remove member."));
    } finally {
      setRemovingMember(false);
    }
  };

  const handleRefreshMembers = async () => {
    setRefreshingMembers(true);
    try {
      const [membersRes, invitesRes] = await Promise.all([
        api.org.listMembers(),
        api.org.listMemberInvites().catch(() => null),
      ]);
      setMembers(
        membersRes.items.map((m) => ({
          id: m.id,
          user_id: m.userId,
          ckl_id: m.cklId ?? null,
          full_name: m.name,
          avatar_url: m.avatarUrl ?? null,
          email: m.email ?? null,
          role: m.role ?? null,
          joined_at: m.createdAt ?? null,
          department: m.department ?? null,
          college: m.college ?? null,
          academic_year: m.academicYear ?? null,
          phone_number: m.phoneNumber ?? null,
          linkedin_url: m.linkedinUrl ?? null,
          github_url: m.githubUrl ?? null,
          bio: m.bio ?? null,
        }))
      );
      if (invitesRes) {
        setInvites(invitesRes.items);
      }
    } finally {
      setRefreshingMembers(false);
    }
  };

  const handleRefreshInvites = async () => {
    setRefreshingInvites(true);
    try {
      const res = await api.org.listMemberInvites();
      setInvites(res.items);
    } finally {
      setRefreshingInvites(false);
    }
  };

  const handleSaveRole = async () => {
    if (!roleModalMember) return;
    const normalizedRole = editingRole.toLowerCase();
    setSaving(true);
    setSaveError(null);

    const result = await updateMemberRole(roleModalMember.id, normalizedRole);
    setSaving(false);

    if (!result.error) {
      setMembers((prev) =>
        prev.map((m) => (m.id === roleModalMember.id ? { ...m, role: normalizedRole } : m))
      );
      setRoleModalMember(null);
    } else {
      setSaveError(result.error);
    }
  };

  const filteredInvites = useMemo(() => {
    const visible = invites.filter(
      (inv) => inv.status === "pending" || inv.status === "rejected"
    );
    if (pendingRoleFilter === "All Roles") return visible;
    return visible.filter((inv) => inv.role.toLowerCase() === pendingRoleFilter.toLowerCase());
  }, [invites, pendingRoleFilter]);

  const pendingInvitesCount = useMemo(
    () => invites.filter((inv) => inv.status === "pending").length,
    [invites]
  );

  const filteredPendingCount = useMemo(
    () => filteredInvites.filter((inv) => inv.status === "pending").length,
    [filteredInvites]
  );

  const filtered = useMemo(() => {
    return members.filter((m) => {
      const q = search.toLowerCase();
      const matchesSearch =
        !search ||
        (m.full_name?.toLowerCase().includes(q) ?? false) ||
        (m.email?.toLowerCase().includes(q) ?? false) ||
        (m.department?.toLowerCase().includes(q) ?? false) ||
        (m.college?.toLowerCase().includes(q) ?? false) ||
        (m.ckl_id?.toLowerCase().includes(q) ?? false);

      const matchesDept =
        activeDepartment === "All Departments" || m.department === activeDepartment;

      const matchesRole =
        activeRole === "All Roles" || (m.role?.toLowerCase() === activeRole.toLowerCase());

      return matchesSearch && matchesDept && matchesRole;
    }).sort((a, b) => {
      const aRole = (a.role || "member").toLowerCase();
      const bRole = (b.role || "member").toLowerCase();
      const aIsCore = aRole !== "member" && aRole !== "admin";
      const bIsCore = bRole !== "member" && bRole !== "admin";
      if (aIsCore !== bIsCore) return aIsCore ? -1 : 1;
      return 0;
    });
  }, [members, search, activeDepartment, activeRole]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {inviteSuccess ? (
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#cfe467]/25 border border-[#cfe467]/60 text-[13px] font-medium text-[#111111]">
            <Check size={14} />
            <span>{inviteSuccess}</span>
          </div>
        ) : (
          <div />
        )}
        {canInvite && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPendingModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] border border-[#E5E5EA] bg-white text-[14px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-all"
            >
              <span>Pending Invites</span>
              <span className="min-w-[20px] h-5 px-1.5 rounded-md bg-[#F5F5F7] text-[12px] font-semibold text-[#6E6E73] inline-flex items-center justify-center tabular-nums">
                {pendingInvitesCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                resetInviteModal();
                setInviteOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] text-[14px] font-semibold text-[#111111] transition-all duration-200 hover:opacity-90 active:scale-[0.98]"
              style={{ background: "linear-gradient(135deg, #cfe467 0%, #c0d955 100%)" }}
            >
              <Users style={{ width: "16px", height: "16px" }} strokeWidth={2.5} />
              Invite Member
            </button>
          </div>
        )}
      </div>

      <div className="bg-white rounded-[16px] border border-[#E5E5EA] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5E5EA] gap-4 flex-wrap">
          <div className="relative">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9E9EA7] pointer-events-none"
              style={{ width: "14px", height: "14px" }}
              strokeWidth={2}
            />
            <input
              type="text"
              placeholder="Search by name, CKL ID, or department..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 pr-4 py-2 rounded-[10px] border border-[#E5E5EA] bg-white text-[14px] text-[#111111] placeholder:text-[#9E9EA7] outline-none focus:border-[#cfe467] focus:ring-1 focus:ring-[#cfe467] transition-all duration-200 w-[280px]"
            />
          </div>

        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-2 px-4 py-2 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-all duration-200 outline-none">
              {activeDepartment}
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M3 4.5L6 7.5L9 4.5" stroke="#6E6E73" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-xl border-[#E5E5EA] p-1 bg-white">
              {DEPARTMENTS.map((dept) => (
                <DropdownMenuItem
                  key={dept}
                  onClick={() => setActiveDepartment(dept)}
                  className={`cursor-pointer rounded-[8px] px-3 py-2 text-[13px] transition-colors ${activeDepartment === dept
                      ? "bg-[#F5F5F7] font-semibold text-[#111111]"
                      : "text-[#6E6E73] hover:bg-[#FAFAFA] hover:text-[#111111]"
                    }`}
                >
                  {dept}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger className="flex items-center gap-2 px-4 py-2 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-all duration-200 outline-none">
              {activeRole}
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M3 4.5L6 7.5L9 4.5" stroke="#6E6E73" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40 rounded-xl border-[#E5E5EA] p-1 bg-white">
              {ROLES.map((role) => (
                <DropdownMenuItem
                  key={role}
                  onClick={() => setActiveRole(role)}
                  className={`cursor-pointer rounded-[8px] px-3 py-2 text-[13px] transition-colors ${activeRole === role
                      ? "bg-[#F5F5F7] font-semibold text-[#111111]"
                      : "text-[#6E6E73] hover:bg-[#FAFAFA] hover:text-[#111111]"
                    }`}
                >
                  {role}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <button
            type="button"
            onClick={handleRefreshMembers}
            disabled={refreshingMembers}
            title="Refresh members"
            aria-label="Refresh members"
            className="h-[37px] w-[37px] rounded-[10px] border border-[#E5E5EA] bg-white flex items-center justify-center text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7] transition-all shrink-0 disabled:opacity-50"
          >
            <RefreshCw size={15} className={refreshingMembers ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-[#E5E5EA]">
              {["MEMBER", "ROLE", "DEPARTMENT", "CKL ID", "JOINED ON"].map((col) => (
                <th
                  key={col}
                  className={`px-6 py-4 text-[12px] font-medium text-[#9E9EA7] tracking-[0.05em] uppercase whitespace-nowrap ${
                    col === "MEMBER" ? "text-left" : "text-center"
                  }`}
                >
                  {col}
                </th>
              ))}
              <th className="w-10"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-20 text-center">
                  <div className="flex flex-col items-center gap-3">
                    <div className="w-14 h-14 rounded-full bg-[#F5F5F7] flex items-center justify-center">
                      <UserCheck className="text-[#9E9EA7]" size={24} strokeWidth={1.5} />
                    </div>
                    <p className="text-[14px] font-semibold text-[#111111]">No members found</p>
                    <p className="text-[13px] text-[#6E6E73]">
                      {search
                        ? "Try a different search term."
                        : "Invite members to get started."}
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              filtered.map((member, idx) => (
                  <tr
                    key={member.id}
                    className={`border-b border-[#F5F5F7] hover:bg-[#FAFAFA] transition-colors duration-150 ${idx === filtered.length - 1 ? "border-b-0" : ""
                      }`}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <Avatar className="h-9 w-9 border border-[#E5E5EA] shrink-0">
                          <AvatarImage
                            src={
                              member.avatar_url ||
                              `https://api.dicebear.com/7.x/notionists/svg?seed=${member.user_id || member.email || member.id}`
                            }
                            alt={member.full_name || ""}
                          />
                          <AvatarFallback className="bg-[#F5F5F7] text-[#111111] font-medium text-xs">
                            {getInitials(member.full_name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="text-[13px] text-[#111111] truncate">
                            {member.full_name || "-"}
                          </p>
                          <p className="text-[12px] text-[#6E6E73] truncate mt-0.5">{member.email || "-"}</p>
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-4 text-center">
                      <span className="text-[13px] text-[#111111] capitalize">
                        {member.role || "Member"}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-center">
                      <span className="text-[13px] text-[#111111]">
                        {member.department || "—"}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-center">
                      <span className="text-[13px] text-[#111111]">
                        {member.ckl_id || "—"}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-center">
                      <span className="text-[13px] text-[#111111]">
                        {formatDate(member.joined_at)}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#9E9EA7] hover:text-[#111111] hover:bg-[#F5F5F7] transition-all duration-200 outline-none">
                          <MoreHorizontal style={{ width: "16px", height: "16px" }} />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44 rounded-xl border-[#E5E5EA] p-2 bg-white">
                          <DropdownMenuItem
                            onClick={() => setProfileModalMember(member)}
                            className="cursor-pointer rounded-lg px-2 py-2 text-sm text-[#111111] hover:bg-[#F5F5F7] focus:bg-[#F5F5F7]"
                          >
                            View Profile
                          </DropdownMenuItem>
                          {canManageRoles && (
                            <DropdownMenuItem
                              onClick={() => {
                                setSaveError(null);
                                setEditingRole((member.role || "member").toLowerCase());
                                setRoleModalMember(member);
                              }}
                              className="cursor-pointer rounded-lg px-2 py-2 text-sm text-[#111111] hover:bg-[#F5F5F7] focus:bg-[#F5F5F7]"
                            >
                              Change Role
                            </DropdownMenuItem>
                          )}
                          {canRemove && (
                            <>
                              <DropdownMenuSeparator className="bg-[#E5E5EA] my-1" />
                              <DropdownMenuItem
                                onClick={() => {
                                  setRemoveError(null);
                                  setMemberToRemove(member);
                                }}
                                className="cursor-pointer rounded-lg px-2 py-2 text-sm text-red-600 hover:bg-red-50 focus:bg-red-50 focus:text-red-600"
                              >
                                Remove Member
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {filtered.length > 0 && (
        <div className="px-5 py-3 border-t border-[#E5E5EA] flex items-center justify-between">
          <p className="text-[12px] text-[#9E9EA7]">
            Showing <span className="font-semibold text-[#6E6E73]">{filtered.length}</span> of{" "}
            <span className="font-semibold text-[#6E6E73]">{members.length}</span> members
          </p>
        </div>
      )}
      </div>

      {/* Pending Invites Full-Width Modal */}
      <Dialog open={pendingModalOpen} onOpenChange={setPendingModalOpen}>
        <DialogContent
          showCloseButton={false}
          className="w-[95vw] sm:max-w-[95vw] max-w-[95vw] h-[85vh] max-h-[85vh] rounded-[20px] border border-[#E5E5EA] p-0 bg-white overflow-hidden flex flex-col gap-0"
        >
          <div className="px-7 py-5 border-b border-[#E5E5EA] bg-[#FAFAFB]/70 flex items-center justify-between gap-4 shrink-0">
            <div>
              <DialogTitle className="text-[18px] font-bold text-[#111111] tracking-[-0.01em]">
                Pending Invites
              </DialogTitle>
              <p className="text-[12px] text-[#6E6E73] mt-0.5">
                Track and manage sent organisation membership invitations.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="text-[13px] font-medium text-[#6E6E73] tabular-nums">
                {filteredPendingCount} pending
              </span>

              <button
                type="button"
                onClick={handleRefreshInvites}
                disabled={refreshingInvites}
                title="Refresh invites"
                aria-label="Refresh invites"
                className="h-9 w-9 rounded-[10px] border border-[#E5E5EA] bg-white flex items-center justify-center text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7] transition-colors shrink-0 disabled:opacity-50"
              >
                <RefreshCw size={15} className={refreshingInvites ? "animate-spin" : ""} />
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger className="flex items-center gap-2 px-3.5 py-2 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-all outline-none">
                  {pendingRoleFilter}
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M3 4.5L6 7.5L9 4.5" stroke="#6E6E73" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-40 rounded-xl border-[#E5E5EA] p-1 bg-white">
                  {ROLES.map((role) => (
                    <DropdownMenuItem
                      key={role}
                      onClick={() => setPendingRoleFilter(role)}
                      className={`cursor-pointer rounded-[8px] px-3 py-2 text-[13px] transition-colors ${
                        pendingRoleFilter === role
                          ? "bg-[#F5F5F7] font-semibold text-[#111111]"
                          : "text-[#6E6E73] hover:bg-[#FAFAFA] hover:text-[#111111]"
                      }`}
                    >
                      {role}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              <button
                type="button"
                onClick={() => setPendingModalOpen(false)}
                aria-label="Close"
                className="w-8 h-8 rounded-[10px] flex items-center justify-center text-[#6E6E73] hover:text-[#111111] hover:bg-[#EFEFF2] transition-colors ml-1"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-[#E5E5EA]">
                  {["MEMBER", "ROLE", "CKL ID", "STATUS", "INVITED ON"].map((col) => (
                    <th
                      key={col}
                      className={`px-6 py-3.5 text-[12px] font-medium text-[#9E9EA7] tracking-[0.05em] uppercase whitespace-nowrap ${
                        col === "MEMBER" ? "text-left" : "text-center"
                      }`}
                    >
                      {col}
                    </th>
                  ))}
                  <th className="w-24"></th>
                </tr>
              </thead>
              <tbody>
                {filteredInvites.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-24 text-center">
                      <p className="text-[14px] font-semibold text-[#111111]">No invites found</p>
                      <p className="text-[13px] text-[#6E6E73] mt-1">
                        {pendingRoleFilter !== "All Roles"
                          ? "No pending or declined invites match the selected role."
                          : "Pending and declined invites will appear here."}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredInvites.map((inv, idx) => (
                    <tr
                      key={inv.id}
                      className={`border-b border-[#F5F5F7] hover:bg-[#FAFAFA] transition-colors ${
                        idx === filteredInvites.length - 1 ? "border-b-0" : ""
                      }`}
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9 border border-[#E5E5EA] shrink-0">
                            <AvatarImage
                              src={inv.avatarUrl || `https://api.dicebear.com/7.x/notionists/svg?seed=${inv.userId}`}
                              alt={inv.name}
                            />
                            <AvatarFallback className="bg-[#F5F5F7] text-[#111111] font-medium text-xs">
                              {getInitials(inv.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="text-[13px] text-[#111111] truncate">{inv.name}</p>
                            <p className="text-[12px] text-[#6E6E73] truncate mt-0.5">{inv.email || "—"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-[13px] text-[#111111] capitalize">{inv.role}</span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-[13px] text-[#111111]">{inv.cklId || "—"}</span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span
                          className={`text-[13px] font-medium ${
                            inv.status === "rejected" ? "text-red-600" : "text-amber-600"
                          }`}
                        >
                          {inv.status === "rejected" ? "Declined" : "Pending"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-[13px] text-[#111111]">{formatDate(inv.createdAt)}</span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {inv.status === "pending" && (
                          <button
                            type="button"
                            onClick={() => setInviteToCancel(inv)}
                            className="h-8 px-3 rounded-[8px] border border-[#E5E5EA] bg-white text-[12px] font-medium text-red-600 hover:bg-red-50 transition-colors"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>

      {/* Cancel Invite Confirmation Dialog */}
      <Dialog open={!!inviteToCancel} onOpenChange={(open) => !open && setInviteToCancel(null)}>
        <DialogContent className="max-w-sm rounded-[20px] border border-[#E5E5EA] p-6 bg-white">
          <div className="flex flex-col gap-3">
            <DialogTitle className="text-[16px] font-bold text-[#111111]">Cancel Invite?</DialogTitle>
            <p className="text-[13px] text-[#6E6E73] leading-relaxed">
              Are you sure you want to cancel the pending invite sent to{" "}
              <span className="font-semibold text-[#111111]">{inviteToCancel?.name}</span>? They will no longer be able to accept it.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInviteToCancel(null)}
                className="h-9 px-4 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-colors"
              >
                Keep Invite
              </button>
              <button
                type="button"
                disabled={cancellingInvite}
                onClick={confirmCancelInvite}
                className="h-9 px-4 rounded-[10px] bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                {cancellingInvite && <Loader2 size={13} className="animate-spin" />}
                Cancel Invite
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Change Role Modal */}
      <Dialog
        open={!!roleModalMember}
        onOpenChange={(open) => {
          if (!open) {
            setRoleModalMember(null);
            setSaveError(null);
          }
        }}
      >
        <DialogContent className="max-w-sm rounded-[20px] border border-[#E5E5EA] p-6 bg-white">
          <div className="flex flex-col gap-4">
            <DialogTitle className="text-[16px] font-bold text-[#111111]">Change Role</DialogTitle>

            {roleModalMember && (
              <div className="p-3 rounded-xl bg-[#FAFAFB] border border-[#E5E5EA] flex items-center gap-3">
                <Avatar className="h-9 w-9 border border-[#E5E5EA] shrink-0">
                  <AvatarImage
                    src={
                      roleModalMember.avatar_url ||
                      `https://api.dicebear.com/7.x/notionists/svg?seed=${roleModalMember.id}`
                    }
                    alt={roleModalMember.full_name || ""}
                  />
                  <AvatarFallback className="bg-[#F5F5F7] text-[#111111] font-medium text-xs">
                    {getInitials(roleModalMember.full_name)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#111111] truncate">
                    {roleModalMember.full_name || "-"}
                  </p>
                  <p className="text-[12px] text-[#6E6E73] truncate">
                    {roleModalMember.email || roleModalMember.ckl_id || "—"}
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label className="text-[12px] font-semibold text-[#6E6E73]">Member Role</label>
              <select
                value={editingRole}
                onChange={(e) => setEditingRole(e.target.value)}
                className="h-10 px-3 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] text-[#111111] outline-none focus:border-[#9E9EA7]"
              >
                {assignableRoles.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            {saveError && (
              <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-600 text-[12px] font-medium">
                {saveError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E5EA]">
              <button
                type="button"
                onClick={() => {
                  setRoleModalMember(null);
                  setSaveError(null);
                }}
                className="h-9 px-4 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveRole}
                className="h-9 px-4 rounded-[10px] bg-[#cfe467] hover:bg-[#c0d955] disabled:opacity-50 text-[13px] font-semibold text-[#111111] inline-flex items-center gap-1.5 transition-colors"
              >
                {saving && <Loader2 size={13} className="animate-spin" />}
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Remove Member Confirmation Dialog */}
      <Dialog
        open={!!memberToRemove}
        onOpenChange={(open) => {
          if (!open) {
            setMemberToRemove(null);
            setRemoveError(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-sm max-w-sm rounded-[20px] border border-[#E5E5EA] p-6 bg-white">
          <div className="flex flex-col gap-3">
            <DialogTitle className="text-[16px] font-bold text-[#111111]">Remove Member?</DialogTitle>
            <p className="text-[13px] text-[#6E6E73] leading-relaxed">
              Are you sure you want to remove{" "}
              <span className="font-semibold text-[#111111]">
                {memberToRemove?.full_name || memberToRemove?.email || "this member"}
              </span>{" "}
              from your organisation?
            </p>
            {removeError && (
              <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-600 text-[12px] font-medium">
                {removeError}
              </div>
            )}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setMemberToRemove(null);
                  setRemoveError(null);
                }}
                className="h-9 px-4 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removingMember}
                onClick={confirmRemoveMember}
                className="h-9 px-4 rounded-[10px] bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                {removingMember && <Loader2 size={13} className="animate-spin" />}
                {removingMember ? "Removing..." : "Remove"}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Member Profile Details Modal */}
      <Dialog open={!!profileModalMember} onOpenChange={(open) => !open && setProfileModalMember(null)}>
        <DialogContent className="sm:max-w-md max-w-md rounded-[20px] border border-[#E5E5EA] p-6 bg-white">
          {profileModalMember && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3.5 pr-6">
                <Avatar className="h-12 w-12 border border-[#E5E5EA] shrink-0">
                  <AvatarImage
                    src={
                      profileModalMember.avatar_url ||
                      `https://api.dicebear.com/7.x/notionists/svg?seed=${profileModalMember.user_id || profileModalMember.email || profileModalMember.id}`
                    }
                    alt={profileModalMember.full_name || ""}
                  />
                  <AvatarFallback className="bg-[#F5F5F7] text-[#111111] font-semibold text-sm">
                    {getInitials(profileModalMember.full_name)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <DialogTitle className="text-[16px] font-bold text-[#111111] truncate">
                    {profileModalMember.full_name || "Member"}
                  </DialogTitle>
                  <p className="text-[12px] text-[#6E6E73] truncate mt-0.5">
                    {profileModalMember.email || "—"}
                    {profileModalMember.ckl_id ? ` · ${profileModalMember.ckl_id}` : ""}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-2xl bg-[#FAFAFB] border border-[#E5E5EA] text-[12px]">
                <div>
                  <p className="text-[#9E9EA7] font-medium">Role</p>
                  <p className="text-[#111111] font-medium capitalize mt-0.5">{profileModalMember.role || "Member"}</p>
                </div>
                <div>
                  <p className="text-[#9E9EA7] font-medium">Department</p>
                  <p className="text-[#111111] font-medium mt-0.5">{profileModalMember.department || "—"}</p>
                </div>
                <div>
                  <p className="text-[#9E9EA7] font-medium">College</p>
                  <p className="text-[#111111] font-medium mt-0.5">{profileModalMember.college || "—"}</p>
                </div>
                <div>
                  <p className="text-[#9E9EA7] font-medium">Year / Semester</p>
                  <p className="text-[#111111] font-medium mt-0.5">{profileModalMember.academic_year || "—"}</p>
                </div>
                <div>
                  <p className="text-[#9E9EA7] font-medium">Phone</p>
                  <p className="text-[#111111] font-medium mt-0.5">{profileModalMember.phone_number || "—"}</p>
                </div>
                <div>
                  <p className="text-[#9E9EA7] font-medium">Joined On</p>
                  <p className="text-[#111111] font-medium mt-0.5">{formatDate(profileModalMember.joined_at)}</p>
                </div>
              </div>

              {profileModalMember.bio && (
                <div className="text-[13px] text-[#6E6E73] leading-relaxed">
                  {profileModalMember.bio}
                </div>
              )}

              {(profileModalMember.linkedin_url || profileModalMember.github_url) && (
                <div className="flex items-center gap-3 text-[12px] font-medium">
                  {profileModalMember.linkedin_url && (
                    <a
                      href={profileModalMember.linkedin_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#111111] underline underline-offset-4 decoration-[#D1D1D6] hover:decoration-[#111111]"
                    >
                      LinkedIn
                    </a>
                  )}
                  {profileModalMember.github_url && (
                    <a
                      href={profileModalMember.github_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#111111] underline underline-offset-4 decoration-[#D1D1D6] hover:decoration-[#111111]"
                    >
                      GitHub
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Invite Member Modal */}
      <Dialog
        open={inviteOpen}
        onOpenChange={(open) => {
          setInviteOpen(open);
          if (!open) resetInviteModal();
        }}
      >
        <DialogContent className="sm:max-w-md max-w-md rounded-[20px] border border-[#E5E5EA] p-6 bg-white">
          <div className="flex flex-col gap-4">
            <div>
              <DialogTitle className="text-[17px] font-bold text-[#111111]">Invite Member</DialogTitle>
              <p className="text-[12px] text-[#6E6E73] mt-1">
                Search for a registered user by CKL number or email address.
              </p>
            </div>

            <form onSubmit={handleLookup} className="flex items-center gap-2">
              <div className="flex-1 flex items-center h-10 rounded-[10px] border border-[#E5E5EA] bg-white overflow-hidden focus-within:border-[#9E9EA7]">
                <select
                  value={lookupMode}
                  onChange={(e) => {
                    setLookupMode(e.target.value as "ckl" | "email");
                    setIdentifier("");
                    setCandidate(null);
                    setLookupError("");
                  }}
                  aria-label="Lookup method"
                  className="h-full px-2.5 bg-[#F7F7F8] border-r border-[#E5E5EA] text-[12px] font-semibold text-[#111111] outline-none cursor-pointer shrink-0"
                >
                  <option value="ckl">CKL</option>
                  <option value="email">Email</option>
                </select>
                {lookupMode === "ckl" && (
                  <span className="pl-3 text-[13px] font-mono text-[#6E6E73] select-none shrink-0">
                    CKL-
                  </span>
                )}
                <input
                  type={lookupMode === "email" ? "email" : "text"}
                  placeholder={lookupMode === "ckl" ? "12345" : "user@example.com"}
                  value={identifier}
                  onChange={(e) => {
                    const val = e.target.value;
                    setIdentifier(lookupMode === "ckl" ? val.replace(/^CKL-/i, "") : val);
                  }}
                  className={`flex-1 min-w-0 h-full pr-3 bg-transparent text-[13px] text-[#111111] placeholder:text-[#9E9EA7] outline-none ${
                    lookupMode === "ckl" ? "pl-0.5" : "pl-3"
                  }`}
                />
              </div>
              <button
                type="submit"
                disabled={lookupLoading}
                className="h-10 px-4 rounded-[10px] border border-[#E5E5EA] bg-[#F5F5F7] hover:bg-[#EBEBEF] text-[13px] font-semibold text-[#111111] transition-colors shrink-0 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {lookupLoading ? <Loader2 size={13} className="animate-spin" /> : "Find"}
              </button>
            </form>

            {lookupError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-600 text-[12px] font-medium">
                {lookupError}
              </div>
            )}

            {candidate && (
              <div className="flex flex-col gap-4 pt-1">
                <div className="p-3.5 rounded-2xl border border-[#E5E5EA] bg-[#FAFAFB] flex items-center gap-3">
                  <Avatar className="h-11 w-11 border border-[#E5E5EA] shrink-0">
                    <AvatarImage
                      src={
                        candidate.avatarUrl ||
                        `https://api.dicebear.com/7.x/notionists/svg?seed=${candidate.userId}`
                      }
                      alt={candidate.name}
                    />
                    <AvatarFallback className="bg-[#F5F5F7] text-[#111111] font-semibold text-xs">
                      {getInitials(candidate.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-[14px] font-semibold text-[#111111] truncate">{candidate.name}</p>
                    <p className="text-[12px] text-[#6E6E73] truncate mt-0.5">
                      {candidate.email}
                      {candidate.cklId ? ` · ${candidate.cklId}` : ""}
                    </p>
                    {(candidate.department || candidate.college) && (
                      <p className="text-[11px] text-[#9E9EA7] truncate mt-0.5">
                        {[candidate.department, candidate.college].filter(Boolean).join(" · ")}
                      </p>
                    )}
                  </div>
                </div>

                {candidate.alreadyMember ? (
                  <p className="text-[12px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                    This user is already a member of your organisation.
                  </p>
                ) : candidate.invitePending ? (
                  <p className="text-[12px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                    An invite is already pending for this user.
                  </p>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[12px] font-semibold text-[#6E6E73]">Role</label>
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value)}
                      className="h-10 px-3 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] text-[#111111] outline-none focus:border-[#9E9EA7]"
                    >
                      {assignableRoles.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E5E5EA]">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="h-9 px-4 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  inviting ||
                  !candidate ||
                  candidate.alreadyMember ||
                  candidate.invitePending
                }
                onClick={handleSendInvite}
                className="h-9 px-4 rounded-[10px] bg-[#cfe467] hover:bg-[#c0d955] disabled:opacity-50 text-[13px] font-semibold text-[#111111] inline-flex items-center gap-1.5 transition-colors"
              >
                {inviting ? <Loader2 size={13} className="animate-spin" /> : <Mail size={13} />}
                {inviting ? "Sending..." : "Send Invite"}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
