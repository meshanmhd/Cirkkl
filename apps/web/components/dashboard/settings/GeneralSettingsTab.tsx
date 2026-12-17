"use client";

import { Loader2 } from "lucide-react";
import { OrgSettings, UpdateOrgSettingsInput } from "@/lib/api";

interface GeneralSettingsSectionProps {
  settings: OrgSettings;
  savingKeys: Record<string, boolean>;
  onPatchSettings: (
    patch: UpdateOrgSettingsInput,
    savingKey?: string
  ) => Promise<void>;
}

function SavingText() {
  return (
    <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#6E6E73]">
      <Loader2 className="w-3 h-3 animate-spin" />
      Saving
    </span>
  );
}

export function GeneralSettingsSection({
  settings,
  savingKeys,
  onPatchSettings,
}: GeneralSettingsSectionProps) {
  return (
    <section
      id="general"
      className="bg-white rounded-[16px] border border-[#E5E5EA] scroll-mt-[88px] overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-[#E5E5EA]">
        <h2 className="text-[15px] font-bold text-[#111111]">General</h2>
      </div>

      <div className="divide-y divide-[#F0F0F3]">
        {/* Visibility */}
        <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-[14px] font-semibold text-[#111111]">
                Community Visibility
              </p>
              {savingKeys.visibility && <SavingText />}
            </div>
            <p className="text-[12.5px] text-[#6E6E73] mt-0.5">
              {settings.visibility === "private"
                ? "Private communities restrict internal events, announcements, and members to approved members."
                : "Public communities allow anyone to view basic details and public content."}
            </p>
          </div>

          <div className="inline-flex rounded-[10px] border border-[#E5E5EA] bg-[#F7F7F8] p-1 shrink-0">
            <button
              type="button"
              disabled={Boolean(savingKeys.visibility)}
              onClick={() => {
                if (settings.visibility !== "public") {
                  onPatchSettings({ visibility: "public" }, "visibility");
                }
              }}
              className={`px-3.5 py-1.5 rounded-[8px] text-[12.5px] font-semibold transition-all disabled:opacity-60 ${
                settings.visibility === "public"
                  ? "bg-white text-[#111111] shadow-xs"
                  : "text-[#6E6E73] hover:text-[#111111]"
              }`}
            >
              Public
            </button>
            <button
              type="button"
              disabled={Boolean(savingKeys.visibility)}
              onClick={() => {
                if (settings.visibility !== "private") {
                  onPatchSettings({ visibility: "private" }, "visibility");
                }
              }}
              className={`px-3.5 py-1.5 rounded-[8px] text-[12.5px] font-semibold transition-all disabled:opacity-60 ${
                settings.visibility === "private"
                  ? "bg-white text-[#111111] shadow-xs"
                  : "text-[#6E6E73] hover:text-[#111111]"
              }`}
            >
              Private
            </button>
          </div>
        </div>

        {/* Hidden from Discovery */}
        <div className="px-6 py-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-[14px] font-semibold text-[#111111]">
                Hidden from Discovery
              </p>
              {savingKeys.hiddenFromDiscovery && <SavingText />}
            </div>
            <p className="text-[12.5px] text-[#6E6E73] mt-0.5">
              Exclude this community from public search and discovery listings while keeping direct links working.
            </p>
          </div>

          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              disabled={Boolean(savingKeys.hiddenFromDiscovery)}
              checked={Boolean(settings.hiddenFromDiscovery)}
              onChange={(e) =>
                onPatchSettings(
                  { hiddenFromDiscovery: e.target.checked },
                  "hiddenFromDiscovery"
                )
              }
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-[#E5E5EA] peer-disabled:opacity-60 rounded-full peer peer-checked:bg-[#111111] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
          </label>
        </div>
      </div>
    </section>
  );
}
