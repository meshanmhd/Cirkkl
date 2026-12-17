"use client";

import { useState } from "react";
import { Check, Clock, Info, Loader2, RefreshCw, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  api,
  getErrorMessage,
  OrgJoinRequestItem,
  OrgSettings,
  UpdateOrgSettingsInput,
} from "@/lib/api";

interface JoinRequestsSectionProps {
  settings: OrgSettings;
  savingKeys: Record<string, boolean>;
  initialRequests?: OrgJoinRequestItem[];
  onPatchSettings: (
    patch: UpdateOrgSettingsInput,
    savingKey?: string
  ) => Promise<void>;
  onSaved: (message?: string) => void;
  onError: (message: string) => void;
}

function SavingBadge() {
  return (
    <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#6E6E73]">
      <Loader2 className="w-3 h-3 animate-spin" />
      Saving...
    </span>
  );
}

export function JoinRequestsSection({
  settings,
  savingKeys,
  initialRequests = [],
  onPatchSettings,
  onSaved,
  onError,
}: JoinRequestsSectionProps) {
  const [requests, setRequests] = useState<OrgJoinRequestItem[]>(
    Array.isArray(initialRequests) ? initialRequests : []
  );
  const [statusFilter, setStatusFilter] = useState<
    "all" | "pending" | "approved" | "rejected"
  >("pending");
  const [loadingRequests, setLoadingRequests] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const isDirectJoin = settings.joiningMethod === "direct";

  async function refreshRequests(nextFilter = statusFilter) {
    setLoadingRequests(true);
    try {
      const res = await api.org.listJoinRequests(nextFilter);
      setRequests(res.items || []);
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setLoadingRequests(false);
    }
  }

  async function handleApprove(requestId: string) {
    if (processingId) return;
    setProcessingId(requestId);
    try {
      const res = await api.org.approveJoinRequest(requestId);
      setRequests((prev) =>
        prev.map((r) => (r.id === requestId ? res.request : r))
      );
      onSaved(`Approved ${res.request.userName}'s join request`);
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setProcessingId(null);
    }
  }

  async function handleReject(requestId: string) {
    if (processingId) return;
    setProcessingId(requestId);
    try {
      const res = await api.org.rejectJoinRequest(requestId);
      setRequests((prev) =>
        prev.map((r) => (r.id === requestId ? res.request : r))
      );
      onSaved(`Rejected ${res.request.userName}'s join request`);
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setProcessingId(null);
    }
  }

  const displayedRequests =
    statusFilter === "all"
      ? requests
      : requests.filter((r) => r.status === statusFilter);

  return (
    <section
      id="requests"
      className="bg-white rounded-[20px] border border-[#E5E5EA] scroll-mt-[88px] w-full min-w-0"
    >
      <div className="px-6 py-4 border-b border-[#E5E5EA]">
        <h2 className="text-[15px] font-bold text-[#111111]">Join Requests</h2>
        <p className="text-[12.5px] text-[#6E6E73] mt-0.5">
          Configure how incoming membership requests are approved and review the
          request queue.
        </p>
      </div>

      <div className="p-6 flex flex-col gap-6">
        {isDirectJoin && (
          <div className="p-3.5 rounded-[12px] bg-[#F5F5F7] border border-[#E5E5EA] flex items-start gap-2.5">
            <Info className="w-4 h-4 text-[#6E6E73] shrink-0 mt-0.5" />
            <p className="text-[12.5px] text-[#6E6E73]">
              Joining Method is set to{" "}
              <span className="font-semibold text-[#111111]">Direct Join</span>.
              Switch to{" "}
              <span className="font-semibold text-[#111111]">
                Request to Join
              </span>{" "}
              above to enable join-request approval settings.
            </p>
          </div>
        )}

        {/* Enable Join Requests */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h3 className="text-[14px] font-semibold text-[#111111]">
                Enable Join Requests
              </h3>
              {savingKeys.joinRequestsEnabled && <SavingBadge />}
            </div>
            <p className="text-[12.5px] text-[#6E6E73] mt-0.5 max-w-2xl">
              Allow non-members to submit membership requests when Request to Join
              is active.
            </p>
          </div>

          <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
            <input
              type="checkbox"
              disabled={isDirectJoin || Boolean(savingKeys.joinRequestsEnabled)}
              checked={settings.joinRequestsEnabled !== false}
              onChange={(e) =>
                onPatchSettings(
                  { joinRequestsEnabled: e.target.checked },
                  "joinRequestsEnabled"
                )
              }
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-[#E5E5EA] peer-disabled:opacity-40 rounded-full peer peer-checked:bg-[#111111] after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
          </label>
        </div>

        {/* Mutually Exclusive Approval Mode */}
        {!isDirectJoin && (
          <div className="pt-5 border-t border-[#F0F0F3]">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[13px] font-bold text-[#111111]">
                Approval Mode
              </h3>
              {savingKeys.joinRequestApprovalMode && <SavingBadge />}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={
                  settings.joinRequestsEnabled === false ||
                  Boolean(savingKeys.joinRequestApprovalMode)
                }
                onClick={() => {
                  if (settings.joinRequestApprovalMode !== "manual") {
                    onPatchSettings(
                      { joinRequestApprovalMode: "manual" },
                      "joinRequestApprovalMode"
                    );
                  }
                }}
                className={`text-left p-4 rounded-[14px] border transition-all disabled:opacity-50 ${
                  settings.joinRequestApprovalMode === "manual"
                    ? "border-[#111111] bg-[#FAFAFB] ring-1 ring-[#111111]"
                    : "border-[#E5E5EA] hover:border-[#C7C7CC]"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[14px] font-semibold text-[#111111]">
                    Require Admin Approval
                  </span>
                  <div
                    className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                      settings.joinRequestApprovalMode === "manual"
                        ? "border-[#111111] bg-[#111111]"
                        : "border-[#C7C7CC]"
                    }`}
                  >
                    {settings.joinRequestApprovalMode === "manual" && (
                      <div className="w-1.5 h-1.5 rounded-full bg-white" />
                    )}
                  </div>
                </div>
                <p className="text-[12.5px] text-[#6E6E73] leading-relaxed">
                  Incoming requests remain Pending until an authorized admin
                  approves or rejects them.
                </p>
              </button>

              <button
                type="button"
                disabled={
                  settings.joinRequestsEnabled === false ||
                  Boolean(savingKeys.joinRequestApprovalMode)
                }
                onClick={() => {
                  if (settings.joinRequestApprovalMode !== "auto") {
                    onPatchSettings(
                      { joinRequestApprovalMode: "auto" },
                      "joinRequestApprovalMode"
                    );
                  }
                }}
                className={`text-left p-4 rounded-[14px] border transition-all disabled:opacity-50 ${
                  settings.joinRequestApprovalMode === "auto"
                    ? "border-[#111111] bg-[#FAFAFB] ring-1 ring-[#111111]"
                    : "border-[#E5E5EA] hover:border-[#C7C7CC]"
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[14px] font-semibold text-[#111111]">
                    Automatically Approve Requests
                  </span>
                  <div
                    className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                      settings.joinRequestApprovalMode === "auto"
                        ? "border-[#111111] bg-[#111111]"
                        : "border-[#C7C7CC]"
                    }`}
                  >
                    {settings.joinRequestApprovalMode === "auto" && (
                      <div className="w-1.5 h-1.5 rounded-full bg-white" />
                    )}
                  </div>
                </div>
                <p className="text-[12.5px] text-[#6E6E73] leading-relaxed">
                  Automatically approve incoming requests, create membership,
                  and assign the default community role.
                </p>
              </button>
            </div>
          </div>
        )}

        {/* Membership Requests Queue */}
        <div className="pt-5 border-t border-[#F0F0F3]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h3 className="text-[13px] font-bold text-[#111111]">
              Membership Requests
            </h3>
            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => {
                  const next = e.target.value as typeof statusFilter;
                  setStatusFilter(next);
                  refreshRequests(next);
                }}
                className="h-8 px-2.5 rounded-[10px] border border-[#E5E5EA] bg-white text-[12.5px] text-[#111111]"
              >
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="all">All</option>
              </select>
              <button
                type="button"
                onClick={() => refreshRequests()}
                disabled={loadingRequests}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[10px] border border-[#E5E5EA] text-[12.5px] font-medium text-[#111111] hover:bg-[#F5F5F7]"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingRequests ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
            </div>
          </div>

          {displayedRequests.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-[#E5E5EA] rounded-[14px]">
              <Clock className="w-5 h-5 text-[#9E9EA7] mx-auto mb-1.5" />
              <p className="text-[13px] font-medium text-[#111111]">
                No {statusFilter === "all" ? "" : statusFilter} join requests
              </p>
            </div>
          ) : (
            <div className="border border-[#E5E5EA] rounded-[14px] divide-y divide-[#F0F0F3] overflow-hidden">
              {displayedRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="h-9 w-9 border border-[#E5E5EA]">
                      <AvatarImage src={req.avatarUrl || undefined} />
                      <AvatarFallback className="text-[12px] bg-[#F5F5F7] text-[#111111]">
                        {req.userName.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-[13.5px] font-semibold text-[#111111] truncate">
                          {req.userName}
                        </p>
                        {req.cklId && (
                          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#F5F5F7] text-[#6E6E73]">
                            {req.cklId}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-medium capitalize ${
                            req.status === "pending"
                              ? "bg-amber-50 text-amber-800"
                              : req.status === "approved"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <p className="text-[12px] text-[#6E6E73] truncate">
                        {req.userEmail} · Requested{" "}
                        {new Date(req.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  {req.status === "pending" && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={processingId === req.id}
                        onClick={() => handleReject(req.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] border border-[#E5E5EA] text-[12.5px] font-medium text-[#111111] hover:bg-red-50 hover:text-red-700 hover:border-red-200 disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={processingId === req.id}
                        onClick={() => handleApprove(req.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] bg-[#111111] text-white text-[12.5px] font-medium hover:bg-[#222222] disabled:opacity-50"
                      >
                        {processingId === req.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        Approve
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
