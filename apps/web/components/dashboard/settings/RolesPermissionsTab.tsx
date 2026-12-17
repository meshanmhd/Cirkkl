"use client";

import { useState } from "react";
import { Check, Loader2, MoreHorizontal, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  api,
  getErrorMessage,
  OrgPermission,
  OrgRoleItem,
  OrgSettings,
  UpdateOrgSettingsInput,
} from "@/lib/api";
import { useDashboardPermissions } from "../DashboardPermissionsContext";

const ROLE_COLORS = [
  "#111111",
  "#2563EB",
  "#7C3AED",
  "#059669",
  "#D97706",
  "#DC2626",
  "#0891B2",
  "#6E6E73",
];

const PERMISSION_GROUPS: Array<{
  category: string;
  items: Array<{ key: OrgPermission; label: string; description: string }>;
}> = [
  {
    category: "Events",
    items: [
      { key: "events.view", label: "View events", description: "See drafts, private, and published events" },
      { key: "events.create", label: "Create events", description: "Create new community events" },
      { key: "events.edit", label: "Edit events", description: "Modify event details, tickets, and schedules" },
      { key: "events.delete", label: "Delete events", description: "Permanently remove events" },
      {
        key: "events.manage_registrations",
        label: "Manage registrations",
        description: "Approve, reject, or cancel attendee registrations",
      },
      {
        key: "events.scan_attendance",
        label: "Scan & confirm attendance",
        description: "Check in attendees using QR codes or ticket codes",
      },
    ],
  },
  {
    category: "Announcements",
    items: [
      { key: "announcements.view", label: "View announcements", description: "Read community announcements" },
      { key: "announcements.create", label: "Create announcements", description: "Publish new announcements" },
      { key: "announcements.edit", label: "Edit announcements", description: "Modify existing announcements and pin status" },
      { key: "announcements.delete", label: "Delete announcements", description: "Remove published announcements" },
    ],
  },
  {
    category: "Members",
    items: [
      { key: "members.view", label: "View members", description: "Browse community member directory" },
      { key: "members.invite", label: "Invite members", description: "Send membership invitations" },
      { key: "members.manage_roles", label: "Manage member roles", description: "Assign and change member roles on the Members page" },
      { key: "members.remove", label: "Remove members", description: "Remove members from the community" },
    ],
  },
  {
    category: "Community Settings",
    items: [
      { key: "community.edit_about", label: "Edit About page", description: "Update branding, mission, and social links" },
      { key: "community.manage_settings", label: "Manage community settings", description: "Change community visibility, discovery, and membership settings" },
      { key: "community.manage_join_requests", label: "Manage join requests", description: "Approve or reject incoming membership requests" },
    ],
  },
];

const PERMISSION_PREREQUISITES: Partial<Record<OrgPermission, OrgPermission>> = {
  "events.create": "events.view",
  "events.edit": "events.view",
  "events.delete": "events.view",
  "events.manage_registrations": "events.view",
  "events.scan_attendance": "events.view",
  "announcements.create": "announcements.view",
  "announcements.edit": "announcements.view",
  "announcements.delete": "announcements.view",
  "members.invite": "members.view",
  "members.manage_roles": "members.view",
  "members.remove": "members.view",
};

interface RolesPermissionsSectionProps {
  settings: OrgSettings;
  roles: OrgRoleItem[];
  savingKeys: Record<string, boolean>;
  onPatchSettings: (
    patch: UpdateOrgSettingsInput,
    savingKey?: string
  ) => Promise<void>;
  onRolesChanged: (roles: OrgRoleItem[]) => void;
  onSaved: (message?: string) => void;
  onError: (message: string) => void;
}

