"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Loader2,
  Power,
  PowerOff,
  Trash2,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  api,
  getErrorMessage,
  OrgSettings,
  UpdateOrgSettingsInput,
} from "@/lib/api";

interface DangerZoneSectionProps {
  settings: OrgSettings;
  savingKeys: Record<string, boolean>;
  onPatchSettings: (
    patch: UpdateOrgSettingsInput,
    savingKey?: string
  ) => Promise<void>;
  onSettingsUpdated: (settings: OrgSettings) => void;
  onSaved: (message?: string) => void;
  onError: (message: string) => void;
}

export function DangerZoneSection({
  settings,
  savingKeys,
  onPatchSettings,
  onSettingsUpdated,
  onSaved,
  onError,
}: DangerZoneSectionProps) {
  const router = useRouter();
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const [disableModalOpen, setDisableModalOpen] = useState(false);
  const [togglingDisable, setTogglingDisable] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [confirmPhrase, setConfirmPhrase] = useState("");
  const [deleting, setDeleting] = useState(false);

  const isArchived =
    Boolean(settings.hiddenFromDiscovery) &&
    settings.registrationsEnabled === false;

  async function handleToggleArchive() {
    if (archiving) return;
    setArchiving(true);
    try {
      await onPatchSettings(
        isArchived
          ? { hiddenFromDiscovery: false, registrationsEnabled: true }
          : { hiddenFromDiscovery: true, registrationsEnabled: false },
        "archive"
      );
      setArchiveModalOpen(false);
    } finally {
      setArchiving(false);
    }
  }

  async function handleToggleDisable() {
    if (togglingDisable) return;
    setTogglingDisable(true);
    try {
      const res = settings.isDisabled
        ? await api.org.enableCommunity()
        : await api.org.disableCommunity();
      onSettingsUpdated({
        ...settings,
        isDisabled: res.isDisabled,
        disabledAt: res.disabledAt,
      });
      onSaved(
        res.isDisabled ? "Community disabled" : "Community reactivated"
      );
      setDisableModalOpen(false);
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setTogglingDisable(false);
    }
  }

  async function handleDeleteCommunity(e: React.FormEvent) {
    e.preventDefault();
    if (
      confirmName.trim() !== settings.name.trim() ||
      confirmPhrase.trim() !== "DELETE" ||
      deleting
    ) {
      return;
    }
    setDeleting(true);
    try {
      await api.org.deleteCommunity(confirmName.trim(), confirmPhrase.trim());
      onSaved("Community permanently deleted");
      router.push("/");
      router.refresh();
    } catch (err) {
      onError(getErrorMessage(err));
      setDeleting(false);
    }
  }

  return (
    <section
      id="danger"
      className="bg-white rounded-[20px] border border-[#E5E5EA] overflow-hidden scroll-mt-[88px] w-full min-w-0"
    >
      <div className="px-6 py-4 border-b border-[#E5E5EA] flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 text-orange-600" />
        <h2 className="text-[15px] font-bold text-[#111111]">Danger Zone</h2>
      </div>

      <div className="divide-y divide-[#F0F0F3]">
        {/* Archive Community (Orange/Amber) */}
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[14px] font-semibold text-[#111111]">
                {isArchived ? "Restore Archived Community" : "Archive Community"}
              </h3>
              {isArchived && (
                <span className="px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 text-[11px] font-medium">
                  Archived
                </span>
              )}
              {savingKeys.archive && (
                <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#6E6E73]">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Saving...
                </span>
              )}
            </div>
            <p className="text-[12.5px] text-[#6E6E73] mt-0.5 max-w-xl">
              {isArchived
                ? "This community is archived. Restoring it will re-enable discovery and new member registrations."
                : "Hide the community from discovery and close new registrations in read-only mode while preserving all data for existing members."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setArchiveModalOpen(true)}
            className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-[10px] text-[13px] font-medium transition-colors ${
              isArchived
                ? "bg-[#111111] text-white hover:bg-[#222222]"
                : "border border-orange-300 bg-orange-50 text-orange-900 hover:bg-orange-100"
            }`}
          >
            {isArchived ? (
              <>
                <ArchiveRestore className="w-4 h-4" />
                Restore Community
              </>
            ) : (
              <>
                <Archive className="w-4 h-4" />
                Archive Community
              </>
            )}
          </button>
        </div>

        {/* Disable Community (Orange/Amber) */}
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-[14px] font-semibold text-[#111111]">
                {settings.isDisabled ? "Reactivate Community" : "Disable Community"}
              </h3>
              {settings.isDisabled && (
                <span className="px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 text-[11px] font-medium">
                  Disabled
                </span>
              )}
            </div>
            <p className="text-[12.5px] text-[#6E6E73] mt-0.5 max-w-xl">
              {settings.isDisabled
                ? "This community is currently disabled. Reactivating it restores member access and community functionality."
                : "Temporarily disable the community, prevent new membership activity, and restrict access while preserving all existing data."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDisableModalOpen(true)}
            className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-[10px] text-[13px] font-medium transition-colors ${
              settings.isDisabled
                ? "bg-[#111111] text-white hover:bg-[#222222]"
                : "border border-orange-300 bg-orange-50 text-orange-900 hover:bg-orange-100"
            }`}
          >
            {settings.isDisabled ? (
              <>
                <Power className="w-4 h-4" />
                Reactivate Community
              </>
            ) : (
              <>
                <PowerOff className="w-4 h-4" />
                Disable Community
              </>
            )}
          </button>
        </div>

        {/* Permanently Delete Community (Only Red Section) */}
        <div className="p-6 bg-red-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-[14px] font-semibold text-red-700">
              Permanently Delete Community
            </h3>
            <p className="text-[12.5px] text-[#6E6E73] mt-0.5 max-w-xl">
              Only the community owner can permanently delete this community. All
              events, memberships, roles, join requests, and announcements will
              be permanently removed.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmName("");
              setConfirmPhrase("");
              setDeleteModalOpen(true);
            }}
            className="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-red-600 text-white text-[13px] font-medium hover:bg-red-700 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            Delete Community
          </button>
        </div>
      </div>

      {/* Archive / Restore Modal */}
      <Dialog open={archiveModalOpen} onOpenChange={setArchiveModalOpen}>
        <DialogContent className="sm:max-w-[440px] p-6">
          <DialogTitle className="text-[16px] font-semibold text-[#111111]">
            {isArchived ? "Restore Community?" : "Archive Community?"}
          </DialogTitle>
          <p className="text-[13px] text-[#6E6E73] mt-2 leading-relaxed">
            {isArchived
              ? `Restoring "${settings.name}" will make it discoverable again and re-open new member registrations.`
              : `Archiving "${settings.name}" will hide it from discovery and close new registrations while preserving all existing data for members.`}
          </p>
          <div className="flex justify-end gap-2 mt-5">
            <button
              type="button"
              onClick={() => setArchiveModalOpen(false)}
              className="px-4 py-2 rounded-[10px] border border-[#E5E5EA] text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleToggleArchive}
              disabled={archiving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-orange-600 text-white text-[13px] font-medium hover:bg-orange-700 disabled:opacity-50"
            >
              {archiving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isArchived ? "Restore" : "Confirm Archive"}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Disable / Reactivate Modal */}
      <Dialog open={disableModalOpen} onOpenChange={setDisableModalOpen}>
        <DialogContent className="sm:max-w-[440px] p-6">
          <DialogTitle className="text-[16px] font-semibold text-[#111111]">
            {settings.isDisabled ? "Reactivate Community?" : "Disable Community?"}
          </DialogTitle>
          <p className="text-[13px] text-[#6E6E73] mt-2 leading-relaxed">
            {settings.isDisabled
              ? `Reactivating "${settings.name}" will restore community access and membership activity.`
              : `Disabling "${settings.name}" will prevent new membership activity and restrict access while preserving all existing data.`}
          </p>
          <div className="flex justify-end gap-2 mt-5">
            <button
              type="button"
              onClick={() => setDisableModalOpen(false)}
              className="px-4 py-2 rounded-[10px] border border-[#E5E5EA] text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleToggleDisable}
              disabled={togglingDisable}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-orange-600 text-white text-[13px] font-medium hover:bg-orange-700 disabled:opacity-50"
            >
              {togglingDisable && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {settings.isDisabled ? "Reactivate" : "Confirm Disable"}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Permanent Delete Two-Step Confirmation Modal */}
      <Dialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <DialogContent className="sm:max-w-[480px] p-6">
          <DialogTitle className="text-[16px] font-semibold text-red-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            Permanently Delete Community
          </DialogTitle>
          <form onSubmit={handleDeleteCommunity} className="mt-3 space-y-4">
            <p className="text-[13px] text-[#6E6E73] leading-relaxed">
              This action is{" "}
              <span className="font-semibold text-red-700">
                permanent and irreversible
              </span>
              . All community records, events, memberships, roles, and
              announcements will be deleted.
            </p>

            <div>
              <label className="block text-[12.5px] font-medium text-[#111111] mb-1.5">
                1. Type the community name{" "}
                <span className="font-mono font-semibold">{settings.name}</span>
              </label>
              <input
                type="text"
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                placeholder={settings.name}
                className="w-full h-10 px-3 rounded-[10px] border border-[#E5E5EA] text-[13.5px] text-[#111111] focus:outline-none focus:border-red-500"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-medium text-[#111111] mb-1.5">
                2. Type <span className="font-mono font-semibold">DELETE</span>{" "}
                to confirm
              </label>
              <input
                type="text"
                value={confirmPhrase}
                onChange={(e) => setConfirmPhrase(e.target.value)}
                placeholder="DELETE"
                className="w-full h-10 px-3 rounded-[10px] border border-[#E5E5EA] text-[13.5px] text-[#111111] focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="px-4 py-2 rounded-[10px] border border-[#E5E5EA] text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  deleting ||
                  confirmName.trim() !== settings.name.trim() ||
                  confirmPhrase.trim() !== "DELETE"
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-red-600 text-white text-[13px] font-medium hover:bg-red-700 disabled:opacity-40"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Permanently Delete
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
