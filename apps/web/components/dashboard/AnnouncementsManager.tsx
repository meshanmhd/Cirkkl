"use client";

import { useState, useMemo } from "react";
import Image from "next/image";
import {
  ArrowUpRight,
  Link2,
  Loader2,
  MoreHorizontal,
  Pencil,
  Pin,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { AnnouncementItem } from "@cirkkl/contracts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api, getErrorMessage } from "@/lib/api";
import { useDashboardPermissions } from "./DashboardPermissionsContext";
import {
  formatAnnouncementTime,
  isValidAnnouncementUrl,
} from "@/lib/format-announcement-time";

function normalizeUrl(url: string) {
  const trimmed = url.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function sortAnnouncements(list: AnnouncementItem[]): AnnouncementItem[] {
  return [...list].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

interface AnnouncementsManagerProps {
  initialAnnouncements: AnnouncementItem[];
}

export function AnnouncementsManager({ initialAnnouncements }: AnnouncementsManagerProps) {
  const { hasPermission } = useDashboardPermissions();
  const canCreate = hasPermission("announcements.create");
  const canEdit = hasPermission("announcements.edit");
  const canDelete = hasPermission("announcements.delete");
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>(initialAnnouncements);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [links, setLinks] = useState<string[]>([]);
  const [isPinned, setIsPinned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [linkErrors, setLinkErrors] = useState<Record<number, string>>({});
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return announcements;
    return announcements.filter(
      (a) => a.title.toLowerCase().includes(q) || a.body.toLowerCase().includes(q)
    );
  }, [announcements, search]);

  function openCreateModal() {
    setEditingId(null);
    setTitle("");
    setBody("");
    setLinks([]);
    setIsPinned(false);
    setError("");
    setLinkErrors({});
    setModalOpen(true);
  }

  function openEditModal(item: AnnouncementItem) {
    setEditingId(item.id);
    setTitle(item.title);
    setBody(item.body);
    setLinks(item.links ? [...item.links] : []);
    setIsPinned(Boolean(item.isPinned));
    setError("");
    setLinkErrors({});
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !body.trim() || saving) return;

    const nextLinkErrors: Record<number, string> = {};
    links.forEach((raw, idx) => {
      const trimmed = raw.trim();
      if (trimmed && !isValidAnnouncementUrl(trimmed)) {
        nextLinkErrors[idx] = "Enter a valid URL (e.g. https://example.com)";
      }
    });

    if (Object.keys(nextLinkErrors).length > 0) {
      setLinkErrors(nextLinkErrors);
      return;
    }

    const cleanedLinks = links.map((l) => l.trim()).filter(Boolean).slice(0, 2);

    setSaving(true);
    setError("");
    setLinkErrors({});
    try {
      if (editingId) {
        const res = await api.org.updateAnnouncement(editingId, {
          title: title.trim(),
          body: body.trim(),
          links: cleanedLinks,
          isPinned,
        });
        setAnnouncements((prev) =>
          sortAnnouncements(prev.map((a) => (a.id === editingId ? res.announcement : a)))
        );
      } else {
        const res = await api.org.createAnnouncement({
          title: title.trim(),
          body: body.trim(),
          links: cleanedLinks,
          isPinned,
        });
        setAnnouncements((prev) => sortAnnouncements([res.announcement, ...prev]));
      }
      setModalOpen(false);
      setEditingId(null);
      setTitle("");
      setBody("");
      setLinks([]);
      setIsPinned(false);
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          editingId ? "Failed to update announcement." : "Failed to publish announcement."
        )
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (deletingId) return;
    setDeletingId(id);
    try {
      await api.org.deleteAnnouncement(id);
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      console.error(err);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {canCreate && (
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] text-[14px] font-semibold text-[#111111] transition-all duration-200 hover:opacity-90 active:scale-[0.98]"
            style={{ background: "linear-gradient(135deg, #cfe467 0%, #c0d955 100%)" }}
          >
            <Plus style={{ width: "16px", height: "16px" }} strokeWidth={2.5} />
            New Announcement
          </button>
        </div>
      )}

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
              placeholder="Search announcements..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 pr-4 py-2 rounded-[10px] border border-[#E5E5EA] bg-white text-[14px] text-[#111111] placeholder:text-[#9E9EA7] outline-none focus:border-[#cfe467] focus:ring-1 focus:ring-[#cfe467] transition-all duration-200 w-[260px]"
            />
          </div>
          <span className="text-[13px] text-[#6E6E73] font-medium">
            {filtered.length} {filtered.length === 1 ? "announcement" : "announcements"}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="py-16 px-6 text-center flex flex-col items-center gap-3">
            <Image
              src="/noNotification.png"
              alt="No announcements"
              width={180}
              height={180}
              className="opacity-85"
            />
            <p className="text-[14px] font-semibold text-[#111111]">
              {search ? "No announcements found" : "No announcements yet"}
            </p>
            <p className="text-[13px] text-[#6E6E73] max-w-sm">
              {search
                ? "Try a different search term."
                : "Post updates for your community members and followers."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F5F5F7]">
            {filtered.map((item) => {
              const displayTime = formatAnnouncementTime(
                item.isEdited && item.updatedAt ? item.updatedAt : item.createdAt
              );
              return (
                <article
                  key={item.id}
                  className="px-6 py-5 hover:bg-[#FAFAFA]/70 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2 flex-wrap min-w-0 pt-0.5">
                      <h3 className="text-[15px] font-bold text-[#111111] tracking-tight">
                        {item.title}
                      </h3>
                      {item.isPinned && (
                        <span
                          title="Pinned"
                          aria-label="Pinned"
                          className="inline-flex items-center justify-center text-[#8E8E93] shrink-0"
                        >
                          <Pin size={16} className="fill-[#8E8E93] text-[#8E8E93] rotate-45" />
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11.5px] text-[#9E9EA7]">
                        {item.isEdited ? `Edited | ${displayTime}` : displayTime}
                      </span>
                      {(canEdit || canDelete) && (
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            disabled={deletingId === item.id}
                            className="w-8 h-8 -mr-1.5 rounded-full text-[#9E9EA7] hover:text-[#111111] hover:bg-[#F0F0F3] transition-colors flex items-center justify-center shrink-0 focus:outline-none disabled:opacity-50"
                            aria-label="Announcement options"
                          >
                            {deletingId === item.id ? (
                              <Loader2 size={15} className="animate-spin" />
                            ) : (
                              <MoreHorizontal size={16} />
                            )}
                          </DropdownMenuTrigger>
                          <DropdownMenuContent
                            side="bottom"
                            align="end"
                            sideOffset={-32}
                            className="w-40 rounded-2xl border border-[#E5E5EA] bg-white p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.12)]"
                          >
                            {canEdit && (
                              <DropdownMenuItem
                                onClick={() => openEditModal(item)}
                                className="gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-[#111111] cursor-pointer focus:bg-[#F5F5F7]"
                              >
                                <Pencil size={14} className="text-[#6E6E73]" />
                                <span>Edit</span>
                              </DropdownMenuItem>
                            )}
                            {canEdit && canDelete && <DropdownMenuSeparator className="my-1 bg-[#F0F0F3]" />}
                            {canDelete && (
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() => handleDelete(item.id)}
                                className="gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium text-red-600 cursor-pointer hover:bg-red-50 hover:text-red-700 focus:bg-red-50 focus:text-red-700 transition-colors"
                              >
                                <Trash2 size={14} />
                                <span>Delete</span>
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </div>

                  <p className="mt-2 text-[14px] text-[#3A3A3C] leading-relaxed whitespace-pre-line">
                    {item.body}
                  </p>

                  {item.links && item.links.length > 0 && (
                    <div className="mt-3 flex flex-col gap-1.5">
                      {item.links.map((link, idx) => (
                        <a
                          key={idx}
                          href={normalizeUrl(link)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group inline-flex items-center gap-1.5 text-[13px] font-medium text-[#111111] w-fit max-w-full"
                        >
                          <Link2 size={13} className="text-[#6E6E73] group-hover:text-[#111111] shrink-0 transition-colors" />
                          <span className="truncate underline decoration-[#D1D1D6] underline-offset-4 group-hover:decoration-[#111111] transition-colors">
                            {link.replace(/^https?:\/\/(www\.)?/i, "")}
                          </span>
                          <ArrowUpRight size={13} className="text-[#9E9EA7] group-hover:text-[#111111] shrink-0 transition-colors" />
                        </a>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-[2px]"
            onClick={() => !saving && setModalOpen(false)}
          />
          <div className="relative bg-white rounded-[20px] border border-[#E5E5EA] w-full max-w-lg mx-4 shadow-[0_20px_60px_rgba(0,0,0,0.14)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E5EA] flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-[#111111]">
                {editingId ? "Edit Announcement" : "New Announcement"}
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#6E6E73] hover:bg-[#F5F5F7] transition-all disabled:opacity-50"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
              {error && (
                <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-600 text-[13px] font-medium">
                  {error}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-semibold text-[#6E6E73]">
                    Title <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[11px] text-[#9E9EA7]">{title.length}/80</span>
                </div>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Registration open for Annual Hackathon"
                  className="h-11 px-3.5 rounded-xl border border-[#E5E5EA] text-[14px] text-[#111111] placeholder:text-[#9E9EA7] outline-none focus:border-[#111111] transition-colors"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-semibold text-[#6E6E73]">
                    Description <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[11px] text-[#9E9EA7]">{body.length}/500</span>
                </div>
                <textarea
                  required
                  rows={4}
                  maxLength={500}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write your announcement for community members..."
                  className="p-3.5 rounded-xl border border-[#E5E5EA] text-[14px] text-[#111111] placeholder:text-[#9E9EA7] outline-none focus:border-[#111111] transition-colors resize-none"
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-semibold text-[#6E6E73]">
                    Links{" "}
                    <span className="text-[11px] font-normal text-[#9E9EA7]">
                      (optional, max 2)
                    </span>
                  </label>
                  {links.length < 2 && (
                    <button
                      type="button"
                      onClick={() => setLinks((prev) => [...prev, ""])}
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#111111] hover:underline"
                    >
                      <Plus size={13} />
                      Add link
                    </button>
                  )}
                </div>
                {links.map((linkVal, idx) => (
                  <div key={idx} className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={linkVal}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLinks((prev) => prev.map((item, i) => (i === idx ? val : item)));
                          if (linkErrors[idx]) {
                            setLinkErrors((prev) => {
                              const next = { ...prev };
                              delete next[idx];
                              return next;
                            });
                          }
                        }}
                        placeholder="https://example.com"
                        className={`flex-1 h-10 px-3.5 rounded-xl border text-[13px] text-[#111111] placeholder:text-[#9E9EA7] outline-none transition-colors ${
                          linkErrors[idx]
                            ? "border-red-300 focus:border-red-500"
                            : "border-[#E5E5EA] focus:border-[#111111]"
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setLinks((prev) => prev.filter((_, i) => i !== idx));
                          setLinkErrors({});
                        }}
                        className="w-10 h-10 rounded-xl border border-[#E5E5EA] text-[#6E6E73] hover:text-red-600 hover:bg-red-50 transition-colors flex items-center justify-center shrink-0"
                        aria-label="Remove link"
                      >
                        <X size={14} />
                      </button>
                    </div>
                    {linkErrors[idx] && (
                      <p className="text-[11px] font-medium text-red-500 pl-1">
                        {linkErrors[idx]}
                      </p>
                    )}
                  </div>
                ))}
              </div>

              <label className="inline-flex items-center gap-2.5 text-[13px] font-medium text-[#111111] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="w-4 h-4 rounded border-[#E5E5EA] accent-[#111111]"
                />
                Pin to top of community announcements
              </label>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="h-10 px-4 rounded-xl border border-[#E5E5EA] bg-white text-[13px] font-semibold text-[#111111] hover:bg-[#F5F5F7] transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !title.trim() || !body.trim()}
                  className="h-10 px-5 rounded-xl text-[13px] font-semibold text-[#111111] transition-opacity hover:opacity-95 disabled:opacity-50 inline-flex items-center gap-2"
                  style={{ background: "linear-gradient(135deg, #cfe467 0%, #c8de58 100%)" }}
                >
                  {saving && <Loader2 size={14} className="animate-spin" />}
                  {editingId ? "Save Changes" : "Publish"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