export function RolesPermissionsSection({
  settings,
  roles,
  savingKeys,
  onPatchSettings,
  onRolesChanged,
  onSaved,
  onError,
}: RolesPermissionsSectionProps) {
  const { hasPermission } = useDashboardPermissions();
  const canManageSettings = hasPermission("community.manage_settings");
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<OrgRoleItem | null>(null);
  const [roleName, setRoleName] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [roleColor, setRoleColor] = useState("#2563EB");
  const [rolePermissions, setRolePermissions] = useState<OrgPermission[]>([]);
  const [savingRole, setSavingRole] = useState(false);

  const [roleToDelete, setRoleToDelete] = useState<OrgRoleItem | null>(null);
  const [deletingRole, setDeletingRole] = useState(false);

  function openCreateRole() {
    setEditingRole(null);
    setRoleName("");
    setRoleDescription("");
    setRoleColor("#2563EB");
    setRolePermissions(["events.view", "announcements.view", "members.view"]);
    setRoleModalOpen(true);
  }

  function openEditRole(role: OrgRoleItem) {
    setEditingRole(role);
    setRoleName(role.name);
    setRoleDescription(role.description || "");
    setRoleColor(role.color || "#6E6E73");
    setRolePermissions((role.permissions || []) as OrgPermission[]);
    setRoleModalOpen(true);
  }

  function togglePermission(key: OrgPermission) {
    if (editingRole?.slug === "owner") return;
    setRolePermissions((prev) => {
      const prereq = PERMISSION_PREREQUISITES[key];
      if (!prev.includes(key)) {
        if (prereq && !prev.includes(prereq)) {
          return prev;
        }
        return [...prev, key];
      }
      // Unchecking a prerequisite also unchecks all permissions that depend on it
      return prev.filter((p) => p !== key && PERMISSION_PREREQUISITES[p] !== key);
    });
  }

  function toggleCategoryPermissions(keys: OrgPermission[]) {
    if (editingRole?.slug === "owner") return;
    const allSelected = keys.every((k) => rolePermissions.includes(k));
    if (allSelected) {
      setRolePermissions((prev) => prev.filter((p) => !keys.includes(p)));
    } else {
      setRolePermissions((prev) => Array.from(new Set([...prev, ...keys])));
    }
  }

  async function handleSaveRole(e: React.FormEvent) {
    e.preventDefault();
    if (!roleName.trim() || savingRole) return;
    setSavingRole(true);
    try {
      if (editingRole) {
        const res = await api.org.updateRole(editingRole.id, {
          ...(editingRole.isSystem ? {} : { name: roleName.trim() }),
          description: roleDescription.trim() || null,
          color: roleColor,
          permissions: rolePermissions,
        });
        onRolesChanged(
          roles.map((r) => (r.id === editingRole.id ? res.role : r))
        );
        onSaved("Saved the changes");
      } else {
        const res = await api.org.createRole({
          name: roleName.trim(),
          description: roleDescription.trim() || null,
          color: roleColor,
          permissions: rolePermissions,
        });
        onRolesChanged([...roles, res.role]);
        onSaved("Saved the changes");
      }
      setRoleModalOpen(false);
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setSavingRole(false);
    }
  }

  async function handleDeleteRole() {
    if (!roleToDelete || deletingRole) return;
    setDeletingRole(true);
    try {
      await api.org.deleteRole(roleToDelete.id);
      onRolesChanged(roles.filter((r) => r.id !== roleToDelete.id));
      onSaved("Saved the changes");
      setRoleToDelete(null);
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setDeletingRole(false);
    }
  }

  const assignableDefaultRoles = roles.filter((r) => r.slug !== "owner");

  return (
    <section
      id="roles"
      className="bg-white rounded-[16px] border border-[#E5E5EA] scroll-mt-[88px] overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-[#E5E5EA] flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-bold text-[#111111]">
          Roles &amp; Permissions
        </h2>
        <button
          type="button"
          onClick={openCreateRole}
          className="px-3.5 py-1.5 rounded-[9px] bg-[#111111] text-white text-[12.5px] font-medium hover:bg-[#222222] transition-colors"
        >
          Create Role
        </button>
      </div>

      <div className="divide-y divide-[#F0F0F3]">
        {/* Default Member Role (requires community.manage_settings) */}
        {canManageSettings && (
          <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-[14px] font-semibold text-[#111111]">
                  Default Member Role
                </p>
                {savingKeys.defaultRole && (
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#6E6E73]">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Saving
                  </span>
                )}
              </div>
              <p className="text-[12.5px] text-[#6E6E73] mt-0.5">
                Role assigned automatically to new members.
              </p>
            </div>
            <select
              disabled={Boolean(savingKeys.defaultRole)}
              value={settings.defaultRole || "member"}
              onChange={(e) =>
                onPatchSettings({ defaultRole: e.target.value }, "defaultRole")
              }
              className="w-full sm:w-52 h-9 px-3 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] text-[#111111] disabled:opacity-60 focus:outline-none focus:border-[#111111]"
            >
              {assignableDefaultRoles.map((r) => (
                <option key={r.id} value={r.slug}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Clean Role Rows: vertically centered color dot, title + description, three-dot menu */}
        {roles.map((role) => (
          <div
            key={role.id}
            className="px-6 py-4 flex items-center justify-between gap-4 hover:bg-[#FAFAFB] transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: role.color || "#6E6E73" }}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[14px] font-semibold text-[#111111]">
                    {role.name}
                  </span>
                  <span className="text-[12px] text-[#9E9EA7]">
                    · {role.permissions.length} permissions · {role.memberCount}{" "}
                    {role.memberCount === 1 ? "member" : "members"}
                  </span>
                </div>
                {role.description && (
                  <p className="text-[12.5px] text-[#6E6E73] mt-0.5">
                    {role.description}
                  </p>
                )}
              </div>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger
                className="w-8 h-8 rounded-[8px] border border-[#E5E5EA] bg-white text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7] flex items-center justify-center shrink-0 transition-colors focus:outline-none"
                aria-label={`Actions for ${role.name}`}
              >
                <MoreHorizontal className="w-4 h-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-40 rounded-xl border border-[#E5E5EA] bg-white p-1 shadow-md"
              >
                <DropdownMenuItem
                  onClick={() => openEditRole(role)}
                  className="px-3 py-2 rounded-lg text-[13px] font-medium text-[#111111] cursor-pointer focus:bg-[#F5F5F7]"
                >
                  {role.slug === "owner" ? "View" : "Edit"}
                </DropdownMenuItem>
                {role.slug !== "owner" && role.slug !== "member" && (
                  <>
                    <DropdownMenuSeparator className="my-1 bg-[#F0F0F3]" />
                    <DropdownMenuItem
                      disabled={role.memberCount > 0}
                      onClick={() => {
                        if (role.memberCount === 0) setRoleToDelete(role);
                      }}
                      className="px-3 py-2 rounded-lg text-[13px] font-medium text-red-600 cursor-pointer focus:bg-red-50 focus:text-red-700 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Delete
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ))}
      </div>

      {/* Role Create / Edit Modal with pinned header/footer & clean scroll */}
      <Dialog open={roleModalOpen} onOpenChange={setRoleModalOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-[600px] p-0 gap-0 overflow-hidden rounded-[18px]"
        >
          {/* Fixed Header */}
          <div className="px-6 py-4 border-b border-[#E5E5EA] flex items-center justify-between gap-3 bg-white">
            <DialogTitle className="text-[16px] font-semibold text-[#111111]">
              {editingRole ? `Configure "${editingRole.name}"` : "Create Custom Role"}
            </DialogTitle>
            <button
              type="button"
              onClick={() => setRoleModalOpen(false)}
              aria-label="Close"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveRole} className="flex flex-col">
            {/* Scrollable Body */}
            <div className="px-6 py-5 space-y-5 max-h-[65vh] overflow-y-auto scrollbar-hide">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[12.5px] font-medium text-[#111111] mb-1.5">
                    Role Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    disabled={Boolean(editingRole?.isSystem)}
                    value={roleName}
                    onChange={(e) => setRoleName(e.target.value)}
                    placeholder="e.g. Event Coordinator"
                    className="w-full h-10 px-3 rounded-[10px] border border-[#E5E5EA] text-[13.5px] text-[#111111] disabled:bg-[#F5F5F7] disabled:text-[#6E6E73] focus:outline-none focus:border-[#111111]"
                  />
                </div>

                <div>
                  <label className="block text-[12.5px] font-medium text-[#111111] mb-1.5">
                    Color
                  </label>
                  <div className="flex items-center gap-2 h-10">
                    {ROLE_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setRoleColor(c)}
                        className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform ${
                          roleColor === c
                            ? "scale-110 ring-2 ring-offset-2 ring-[#111111]"
                            : ""
                        }`}
                        style={{ backgroundColor: c }}
                      >
                        {roleColor === c && (
                          <Check className="w-3 h-3 text-white" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[12.5px] font-medium text-[#111111] mb-1.5">
                  Description
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={roleDescription}
                  onChange={(e) => setRoleDescription(e.target.value)}
                  placeholder="Briefly describe what this role is responsible for"
                  className="w-full h-10 px-3 rounded-[10px] border border-[#E5E5EA] text-[13.5px] text-[#111111] focus:outline-none focus:border-[#111111]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <label className="text-[13px] font-semibold text-[#111111]">
                    Permissions
                  </label>
                  <span className="text-[12px] text-[#6E6E73]">
                    {editingRole?.slug === "owner"
                      ? "Owner retains all permissions"
                      : `${rolePermissions.length} selected`}
                  </span>
                </div>

                <div className="space-y-3">
                  {PERMISSION_GROUPS.map((group) => {
                    const groupKeys = group.items.map((i) => i.key);
                    const allChecked = groupKeys.every((k) =>
                      rolePermissions.includes(k)
                    );
                    return (
                      <div
                        key={group.category}
                        className="border border-[#E5E5EA] rounded-[12px] overflow-hidden"
                      >
                        <div className="px-3.5 py-2.5 bg-[#F7F7F8] border-b border-[#E5E5EA] flex items-center justify-between">
                          <span className="text-[12.5px] font-semibold text-[#111111]">
                            {group.category}
                          </span>
                          {editingRole?.slug !== "owner" && (
                            <button
                              type="button"
                              onClick={() => toggleCategoryPermissions(groupKeys)}
                              className="text-[11.5px] font-medium text-[#111111] hover:underline"
                            >
                              {allChecked ? "Deselect all" : "Select all"}
                            </button>
                          )}
                        </div>
                        <div className="divide-y divide-[#F0F0F3]">
                          {group.items.map((perm) => {
                            const checked = rolePermissions.includes(perm.key);
                            const prereq = PERMISSION_PREREQUISITES[perm.key];
                            const prereqMissing = Boolean(prereq && !rolePermissions.includes(prereq));
                            const isDisabled = editingRole?.slug === "owner" || prereqMissing;
                            return (
                              <label
                                key={perm.key}
                                className={`px-3.5 py-2.5 flex items-start gap-3 ${
                                  isDisabled
                                    ? "opacity-50 cursor-not-allowed"
                                    : "cursor-pointer hover:bg-[#FAFAFB]"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  disabled={isDisabled}
                                  checked={checked}
                                  onChange={() => togglePermission(perm.key)}
                                  className="mt-0.5 h-4 w-4 accent-[#111111] rounded cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                                />
                                <div className="min-w-0">
                                  <p className="text-[13px] font-medium text-[#111111]">
                                    {perm.label}
                                  </p>
                                  <p className="text-[11.5px] text-[#6E6E73]">
                                    {perm.description}
                                  </p>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Fixed Footer */}
            <div className="px-6 py-4 border-t border-[#E5E5EA] bg-[#FAFAFB] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRoleModalOpen(false)}
                className="px-4 py-2 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRole || !roleName.trim()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[#111111] text-white text-[13px] font-medium hover:bg-[#222222] disabled:opacity-50"
              >
                {savingRole && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {editingRole ? "Save Role" : "Create Role"}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Role Confirmation Modal */}
      <Dialog
        open={Boolean(roleToDelete)}
        onOpenChange={(open) => !open && setRoleToDelete(null)}
      >
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-[420px] p-6 rounded-[18px]"
        >
          <div className="flex items-center justify-between gap-3">
            <DialogTitle className="text-[16px] font-semibold text-[#111111]">
              Delete Custom Role
            </DialogTitle>
            <button
              type="button"
              onClick={() => setRoleToDelete(null)}
              aria-label="Close"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[13px] text-[#6E6E73] mt-2 leading-relaxed">
            {roleToDelete && roleToDelete.memberCount > 0 ? (
              <>
                <span className="font-semibold text-[#111111]">
                  {roleToDelete.name}
                </span>{" "}
                is currently assigned to {roleToDelete.memberCount} member(s).
                Please reassign those members to another role before deleting it.
              </>
            ) : (
              <>
                Are you sure you want to delete{" "}
                <span className="font-semibold text-[#111111]">
                  {roleToDelete?.name}
                </span>
                ? This action cannot be undone.
              </>
            )}
          </p>
          <div className="flex justify-end gap-2 mt-5">
            <button
              type="button"
              onClick={() => setRoleToDelete(null)}
              className="px-4 py-2 rounded-[10px] border border-[#E5E5EA] text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDeleteRole}
              disabled={
                deletingRole ||
                Boolean(roleToDelete && roleToDelete.memberCount > 0)
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-red-600 text-white text-[13px] font-medium hover:bg-red-700 disabled:opacity-40"
            >
              {deletingRole && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Delete Role
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
