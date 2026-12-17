"use client";

import { Loader2 } from "lucide-react";
import { OrgSettings, UpdateOrgSettingsInput } from "@/lib/api";

interface MembershipJoiningSectionProps {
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

export function MembershipJoiningSection({
  settings,
  savingKeys,
  onPatchSettings,
}: MembershipJoiningSectionProps) {
  const isApprovalRequired = settings.joiningMethod === "request";

  return (
    <section
      id="membership"
      className="bg-white rounded-[16px] border border-[#E5E5EA] scroll-mt-[88px] overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-[#E5E5EA]">
        <h2 className="text-[15px] font-bold text-[#111111]">Membership</h2>
      </div>

      <div className="divide-y divide-[#F0F0F3]">
        {/* Enable New Membership Registrations */}
        <div className="px-6 py-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-[14px] font-semibold text-[#111111]">
                New Membership Registrations
              </p>
              {savingKeys.registrationsEnabled && <SavingText />}
            </div>
            <p className="text-[12.5px] text-[#6E6E73] mt-0.5">
              Allow new users to join or request membership. Existing members are unaffected when turned off.
            </p>
          </div>

          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              disabled={Boolean(savingKeys.registrationsEnabled)}
              checked={settings.registrationsEnabled !== false}
              onChange={(e) =>
                onPatchSettings(
                  { registrationsEnabled: e.target.checked },
                  "registrationsEnabled"
                )
              }
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-[#E5E5EA] peer-disabled:opacity-60 rounded-full peer peer-checked:bg-[#111111] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
          </label>
        </div>

        {/* Single Joining Mode: Direct Joining vs Admin Approval */}
        <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-[14px] font-semibold text-[#111111]">
                Joining Approval
              </p>
              {savingKeys.joiningMethod && <SavingText />}
            </div>
            <p className="text-[12.5px] text-[#6E6E73] mt-0.5">
              {isApprovalRequired
                ? "Users submit a request that must be approved by an admin before joining."
                : "Users can join the community directly without admin approval."}
            </p>
          </div>

          <div className="inline-flex rounded-[10px] border border-[#E5E5EA] bg-[#F7F7F8] p-1 shrink-0">
            <button
              type="button"
              disabled={Boolean(savingKeys.joiningMethod)}
              onClick={() => {
                if (isApprovalRequired) {
                  onPatchSettings(
                    { joiningMethod: "direct" },
                    "joiningMethod"
                  );
                }
              }}
              className={`px-3.5 py-1.5 rounded-[8px] text-[12.5px] font-semibold transition-all disabled:opacity-60 ${
                !isApprovalRequired
                  ? "bg-white text-[#111111] shadow-xs"
                  : "text-[#6E6E73] hover:text-[#111111]"
              }`}
            >
              Direct Joining
            </button>
            <button
              type="button"
              disabled={Boolean(savingKeys.joiningMethod)}
              onClick={() => {
                if (!isApprovalRequired) {
                  onPatchSettings(
                    {
                      joiningMethod: "request",
                      joinRequestsEnabled: true,
                      joinRequestApprovalMode: "manual",
                    },
                    "joiningMethod"
                  );
                }
              }}
              className={`px-3.5 py-1.5 rounded-[8px] text-[12.5px] font-semibold transition-all disabled:opacity-60 ${
                isApprovalRequired
                  ? "bg-white text-[#111111] shadow-xs"
                  : "text-[#6E6E73] hover:text-[#111111]"
              }`}
            >
              Admin Approval
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
