"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { api, getErrorMessage, OrgSettings } from "@/lib/api";
import { useDashboardPermissions } from "../DashboardPermissionsContext";

interface DangerZoneSectionProps {
  settings: OrgSettings;
  onSettingsUpdated: (settings: OrgSettings) => void;
  onSaved: (message?: string) => void;
  onError: (message: string) => void;
}

export function DangerZoneSection({
  settings,
  onSettingsUpdated,
  onSaved,
  onError,
}: DangerZoneSectionProps) {
  const { context } = useDashboardPermissions();
  const isOwner = context.isOwner;
  const router = useRouter();
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const [disableModalOpen, setDisableModalOpen] = useState(false);
  const [togglingDisable, setTogglingDisable] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const isArchived = Boolean(settings.isArchived);
  const expectedDeleteText = `delete ${settings.name.trim()}`;

  async function handleToggleArchive() {
    if (archiving) return;
    setArchiving(true);
    try {
      const res = isArchived
        ? await api.org.unarchiveCommunity()
        : await api.org.archiveCommunity();
      onSettingsUpdated({
        ...settings,
        isArchived: res.isArchived,
        archivedAt: res.archivedAt,
      });
      onSaved("Saved the changes");
      setArchiveModalOpen(false);
    } catch (err) {
      onError(getErrorMessage(err));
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
      onSaved("Saved the changes");
      setDisableModalOpen(false);
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setTogglingDisable(false);
    }
  }

  async function handleDeleteCommunity(e: React.FormEvent) {
    e.preventDefault();
    if (confirmText.trim() !== expectedDeleteText || deleting) return;
    setDeleting(true);
    try {
      await api.org.deleteCommunity(confirmText.trim());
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
      className="bg-white rounded-[16px] border border-[#E5E5EA] overflow-hidden scroll-mt-[88px]"
    >
      <div className="px-6 py-4 border-b border-[#E5E5EA]">
        <h2 className="text-[15px] font-bold text-[#111111]">Danger Zone</h2>
      </div>

      <div className="divide-y divide-[#F0F0F3]">
        {/* Archive Community */}
        <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-[14px] font-semibold text-[#111111]">
                {isArchived ? "Unarchive Community" : "Archive Community"}
              </p>
              {isArchived && (
                <span className="px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 text-[11px] font-medium">
                  Archived
                </span>
              )}
            </div>
            <p className="text-[12.5px] text-[#6E6E73] mt-0.5">
              {isArchived
                ? "Restore discovery and re-enable community activities."
                : "Hide from discovery and stop all new posts, events, and joining."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setArchiveModalOpen(true)}
            className={`shrink-0 px-4 py-2 rounded-[10px] text-[13px] font-medium transition-colors ${
              isArchived
                ? "bg-[#111111] text-white hover:bg-[#222222]"
                : "border border-orange-300 bg-orange-50 text-orange-800 hover:bg-orange-100"
            }`}
          >
            {isArchived ? "Unarchive Community" : "Archive Community"}
          </button>
        </div>

        {/* Disable Community */}
        <div className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-[14px] font-semibold text-[#111111]">
                {settings.isDisabled ? "Reactivate Community" : "Disable Community"}
              </p>
              {settings.isDisabled && (
                <span className="px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 text-[11px] font-medium">
                  Disabled
                </span>
              )}
            </div>
            <p className="text-[12.5px] text-[#6E6E73] mt-0.5">
              {settings.isDisabled
                ? "Re-enable joining, registrations, and new events."
                : "Keep community visible while stopping new joins, registrations, and events."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDisableModalOpen(true)}
            className={`shrink-0 px-4 py-2 rounded-[10px] text-[13px] font-medium transition-colors ${
              settings.isDisabled
                ? "bg-[#111111] text-white hover:bg-[#222222]"
                : "border border-orange-300 bg-orange-50 text-orange-800 hover:bg-orange-100"
            }`}
          >
            {settings.isDisabled ? "Reactivate Community" : "Disable Community"}
          </button>
        </div>

        {/* Delete Community: light red background, red title (owner only) */}
        {isOwner && (
          <div className="px-6 py-5 bg-red-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-red-700">
                Delete Community
              </p>
              <p className="text-[12.5px] text-red-600 mt-0.5">
                Permanently delete this community and all its data.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setConfirmText("");
                setDeleteModalOpen(true);
              }}
              className="shrink-0 px-4 py-2 rounded-[10px] bg-red-600 text-white text-[13px] font-medium hover:bg-red-700 transition-colors"
            >
              Delete Community
            </button>
          </div>
        )}
      </div>

      {/* Archive / Unarchive Modal */}
      <Dialog open={archiveModalOpen} onOpenChange={setArchiveModalOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-[440px] p-6 rounded-[18px]"
        >
          <div className="flex items-center justify-between gap-3">
            <DialogTitle className="text-[16px] font-semibold text-[#111111]">
              {isArchived ? "Unarchive Community?" : "Archive Community?"}
            </DialogTitle>
            <button
              type="button"
              onClick={() => setArchiveModalOpen(false)}
              aria-label="Close"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[13px] text-[#6E6E73] mt-2 leading-relaxed">
            {isArchived
              ? `Unarchiving "${settings.name}" will restore it to discovery and allow new posts, events, and registrations.`
              : `Archiving "${settings.name}" will hide it from discovery and disable all activities, including hosting new events or publishing announcements.`}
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
              {isArchived ? "Unarchive Community" : "Archive Community"}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Disable / Reactivate Modal */}
      <Dialog open={disableModalOpen} onOpenChange={setDisableModalOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-[440px] p-6 rounded-[18px]"
        >
          <div className="flex items-center justify-between gap-3">
            <DialogTitle className="text-[16px] font-semibold text-[#111111]">
              {settings.isDisabled ? "Reactivate Community?" : "Disable Community?"}
            </DialogTitle>
            <button
              type="button"
              onClick={() => setDisableModalOpen(false)}
              aria-label="Close"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[13px] text-[#6E6E73] mt-2 leading-relaxed">
            {settings.isDisabled
              ? `Reactivating "${settings.name}" will allow new joins, registrations, and events again.`
              : `Disabling "${settings.name}" keeps it discoverable and readable, while stopping new joins, registrations, and events.`}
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
              {settings.isDisabled ? "Reactivate Community" : "Disable Community"}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Permanent Delete Modal: type "delete [community name]" with paste disabled */}
      <Dialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <DialogContent
          showCloseButton={false}
          className="sm:max-w-[460px] p-6 rounded-[18px]"
        >
          <div className="flex items-center justify-between gap-3">
            <DialogTitle className="text-[16px] font-semibold text-[#111111]">
              Delete Community
            </DialogTitle>
            <button
              type="button"
              onClick={() => setDeleteModalOpen(false)}
              aria-label="Close"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleDeleteCommunity} className="mt-1.5 space-y-3">
            <p className="text-[13px] text-[#111111] leading-relaxed">
              This action is permanent and cannot be undone. All events,
              memberships, roles, and announcements will be deleted.
            </p>

            <div>
              <label className="block text-[12.5px] font-medium text-[#111111] mb-1.5">
                Type{" "}
                <span className="font-mono font-semibold select-none">
                  {expectedDeleteText}
                </span>{" "}
                to confirm
              </label>
              <input
                type="text"
                autoComplete="off"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                onPaste={(e) => e.preventDefault()}
                onDrop={(e) => e.preventDefault()}
                placeholder={expectedDeleteText}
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
                  deleting || confirmText.trim() !== expectedDeleteText
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-red-600 text-white text-[13px] font-medium hover:bg-red-700 disabled:opacity-40"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Delete Community
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
