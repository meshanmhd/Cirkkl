"use client";

import { useState, useRef, useEffect } from "react";
import {
  UserRound,
  CircleUserRound,
  Ticket,
  UsersRound,
  AtSign,
  Mail,
  Phone,
  MapPin,
  Camera,
  Calendar,
  Loader2,
  X,
  GraduationCap,
  BookOpen,
  Layers,
  CalendarRange,
  FileText,
  Sparkles,
  Upload,
  ArrowUpRight,
  Info,
  QrCode,
} from "lucide-react";
import { format } from "date-fns";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select as ShadcnSelect,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar as CalendarUI } from "@/components/ui/calendar";
import { ImageCropModal } from "@/components/ui/image-crop-modal";
import { DigitalPassDialog } from "@/components/ui/DigitalPassDialog";
import { api, getErrorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth/context";
import type { UpdateProfileInput } from "@cirkkl/contracts";
import {
  IMAGE_ACCEPT,
  IMAGE_PRESETS,
  uploadImageAsset,
  validateImageFile,
} from "@/lib/image-upload";
import { CountryDropdown, StateDropdown } from "@/components/ui/country-dropdown";
import { PhoneInput } from "@/components/ui/phone-input";
import { CollegeDropdown } from "@/components/ui/college-dropdown";
import ProfileCommunitiesSection from "@/components/community/ProfileCommunitiesSection";
import ProfileActivitiesSection from "@/components/ProfileActivitiesSection";
import { Country, State } from "country-state-city";
import { isValidPhoneNumber } from "libphonenumber-js";

const SECTIONS = [
  { id: "profile", label: "My Profile", icon: CircleUserRound },
  { id: "activity", label: "Activities", icon: Ticket },
  { id: "communities", label: "Communities", icon: UsersRound },
];

const MODAL_SECTIONS = [
  { id: "basic", label: "Basic Profile", icon: CircleUserRound },
  { id: "academics", label: "Academics", icon: GraduationCap },
  { id: "contact", label: "Contact & Links", icon: AtSign },
] as const;

type ModalSectionId = (typeof MODAL_SECTIONS)[number]["id"];

interface ImageUploadState {
  file: File | null;
  preview: string | null;
  removed: boolean;
}

interface ProfileRecord {
  id?: string;
  email?: string | null;
  qr_id?: string | null;
  full_name?: string | null;
  bio?: string | null;
  date_of_birth?: string | null;
  gender?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  pincode?: string | null;
  college_name?: string | null;
  department?: string | null;
  semester?: string | null;
  admission_year?: string | null;
  graduation_year?: string | null;
  phone?: string | null;
  alternate_email?: string | null;
  whatsapp?: string | null;
  linkedin?: string | null;
  github?: string | null;
  avatar_url?: string | null;
  banner_url?: string | null;
  is_profile_completed?: boolean;
}

function getInitials(name?: string | null) {
  if (!name) return "?";
  return name
    .split(" ")
    .map((n: string) => n[0])
    .join("")
    .toUpperCase()
    .substring(0, 2);
}

function normalizeUrl(url?: string | null) {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function parseDobDate(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? new Date(`${trimmed}T12:00:00Z`)
    : new Date(trimmed);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function BlankPlaceholder({ width = "w-28" }: { width?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-3.5 ${width} rounded-md bg-[#EFEFF2] align-middle`}
    />
  );
}

function InfoTooltip({ text }: { text: string }) {
  return (
    <span className="relative inline-flex items-center group/info">
      <Info size={13} className="text-[#9E9EA7] hover:text-[#6E6E73] cursor-help" />
      <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 px-2.5 py-1 rounded-md bg-[#111111] text-white text-[11px] font-medium whitespace-nowrap opacity-0 group-hover/info:opacity-100 transition-opacity duration-150 shadow-sm z-30">
        {text}
      </span>
    </span>
  );
}

function SectionCard({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-[20px] border border-[#E5E5EA]">
      <div className="px-6 py-4 border-b border-[#E5E5EA] flex items-center justify-between gap-4">
        <h2 className="text-[15px] font-bold text-[#111111]">{title}</h2>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="p-6 flex flex-col gap-5">{children}</div>
    </div>
  );
}

function DetailItem({
  icon: Icon,
  label,
  value,
}: {
  icon?: React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;
  label: string;
  value?: string | null;
}) {
  return (
    <div className="flex items-start gap-3">
      {Icon && (
        <div className="w-9 h-9 rounded-[10px] border border-[#E5E5EA] bg-[#FAFAFB] flex items-center justify-center shrink-0 mt-0.5">
          <Icon size={15} className="text-[#6E6E73]" strokeWidth={1.75} />
        </div>
      )}
      <div className="flex flex-col gap-1 min-w-0">
        <p className="text-[12px] font-semibold text-[#6E6E73]">{label}</p>
        <p className="text-[14px] font-medium text-[#111111] break-words">
          {value ? value : <BlankPlaceholder />}
        </p>
      </div>
    </div>
  );
}

function TwoCol({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">{children}</div>;
}

function GroupDivider({ label }: { label: string }) {
  return (
    <h3 className="text-[12px] font-bold uppercase tracking-wider text-[#6E6E73] border-b border-[#E5E5EA] pb-2">
      {label}
    </h3>
  );
}

function InputField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  required,
  min,
  max,
}: {
  label: React.ReactNode;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  required?: boolean;
  min?: string;
  max?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-medium text-[#111111]">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <Input
        type={type}
        value={value}
        onChange={(e) => {
          if (type === "number" && max && e.target.value.length > max.length) {
            e.target.value = e.target.value.slice(0, max.length);
          }
          onChange(e.target.value);
        }}
        placeholder={placeholder}
        required={required}
        min={min}
        max={max}
        className="h-12 px-4 rounded-xl border-[#E5E5EA] shadow-none focus-visible:ring-0 focus-visible:border-[#9E9EA7]"
      />
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  required,
}: {
  label: React.ReactNode;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  required?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label className="text-sm font-medium text-[#111111]">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <ShadcnSelect
        value={value || "unspecified"}
        onValueChange={(v) => onChange(v === "unspecified" ? "" : (v as string))}
        required={required}
      >
        <SelectTrigger className="h-12 px-4 rounded-xl border-[#E5E5EA] shadow-none focus:ring-0 focus:border-[#9E9EA7] bg-white text-sm text-[#111111]">
          <SelectValue placeholder="Not specified" />
        </SelectTrigger>
        <SelectContent className="rounded-xl border-[#E5E5EA]">
          <SelectItem value="unspecified" className="text-muted-foreground focus:bg-[#F5F5F7]">
            Not specified
          </SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value} className="focus:bg-[#F5F5F7]">
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </ShadcnSelect>
    </div>
  );
}

function TextareaField({
  label,
  value,
  onChange,
  placeholder,
  required,
  maxLength,
}: {
  label: React.ReactNode;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
  maxLength?: number;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium text-[#111111]">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
        {maxLength !== undefined && (
          <span className="text-[11px] text-[#9E9EA7]">
            {value.length}/{maxLength}
          </span>
        )}
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        required={required}
        rows={3}
        className="px-4 py-3 rounded-xl border border-[#E5E5EA] bg-transparent text-sm text-[#111111] placeholder:text-muted-foreground focus:outline-none focus:border-[#9E9EA7] transition-colors resize-none"
      />
    </div>
  );
}

function toDraft(p: ProfileRecord) {
  return {
    full_name: String(p.full_name ?? ""),
    bio: String(p.bio ?? ""),
    date_of_birth: String(p.date_of_birth ?? ""),
    gender: String(p.gender ?? ""),
    city: String(p.city ?? ""),
    state: String(p.state ?? ""),
    country: String(p.country || "IN"),
    pincode: String(p.pincode ?? ""),
    college_name: String(p.college_name ?? ""),
    department: String(p.department ?? ""),
    semester: String(p.semester ?? ""),
    admission_year: String(p.admission_year ?? ""),
    graduation_year: String(p.graduation_year ?? ""),
    phone: String(p.phone ?? ""),
    alternate_email: String(p.alternate_email ?? ""),
    whatsapp: String(p.whatsapp ?? ""),
    linkedin: String(p.linkedin ?? ""),
    github: String(p.github ?? ""),
  };
}

export function ProfilePage({ profile: initialProfile }: { profile: ProfileRecord }) {
  const { refreshAuth } = useAuth();
  const [profile, setProfile] = useState<ProfileRecord>(initialProfile ?? {});
  const [activeSection, setActiveSection] = useState("profile");
  const [qrOpen, setQrOpen] = useState(false);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [modalSection, setModalSection] = useState<ModalSectionId>("basic");
  const [draft, setDraft] = useState<Record<string, string>>(() => toDraft(initialProfile ?? {}));
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");

  const [avatarDraft, setAvatarDraft] = useState<ImageUploadState>({
    file: null,
    preview: initialProfile?.avatar_url || null,
    removed: false,
  });
  const [bannerDraft, setBannerDraft] = useState<ImageUploadState>({
    file: null,
    preview: initialProfile?.banner_url || null,
    removed: false,
  });
  const [cropSession, setCropSession] = useState<{
    target: "avatar" | "banner";
    sourceUrl: string;
  } | null>(null);
  const [mediaError, setMediaError] = useState("");

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const modalScrollRef = useRef<HTMLDivElement>(null);
  const isModalProgrammaticScrollRef = useRef(false);
  const modalScrollUnlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const modalFieldRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const modalSectionRefs = useRef<Record<ModalSectionId, HTMLDivElement | null>>({
    basic: null,
    academics: null,
    contact: null,
  });

  useEffect(() => {
    if (editModalOpen || cropSession) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [editModalOpen, cropSession]);

  function openEditModal(initialTab: ModalSectionId = "basic") {
    setDraft(toDraft(profile));
    setAvatarDraft({
      file: null,
      preview: profile.avatar_url || null,
      removed: false,
    });
    setBannerDraft({
      file: null,
      preview: profile.banner_url || null,
      removed: false,
    });
    setModalError("");
    setMediaError("");
    setModalSection(initialTab);
    setEditModalOpen(true);
  }

  function scrollToModalSection(id: ModalSectionId) {
    setModalSection(id);
    const el = modalSectionRefs.current[id];
    const container = modalScrollRef.current;
    if (el && container) {
      isModalProgrammaticScrollRef.current = true;
      if (modalScrollUnlockTimerRef.current) clearTimeout(modalScrollUnlockTimerRef.current);
      modalScrollUnlockTimerRef.current = setTimeout(() => {
        isModalProgrammaticScrollRef.current = false;
      }, 750);
      const top = el.offsetTop - container.offsetTop - 16;
      container.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    }
  }

  function scrollToModalField(section: ModalSectionId, fieldKey: string) {
    setModalSection(section);
    const fieldEl = modalFieldRefs.current[fieldKey];
    if (fieldEl) {
      isModalProgrammaticScrollRef.current = true;
      if (modalScrollUnlockTimerRef.current) clearTimeout(modalScrollUnlockTimerRef.current);
      modalScrollUnlockTimerRef.current = setTimeout(() => {
        isModalProgrammaticScrollRef.current = false;
      }, 750);
      fieldEl.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    scrollToModalSection(section);
  }

  function handleModalScroll() {
    if (isModalProgrammaticScrollRef.current) return;
    const container = modalScrollRef.current;
    if (!container) return;

    const atBottom =
      container.scrollTop + container.clientHeight >= container.scrollHeight - 16;
    if (atBottom) {
      setModalSection("contact");
      return;
    }

    const containerTop = container.getBoundingClientRect().top;
    const anchorOffset = container.clientHeight * 0.35;
    let current: ModalSectionId = "basic";
    for (const { id } of MODAL_SECTIONS) {
      const el = modalSectionRefs.current[id];
      if (!el) continue;
      if (el.getBoundingClientRect().top - containerTop <= anchorOffset) {
        current = id;
      }
    }
    setModalSection(current);
  }

  function handleSelectImageFile(target: "avatar" | "banner", file: File | undefined | null) {
    if (!file) return;
    const preset = target === "avatar" ? IMAGE_PRESETS.orgLogo : IMAGE_PRESETS.orgBanner;
    const validationError = validateImageFile(file, {
      maxBytes: preset.maxBytes,
      label: target === "avatar" ? "Profile Picture" : "Cover Banner",
    });
    if (validationError) {
      setMediaError(validationError);
      return;
    }

    setMediaError("");
    const objUrl = URL.createObjectURL(file);
    setCropSession({ target, sourceUrl: objUrl });
  }

  async function handleSave() {
    const checkPhoneValid = (val: string | undefined | null, required: boolean) => {
      if (!val) return !required;
      const cleaned = val.replace(/[\s-]/g, "");
      if (cleaned === "" || cleaned === "+") return !required;
      if (/^\+\d{1,4}$/.test(cleaned)) return !required;
      try {
        return isValidPhoneNumber(cleaned, "IN");
      } catch {
        return false;
      }
    };

    if (!draft.full_name?.trim()) {
      setModalError("Full Name is required.");
      scrollToModalField("basic", "full_name");
      return;
    }
    if (!draft.bio?.trim()) {
      setModalError("Short Bio is required.");
      scrollToModalField("basic", "bio");
      return;
    }
    if (!draft.date_of_birth?.trim()) {
      setModalError("Date of Birth is required.");
      scrollToModalField("basic", "date_of_birth");
      return;
    }
    if (!draft.gender?.trim()) {
      setModalError("Gender is required.");
      scrollToModalField("basic", "gender");
      return;
    }
    if (!draft.country?.trim()) {
      setModalError("Country is required.");
      scrollToModalField("basic", "country");
      return;
    }
    if (!draft.state?.trim()) {
      setModalError("State is required.");
      scrollToModalField("basic", "state");
      return;
    }
    if (!draft.city?.trim()) {
      setModalError("City is required.");
      scrollToModalField("basic", "city");
      return;
    }
    if (!draft.pincode?.trim()) {
      setModalError("Pincode is required.");
      scrollToModalField("basic", "pincode");
      return;
    }
    if (!draft.college_name?.trim()) {
      setModalError("College / University is required.");
      scrollToModalField("academics", "college_name");
      return;
    }
    if (!draft.department?.trim()) {
      setModalError("Department is required.");
      scrollToModalField("academics", "department");
      return;
    }
    if (!draft.semester?.trim()) {
      setModalError("Semester is required.");
      scrollToModalField("academics", "semester");
      return;
    }
    if (!draft.admission_year?.trim()) {
      setModalError("Admission Year is required.");
      scrollToModalField("academics", "admission_year");
      return;
    }
    if (!draft.graduation_year?.trim()) {
      setModalError("Graduation Year is required.");
      scrollToModalField("academics", "graduation_year");
      return;
    }
    if (!draft.phone?.trim() || !checkPhoneValid(draft.phone, true)) {
      setModalError("Please enter a valid Phone Number.");
      scrollToModalField("contact", "phone");
      return;
    }
    if (draft.whatsapp && !checkPhoneValid(draft.whatsapp, false)) {
      setModalError("Please enter a valid WhatsApp Number.");
      scrollToModalField("contact", "whatsapp");
      return;
    }

    setSaving(true);
    setModalError("");

    try {
      let nextAvatarUrl = profile.avatar_url ?? null;
      if (avatarDraft.file) {
        const key = await uploadImageAsset({
          targetType: "profile_image",
          file: avatarDraft.file,
          maxBytes: IMAGE_PRESETS.profileAvatar.maxBytes,
          label: IMAGE_PRESETS.profileAvatar.label,
          optimize: {
            maxWidth: IMAGE_PRESETS.profileAvatar.maxWidth,
            maxHeight: IMAGE_PRESETS.profileAvatar.maxHeight,
            baseName: "avatar",
          },
        });
        const avatarRes = await api.profile.updateAvatar(key);
        if (avatarRes.avatarUrl) {
          nextAvatarUrl = avatarRes.avatarUrl;
        }
      } else if (avatarDraft.removed) {
        nextAvatarUrl = null;
      }

      let bannerKey: string | undefined;
      if (bannerDraft.file) {
        bannerKey = await uploadImageAsset({
          targetType: "profile_image",
          file: bannerDraft.file,
          maxBytes: IMAGE_PRESETS.orgBanner.maxBytes,
          label: "Cover Banner",
          optimize: {
            maxWidth: IMAGE_PRESETS.orgBanner.targetWidth,
            maxHeight: IMAGE_PRESETS.orgBanner.targetHeight,
            baseName: "profile-banner",
          },
        });
      }

      const input: UpdateProfileInput = {
        fullName: draft.full_name,
        college: draft.college_name,
        branch: draft.department,
        academicYear: draft.semester,
        phoneNumber: draft.phone,
        gender: draft.gender,
        dateOfBirth: (() => {
          const parsed = parseDobDate(draft.date_of_birth);
          return parsed ? format(parsed, "yyyy-MM-dd") : draft.date_of_birth;
        })(),
        country: draft.country,
        state: draft.state,
        city: draft.city,
        pincode: draft.pincode,
        admissionYear: draft.admission_year,
        graduationYear: draft.graduation_year,
        alternateEmail: draft.alternate_email || "",
        whatsapp: draft.whatsapp || "",
        bio: draft.bio,
        linkedinUrl: draft.linkedin || "",
        githubUrl: draft.github || "",
      };
      if (bannerKey) {
        input.bannerKey = bannerKey;
      } else if (bannerDraft.removed) {
        input.bannerUrl = null;
      }

      const res = await api.profile.update(input);
      if (res.profile) {
        setProfile((p) => ({
          ...p,
          ...draft,
          avatar_url: nextAvatarUrl,
          banner_url: res.profile.bannerUrl ?? (bannerDraft.removed ? null : p.banner_url),
          full_name: res.profile.fullName ?? draft.full_name ?? p.full_name,
          college_name: res.profile.college ?? draft.college_name ?? p.college_name,
          department: res.profile.branch ?? draft.department ?? p.department,
          semester: res.profile.academicYear ?? draft.semester ?? p.semester,
          phone: res.profile.phoneNumber ?? draft.phone ?? p.phone,
          gender: res.profile.gender ?? draft.gender ?? p.gender,
          date_of_birth: res.profile.dateOfBirth ?? draft.date_of_birth ?? p.date_of_birth,
          country: res.profile.country ?? draft.country ?? p.country,
          state: res.profile.state ?? draft.state ?? p.state,
          city: res.profile.city ?? draft.city ?? p.city,
          pincode: res.profile.pincode ?? draft.pincode ?? p.pincode,
          admission_year: res.profile.admissionYear ?? draft.admission_year ?? p.admission_year,
          graduation_year: res.profile.graduationYear ?? draft.graduation_year ?? p.graduation_year,
          alternate_email: res.profile.alternateEmail ?? draft.alternate_email ?? p.alternate_email,
          whatsapp: res.profile.whatsapp ?? draft.whatsapp ?? p.whatsapp,
          bio: res.profile.bio ?? draft.bio ?? p.bio,
          linkedin: res.profile.linkedinUrl ?? draft.linkedin ?? p.linkedin,
          github: res.profile.githubUrl ?? draft.github ?? p.github,
          is_profile_completed: res.profile.isProfileCompleted ?? p.is_profile_completed,
        }));
      }
      setEditModalOpen(false);
      refreshAuth().catch(() => {});
    } catch (e) {
      setModalError(getErrorMessage(e, "Failed to save profile changes."));
    } finally {
      setSaving(false);
    }
  }

  const resolvedCountry = profile.country
    ? Country.getCountryByCode(profile.country)?.name || profile.country
    : null;
  const resolvedState =
    profile.state && profile.country
      ? State.getStateByCodeAndCountry(profile.state, profile.country)?.name || profile.state
      : profile.state;
  const location = [profile.city, resolvedState, resolvedCountry].filter(Boolean).join(", ");
  const identityLine = [profile.email, profile.qr_id].filter(Boolean).join(" | ");

  const resolvedDob = parseDobDate(profile.date_of_birth);
  const formattedDob = resolvedDob ? format(resolvedDob, "MMM d, yyyy") : profile.date_of_birth;
  const draftDobDate = parseDobDate(draft.date_of_birth);

  const socialItems = [
    {
      key: "linkedin" as const,
      label: "LinkedIn",
      color: "#0A66C2",
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="14"
          height="14"
          viewBox="0 0 32 32"
          className="fill-current"
        >
          <path
            d="M26.111,3H5.889c-1.595,0-2.889,1.293-2.889,2.889V26.111c0,1.595,1.293,2.889,2.889,2.889H26.111c1.595,0,2.889-1.293,2.889-2.889V5.889c0-1.595-1.293-2.889-2.889-2.889ZM10.861,25.389h-3.877V12.87h3.877v12.519Zm-1.957-14.158c-1.267,0-2.293-1.034-2.293-2.31s1.026-2.31,2.293-2.31,2.292,1.034,2.292,2.31-1.026,2.31-2.292,2.31Zm16.485,14.158h-3.858v-6.571c0-1.802-.685-2.809-2.111-2.809-1.551,0-2.362,1.048-2.362,2.809v6.571h-3.718V12.87h3.718v1.686s1.118-2.069,3.775-2.069,4.556,1.621,4.556,4.975v7.926Z"
            fillRule="evenodd"
          />
        </svg>
      ),
    },
    {
      key: "github" as const,
      label: "GitHub",
      color: "#111111",
      icon: (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="14"
          height="14"
          viewBox="0 0 32 32"
          className="fill-current"
        >
          <path d="M16,2.345c7.735,0,14,6.265,14,14-.002,6.015-3.839,11.359-9.537,13.282-.7,.14-.963-.298-.963-.665,0-.473,.018-1.978,.018-3.85,0-1.312-.437-2.152-.945-2.59,3.115-.35,6.388-1.54,6.388-6.912,0-1.54-.543-2.783-1.435-3.762,.14-.35,.63-1.785-.14-3.71,0,0-1.173-.385-3.85,1.435-1.12-.315-2.31-.472-3.5-.472s-2.38,.157-3.5,.472c-2.677-1.802-3.85-1.435-3.85-1.435-.77,1.925-.28,3.36-.14,3.71-.892,.98-1.435,2.24-1.435,3.762,0,5.355,3.255,6.563,6.37,6.913-.403,.35-.77,.963-.893,1.872-.805,.368-2.818,.963-4.077-1.155-.263-.42-1.05-1.452-2.152-1.435-1.173,.018-.472,.665,.017,.927,.595,.332,1.277,1.575,1.435,1.978,.28,.787,1.19,2.293,4.707,1.645,0,1.173,.018,2.275,.018,2.607,0,.368-.263,.787-.963,.665-5.719-1.904-9.576-7.255-9.573-13.283,0-7.735,6.265-14,14-14Z" />
        </svg>
      ),
    },
  ];

  const isFullHeightSection = activeSection === "communities" || activeSection === "activity";

  return (
    <div
      className={`min-h-screen w-full bg-[#F7F7F8] flex flex-col ${
        isFullHeightSection ? "lg:h-screen lg:overflow-hidden" : ""
      }`}
    >
      {!profile.is_profile_completed && (
        <div className="w-full bg-[#FFF5E5] border-b border-[#FFB020] text-[#B76F00] px-6 py-3 flex items-center justify-center text-[13px] font-medium gap-2 text-center sticky top-0 z-30">
          <span>
            Your profile is incomplete. Please complete all required fields to unlock full features.
          </span>
          <button
            type="button"
            onClick={() => openEditModal("basic")}
            className="ml-1 underline font-bold hover:text-[#995C00] transition-colors"
          >
            Complete Now
          </button>
        </div>
      )}

      <div
        className={`flex flex-col lg:flex-row flex-1 min-h-0 gap-6 max-w-7xl mx-auto w-full px-6 pt-8 items-stretch ${
          isFullHeightSection ? "pb-0" : "pb-8"
        }`}
      >
        {/* ─── LEFT 30%: sticky identity + nav ─── */}
        <aside className="w-full lg:w-[30%] shrink-0 lg:sticky lg:top-8 lg:self-start flex flex-col gap-4">
          {/* Identity Card */}
          <div className="bg-white rounded-[20px] border border-[#E5E5EA] overflow-hidden">
            <div className="h-20 w-full border-b border-[#E5E5EA] bg-[#F5F5F7]">
              {profile.banner_url ? (
                <img
                  src={profile.banner_url}
                  alt="Profile banner"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div
                  className="w-full h-full"
                  style={{ background: "linear-gradient(135deg, #F5F5F7 0%, #EBF2C2 100%)" }}
                />
              )}
            </div>
            <div className="p-6 pt-0">
              <div className="-mt-8 mb-3">
                <Avatar className="w-[60px] h-[60px] rounded-full border-2 border-white shadow-sm bg-white">
                  <AvatarImage
                    src={
                      profile.avatar_url ||
                      `https://api.dicebear.com/7.x/notionists/svg?seed=${profile.id}`
                    }
                    className="object-cover"
                  />
                  <AvatarFallback className="bg-[#F5F5F7] text-[#111111] font-bold text-base rounded-full">
                    {getInitials(profile.full_name)}
                  </AvatarFallback>
                </Avatar>
              </div>

              <div className="flex items-center justify-between gap-2">
                <p className="text-[15px] font-bold text-[#111111] truncate">
                  {profile.full_name || "Your Name"}
                </p>
                <button
                  type="button"
                  aria-label="Open My QR"
                  onClick={() => setQrOpen(true)}
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7] transition-colors shrink-0 cursor-pointer"
                >
                  <QrCode size={17} strokeWidth={1.8} />
                </button>
              </div>
              {profile.bio?.trim() && (
                <p className="text-[12px] text-[#6E6E73] mt-1 line-clamp-2 leading-relaxed">
                  {profile.bio}
                </p>
              )}
              {identityLine && (
                <p className="text-[12px] text-[#6E6E73] mt-1.5 truncate">{identityLine}</p>
              )}
              {location && (
                <p className="text-[11px] text-[#9E9EA7] mt-2 flex items-center gap-1 truncate">
                  <MapPin size={11} className="shrink-0" />
                  {location}
                </p>
              )}
            </div>
          </div>

          {/* Navigation Card */}
          <div className="bg-white rounded-[20px] border border-[#E5E5EA] p-2 flex lg:flex-col gap-1 overflow-x-auto">
            {SECTIONS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveSection(id)}
                className={`flex items-center px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all text-left whitespace-nowrap ${
                  activeSection === id
                    ? "text-[#111111] shadow-sm"
                    : "text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7]"
                }`}
                style={
                  activeSection === id
                    ? { background: "linear-gradient(135deg, #cfe467 0%, #c8de58 100%)" }
                    : {}
                }
              >
                {label}
              </button>
            ))}
          </div>
        </aside>

        {/* ─── RIGHT 70%: read-only content ─── */}
        <div
          className={`flex-1 min-w-0 flex flex-col gap-5 w-full ${
            isFullHeightSection ? "lg:min-h-0 lg:overflow-hidden" : "pb-20"
          }`}
        >
          {activeSection === "profile" && (
            <>
              {/* Basic Profile */}
              <SectionCard
                title="Basic Profile"
                action={
                  <button
                    type="button"
                    onClick={() => openEditModal("basic")}
                    className="px-3.5 py-1.5 rounded-[8px] border border-[#E5E5EA] bg-white text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-all"
                  >
                    Edit
                  </button>
                }
              >
                <TwoCol>
                  <DetailItem icon={UserRound} label="Full Name" value={profile.full_name} />
                  <DetailItem icon={Sparkles} label="Gender" value={profile.gender} />
                  <DetailItem icon={Calendar} label="Date of Birth" value={formattedDob} />
                  <DetailItem icon={MapPin} label="City" value={profile.city} />
                  <DetailItem icon={MapPin} label="State" value={resolvedState} />
                  <DetailItem icon={MapPin} label="Country" value={resolvedCountry} />
                </TwoCol>

                <DetailItem icon={FileText} label="Short Bio" value={profile.bio} />
              </SectionCard>

              {/* Academics */}
              <SectionCard title="Academics">
                <DetailItem
                  icon={GraduationCap}
                  label="College / University"
                  value={profile.college_name}
                />
                <TwoCol>
                  <DetailItem icon={BookOpen} label="Department" value={profile.department} />
                  <DetailItem
                    icon={Layers}
                    label="Current Semester"
                    value={profile.semester ? `Semester ${profile.semester}` : null}
                  />
                  <DetailItem
                    icon={CalendarRange}
                    label="Admission Year"
                    value={profile.admission_year}
                  />
                  <DetailItem
                    icon={CalendarRange}
                    label="Expected Graduation Year"
                    value={profile.graduation_year}
                  />
                </TwoCol>
              </SectionCard>

              {/* Contact & Links */}
              <SectionCard title="Contact & Links">
                <TwoCol>
                  <DetailItem icon={Mail} label="Email" value={profile.email} />
                  <DetailItem icon={Phone} label="Phone Number" value={profile.phone} />
                  <DetailItem
                    icon={Mail}
                    label="Alternate Email"
                    value={profile.alternate_email}
                  />
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-[10px] border border-[#E5E5EA] bg-[#FAFAFB] flex items-center justify-center shrink-0 mt-0.5">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="15"
                        height="15"
                        viewBox="0 0 32 32"
                        className="text-[#25D366] fill-current"
                      >
                        <path
                          d="M25.873,6.069c-2.619-2.623-6.103-4.067-9.814-4.069C8.411,2,2.186,8.224,2.184,15.874c-.001,2.446,.638,4.833,1.852,6.936l-1.969,7.19,7.355-1.929c2.026,1.106,4.308,1.688,6.63,1.689h.006c7.647,0,13.872-6.224,13.874-13.874,.001-3.708-1.44-7.193-4.06-9.815h0Zm-9.814,21.347h-.005c-2.069,0-4.099-.557-5.87-1.607l-.421-.25-4.365,1.145,1.165-4.256-.274-.436c-1.154-1.836-1.764-3.958-1.763-6.137,.003-6.358,5.176-11.531,11.537-11.531,3.08,.001,5.975,1.202,8.153,3.382,2.177,2.179,3.376,5.077,3.374,8.158-.003,6.359-5.176,11.532-11.532,11.532h0Zm6.325-8.636c-.347-.174-2.051-1.012-2.369-1.128-.318-.116-.549-.174-.78,.174-.231,.347-.895,1.128-1.098,1.359-.202,.232-.405,.26-.751,.086-.347-.174-1.464-.54-2.788-1.72-1.03-.919-1.726-2.054-1.929-2.402-.202-.347-.021-.535,.152-.707,.156-.156,.347-.405,.52-.607,.174-.202,.231-.347,.347-.578,.116-.232,.058-.434-.029-.607-.087-.174-.78-1.88-1.069-2.574-.281-.676-.567-.584-.78-.595-.202-.01-.433-.012-.665-.012s-.607,.086-.925,.434c-.318,.347-1.213,1.186-1.213,2.892s1.242,3.355,1.416,3.587c.174,.232,2.445,3.733,5.922,5.235,.827,.357,1.473,.571,1.977,.73,.83,.264,1.586,.227,2.183,.138,.666-.1,2.051-.839,2.34-1.649,.289-.81,.289-1.504,.202-1.649s-.318-.232-.665-.405h0Z"
                          fillRule="evenodd"
                        />
                      </svg>
                    </div>
                    <div className="flex flex-col gap-1 min-w-0">
                      <p className="text-[12px] font-semibold text-[#6E6E73]">WhatsApp</p>
                      <p className="text-[14px] font-medium text-[#111111]">
                        {profile.whatsapp ? profile.whatsapp : <BlankPlaceholder />}
                      </p>
                    </div>
                  </div>
                </TwoCol>

                <TwoCol>
                  {socialItems.map(({ key, label, icon, color }) => {
                    const url = profile[key];
                    if (url) {
                      return (
                        <a
                          key={key}
                          href={normalizeUrl(url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="-mx-2 px-2 py-2 rounded-xl flex items-center justify-between gap-3 hover:bg-[#F7F7F8] transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className="w-9 h-9 rounded-[10px] bg-[#F5F5F7] flex items-center justify-center shrink-0"
                              style={{ color }}
                            >
                              {icon}
                            </div>
                            <div className="min-w-0">
                              <p className="text-[13px] font-semibold text-[#111111]">{label}</p>
                              <p className="text-[11px] text-[#6E6E73] truncate">
                                {url.replace(/^https?:\/\/(www\.)?/i, "")}
                              </p>
                            </div>
                          </div>
                          <ArrowUpRight size={13} className="text-[#9E9EA7] shrink-0" />
                        </a>
                      );
                    }
                    return (
                      <div
                        key={key}
                        className="-mx-2 px-2 py-2 rounded-xl flex items-center gap-3"
                      >
                        <div
                          className="w-9 h-9 rounded-[10px] bg-[#F5F5F7] flex items-center justify-center shrink-0"
                          style={{ color }}
                        >
                          {icon}
                        </div>
                        <div className="flex flex-col gap-1 min-w-0">
                          <p className="text-[13px] font-semibold text-[#111111]">{label}</p>
                          <BlankPlaceholder width="w-28" />
                        </div>
                      </div>
                    );
                  })}
                </TwoCol>
              </SectionCard>
            </>
          )}

          {/* ── Activities ── */}
          {activeSection === "activity" && <ProfileActivitiesSection />}

          {/* ── Communities ── */}
          {activeSection === "communities" && <ProfileCommunitiesSection />}
        </div>
      </div>

      {/* ── Combined Single-Scroll Edit Modal with Sidebar Navigation ── */}
      {editModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-[2px]"
            onClick={() => !saving && setEditModalOpen(false)}
          />
          <div className="relative bg-white rounded-[20px] border border-[#E5E5EA] w-full max-w-3xl mx-4 shadow-[0_20px_60px_rgba(0,0,0,0.14)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E5EA] flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-[#111111]">Edit Profile</h2>
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditModalOpen(false)}
                className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[#6E6E73] hover:bg-[#F5F5F7] transition-all disabled:opacity-50"
              >
                <X size={15} />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSave();
              }}
            >
              <div className="flex flex-col md:flex-row h-[72vh] max-h-[580px]">
                {/* Modal Left Sidebar */}
                <div className="w-full md:w-[210px] shrink-0 border-b md:border-b-0 md:border-r border-[#E5E5EA] bg-[#FAFAFB] p-3 flex md:flex-col gap-1 overflow-x-auto">
                  {MODAL_SECTIONS.map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => scrollToModalSection(id)}
                      className={`flex items-center px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all text-left whitespace-nowrap ${
                        modalSection === id
                          ? "text-[#111111] shadow-xs"
                          : "text-[#6E6E73] hover:text-[#111111] hover:bg-[#F0F0F3]"
                      }`}
                      style={
                        modalSection === id
                          ? { background: "linear-gradient(135deg, #cfe467 0%, #c8de58 100%)" }
                          : {}
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {/* Modal Right Single-Scrolling Form */}
                <div
                  ref={modalScrollRef}
                  onScroll={handleModalScroll}
                  className="flex-1 p-6 flex flex-col gap-8 overflow-y-auto scrollbar-hide"
                >
                  {mediaError && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-600 text-[13px] font-medium flex items-center justify-between gap-2">
                      <span>{mediaError}</span>
                      <button type="button" onClick={() => setMediaError("")}>
                        <X size={13} />
                      </button>
                    </div>
                  )}

                  {/* 1. Basic Profile */}
                  <div
                    ref={(el) => {
                      modalSectionRefs.current.basic = el;
                    }}
                    className="flex flex-col gap-4 scroll-mt-4"
                  >
                    <GroupDivider label="Basic Profile" />

                    {/* 1. Profile Picture Upload + Crop on Selection */}
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-1.5">
                        <label className="text-sm font-medium text-[#111111]">
                          Profile Picture
                        </label>
                        <InfoTooltip text="PNG, JPG or WebP · Max 5 MB" />
                      </div>
                      <div className="flex items-center gap-4 py-1">
                        <input
                          ref={avatarInputRef}
                          type="file"
                          accept={IMAGE_ACCEPT}
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            handleSelectImageFile("avatar", file);
                          }}
                        />
                        <Avatar className="w-16 h-16 rounded-full border border-[#E5E5EA] shrink-0">
                          <AvatarImage
                            src={
                              avatarDraft.preview ||
                              `https://api.dicebear.com/7.x/notionists/svg?seed=${profile.id}`
                            }
                            className="object-cover"
                          />
                          <AvatarFallback className="bg-[#F5F5F7] text-[#111111] font-bold text-sm rounded-full">
                            {getInitials(draft.full_name || profile.full_name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => avatarInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E5E5EA] bg-white text-[12px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-colors"
                          >
                            <Camera size={12} />
                            {avatarDraft.preview ? "Change Photo" : "Upload Photo"}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* 2. Cover Banner Upload + Crop on Selection */}
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-1.5">
                        <label className="text-sm font-medium text-[#111111]">Cover Banner</label>
                        <InfoTooltip text="Wide image (PNG, JPG or WebP) · Max 8 MB" />
                      </div>
                      <input
                        ref={bannerInputRef}
                        type="file"
                        accept={IMAGE_ACCEPT}
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          handleSelectImageFile("banner", file);
                        }}
                      />
                      <div
                        onClick={() => bannerInputRef.current?.click()}
                        className="relative w-full h-28 rounded-xl border-2 border-dashed border-[#E5E5EA] hover:border-[#cfe467] bg-[#F7F7F8] overflow-hidden cursor-pointer transition-colors flex items-center justify-center group"
                      >
                        {bannerDraft.preview ? (
                          <>
                            <img
                              src={bannerDraft.preview}
                              alt="Banner preview"
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute top-2 right-2 flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  bannerInputRef.current?.click();
                                }}
                                className="h-7 px-2.5 rounded-full bg-black/65 text-white text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-black/85 transition-colors"
                              >
                                <Upload size={11} />
                                Replace
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setBannerDraft({ file: null, preview: null, removed: true });
                                }}
                                className="w-7 h-7 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/85 transition-colors"
                                aria-label="Remove banner"
                              >
                                <X size={13} />
                              </button>
                            </div>
                          </>
                        ) : (
                          <div className="flex flex-col items-center gap-1 text-[#6E6E73] group-hover:text-[#111111] transition-colors">
                            <Upload size={18} className="opacity-70" />
                            <span className="text-[12px] font-medium">
                              Click to upload cover banner
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div ref={(el) => { modalFieldRefs.current.full_name = el; }}>
                      <InputField
                        label="Full Name"
                        required
                        value={draft.full_name}
                        onChange={(v) => setDraft((d) => ({ ...d, full_name: v }))}
                        placeholder="Your full name"
                      />
                    </div>
                    <div ref={(el) => { modalFieldRefs.current.bio = el; }}>
                      <TextareaField
                        label="Short Bio"
                        required
                        maxLength={160}
                        value={draft.bio}
                        onChange={(v) => setDraft((d) => ({ ...d, bio: v }))}
                        placeholder="A short sentence about yourself..."
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div ref={(el) => { modalFieldRefs.current.date_of_birth = el; }} className="flex flex-col gap-2">
                        <label className="text-sm font-medium text-[#111111]">
                          Date of Birth <span className="text-red-500">*</span>
                        </label>
                        <Popover>
                          <PopoverTrigger
                            className={`h-12 w-full flex items-center justify-between px-4 rounded-xl border border-[#E5E5EA] bg-white text-sm text-left focus:outline-none focus:border-[#9E9EA7] focus:ring-0 shadow-none transition-all ${
                              !draft.date_of_birth ? "text-[#9E9EA7]" : "text-[#111111]"
                            }`}
                          >
                            {draftDobDate ? (
                              format(draftDobDate, "MMM d, yyyy")
                            ) : (
                              <span>Select date</span>
                            )}
                            <Calendar size={15} className="text-[#6E6E73]" />
                          </PopoverTrigger>
                          <PopoverContent
                            className="w-auto p-0 z-[100] bg-white border border-[#E5E5EA] rounded-xl shadow-lg"
                            align="start"
                          >
                            <CalendarUI
                              mode="single"
                              captionLayout="dropdown"
                              startMonth={new Date(1950, 0)}
                              endMonth={new Date(new Date().getFullYear(), 11)}
                              defaultMonth={draftDobDate ?? new Date(2002, 0)}
                              selected={draftDobDate}
                              onSelect={(d) =>
                                setDraft((prev) => ({
                                  ...prev,
                                  date_of_birth: d ? format(d, "yyyy-MM-dd") : "",
                                }))
                              }
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                      <div ref={(el) => { modalFieldRefs.current.gender = el; }}>
                        <SelectField
                          label="Gender"
                          required
                          value={draft.gender}
                          onChange={(v) => setDraft((d) => ({ ...d, gender: v }))}
                          options={[
                            { value: "Male", label: "Male" },
                            { value: "Female", label: "Female" },
                            { value: "Non-binary", label: "Non-binary" },
                            { value: "Prefer not to say", label: "Prefer not to say" },
                          ]}
                        />
                      </div>
                    </div>

                    <p className="text-[12px] font-bold text-[#6E6E73] uppercase tracking-widest mt-1">
                      Location
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div ref={(el) => { modalFieldRefs.current.country = el; }} className="flex flex-col gap-2">
                        <label className="text-sm font-medium text-[#111111]">
                          Country <span className="text-red-500">*</span>
                        </label>
                        <CountryDropdown
                          value={draft.country || "IN"}
                          onChange={(v) => setDraft((d) => ({ ...d, country: v, state: "" }))}
                        />
                      </div>
                      <div ref={(el) => { modalFieldRefs.current.state = el; }} className="flex flex-col gap-2">
                        <label className="text-sm font-medium text-[#111111]">
                          State <span className="text-red-500">*</span>
                        </label>
                        <StateDropdown
                          countryCode={draft.country || "IN"}
                          value={draft.state}
                          onChange={(v) => setDraft((d) => ({ ...d, state: v }))}
                        />
                      </div>
                      <div ref={(el) => { modalFieldRefs.current.city = el; }}>
                        <InputField
                          label="City"
                          required
                          value={draft.city}
                          onChange={(v) => setDraft((d) => ({ ...d, city: v }))}
                          placeholder="City"
                        />
                      </div>
                      <div ref={(el) => { modalFieldRefs.current.pincode = el; }}>
                        <InputField
                          label="Pincode"
                          type="number"
                          required
                          value={draft.pincode}
                          onChange={(v) => setDraft((d) => ({ ...d, pincode: v }))}
                          placeholder="Pincode"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 2. Academics */}
                  <div
                    ref={(el) => {
                      modalSectionRefs.current.academics = el;
                    }}
                    className="flex flex-col gap-4 pt-4 border-t border-[#E5E5EA] scroll-mt-4"
                  >
                    <GroupDivider label="Academics" />
                    <div ref={(el) => { modalFieldRefs.current.college_name = el; }}>
                      <CollegeDropdown
                        required
                        value={draft.college_name}
                        onChange={(v) => setDraft((d) => ({ ...d, college_name: v }))}
                      />
                    </div>
                    <div ref={(el) => { modalFieldRefs.current.department = el; }}>
                      <InputField
                        label="Department"
                        required
                        value={draft.department}
                        onChange={(v) => setDraft((d) => ({ ...d, department: v }))}
                        placeholder="e.g. Computer Science"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div ref={(el) => { modalFieldRefs.current.semester = el; }}>
                        <SelectField
                          label="Semester"
                          required
                          value={draft.semester}
                          onChange={(v) => setDraft((d) => ({ ...d, semester: v }))}
                          options={Array.from({ length: 8 }, (_, i) => ({
                            value: String(i + 1),
                            label: `Semester ${i + 1}`,
                          }))}
                        />
                      </div>
                      <div ref={(el) => { modalFieldRefs.current.admission_year = el; }}>
                        <InputField
                          label="Admission Year"
                          type="number"
                          required
                          min="1950"
                          max="2100"
                          value={draft.admission_year}
                          onChange={(v) => setDraft((d) => ({ ...d, admission_year: v }))}
                          placeholder="e.g. 2022"
                        />
                      </div>
                      <div ref={(el) => { modalFieldRefs.current.graduation_year = el; }}>
                        <InputField
                          label="Graduation Year"
                          type="number"
                          required
                          min="1950"
                          max="2100"
                          value={draft.graduation_year}
                          onChange={(v) => setDraft((d) => ({ ...d, graduation_year: v }))}
                          placeholder="e.g. 2026"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 3. Contact & Links */}
                  <div
                    ref={(el) => {
                      modalSectionRefs.current.contact = el;
                    }}
                    className="flex flex-col gap-4 pt-4 border-t border-[#E5E5EA] scroll-mt-4"
                  >
                    <GroupDivider label="Contact & Links" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div ref={(el) => { modalFieldRefs.current.phone = el; }} className="flex flex-col gap-2">
                        <label className="text-sm font-medium text-[#111111]">
                          Phone Number <span className="text-red-500">*</span>
                        </label>
                        <PhoneInput
                          required
                          value={draft.phone}
                          onChange={(v) => setDraft((d) => ({ ...d, phone: v }))}
                          placeholder="+91 00000 00000"
                        />
                      </div>
                      <div ref={(el) => { modalFieldRefs.current.whatsapp = el; }} className="flex flex-col gap-2">
                        <label className="text-sm font-medium text-[#111111]">
                          WhatsApp <span className="text-[#9E9EA7] font-normal">(Optional)</span>
                        </label>
                        <PhoneInput
                          value={draft.whatsapp}
                          onChange={(v) => setDraft((d) => ({ ...d, whatsapp: v }))}
                          placeholder="+91 00000 00000"
                        />
                      </div>
                    </div>
                    <InputField
                      label={
                        <span>
                          Alternate Email{" "}
                          <span className="text-[#9E9EA7] font-normal">(Optional)</span>
                        </span>
                      }
                      type="email"
                      value={draft.alternate_email}
                      onChange={(v) => setDraft((d) => ({ ...d, alternate_email: v }))}
                      placeholder="Optional"
                    />

                    <p className="text-[12px] font-bold text-[#6E6E73] uppercase tracking-widest mt-1">
                      Social Links
                    </p>
                    <InputField
                      label={
                        <span>
                          LinkedIn URL{" "}
                          <span className="text-[#9E9EA7] font-normal">(Optional)</span>
                        </span>
                      }
                      type="url"
                      value={draft.linkedin}
                      onChange={(v) => setDraft((d) => ({ ...d, linkedin: v }))}
                      placeholder="https://linkedin.com/in/..."
                    />
                    <InputField
                      label={
                        <span>
                          GitHub URL{" "}
                          <span className="text-[#9E9EA7] font-normal">(Optional)</span>
                        </span>
                      }
                      type="url"
                      value={draft.github}
                      onChange={(v) => setDraft((d) => ({ ...d, github: v }))}
                      placeholder="https://github.com/..."
                    />
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-[#E5E5EA] flex flex-col gap-3">
                {modalError && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-600 text-[13px] font-medium flex items-center justify-between gap-2">
                    <span>{modalError}</span>
                    <button type="button" onClick={() => setModalError("")}>
                      <X size={13} />
                    </button>
                  </div>
                )}
                <div className="flex justify-end gap-3">
                  <Button
                    type="button"
                    disabled={saving}
                    onClick={() => setEditModalOpen(false)}
                    className="rounded-xl bg-[#F5F5F7] text-[#111111] hover:bg-[#E5E5EA] font-semibold h-11 px-5 shadow-none"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-[#cfe467] text-[#111111] hover:bg-[#b8cc58] font-semibold h-11 px-5 disabled:opacity-50 shadow-none"
                  >
                    {saving ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Loader2 size={14} className="animate-spin" />
                        Saving...
                      </span>
                    ) : (
                      "Save Changes"
                    )}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Avatar & Banner Crop Modal */}
      <ImageCropModal
        key={cropSession ? `${cropSession.target}:${cropSession.sourceUrl}` : "closed"}
        open={Boolean(cropSession)}
        sourceUrl={cropSession?.sourceUrl || null}
        aspectRatio={
          cropSession?.target === "avatar"
            ? IMAGE_PRESETS.orgLogo.aspectRatio
            : IMAGE_PRESETS.orgBanner.aspectRatio
        }
        targetWidth={
          cropSession?.target === "avatar"
            ? IMAGE_PRESETS.orgLogo.targetWidth
            : IMAGE_PRESETS.orgBanner.targetWidth
        }
        targetHeight={
          cropSession?.target === "avatar"
            ? IMAGE_PRESETS.orgLogo.targetHeight
            : IMAGE_PRESETS.orgBanner.targetHeight
        }
        baseFileName={cropSession?.target === "avatar" ? "avatar" : "profile-banner"}
        circularGuide={cropSession?.target === "avatar"}
        onCancel={() => setCropSession(null)}
        onApply={(croppedFile, previewUrl) => {
          if (cropSession?.target === "avatar") {
            setAvatarDraft({ file: croppedFile, preview: previewUrl, removed: false });
          } else if (cropSession?.target === "banner") {
            setBannerDraft({ file: croppedFile, preview: previewUrl, removed: false });
          }
          setCropSession(null);
        }}
      />
      <DigitalPassDialog
        open={qrOpen}
        onOpenChange={setQrOpen}
        fullName={profile.full_name || "Your Name"}
        avatarUrl={profile.avatar_url}
        userId={profile.id}
        qrCode={profile.qr_id}
      />
    </div>
  );
}
