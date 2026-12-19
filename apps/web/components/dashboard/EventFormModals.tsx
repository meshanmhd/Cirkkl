"use client";

import { useState } from "react";
import { Lock, X } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type EventTicketDraft = {
  id: string;
  name: string;
  price: string;
  quantity: string;
  unlimited: boolean;
  hasRegistrationsOrPayments?: boolean;
};

export type EventCustomFieldDraft = {
  id: string;
  label: string;
  type: string;
  required: boolean;
  options: string;
};

export const EVENT_FIELD_TYPES = [
  { value: "text", label: "Short Text" },
  { value: "textarea", label: "Long Text" },
  { value: "number", label: "Number" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "select", label: "Dropdown" },
  { value: "checkbox", label: "Checkbox" },
];

const modalInputCls =
  "w-full h-11 px-4 rounded-xl border border-[#E5E5EA] bg-white text-[14px] text-[#111111] placeholder:text-[#9E9EA7] focus:outline-none focus:border-[#cfe467] focus:ring-2 focus:ring-[#cfe467]/20 transition-all";

/**
 * Sleek numeric capacity input with an integrated Unlimited toggle pill.
 */
export function CapacityInput({
  value,
  unlimited,
  onChangeValue,
  onToggleUnlimited,
  placeholder = "e.g. 200",
}: {
  value: string;
  unlimited: boolean;
  onChangeValue: (val: string) => void;
  onToggleUnlimited: (nextUnlimited: boolean) => void;
  placeholder?: string;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-2 h-[44px] pl-4 pr-1.5 rounded-xl border transition-all ${
        unlimited
          ? "bg-[#F5F5F7] border-[#E5E5EA]"
          : "bg-white border-[#E5E5EA] focus-within:border-[#cfe467] focus-within:ring-2 focus-within:ring-[#cfe467]/20"
      }`}
    >
      {unlimited ? (
        <span className="text-[13.5px] font-medium text-[#6E6E73] select-none">
          Unlimited spots
        </span>
      ) : (
        <input
          type="number"
          min="1"
          className="flex-1 min-w-0 bg-transparent text-[14px] text-[#111111] placeholder:text-[#9E9EA7] outline-none"
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChangeValue(e.target.value.replace("-", ""))}
        />
      )}
      <button
        type="button"
        onClick={() => onToggleUnlimited(!unlimited)}
        className={`h-8 px-3 rounded-lg text-[12px] font-semibold transition-all shrink-0 ${
          unlimited
            ? "bg-[#111111] text-white shadow-xs"
            : "bg-[#F5F5F7] text-[#6E6E73] hover:text-[#111111] hover:bg-[#EAEAEF]"
        }`}
      >
        Unlimited
      </button>
    </div>
  );
}

/**
 * Minimal locked manual approval indicator for paid events.
 */
export function LockedManualApprovalCard() {
  return (
    <div className="flex items-center justify-between gap-3 h-[44px] px-3.5 rounded-xl bg-[#F5F5F7] border border-[#E5E5EA]">
      <div className="flex items-center gap-2 min-w-0">
        <Lock size={13} className="text-[#8E8E93] shrink-0" />
        <span className="text-[13px] font-semibold text-[#111111] truncate">
          Manual Approval
        </span>
      </div>
      <span className="text-[11px] font-medium text-[#6E6E73] shrink-0">
        Required for paid
      </span>
    </div>
  );
}

/**
 * Small modal popup for adding or editing a paid-event ticket type.
 */
export function TicketFormModal({
  open,
  initialTicket,
  onClose,
  onSave,
}: {
  open: boolean;
  initialTicket: EventTicketDraft | null;
  onClose: () => void;
  onSave: (ticket: EventTicketDraft) => void;
}) {
  const isEdit = Boolean(initialTicket);
  const [name, setName] = useState(initialTicket?.name ?? "");
  const [price, setPrice] = useState(initialTicket?.price ?? "");
  const [quantity, setQuantity] = useState(initialTicket?.quantity ?? "");
  const [unlimited, setUnlimited] = useState(initialTicket?.unlimited ?? true);
  const [error, setError] = useState("");

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Ticket name is required.");
      return;
    }
    if (price === "" || Number(price) < 0) {
      setError("Please enter a valid ticket price.");
      return;
    }
    if (!unlimited && (!quantity || Number(quantity) < 1)) {
      setError("Enter a valid quantity or mark as Unlimited.");
      return;
    }
    onSave({
      id: initialTicket?.id ?? `new-${crypto.randomUUID()}`,
      name: name.trim(),
      price: price.trim(),
      quantity: unlimited ? "" : quantity.trim(),
      unlimited,
      hasRegistrationsOrPayments: initialTicket?.hasRegistrationsOrPayments,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="relative w-full max-w-md bg-white rounded-[20px] border border-[#E5E5EA] shadow-[0_20px_60px_rgba(0,0,0,0.14)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E5EA] flex items-center justify-between">
          <h3 className="text-[15px] font-bold text-[#111111]">
            {isEdit ? "Edit Ticket" : "Add Ticket"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#111111] transition-colors"
            aria-label="Close ticket modal"
          >
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-600 text-[12.5px] font-medium">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label className="text-[12.5px] font-semibold text-[#111111]">
              Ticket Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError("");
              }}
              placeholder="e.g. General Admission, VIP"
              className={modalInputCls}
              autoFocus
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[12.5px] font-semibold text-[#111111]">
              Price (₹) <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              min="0"
              value={price}
              onChange={(e) => {
                setPrice(e.target.value.replace("-", ""));
                if (error) setError("");
              }}
              placeholder="500"
              className={modalInputCls}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[12.5px] font-semibold text-[#111111]">
              Quantity
            </label>
            <CapacityInput
              value={quantity}
              unlimited={unlimited}
              onChangeValue={(val) => {
                setQuantity(val);
                if (error) setError("");
              }}
              onToggleUnlimited={(next) => {
                setUnlimited(next);
                if (next) setQuantity("");
                if (error) setError("");
              }}
              placeholder="e.g. 100"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#E5E5EA] bg-white text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-[13px] font-semibold text-[#111111] hover:opacity-90 transition-opacity"
              style={{ background: "linear-gradient(135deg, #cfe467 0%, #c0d955 100%)" }}
            >
              {isEdit ? "Save Changes" : "Add Ticket"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * Small modal popup for adding or editing a custom registration field.
 */
export function CustomFieldFormModal({
  open,
  initialField,
  onClose,
  onSave,
}: {
  open: boolean;
  initialField: EventCustomFieldDraft | null;
  onClose: () => void;
  onSave: (field: EventCustomFieldDraft) => void;
}) {
  const isEdit = Boolean(initialField);
  const [label, setLabel] = useState(initialField?.label ?? "");
  const [type, setType] = useState(initialField?.type ?? "text");
  const [options, setOptions] = useState(initialField?.options ?? "");
  const [required, setRequired] = useState(initialField?.required ?? false);
  const [error, setError] = useState("");

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) {
      setError("Field label is required.");
      return;
    }
    if (type === "select" && !options.trim()) {
      setError("Please enter at least one dropdown option.");
      return;
    }
    onSave({
      id: initialField?.id ?? crypto.randomUUID(),
      label: label.trim(),
      type,
      required,
      options: type === "select" ? options.trim() : "",
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="relative w-full max-w-md bg-white rounded-[20px] border border-[#E5E5EA] shadow-[0_20px_60px_rgba(0,0,0,0.14)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5E5EA] flex items-center justify-between">
          <h3 className="text-[15px] font-bold text-[#111111]">
            {isEdit ? "Edit Field" : "Add Field"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#111111] transition-colors"
            aria-label="Close custom field modal"
          >
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 flex flex-col gap-4">
          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-600 text-[12.5px] font-medium">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <label className="text-[12.5px] font-semibold text-[#111111]">
              Label <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => {
                setLabel(e.target.value);
                if (error) setError("");
              }}
              placeholder="e.g. Roll Number, T-Shirt Size"
              className={modalInputCls}
              autoFocus
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[12.5px] font-semibold text-[#111111]">
              Field Type
            </label>
            <Select
              value={type}
              onValueChange={(v) => {
                if (v) setType(v);
                if (error) setError("");
              }}
            >
              <SelectTrigger className="h-11 w-full px-4 rounded-xl border border-[#E5E5EA] bg-white text-[14px] text-[#111111] shadow-none focus-visible:ring-0 focus-visible:border-[#cfe467]">
                <SelectValue placeholder="Select field type" />
              </SelectTrigger>
              <SelectContent className="rounded-xl border-[#E5E5EA] bg-white z-[60]">
                {EVENT_FIELD_TYPES.map((ft) => (
                  <SelectItem key={ft.value} value={ft.value} className="focus:bg-[#F5F5F7]">
                    {ft.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {type === "select" && (
            <div className="flex flex-col gap-1.5">
              <label className="text-[12.5px] font-semibold text-[#111111]">
                Options (comma separated) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={options}
                onChange={(e) => {
                  setOptions(e.target.value);
                  if (error) setError("");
                }}
                placeholder="Option A, Option B, Option C"
                className={modalInputCls}
              />
            </div>
          )}

          <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              checked={required}
              onChange={(e) => setRequired(e.target.checked)}
              className="w-4 h-4 accent-[#111111] rounded cursor-pointer"
            />
            <span className="text-[13px] font-medium text-[#111111]">Required field</span>
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#E5E5EA] bg-white text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-[13px] font-semibold text-[#111111] hover:opacity-90 transition-opacity"
              style={{ background: "linear-gradient(135deg, #cfe467 0%, #c0d955 100%)" }}
            >
              {isEdit ? "Save Changes" : "Add Field"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
