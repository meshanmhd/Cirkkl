"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import { api, getErrorMessage } from "@/lib/api";
import {
  ArrowLeft, Image as ImageIcon, Plus, X, Loader2,
  Upload, Globe, MapPin, Wifi, Car, UtensilsCrossed,
  Calendar, Users, FileText, Tag, Trash2, ChevronDown, Check,
  Info, ListPlus, Mic, Search, Eye, RefreshCw, Pencil
} from "lucide-react";
import Link from "next/link";
import { format } from "date-fns";
import { Calendar as CalendarUI } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ImageUploadZone } from "@/components/ui/image-upload-zone";
import {
  CapacityInput,
  CustomFieldFormModal,
  EVENT_FIELD_TYPES,
  LockedManualApprovalCard,
  TicketFormModal,
} from "@/components/dashboard/EventFormModals";
import {
  IMAGE_ACCEPT,
  IMAGE_PRESETS,
  uploadImageAsset,
  validateImageFile,
} from "@/lib/image-upload";

const CATEGORIES = ["General", "Technical", "Hackathons", "Cultural", "Workshops", "Seminars", "Sports", "Competitions", "Music"];
const FIELD_TYPES = [
  { value: "text", label: "Short Text" },
  { value: "textarea", label: "Long Text" },
  { value: "number", label: "Number" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "select", label: "Dropdown" },
  { value: "checkbox", label: "Checkbox" },
];
const SECTIONS = [
  { id: "basic", label: "Basic Info", icon: FileText },
  { id: "media", label: "Cover Media", icon: ImageIcon },
  { id: "datetime", label: "Date & Time", icon: Calendar },
  { id: "location", label: "Location", icon: MapPin },
  { id: "registration", label: "Registration", icon: Users },
  { id: "custom_fields", label: "Custom Fields", icon: ListPlus },
  { id: "hosts_speakers", label: "Hosts & Speakers", icon: Mic },
  { id: "policies", label: "Policies", icon: FileText },
];

type CustomField = { id: string; label: string; type: string; required: boolean; options: string };
type TicketType = { id: string; name: string; price: string; quantity: string; unlimited: boolean; hasRegistrationsOrPayments?: boolean };
type ImageState = { file: File | null; preview: string | null };
type Speaker = { id: string; name: string; subtext: string; imageFile: File | null; imageUrl: string };
type Member = { id: string; name: string; avatar_url?: string };

