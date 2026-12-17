import { api, OrgRoleItem, OrgSettings } from "@/lib/api";
import { OrgSettingsPage } from "@/components/dashboard/OrgSettingsPage";
import { NoDashboardAccess } from "@/components/dashboard/NoDashboardAccess";

export const dynamic = "force-dynamic";

const FALLBACK_SETTINGS: OrgSettings = {
  id: "",
  name: "Community",
  visibility: "public",
  hiddenFromDiscovery: false,
  isArchived: false,
  archivedAt: null,
  isDisabled: false,
  disabledAt: null,
  joiningMethod: "direct",
  registrationsEnabled: true,
  joinRequestsEnabled: true,
  joinRequestApprovalMode: "manual",
  defaultRole: "member",
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

export default async function DashboardSettingsPage() {
  try {
    const ctx = await api.org.getContext();
    if (!ctx.isOwner && !ctx.permissions.includes("community.manage_settings")) {
      return <NoDashboardAccess />;
    }
  } catch {
    // Fallback if context fails
  }

  const [settingsRes, rolesRes] = await Promise.allSettled([
    api.org.getSettings(),
    api.org.listRoles(),
  ]);

  const settings: OrgSettings =
    settingsRes.status === "fulfilled" ? settingsRes.value.settings : FALLBACK_SETTINGS;
  const roles: OrgRoleItem[] =
    rolesRes.status === "fulfilled" ? rolesRes.value.items : [];

  return <OrgSettingsPage initialSettings={settings} initialRoles={roles} />;
}
