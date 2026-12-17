"use client";

import { useEffect, useRef, useState } from "react";
import {
  api,
  getErrorMessage,
  OrgRoleItem,
  OrgSettings,
  UpdateOrgSettingsInput,
} from "@/lib/api";
import { GeneralSettingsSection } from "./settings/GeneralSettingsTab";
import { MembershipJoiningSection } from "./settings/MembershipJoiningTab";
import { RolesPermissionsSection } from "./settings/RolesPermissionsTab";
import { DangerZoneSection } from "./settings/DangerZoneTab";
import { useDashboardPermissions } from "./DashboardPermissionsContext";

const SECTIONS = [
  { id: "general", label: "General" },
  { id: "membership", label: "Membership" },
  { id: "roles", label: "Roles & Permissions" },
  { id: "danger", label: "Danger Zone" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

interface OrgSettingsPageProps {
  initialSettings: OrgSettings;
  initialRoles: OrgRoleItem[];
}

export function OrgSettingsPage({
  initialSettings,
  initialRoles,
}: OrgSettingsPageProps) {
  const { hasPermission, hasAnyPermission } = useDashboardPermissions();
  const canManageSettings = hasPermission("community.manage_settings");
  const canManageMembership = hasAnyPermission([
    "community.manage_settings",
    "community.manage_join_requests",
  ]);
  const canManageRoles = hasPermission("members.manage_roles");

  const visibleSections = SECTIONS.filter((s) => {
    if (s.id === "general") return canManageSettings;
    if (s.id === "membership") return canManageMembership;
    if (s.id === "roles") return canManageRoles;
    if (s.id === "danger") return canManageSettings;
    return true;
  });

  const [activeSection, setActiveSection] = useState<SectionId>(
    visibleSections[0]?.id ?? "general"
  );
  const [settings, setSettings] = useState<OrgSettings>(initialSettings);
  const [roles, setRoles] = useState<OrgRoleItem[]>(initialRoles);
  const [savingKeys, setSavingKeys] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
    visible: boolean;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isProgrammaticScrollRef = useRef(false);
  const scrollUnlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handleScroll = () => {
      if (isProgrammaticScrollRef.current) return;

      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 24;
      if (atBottom && visibleSections.length > 0) {
        setActiveSection(visibleSections[visibleSections.length - 1].id);
        return;
      }

      const threshold = 160;
      let current: SectionId = visibleSections[0]?.id ?? "general";
      for (const sec of visibleSections) {
        const el = document.getElementById(sec.id);
        if (el && el.getBoundingClientRect().top <= threshold) {
          current = sec.id;
        }
      }
      setActiveSection(current);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (scrollUnlockTimerRef.current) clearTimeout(scrollUnlockTimerRef.current);
    };
  }, []);

  function showToast(type: "success" | "error", message: string) {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ type, message, visible: true });
    toastTimerRef.current = setTimeout(() => {
      setToast((prev) => (prev ? { ...prev, visible: false } : null));
    }, 2600);
  }

  async function handlePatchSettings(
    patch: UpdateOrgSettingsInput,
    savingKey?: string
  ) {
    const key = savingKey || Object.keys(patch)[0] || "settings";
    const prevSettings = settings;
    setSettings((prev) => ({ ...prev, ...patch }));
    setSavingKeys((prev) => ({ ...prev, [key]: true }));
    try {
      const res = await api.org.updateSettings(patch);
      setSettings(res.settings);
      showToast("success", "Saved the changes");
    } catch (err) {
      setSettings(prevSettings);
      showToast("error", getErrorMessage(err));
    } finally {
      setSavingKeys((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  function scrollTo(id: SectionId) {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (!el) return;
    isProgrammaticScrollRef.current = true;
    if (scrollUnlockTimerRef.current) clearTimeout(scrollUnlockTimerRef.current);
    scrollUnlockTimerRef.current = setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 750);
    const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 84);
    window.scrollTo({ top, behavior: "smooth" });
  }

  return (
    <div className="max-w-6xl mx-auto w-full pb-20">
      {/* Green slide-from-top auto-save popup */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 transition-all duration-300 ${
            toast.visible
              ? "translate-y-0 opacity-100"
              : "-translate-y-6 opacity-0 pointer-events-none"
          }`}
        >
          <div
            className={`px-4 py-2 rounded-full shadow-lg border text-[13px] font-semibold ${
              toast.type === "success"
                ? "bg-emerald-600 border-emerald-500 text-white"
                : "bg-red-600 border-red-500 text-white"
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}

      {settings.isArchived && (
        <div className="mb-5 px-4 py-3 rounded-[14px] bg-orange-50 border border-orange-200 flex items-center justify-between gap-3">
          <p className="text-[13px] font-medium text-orange-900">
            This community is archived. All new posts, events, and joining are disabled.
          </p>
          <button
            type="button"
            onClick={() => scrollTo("danger")}
            className="shrink-0 text-[12.5px] font-semibold text-orange-900 underline"
          >
            Unarchive
          </button>
        </div>
      )}

      {settings.isDisabled && !settings.isArchived && (
        <div className="mb-5 px-4 py-3 rounded-[14px] bg-orange-50 border border-orange-200 flex items-center justify-between gap-3">
          <p className="text-[13px] font-medium text-orange-900">
            This community is currently disabled.
          </p>
          <button
            type="button"
            onClick={() => scrollTo("danger")}
            className="shrink-0 text-[12.5px] font-semibold text-orange-900 underline"
          >
            Reactivate
          </button>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6 items-start min-w-0">
        {/* Left Sticky Navigation */}
        <aside className="w-full lg:w-[220px] shrink-0 lg:sticky lg:top-[84px]">
          <nav className="flex lg:flex-col bg-white rounded-[16px] border border-[#E5E5EA] p-1.5 gap-1 overflow-x-auto">
            {visibleSections.map(({ id, label }) => {
              const isActive = activeSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => scrollTo(id)}
                  className={`px-3.5 py-2.5 rounded-[10px] text-[13px] font-medium transition-all text-left whitespace-nowrap ${
                    isActive
                      ? "text-[#111111] shadow-xs"
                      : "text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7]"
                  }`}
                  style={
                    isActive
                      ? {
                          background:
                            "linear-gradient(135deg, #cfe467 0%, #c8de58 100%)",
                        }
                      : undefined
                  }
                >
                  {label}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Settings Sections */}
        <div className="flex-1 min-w-0 w-full flex flex-col gap-6">
          {canManageSettings && (
            <GeneralSettingsSection
              settings={settings}
              savingKeys={savingKeys}
              onPatchSettings={handlePatchSettings}
            />
          )}

          {canManageMembership && (
            <MembershipJoiningSection
              settings={settings}
              savingKeys={savingKeys}
              onPatchSettings={handlePatchSettings}
            />
          )}

          {canManageRoles && (
            <RolesPermissionsSection
              settings={settings}
              roles={roles}
              savingKeys={savingKeys}
              onPatchSettings={handlePatchSettings}
              onRolesChanged={setRoles}
              onSaved={(msg) => showToast("success", msg || "Saved the changes")}
              onError={(msg) => showToast("error", msg)}
            />
          )}

          {canManageSettings && (
            <DangerZoneSection
              settings={settings}
              onSettingsUpdated={setSettings}
              onSaved={(msg) => showToast("success", msg || "Saved the changes")}
              onError={(msg) => showToast("error", msg)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