function TabSwitcher({ options, value, onChange }: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Tabs value={value} onValueChange={onChange} className="w-full">
      <TabsList className="w-full flex bg-[#F5F5F7] p-1 rounded-xl">
        {options.map(opt => (
          <TabsTrigger key={opt.value} value={opt.value} className="flex-1 rounded-[10px] text-[13px] font-semibold data-[state=active]:bg-white data-[state=active]:text-[#111111] data-[state=active]:shadow-sm text-[#6E6E73] hover:text-[#111111] transition-all duration-200">
            {opt.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

function TagInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [input, setInput] = useState("");

  const addTag = (raw: string) => {
    const parts = raw.split(",").map(t => t.trim()).filter(Boolean);
    const next = [...new Set([...value, ...parts])].slice(0, 6);
    onChange(next);
    setInput("");
  };

  const handleKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (input.trim()) addTag(input);
    }
    if (e.key === "Backspace" && input === "" && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  const handleBlur = () => { if (input.trim()) addTag(input); };

  return (
    <div className="flex items-center gap-2 h-[46px] overflow-x-auto scrollbar-hide px-3 py-2 rounded-xl border border-[#E5E5EA] bg-white focus-within:border-[#cfe467] focus-within:ring-2 focus-within:ring-[#cfe467]/20 transition-all cursor-text whitespace-nowrap" onClick={() => { }}>
      {value.map((tag, i) => (
        <span key={i} className="inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F5F5F7] text-[#111111] text-[12px] font-semibold border border-[#E5E5EA]">
          {tag}
          <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="text-[#6E6E73] hover:text-[#111111]">
            <X size={11} />
          </button>
        </span>
      ))}
      {value.length < 6 && (
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKey}
          onBlur={handleBlur}
          placeholder={value.length === 0 ? "Type a tag and press Enter or comma…" : "Add more…"}
          className="flex-1 min-w-[120px] text-[14px] text-[#111111] placeholder:text-[#9E9EA7] bg-transparent outline-none"
        />
      )}
    </div>
  );
}

function CustomSelect({ options, value, onChange, placeholder }: {
  options: { value: string; label: string }[] | string[];
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const normalizedOptions = options.map(o =>
    typeof o === "string" ? { value: o, label: o } : o
  );
  const selected = normalizedOptions.find(o => o.value === value);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#E5E5EA] bg-white text-[14px] text-[#111111] focus:outline-none focus:border-[#cfe467] focus:ring-2 focus:ring-[#cfe467]/20 transition-all"
      >
        <span className={selected ? "text-[#111111]" : "text-[#9E9EA7]"}>
          {selected?.label ?? placeholder ?? "Select…"}
        </span>
        <ChevronDown size={15} className={`text-[#6E6E73] transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute z-50 left-0 right-0 mt-1.5 bg-white border border-[#E5E5EA] rounded-xl shadow-lg overflow-hidden">
          {normalizedOptions.map(opt => (
            <button
              key={opt.value}
              type="button"
              onClick={() => { onChange(opt.value); setOpen(false); }}
              className={`w-full flex items-center justify-between px-4 py-2.5 text-[14px] transition-colors hover:bg-[#F5F5F7] ${value === opt.value ? "text-[#111111] font-semibold" : "text-[#6E6E73]"}`}
            >
              {opt.label}
              {value === opt.value && <Check size={14} className="text-[#111111]" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SectionCard({ id, title, action, children }: { id: string; title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div id={id} className="bg-white rounded-[20px] border border-[#E5E5EA] scroll-mt-24 flex flex-col">
      <div className="px-6 py-4 border-b border-[#E5E5EA] rounded-t-[20px] flex items-center justify-between gap-4">
        <h2 className="text-[15px] font-bold text-[#111111]">{title}</h2>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="p-6 flex flex-col gap-5 rounded-b-[20px]">{children}</div>
    </div>
  );
}

function FormInput({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 mb-2">
        <label className="text-[13px] font-semibold text-[#111111]">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
        {hint && (
          <div className="group relative flex items-center justify-center cursor-help">
            <Info size={13} className="text-[#9E9EA7] hover:text-[#111111] transition-colors" strokeWidth={2} />
            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max max-w-[200px] px-2.5 py-1.5 bg-[#111111] text-white text-[11px] font-medium rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
              {hint}
            </span>
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

function cleanDateStr(d?: string | null): string {
  if (!d) return "";
  return d.includes("T") ? d.split("T")[0] : d.slice(0, 10);
}

function cleanTimeStr(t?: string | null): string {
  if (!t) return "";
  return t.slice(0, 5);
}
const safeDate = (val?: string) => {
  if (!val) return undefined;
  const s = val.includes("T") ? val.split("T")[0] : val.slice(0, 10);
  const d = new Date(s + "T12:00:00Z");
  return isNaN(d.getTime()) ? undefined : d;
};

const inputCls = "w-full px-4 py-2.5 rounded-xl border border-[#E5E5EA] bg-white text-[14px] text-[#111111] placeholder:text-[#9E9EA7] focus:outline-none focus:border-[#cfe467] focus:ring-2 focus:ring-[#cfe467]/20 transition-all";

export function EventEditClient({ basePath = "/dashboard/events" }: { basePath?: string }) {
  const router = useRouter();
  const params = useParams();
  const eventId = params.id as string;
  const [loading, setLoading] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [error, setError] = useState("");
  const [activeSection, setActiveSection] = useState("basic");

  const sectionIds = SECTIONS.map(s => s.id);
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    const observers: IntersectionObserver[] = [];
    const sectionMap: Record<string, boolean> = {};

    sectionIds.forEach(id => {
      const el = sectionRefs.current[id];
      if (!el) return;
      const obs = new IntersectionObserver(
        ([entry]) => {
          sectionMap[id] = entry.isIntersecting;
          const first = sectionIds.find(sid => sectionMap[sid]);
          if (first) setActiveSection(first);
        },
        { rootMargin: "-20% 0px -40% 0px", threshold: 0 }
      );
      obs.observe(el);
      observers.push(obs);
    });

    return () => observers.forEach(o => o.disconnect());
  }, []);

  const scrollTo = (id: string) => {
    sectionRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const [hosts, setHosts] = useState<string[]>([]);
  const [tempHosts, setTempHosts] = useState<string[]>([]);
  const [hostModalOpen, setHostModalOpen] = useState(false);
  const [hostSearch, setHostSearch] = useState("");
  const [speakers, setSpeakers] = useState<Speaker[]>([]);
  const [availableMembers, setAvailableMembers] = useState<Member[]>([]);
  const [isUnlimitedCapacity, setIsUnlimitedCapacity] = useState(true);

  useEffect(() => {
    if (!eventId) return;
    async function fetchMembers() {
      try {
        const data = await api.org.getEventRoles(eventId);
        setAvailableMembers(data.availableMembers.map(m => ({
          id: m.userId,
          name: m.name || m.email || "Member",
          avatar_url: m.avatarUrl || undefined,
        })));
      } catch {
        // Ignore if event roles cannot be loaded for non-owner editors
      }
    }
    fetchMembers();
  }, [eventId]);

  const [banner, setBanner] = useState<ImageState>({ file: null, preview: null });
  const [poster, setPoster] = useState<ImageState>({ file: null, preview: null });

  const [tags, setTags] = useState<string[]>([]);
  const [form, setForm] = useState({
    title: "", tagline: "", description: "", category: "General",
    startDate: "", startTime: "", endDate: "", endTime: "",
    locationType: "physical",
    venue: "", locationLink: "", city: "",
    meetingLink: "", platform: "",
    price: "free", capacity: "", approvalRequired: "false", registrationDeadline: "", registrationEndTime: "",
    cancellationPolicy: "", refundPolicy: "", photographyPolicy: "",
    visibility: "public",
    isTeamEvent: "false", teamMinSize: "1", teamMaxSize: "1"
  });
  const set = (key: string, val: any) => setForm(f => ({ ...f, [key]: val }));

  const [tickets, setTickets] = useState<TicketType[]>([]);
  const [ticketModalOpen, setTicketModalOpen] = useState(false);
  const [editingTicket, setEditingTicket] = useState<TicketType | null>(null);
  const saveTicket = (saved: TicketType) => {
    setTickets(prev =>
      prev.some(t => t.id === saved.id)
        ? prev.map(t => (t.id === saved.id ? saved : t))
        : [...prev, saved]
    );
    setTicketModalOpen(false);
    setEditingTicket(null);
  };
  const removeTicket = (id: string) => setTickets(t => t.filter(tt => tt.id !== id));

  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [fieldModalOpen, setFieldModalOpen] = useState(false);
  const [editingField, setEditingField] = useState<CustomField | null>(null);
  const saveCustomField = (saved: CustomField) => {
    setCustomFields(prev =>
      prev.some(f => f.id === saved.id)
        ? prev.map(f => (f.id === saved.id ? saved : f))
        : [...prev, saved]
    );
    setFieldModalOpen(false);
    setEditingField(null);
  };
  const removeField = (id: string) => setCustomFields(f => f.filter(ff => ff.id !== id));

  const toggleHost = (memberId: string) => {
    setHosts(prev => prev.includes(memberId) ? prev.filter(id => id !== memberId) : [...prev, memberId]);
  };

  const toggleTempHost = (memberId: string) => {
    setTempHosts(prev => prev.includes(memberId) ? prev.filter(id => id !== memberId) : [...prev, memberId]);
  };

  const addSpeaker = () => setSpeakers(s => [...s, { id: crypto.randomUUID(), name: "", subtext: "", imageFile: null, imageUrl: "" }]);
  const updateSpeaker = (id: string, key: keyof Speaker, val: string) =>
    setSpeakers(s => s.map(ss => ss.id === id ? { ...ss, [key]: val } : ss));
  const removeSpeaker = (id: string) => setSpeakers(s => s.filter(ss => ss.id !== id));
  const handleSpeakerImage = (id: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const err = validateImageFile(file, {
      maxBytes: IMAGE_PRESETS.speakerAvatar.maxBytes,
      label: IMAGE_PRESETS.speakerAvatar.label,
    });
    if (err) {
      setError(err);
      return;
    }
    setError("");
    const url = URL.createObjectURL(file);
    setSpeakers(s => s.map(ss => ss.id === id ? { ...ss, imageFile: file, imageUrl: url } : ss));
  };

  const uploadImageKey = async (
    file: File,
    preset: { maxBytes: number; maxWidth: number; maxHeight: number; label: string }
  ): Promise<string> => {
    return uploadImageAsset({
      targetType: "event_image",
      file,
      maxBytes: preset.maxBytes,
      label: preset.label,
      optimize: {
        maxWidth: preset.maxWidth,
        maxHeight: preset.maxHeight,
      },
    });
  };

  useEffect(() => {
    if (!eventId) return;
    async function loadEvent() {
      try {
        const data = await api.events.getForOrg(eventId);

        setForm({
          title: data.title || "",
          tagline: data.tagline || "",
          description: data.description || "",
          category: data.category || "General",
          startDate: cleanDateStr(data.date),
          startTime: cleanTimeStr(data.time),
          endDate: cleanDateStr(data.endDate),
          endTime: cleanTimeStr(data.endTime),
          locationType: data.locationType || "physical",
          venue: data.venue || "",
          locationLink: data.locationLink || "",
          city: data.city || "",
          meetingLink: data.meetingLink || "",
          platform: data.platform || "",
          price: data.price || "free",
          capacity: data.seats ? data.seats.toString() : "",
          approvalRequired: data.approvalRequired ? "true" : "false",
          registrationDeadline: cleanDateStr(data.registrationDeadline),
          registrationEndTime: cleanTimeStr(data.registrationEndTime),
          cancellationPolicy: data.cancellationPolicy || "",
          refundPolicy: data.refundPolicy || "",
          photographyPolicy: data.photographyPolicy || "",
          visibility: data.visibility || "public",
          isTeamEvent: data.isTeamEvent ? "true" : "false",
          teamMinSize: data.teamMinSize ? data.teamMinSize.toString() : "1",
          teamMaxSize: data.teamMaxSize ? data.teamMaxSize.toString() : "1",
        });
        setIsUnlimitedCapacity(data.seats === null || data.seats === undefined);
        if (data.image) setBanner({ file: null, preview: data.image });
        if (data.posterImage) setPoster({ file: null, preview: data.posterImage });
        if (data.tags) setTags(data.tags);
        if (data.hosts) setHosts(data.hosts.map(h => typeof h === "string" ? h : h.id));
        if (data.ticketTypes) {
          setTickets(data.ticketTypes.map((t: any) => ({
            id: t.id || Date.now().toString(),
            name: t.name || "",
            price: t.price?.toString() || "0",
            quantity: t.quantity !== null && t.quantity !== undefined ? t.quantity.toString() : "",
            unlimited: t.quantity === null || t.quantity === undefined || Boolean(t.unlimited),
            hasRegistrationsOrPayments: Boolean(t.hasRegistrationsOrPayments),
          })));
        }
        if (data.customFields) {
          setCustomFields(data.customFields.map((f: any) => ({
            id: f.id || crypto.randomUUID(),
            label: f.label || "",
            type: f.type || "text",
            required: Boolean(f.required),
            options: f.options || "",
          })));
        }
        if (data.speakers) {
          setSpeakers(data.speakers.map((s: any) => ({
            id: s.id || crypto.randomUUID(),
            name: s.name || "",
            subtext: s.subtext || "",
            imageFile: null,
            imageUrl: s.imageUrl || "",
          })));
        }
        setIsDataLoaded(true);
      } catch (err: any) {
        setError(getErrorMessage(err, "Failed to load event data"));
      }
    }
    loadEvent();
  }, [eventId]);

  const handleSubmit = async (isDraft = false) => {
    if (isDraft) setSavingDraft(true); else setLoading(true);
    setError("");
    try {
      if (!form.title.trim()) throw new Error("Event Title is required.");
      if (!form.description.trim()) throw new Error("Description is required.");
      if (!form.startDate) throw new Error("Start Date is required.");
      if (!form.startTime) throw new Error("Start Time is required.");
      if (!form.endDate) throw new Error("End Date is required.");
      if (!form.endTime) throw new Error("End Time is required.");
      if ((form.locationType === "physical" || form.locationType === "hybrid") && !form.venue.trim()) {
        throw new Error("Venue Name is required.");
      }
      if (!banner.file && !banner.preview) throw new Error("A Banner image is required.");
      if (!poster.file && !poster.preview) throw new Error("A Poster image is required.");

      const validFields = customFields
        .filter(f => f.label.trim())
        .map(f => ({
          id: f.id || crypto.randomUUID(),
          label: f.label.trim(),
          type: f.type || "text",
          required: Boolean(f.required),
          options: f.options?.trim() ? f.options.trim() : undefined,
        }));

      if (form.isTeamEvent === "true") {
        const minSize = Math.max(1, parseInt(form.teamMinSize, 10) || 1);
        const maxSize = Math.max(1, parseInt(form.teamMaxSize, 10) || 1);
        if (maxSize < minSize) {
          throw new Error("Max Team Size must be greater than or equal to Min Team Size.");
        }
      }

      if (form.price === "paid" && tickets.filter(t => t.name.trim()).length === 0) {
        throw new Error("You must add at least one ticket type for a paid event.");
      }

      if (hosts.length === 0) {
        throw new Error("You must select at least one host for the event.");
      }

      if (form.startDate && form.endDate) {
        if (form.endDate < form.startDate) {
          throw new Error("End date must be on or after the start date.");
        }
        if (form.endDate === form.startDate && form.startTime && form.endTime) {
          if (form.endTime <= form.startTime) {
            throw new Error("End time must be after the start time.");
          }
        }
      }

      if (form.startDate && form.registrationDeadline) {
        const effectiveEndDate = form.endDate || form.startDate;
        const effectiveEndTime = form.endTime || "23:59";
        const eventStartDateTimeStr = `${form.startDate}T${form.startTime ? (form.startTime.length === 5 ? `${form.startTime}:00` : form.startTime) : "00:00:00"}`;
        const eventEndDateTimeStr = `${effectiveEndDate}T${effectiveEndTime.length === 5 ? `${effectiveEndTime}:00` : effectiveEndTime}`;
        const regEndDateTimeStr = `${form.registrationDeadline}T${form.registrationEndTime ? (form.registrationEndTime.length === 5 ? `${form.registrationEndTime}:00` : form.registrationEndTime) : "23:59:59"}`;

        if (new Date(regEndDateTimeStr).getTime() < new Date(eventStartDateTimeStr).getTime() || new Date(regEndDateTimeStr).getTime() > new Date(eventEndDateTimeStr).getTime()) {
          throw new Error("Registration deadline must be between the event start date and end date.");
        }
      }

      if (form.price === "paid") {
        if (!form.cancellationPolicy.trim() || !form.refundPolicy.trim()) {
          throw new Error("Cancellation and Refund policies are required for paid events.");
        }
      }

      let bannerKey: string | undefined = undefined;
      if (banner.file) {
        bannerKey = await uploadImageKey(banner.file, IMAGE_PRESETS.eventBanner);
      }
      let posterKey: string | undefined = undefined;
      if (poster.file) {
        posterKey = await uploadImageKey(poster.file, IMAGE_PRESETS.eventPoster);
      }

      const uploadedSpeakers = await Promise.all(
        speakers
          .filter(s => s.name.trim())
          .map(async (s) => {
            if (s.imageFile) {
              const key = await uploadImageKey(s.imageFile, IMAGE_PRESETS.speakerAvatar);
              return { id: s.id || crypto.randomUUID(), name: s.name.trim(), subtext: s.subtext?.trim() || undefined, imageUrl: key };
            }
            return { id: s.id || crypto.randomUUID(), name: s.name.trim(), subtext: s.subtext?.trim() || undefined, imageUrl: s.imageUrl || undefined };
          })
      );

      const isUUID = (str?: string) => !!str && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);
      const formattedTickets = form.price === "paid" ? tickets.filter(t => t.name.trim()).map(t => {
        const parsedQty = t.quantity !== "" ? parseInt(t.quantity, 10) : NaN;
        return {
          id: isUUID(t.id) ? t.id : undefined,
          name: t.name.trim(),
          price: Math.max(0, parseFloat(t.price) || 0),
          quantity: t.unlimited ? null : (!isNaN(parsedQty) && parsedQty >= 0 ? parsedQty : null),
          unlimited: t.unlimited,
        };
      }) : [];

      const parsedCapacity = form.capacity !== "" ? parseInt(form.capacity, 10) : NaN;

      await api.events.update(eventId, {
        title: form.title.trim(),
        tagline: form.tagline.trim() ? form.tagline.trim() : null,
        description: form.description.trim(),
        category: form.category || "General",
        tags,
        hosts: [...new Set(hosts.filter(Boolean))],
        speakers: uploadedSpeakers,
        ...(bannerKey ? { imageKey: bannerKey } : {}),
        ...(posterKey ? { posterImageKey: posterKey } : {}),
        date: form.startDate,
        time: form.startTime ? form.startTime : null,
        endDate: form.endDate ? form.endDate : null,
        endTime: form.endTime ? form.endTime : null,
        venue: form.venue.trim() ? form.venue.trim() : null,
        locationLink: form.locationLink.trim() ? form.locationLink.trim() : null,
        city: form.city.trim() ? form.city.trim() : null,
        locationType: form.locationType as any,
        meetingLink: form.meetingLink.trim() ? form.meetingLink.trim() : null,
        platform: form.platform ? form.platform : null,
        price: form.price as any,
        capacity: isUnlimitedCapacity ? null : (!isNaN(parsedCapacity) && parsedCapacity > 0 ? parsedCapacity : null),
        approvalRequired: form.price === "paid" ? true : form.approvalRequired === "true",
        registrationDeadline: form.registrationDeadline ? form.registrationDeadline : null,
        registrationEndTime: form.registrationEndTime ? form.registrationEndTime.slice(0, 5) : null,
        cancellationPolicy: form.cancellationPolicy.trim() ? form.cancellationPolicy.trim() : null,
        refundPolicy: form.refundPolicy.trim() ? form.refundPolicy.trim() : null,
        photographyPolicy: form.photographyPolicy.trim() ? form.photographyPolicy.trim() : null,
        visibility: form.visibility as any,
        customFields: validFields as any,
        isTeamEvent: form.isTeamEvent === "true",
        teamMinSize: Math.max(1, parseInt(form.teamMinSize, 10) || 1),
        teamMaxSize: Math.max(1, parseInt(form.teamMaxSize, 10) || 1),
        tickets: formattedTickets,
        isDraft,
      });

      router.push(`${basePath}/${eventId}`);
      router.refresh();
    } catch (err: any) {
      setError(getErrorMessage(err, "Failed to save event edits"));
    } finally {
      setLoading(false);
      setSavingDraft(false);
    }
  };

  if (!isDataLoaded) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 size={32} className="animate-spin text-[#cfe467]" />
      </div>
    );
  }

  return (
    <div className="flex gap-6 max-w-6xl mx-auto pb-20">
      {/* Sticky Section Nav */}
      <aside className="hidden lg:block w-52 shrink-0">
        <div className="sticky top-20 bg-white rounded-[20px] border border-[#E5E5EA] p-2 flex flex-col gap-0.5">
          {SECTIONS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => scrollTo(id)}
              className={`flex items-center px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all text-left ${activeSection === id ? "text-[#111111] shadow-sm" : "text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7]"
                }`}
              style={activeSection === id ? { background: "linear-gradient(135deg, #cfe467 0%, #c8de58 100%)" } : {}}
            >
              {label}
            </button>
          ))}
        </div>
      </aside>

      {/* Form */}
      <div className="flex-1 min-w-0 flex flex-col gap-5">
        {/* Form Content */}

        {/* 1. Basic Info */}
        <div ref={el => { sectionRefs.current["basic"] = el; }} className="scroll-mt-24">
          <SectionCard id="basic" title="Basic Information">
            <FormInput label="Event Title" required>
              <input className={inputCls} placeholder="e.g. Annual Tech Hackathon 2026" value={form.title} onChange={e => set("title", e.target.value)} required />
            </FormInput>
            <FormInput label="Description" required>
              <textarea className={`${inputCls} resize-none`} rows={5} placeholder="Describe your event in detail…" value={form.description} onChange={e => set("description", e.target.value)} required />
            </FormInput>
            <div className="grid grid-cols-2 gap-4">
              <FormInput label="Category">
                <CustomSelect options={CATEGORIES} value={form.category} onChange={v => set("category", v)} />
              </FormInput>
              <FormInput label="Tags">
                <TagInput value={tags} onChange={setTags} />
              </FormInput>
            </div>
            <FormInput label="Visibility">
              <TabSwitcher
                options={[{ value: "public", label: "Public" }, { value: "unlisted", label: "Unlisted" }, { value: "private", label: "Private" }]}
                value={form.visibility}
                onChange={v => set("visibility", v)}
              />
            </FormInput>
          </SectionCard>
        </div>

        {/* 2. Cover Media */}
        <div ref={el => { sectionRefs.current["media"] = el; }} id="media" className="scroll-mt-24">
          <SectionCard id="media" title="Cover Media">
            <div className="grid grid-cols-1 sm:grid-cols-[2fr_1fr] gap-6 items-start">
              <ImageUploadZone
                label="Banner Image"
                hint="16:9 · 1920×1080"
                aspectClass="aspect-[16/9]"
                maxBytes={IMAGE_PRESETS.eventBanner.maxBytes}
                value={banner}
                onChange={setBanner}
                crop={{
                  aspectRatio: 16 / 9,
                  targetWidth: 1920,
                  targetHeight: 1080,
                  baseFileName: "event-banner",
                }}
                required
              />
              <ImageUploadZone
                label="Poster Image"
                hint="9:16 · Portrait"
                aspectClass="aspect-[9/16]"
                maxBytes={IMAGE_PRESETS.eventPoster.maxBytes}
                value={poster}
                onChange={setPoster}
                crop={{
                  aspectRatio: 9 / 16,
                  targetWidth: 1080,
                  targetHeight: 1920,
                  baseFileName: "event-poster",
                }}
                required
              />
            </div>
          </SectionCard>
        </div>

        {/* 3. Date & Time */}
        <div ref={el => { sectionRefs.current["datetime"] = el; }} id="datetime" className="scroll-mt-24">
          <SectionCard id="datetime" title="Date & Time">
            <div className="grid grid-cols-2 gap-4">
              <FormInput label="Start Date" required>
                <Popover>
                  <PopoverTrigger className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#E5E5EA] bg-white text-[14px] text-left focus:outline-none focus:border-[#cfe467] focus:ring-2 focus:ring-[#cfe467]/20 transition-all ${!form.startDate ? 'text-[#9E9EA7]' : 'text-[#111111]'}`}>
                    {safeDate(form.startDate) ? format(safeDate(form.startDate)!, "MMM d, yyyy") : <span>Select date</span>}
                    <Calendar size={15} className="text-[#6E6E73]" />
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0 z-[100] bg-white border border-[#E5E5EA] rounded-xl shadow-lg" align="end">
                    <CalendarUI mode="single" selected={safeDate(form.startDate)} onSelect={(d) => set("startDate", d ? format(d, "yyyy-MM-dd") : "")} />
                  </PopoverContent>
                </Popover>
              </FormInput>
              <FormInput label="Start Time" required>
                <input type="time" className={inputCls} value={form.startTime} onChange={e => set("startTime", e.target.value)} required />
              </FormInput>
              <FormInput label="End Date" required>
                <Popover>
                  <PopoverTrigger className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#E5E5EA] bg-white text-[14px] text-left focus:outline-none focus:border-[#cfe467] focus:ring-2 focus:ring-[#cfe467]/20 transition-all ${!form.endDate ? 'text-[#9E9EA7]' : 'text-[#111111]'}`}>
                    {safeDate(form.endDate) ? format(safeDate(form.endDate)!, "MMM d, yyyy") : <span>Select date</span>}
                    <Calendar size={15} className="text-[#6E6E73]" />
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0 z-[100] bg-white border border-[#E5E5EA] rounded-xl shadow-lg" align="end">
                    <CalendarUI mode="single" selected={safeDate(form.endDate)} disabled={(date) => form.startDate ? date < new Date(form.startDate.slice(0, 10) + 'T00:00:00') : false} onSelect={(d) => set("endDate", d ? format(d, "yyyy-MM-dd") : "")} />
                  </PopoverContent>
                </Popover>
              </FormInput>
              <FormInput label="End Time" required>
                <input type="time" className={inputCls} value={form.endTime} onChange={e => set("endTime", e.target.value)} required />
              </FormInput>
            </div>
          </SectionCard>
        </div>

        {/* 4. Location */}
        <div ref={el => { sectionRefs.current["location"] = el; }} id="location" className="scroll-mt-24">
          <SectionCard id="location" title="Location">
            <FormInput label="Event Type">
              <TabSwitcher
                options={[{ value: "physical", label: "In-Person" }, { value: "online", label: "Online" }, { value: "hybrid", label: "Hybrid" }]}
                value={form.locationType}
                onChange={v => set("locationType", v)}
              />
            </FormInput>

            {(form.locationType === "physical" || form.locationType === "hybrid") && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormInput label="Venue Name" required>
                    <input className={inputCls} placeholder="e.g. Main Auditorium" value={form.venue} onChange={e => set("venue", e.target.value)} required />
                  </FormInput>
                  <FormInput label="City">
                    <input className={inputCls} placeholder="City" value={form.city} onChange={e => set("city", e.target.value)} />
                  </FormInput>
                </div>
                <FormInput label="Location Link">
                  <input className={inputCls} placeholder="https://maps.google.com/..." value={form.locationLink} onChange={e => set("locationLink", e.target.value)} />
                </FormInput>
              </div>
            )}

            {(form.locationType === "online" || form.locationType === "hybrid") && (
              <div className="grid grid-cols-2 gap-4">
                <FormInput label="Meeting Link">
                  <input className={inputCls} placeholder="https://meet.google.com/…" value={form.meetingLink} onChange={e => set("meetingLink", e.target.value)} />
                </FormInput>
                <FormInput label="Platform">
                  <CustomSelect
                    options={["Google Meet", "Zoom", "Microsoft Teams", "Discord", "Other"]}
                    value={form.platform}
                    onChange={v => set("platform", v)}
                    placeholder="Select platform"
                  />
                </FormInput>
              </div>
            )}
          </SectionCard>
        </div>

        {/* 5. Registration */}
        <div ref={el => { sectionRefs.current["registration"] = el; }} id="registration" className="scroll-mt-24">
          <SectionCard id="registration" title="Registration & Tickets">
            <div className="grid grid-cols-2 gap-4">
              <FormInput label="Ticket Type">
                <TabSwitcher
                  options={[{ value: "free", label: "Free Event" }, { value: "paid", label: "Paid Event" }]}
                  value={form.price}
                  onChange={v => set("price", v)}
                />
              </FormInput>

              <FormInput label="Event Format">
                <TabSwitcher
                  options={[{ value: "false", label: "Individual Event" }, { value: "true", label: "Team Event" }]}
                  value={form.isTeamEvent}
                  onChange={v => set("isTeamEvent", v)}
                />
              </FormInput>
            </div>

            {form.isTeamEvent === "true" && (
              <div className="grid grid-cols-2 gap-4">
                <FormInput label="Min Team Size" required>
                  <input type="number" min="1" className={inputCls} value={form.teamMinSize} onChange={e => set("teamMinSize", e.target.value)} />
                </FormInput>
                <FormInput label="Max Team Size" required>
                  <input type="number" min="1" className={inputCls} value={form.teamMaxSize} onChange={e => set("teamMaxSize", e.target.value)} />
                </FormInput>
              </div>
            )}

            {form.price === "paid" && (
              <div className="flex flex-col gap-3 pt-2 border-t border-[#F0F0F3]">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[13px] font-semibold text-[#111111]">
                    Ticket Types <span className="text-red-500">*</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTicket(null);
                      setTicketModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1.5 rounded-lg bg-white border border-[#E5E5EA] hover:bg-[#F5F5F7] transition-colors text-[#111111] shrink-0"
                  >
                    <Plus size={12} strokeWidth={2.5} /> Add Ticket
                  </button>
                </div>

                {tickets.length === 0 ? (
                  <p className="text-[12.5px] text-[#9E9EA7] text-center py-4 bg-[#FAFAFB] rounded-xl border border-dashed border-[#E5E5EA]">
                    No ticket types added.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {tickets.map((t) => (
                      <div
                        key={t.id}
                        className="bg-white rounded-xl border border-[#E5E5EA] px-4 py-3 flex items-center justify-between gap-4 hover:border-[#D1D1D6] transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-[14px] font-semibold text-[#111111] truncate">
                              {t.name}
                            </span>
                            <span className="text-[12px] font-semibold text-[#111111] px-2 py-0.5 rounded-md bg-[#F5F5F7]">
                              {Number(t.price) > 0 ? `₹${t.price}` : "Free"}
                            </span>
                          </div>
                          <p className="text-[12px] text-[#6E6E73] mt-0.5">
                            {t.unlimited ? "Unlimited spots" : `${t.quantity || 0} spots`}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTicket(t);
                              setTicketModalOpen(true);
                            }}
                            className="w-8 h-8 rounded-lg text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7] flex items-center justify-center transition-colors"
                            aria-label={`Edit ${t.name}`}
                            title="Edit ticket"
                          >
                            <Pencil size={14} />
                          </button>
                          {t.hasRegistrationsOrPayments ? (
                            <div className="group/del relative inline-flex">
                              <button
                                type="button"
                                disabled
                                className="w-8 h-8 rounded-lg text-[#9E9EA7] opacity-50 cursor-not-allowed flex items-center justify-center"
                                aria-label={`Cannot delete ticket tier '${t.name}' as it has existing registrations or payments`}
                              >
                                <Trash2 size={14} />
                              </button>
                              <span
                                role="tooltip"
                                className="pointer-events-none absolute right-0 bottom-full mb-2 w-60 rounded-lg bg-[#111111] px-2.5 py-1.5 text-[11px] font-medium text-white shadow-md opacity-0 group-hover/del:opacity-100 group-focus-within/del:opacity-100 transition-opacity z-30 leading-snug"
                              >
                                Cannot delete ticket tier &apos;{t.name}&apos; as it has existing registrations or payments
                              </span>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => removeTicket(t.id)}
                              className="w-8 h-8 rounded-lg text-[#6E6E73] hover:text-red-500 hover:bg-red-50 flex items-center justify-center transition-colors"
                              aria-label={`Delete ${t.name}`}
                              title="Delete ticket"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormInput label="Registration Deadline" required>
                <Popover>
                  <PopoverTrigger className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#E5E5EA] bg-white text-[14px] text-left focus:outline-none focus:border-[#cfe467] focus:ring-2 focus:ring-[#cfe467]/20 transition-all ${!form.registrationDeadline ? 'text-[#9E9EA7]' : 'text-[#111111]'}`}>
                    {safeDate(form.registrationDeadline) ? format(safeDate(form.registrationDeadline)!, "MMM d, yyyy") : <span>Select date</span>}
                    <Calendar size={15} className="text-[#6E6E73]" />
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0 z-[100] bg-white border border-[#E5E5EA] rounded-xl shadow-lg" align="end">
                    <CalendarUI mode="single" selected={safeDate(form.registrationDeadline)} disabled={(date) => {
                      if (form.startDate && date < new Date(form.startDate.slice(0, 10) + 'T00:00:00')) return true;
                      const effEnd = form.endDate || form.startDate;
                      if (effEnd && date > new Date(effEnd.slice(0, 10) + 'T23:59:59')) return true;
                      return false;
                    }} onSelect={(d) => set("registrationDeadline", d ? format(d, "yyyy-MM-dd") : "")} />
                  </PopoverContent>
                </Popover>
              </FormInput>

              <FormInput label="Registration Time" required>
                <input type="time" className={inputCls} value={form.registrationEndTime ? form.registrationEndTime.slice(0, 5) : ""} onChange={e => set("registrationEndTime", e.target.value.slice(0, 5))} required />
              </FormInput>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
              <FormInput label="Approval Mode">
                {form.price === "paid" ? (
                  <LockedManualApprovalCard />
                ) : (
                  <TabSwitcher
                    options={[{ value: "false", label: "Auto-Approve" }, { value: "true", label: "Manual Approval" }]}
                    value={form.approvalRequired}
                    onChange={v => set("approvalRequired", v)}
                  />
                )}
              </FormInput>

              <FormInput label="Max Capacity">
                <CapacityInput
                  value={form.capacity}
                  unlimited={isUnlimitedCapacity}
                  onChangeValue={(val) => set("capacity", val)}
                  onToggleUnlimited={(next) => {
                    setIsUnlimitedCapacity(next);
                    if (next) set("capacity", "");
                  }}
                />
              </FormInput>
            </div>

          </SectionCard>
        </div>

        {/* 6. Custom Fields */}
        <div ref={el => { sectionRefs.current["custom_fields"] = el; }} id="custom_fields" className="scroll-mt-24">
          <SectionCard
            id="custom_fields"
            title="Custom Fields"
            action={
              <button
                type="button"
                onClick={() => {
                  setEditingField(null);
                  setFieldModalOpen(true);
                }}
                className="inline-flex shrink-0 items-center gap-1.5 text-[12px] font-semibold px-3 py-1.5 rounded-lg bg-white border border-[#E5E5EA] hover:bg-[#F5F5F7] transition-colors text-[#111111]"
              >
                <Plus size={12} strokeWidth={2.5} /> Add Field
              </button>
            }
          >
            {customFields.length === 0 ? (
              <p className="text-[12.5px] text-[#9E9EA7] text-center py-4 bg-[#FAFAFB] rounded-xl border border-dashed border-[#E5E5EA]">
                No custom fields added.
              </p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {customFields.map((field) => {
                  const typeLabel =
                    EVENT_FIELD_TYPES.find((ft) => ft.value === field.type)?.label || field.type;
                  return (
                    <div
                      key={field.id}
                      className="bg-white rounded-xl border border-[#E5E5EA] px-4 py-3 flex items-center justify-between gap-4 hover:border-[#D1D1D6] transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[14px] font-semibold text-[#111111] truncate">
                            {field.label}
                          </span>
                          <span className="text-[11px] font-medium text-[#6E6E73] px-2 py-0.5 rounded-md bg-[#F5F5F7]">
                            {typeLabel}
                          </span>
                          {field.required && (
                            <span className="text-[11px] font-semibold text-red-600 px-2 py-0.5 rounded-md bg-red-50">
                              Required
                            </span>
                          )}
                        </div>
                        {field.type === "select" && field.options && (
                          <p className="text-[12px] text-[#6E6E73] mt-0.5 truncate">
                            Options: {field.options}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingField(field);
                            setFieldModalOpen(true);
                          }}
                          className="w-8 h-8 rounded-lg text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7] flex items-center justify-center transition-colors"
                          aria-label={`Edit ${field.label}`}
                          title="Edit field"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeField(field.id)}
                          className="w-8 h-8 rounded-lg text-[#6E6E73] hover:text-red-500 hover:bg-red-50 flex items-center justify-center transition-colors"
                          aria-label={`Delete ${field.label}`}
                          title="Delete field"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </div>

        {/* 6.5 Hosts & Speakers */}
        <div ref={el => { sectionRefs.current["hosts_speakers"] = el; }} id="hosts_speakers" className="scroll-mt-24">
          <SectionCard
            id="hosts_speakers"
            title="Hosts & Speakers"
          >
            <div className="flex flex-col gap-6">

              {/* Hosts */}
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-semibold text-[#111111]">Hosts</p>
                  <button
                    type="button"
                    onClick={() => {
                      setTempHosts([...hosts]);
                      setHostModalOpen(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 text-[12px] font-semibold px-3 py-1.5 rounded-lg bg-white border border-[#E5E5EA] hover:bg-[#F5F5F7] transition-colors text-[#111111]"
                  >
                    <Plus size={12} strokeWidth={2.5} /> Add Host
                  </button>
                </div>

                {hosts.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {availableMembers.filter(m => hosts.includes(m.id)).map(member => (
                      <div key={member.id} className="flex items-center justify-between p-3 rounded-xl border border-[#E5E5EA] bg-white">
                        <div className="flex items-center gap-3">
                          {member.avatar_url ? (
                            <img src={member.avatar_url} alt={member.name} className="w-8 h-8 rounded-full object-cover" />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-[#F5F5F7] flex items-center justify-center text-xs font-bold text-[#6E6E73] border border-[#E5E5EA]">
                              {member.name.substring(0, 2).toUpperCase()}
                            </div>
                          )}
                          <span className="text-[14px] text-[#111111] font-medium">{member.name}</span>
                        </div>
                        <button type="button" onClick={() => toggleHost(member.id)} className="text-[#6E6E73] hover:text-red-500 transition-colors">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[12.5px] text-[#9E9EA7] text-center py-4 bg-[#FAFAFB] rounded-xl border border-dashed border-[#E5E5EA]">
                    No hosts selected.
                  </p>
                )}
              </div>

              {/* Speakers */}
              <div className="pt-5 border-t border-[#F0F0F3] flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-semibold text-[#111111]">External Speakers</p>
                  <button type="button" onClick={addSpeaker} className="inline-flex shrink-0 items-center gap-1.5 text-[12px] font-semibold px-3 py-1.5 rounded-lg bg-white border border-[#E5E5EA] hover:bg-[#F5F5F7] transition-colors text-[#111111]">
                    <Plus size={12} strokeWidth={2.5} /> Add Speaker
                  </button>
                </div>
                {speakers.length === 0 && (
                  <p className="text-[12.5px] text-[#9E9EA7] text-center py-4 bg-[#FAFAFB] rounded-xl border border-dashed border-[#E5E5EA]">
                    No speakers added.
                  </p>
                )}
                {speakers.map((s, i) => (
                  <div key={s.id} className="bg-white rounded-xl border border-[#E5E5EA] p-4 flex flex-col gap-4 hover:border-[#D1D1D6] transition-colors">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-bold text-[#6E6E73]">Speaker {i + 1}</span>
                      <button type="button" onClick={() => removeSpeaker(s.id)} className="text-[#6E6E73] hover:text-red-500 transition-colors"><Trash2 size={14} /></button>
                    </div>

                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
                      <div className="shrink-0 flex flex-col gap-2">
                        <label className="relative w-20 h-20 rounded-full bg-[#F5F5F7] border border-[#E5E5EA] flex items-center justify-center cursor-pointer overflow-hidden hover:bg-[#EBEBEF] transition-colors group mx-auto sm:mx-0">
                          <input type="file" accept={IMAGE_ACCEPT} className="hidden" onChange={e => handleSpeakerImage(s.id, e)} />
                          {s.imageUrl ? (
                            <img src={s.imageUrl} alt="preview" className="w-full h-full object-cover" />
                          ) : (
                            <ImageIcon size={24} className="text-[#9E9EA7]" />
                          )}
                          <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                            <Upload size={18} className="text-white" />
                          </div>
                        </label>
                      </div>

                      <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <FormInput label="Name">
                          <input className={inputCls} placeholder="e.g. Jane Doe" value={s.name} onChange={e => updateSpeaker(s.id, "name", e.target.value)} />
                        </FormInput>
                        <FormInput label="Role / Subtext">
                          <input className={inputCls} placeholder="e.g. Keynote Speaker" value={s.subtext} onChange={e => updateSpeaker(s.id, "subtext", e.target.value)} />
                        </FormInput>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

            </div>
          </SectionCard>
        </div>

        {/* 7. Policies */}
        <div ref={el => { sectionRefs.current["policies"] = el; }} id="policies" className="scroll-mt-24">
          <SectionCard id="policies" title="Policies">
            <FormInput label="Cancellation Policy" required={form.price === "paid"}>
              <textarea className={`${inputCls} resize-none`} rows={3} placeholder="Describe your cancellation policy…" value={form.cancellationPolicy} onChange={e => set("cancellationPolicy", e.target.value)} />
            </FormInput>
            <FormInput label="Refund Policy" required={form.price === "paid"}>
              <textarea className={`${inputCls} resize-none`} rows={3} placeholder="Describe your refund policy…" value={form.refundPolicy} onChange={e => set("refundPolicy", e.target.value)} />
            </FormInput>
            <FormInput label="Photography Policy">
              <textarea className={`${inputCls} resize-none`} rows={2} placeholder="e.g. Photography allowed for personal use only." value={form.photographyPolicy} onChange={e => set("photographyPolicy", e.target.value)} />
            </FormInput>
          </SectionCard>
        </div>

        {/* Actions */}
        {error && <div className="p-4 rounded-xl bg-red-50 text-red-600 border border-red-100 text-[13px] font-medium">{error}</div>}
        <div className="flex items-center justify-end gap-3 pt-2 pb-8">
          <button
            type="button"
            onClick={() => handleSubmit(true)}
            disabled={savingDraft || loading}
            className="px-6 py-3 rounded-xl text-[14px] font-semibold text-[#6E6E73] bg-white border border-[#E5E5EA] hover:bg-[#F5F5F7] hover:text-[#111111] transition-all disabled:opacity-50 flex items-center gap-2"
          >
            {savingDraft ? <Loader2 size={15} className="animate-spin" /> : null}
            Save Draft
          </button>
          <button
            type="button"
            onClick={() => handleSubmit(false)}
            disabled={loading || savingDraft}
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-lg text-[14px] font-semibold text-[#111111] transition-all duration-200 hover:opacity-90 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:transform-none disabled:shadow-none disabled:hover:scale-100 disabled:active:scale-100"
            style={{
              background: "#cfe467",
              boxShadow: "0 4px 20px rgba(207,228,103,0.35)",
            }}
          >
            {loading ? <><Loader2 size={15} className="animate-spin" /> Republishing…</> : "Republish Event"}
          </button>
        </div>
      </div>

      {/* Host Modal */}
      {hostModalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm px-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setTempHosts([]);
              setHostModalOpen(false);
            }
          }}
        >
          <div className="bg-white rounded-[20px] w-full max-w-lg p-6 shadow-xl relative animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[80vh]">
            <div className="flex items-start justify-between mb-1">
              <h3 className="text-[18px] font-bold text-[#111111]">Select Hosts</h3>
              <button
                type="button"
                onClick={() => {
                  setTempHosts([]);
                  setHostModalOpen(false);
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#111111] transition-all -mt-1 -mr-1 shrink-0"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-[14px] text-[#6E6E73] mb-4">
              Choose members from your organisation to host this event.
            </p>

            <div className="relative mb-4 shrink-0">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9E9EA7]" />
              <input
                type="text"
                placeholder="Search members by name..."
                value={hostSearch}
                onChange={e => setHostSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 bg-[#F5F5F7] border border-transparent rounded-[12px] text-[14px] text-[#111111] placeholder:text-[#9E9EA7] outline-none focus:bg-white focus:border-[#cfe467] focus:ring-2 focus:ring-[#cfe467]/20 transition-all"
              />
            </div>

            <div className="flex-1 overflow-y-auto min-h-0 mb-6 pr-2">
              <div className="flex flex-col gap-2">
                {availableMembers
                  .filter(m => m.name.toLowerCase().includes(hostSearch.toLowerCase()))
                  .map(member => {
                    const isSelected = tempHosts.includes(member.id);
                    return (
                      <div
                        key={member.id}
                        onClick={() => toggleTempHost(member.id)}
                        className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all ${isSelected ? 'border-[#cfe467] bg-[#cfe467]/10' : 'border-[#E5E5EA] bg-white hover:border-[#D1D1D6]'
                          }`}
                      >
                        <div className="flex items-center gap-3">
                          {member.avatar_url ? (
                            <img src={member.avatar_url} alt={member.name} className="w-10 h-10 rounded-full object-cover" />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-[#F5F5F7] flex items-center justify-center text-[13px] font-bold text-[#6E6E73] border border-[#E5E5EA]">
                              {member.name.substring(0, 2).toUpperCase()}
                            </div>
                          )}
                          <span className="text-[14px] text-[#111111] font-bold">{member.name}</span>
                        </div>
                        <div className={`w-5 h-5 rounded-full flex items-center justify-center border transition-all ${isSelected ? 'border-[#cfe467] bg-[#cfe467] text-[#111111]' : 'border-[#D1D1D6] bg-white text-transparent'
                          }`}>
                          <Check size={12} strokeWidth={3} />
                        </div>
                      </div>
                    );
                  })}
                {availableMembers.filter(m => m.name.toLowerCase().includes(hostSearch.toLowerCase())).length === 0 && (
                  <p className="text-[12px] text-[#6E6E73] p-4 bg-[#F9F9FB] rounded-xl border border-[#E5E5EA] text-center">
                    {availableMembers.length === 0 ? "No members found in your organisation." : "No members match your search."}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 shrink-0 pt-4 border-t border-[#E5E5EA]">
              <button
                onClick={() => {
                  setTempHosts([]);
                  setHostModalOpen(false);
                }}
                className="px-6 py-2.5 rounded-[10px] text-[14px] font-semibold text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setHosts([...tempHosts]);
                  setHostModalOpen(false);
                }}
                className="px-6 py-2.5 rounded-[10px] text-[14px] font-semibold text-[#111111] bg-[#cfe467] hover:opacity-90 transition-opacity"
              >
                Save Selection
              </button>
            </div>
          </div>
        </div>
      )}
      <TicketFormModal
        key={editingTicket ? `ticket-edit-${editingTicket.id}` : ticketModalOpen ? "ticket-new" : "ticket-closed"}
        open={ticketModalOpen}
        initialTicket={editingTicket}
        onClose={() => {
          setTicketModalOpen(false);
          setEditingTicket(null);
        }}
        onSave={saveTicket}
      />

      <CustomFieldFormModal
        key={editingField ? `field-edit-${editingField.id}` : fieldModalOpen ? "field-new" : "field-closed"}
        open={fieldModalOpen}
        initialField={editingField}
        onClose={() => {
          setFieldModalOpen(false);
          setEditingField(null);
        }}
        onSave={saveCustomField}
      />
    </div>
  );
}
