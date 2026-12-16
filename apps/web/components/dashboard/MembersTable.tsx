"use client";

import { useState, useMemo } from "react";
import { updateMemberRole } from "@/app/actions/members";
import { api, getErrorMessage, MemberInviteCandidate, OrgMemberInviteItem } from "@/lib/api";
import { Search, MoreHorizontal, UserCheck, Users, Loader2, Check, X, Mail, Clock } from "lucide-react";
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
  ckl_id?: string | null;
  full_name: string | null;
  avatar_url: string | null;
  email: string | null;
  role: string | null;
  joined_at: string | null;
  department: string | null;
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

const ROLES = ["All Roles", "CEO", "Lead", "Co-Lead", "Member"];
const INVITE_ROLES = [
  { value: "member", label: "Member" },
  { value: "co-lead", label: "Co-Lead" },
  { value: "lead", label: "Lead" },
  { value: "ceo", label: "CEO" },
] as const;

export function MembersTable({ members: initialMembers, initialInvites = [] }: MembersTableProps) {
  const [members, setMembers] = useState<MemberRow[]>(initialMembers);
  const [invites, setInvites] = useState<OrgMemberInviteItem[]>(initialInvites);
  const [search, setSearch] = useState("");
  const [activeDepartment, setActiveDepartment] = useState("All Departments");
  const [activeRole, setActiveRole] = useState("All Roles");

  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editingRole, setEditingRole] = useState("member");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [candidate, setCandidate] = useState<MemberInviteCandidate | null>(null);
  const [inviteRole, setInviteRole] = useState<"ceo" | "lead" | "co-lead" | "member">("member");
  const [inviteDept, setInviteDept] = useState("");
  const [inviting, setInviting] = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState("");
  const [cancellingInviteId, setCancellingInviteId] = useState<string | null>(null);

  const resetInviteModal = () => {
    setIdentifier("");
    setLookupLoading(false);
    setLookupError("");
    setCandidate(null);
    setInviteRole("member");
    setInviteDept("");
  };

  const handleLookup = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = identifier.trim();
    if (!trimmed) {
      setLookupError("Enter a user's CKL ID or email address.");
      return;
    }

    setLookupLoading(true);
    setLookupError("");
    setCandidate(null);
    try {
      const res = await api.org.lookupMemberCandidate(trimmed);
      if (!res.found || !res.candidate) {
        setLookupError("No user found matching that CKL ID or email.");
        return;
      }
      setCandidate(res.candidate);
      setInviteDept(res.candidate.department || "");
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
        identifier: candidate.cklId || candidate.email || identifier.trim(),
        role: inviteRole,
        department: inviteDept.trim() || null,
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

  const handleCancelInvite = async (inviteId: string) => {
    setCancellingInviteId(inviteId);
    try {
      await api.org.cancelMemberInvite(inviteId);
      setInvites((prev) => prev.filter((inv) => inv.id !== inviteId));
    } catch (err) {
      setSaveError(getErrorMessage(err, "Failed to cancel invite."));
    } finally {
      setCancellingInviteId(null);
    }
  };

  const filtered = useMemo(() => {
    return members.filter((m) => {
      const q = search.toLowerCase();
      const matchesSearch =
        !search ||
        (m.full_name?.toLowerCase().includes(q) ?? false) ||
        (m.email?.toLowerCase().includes(q) ?? false) ||
        (m.department?.toLowerCase().includes(q) ?? false) ||
        (m.ckl_id?.toLowerCase().includes(q) ?? false);

      const matchesDept =
        activeDepartment === "All Departments" || m.department === activeDepartment;

      const matchesRole =
        activeRole === "All Roles" || (m.role?.toLowerCase() === activeRole.toLowerCase());

      return matchesSearch && matchesDept && matchesRole;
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
              filtered.map((member, idx) => {
                const isEditing = editingRowId === member.id;
                
                return (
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
                              `https://api.dicebear.com/7.x/notionists/svg?seed=${member.id}`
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
                      {isEditing ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger className="inline-flex items-center justify-between gap-2 min-w-[110px] border border-[#E5E5EA] rounded-[8px] px-3 py-1.5 text-[13px] font-medium text-[#111111] bg-white outline-none focus:border-[#cfe467] capitalize">
                            <span className="flex-1 text-left truncate">{editingRole}</span>
                            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg" className="opacity-70 shrink-0">
                              <path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                            </svg>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="center" className="w-[110px] rounded-xl border-[#E5E5EA] p-1 bg-white">
                            {ROLES.filter(r => r !== "All Roles").map(r => (
                              <DropdownMenuItem
                                key={r}
                                onClick={() => setEditingRole(r.toLowerCase())}
                                className="cursor-pointer rounded-[8px] px-3 py-2 text-[13px] text-[#111111] hover:bg-[#F5F5F7]"
                              >
                                {r}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : (
                        <span className="text-[13px] text-[#111111] capitalize">
                          {member.role || "Member"}
                        </span>
                      )}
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
                      {isEditing ? (
                        <div className="flex items-center justify-end gap-2">
                          {saveError && editingRowId === member.id && (
                            <span className="text-[11px] text-red-500 mr-1">{saveError}</span>
                          )}
                          <button
                            onClick={() => {
                              setEditingRowId(null);
                              setSaveError(null);
                            }}
                            className="text-[#6E6E73] text-[13px] font-medium hover:text-[#111111] px-2 py-1"
                          >
                            Cancel
                          </button>
                          <button
                            disabled={saving}
                            onClick={async () => {
                              const normalizedRole = editingRole.toLowerCase();
                              setSaving(true);
                              setSaveError(null);

                              const result = await updateMemberRole(member.id, normalizedRole);

                              setSaving(false);

                              if (!result.error) {
                                setMembers(prev =>
                                  prev.map(m =>
                                    m.id === member.id ? { ...m, role: normalizedRole } : m
                                  )
                                );
                                setEditingRowId(null);
                              } else {
                                console.error("Failed to update role:", result.error);
                                setSaveError(result.error);
                              }
                            }}
                            className="bg-[#cfe467] text-[#111111] px-3 py-1.5 rounded-[8px] text-[13px] font-bold hover:opacity-90 transition-opacity disabled:opacity-50 flex items-center gap-1.5"
                          >
                            {saving ? (
                              <>
                                <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24" fill="none">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                                </svg>
                                Saving
                              </>
                            ) : "Save"}
                          </button>
                        </div>
                      ) : (
                        <DropdownMenu>
                          <DropdownMenuTrigger className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#9E9EA7] hover:text-[#111111] hover:bg-[#F5F5F7] transition-all duration-200 outline-none">
                            <MoreHorizontal style={{ width: "16px", height: "16px" }} />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-44 rounded-xl border-[#E5E5EA] p-2 bg-white">
                            <DropdownMenuItem className="cursor-pointer rounded-lg px-2 py-2 text-sm text-[#111111] hover:bg-[#F5F5F7] focus:bg-[#F5F5F7]">
                              View Profile
                            </DropdownMenuItem>
                            <DropdownMenuItem 
                              onClick={() => {
                                setEditingRowId(member.id);
                                setEditingRole(member.role || "member");
                              }}
                              className="cursor-pointer rounded-lg px-2 py-2 text-sm text-[#111111] hover:bg-[#F5F5F7] focus:bg-[#F5F5F7]"
                            >
                              Change Role
                            </DropdownMenuItem>
                            <DropdownMenuSeparator className="bg-[#E5E5EA] my-1" />
                            <DropdownMenuItem className="cursor-pointer rounded-lg px-2 py-2 text-sm text-red-600 hover:bg-red-50 focus:bg-red-50 focus:text-red-600">
                              Remove Member
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </td>
                  </tr>
                );
              })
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

      {/* Pending Invites Card */}
      {invites.length > 0 && (
        <div className="bg-white rounded-[16px] border border-[#E5E5EA] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E5E5EA] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock size={14} className="text-[#6E6E73]" />
              <h3 className="text-[13px] font-bold text-[#111111]">
                Pending Invites ({invites.length})
              </h3>
            </div>
          </div>
          <div className="divide-y divide-[#F5F5F7]">
            {invites.map((inv) => (
              <div key={inv.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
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
                    <div className="flex items-center gap-2">
                      <p className="text-[13px] font-semibold text-[#111111] truncate">{inv.name}</p>
                      {inv.cklId && (
                        <span className="px-2 py-0.5 rounded-md bg-[#F5F5F7] text-[10px] font-mono text-[#6E6E73]">
                          {inv.cklId}
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-[#6E6E73] truncate">
                      Invited as <span className="capitalize font-medium text-[#111111]">{inv.role}</span>
                      {inv.department ? ` · ${inv.department}` : ""}
                      {inv.email ? ` · ${inv.email}` : ""}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={cancellingInviteId === inv.id}
                  onClick={() => handleCancelInvite(inv.id)}
                  className="h-8 px-3 rounded-lg border border-[#E5E5EA] bg-white text-[12px] font-medium text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50 inline-flex items-center gap-1"
                >
                  {cancellingInviteId === inv.id ? <Loader2 size={12} className="animate-spin" /> : <X size={12} />}
                  Cancel
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Invite Member Modal */}
      <Dialog
        open={inviteOpen}
        onOpenChange={(open) => {
          setInviteOpen(open);
          if (!open) resetInviteModal();
        }}
      >
        <DialogContent className="max-w-md rounded-[20px] border border-[#E5E5EA] p-6 bg-white">
          <div className="flex flex-col gap-4">
            <div>
              <DialogTitle className="text-[17px] font-bold text-[#111111]">Invite Member</DialogTitle>
              <p className="text-[12px] text-[#6E6E73] mt-1">
                Search for a registered user by CKL ID or email address to send an organisation invite.
              </p>
            </div>

            <form onSubmit={handleLookup} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9E9EA7]" />
                <input
                  type="text"
                  placeholder="Enter CKL ID or email"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full h-10 pl-9 pr-3 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] text-[#111111] placeholder:text-[#9E9EA7] outline-none focus:border-[#9E9EA7]"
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
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-[14px] font-semibold text-[#111111] truncate">{candidate.name}</p>
                      {candidate.cklId && (
                        <span className="px-2 py-0.5 rounded-md bg-white border border-[#E5E5EA] text-[10px] font-mono text-[#6E6E73]">
                          {candidate.cklId}
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-[#6E6E73] truncate">{candidate.email}</p>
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
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[12px] font-semibold text-[#6E6E73]">Role</label>
                      <select
                        value={inviteRole}
                        onChange={(e) => setInviteRole(e.target.value as "ceo" | "lead" | "co-lead" | "member")}
                        className="h-10 px-3 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] text-[#111111] outline-none focus:border-[#9E9EA7]"
                      >
                        {INVITE_ROLES.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[12px] font-semibold text-[#6E6E73]">Department (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. CSE"
                        value={inviteDept}
                        onChange={(e) => setInviteDept(e.target.value)}
                        className="h-10 px-3 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] text-[#111111] placeholder:text-[#9E9EA7] outline-none focus:border-[#9E9EA7]"
                      />
                    </div>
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
