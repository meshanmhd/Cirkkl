"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { isValidPhoneNumber } from "libphonenumber-js";
import {
  Building2, Mail, Phone, Globe, MapPin, Upload, X, Eye, Check, Loader2,
  Compass, Share2, Camera, Crop, Info, Target, Lightbulb, ArrowUpRight, Pencil
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { ImageCropModal } from "@/components/ui/image-crop-modal";
import { api, getErrorMessage, OrgAbout } from "@/lib/api";
import {
  formatFileSize,
  IMAGE_ACCEPT,
  IMAGE_PRESETS,
  uploadImageAsset,
  validateImageFile,
} from "@/lib/image-upload";

const ORG_CATEGORIES = [
  "Tech",
  "Community",
  "Cultural",
  "Educational",
  "Entrepreneurship",
  "Sports",
  "Arts & Media",
  "Social Impact",
  "General",
];

const SECTIONS = [
  { id: "basic", label: "Basic Information", icon: Building2 },
  { id: "contact", label: "Contact Information", icon: Mail },
  { id: "social", label: "Social Media Links", icon: Share2 },
  { id: "mission", label: "Mission & Vision", icon: Compass },
];

const SOCIAL_FIELDS = [
  {
    key: "instagramUrl" as const,
    label: "Instagram",
    placeholder: "https://instagram.com/yourorg",
    color: "#E1306C",
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
        <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
      </svg>
    ),
  },
  {
    key: "linkedinUrl" as const,
    label: "LinkedIn",
    placeholder: "https://linkedin.com/company/yourorg",
    color: "#0A66C2",
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 32 32" className="fill-current">
        <path d="M26.111,3H5.889c-1.595,0-2.889,1.293-2.889,2.889V26.111c0,1.595,1.293,2.889,2.889,2.889H26.111c1.595,0,2.889-1.293,2.889-2.889V5.889c0-1.595-1.293-2.889-2.889-2.889ZM10.861,25.389h-3.877V12.87h3.877v12.519Zm-1.957-14.158c-1.267,0-2.293-1.034-2.293-2.31s1.026-2.31,2.293-2.31,2.292,1.034,2.292,2.31-1.026,2.31-2.292,2.31Zm16.485,14.158h-3.858v-6.571c0-1.802-.685-2.809-2.111-2.809-1.551,0-2.362,1.048-2.362,2.809v6.571h-3.718V12.87h3.718v1.686s1.118-2.069,3.775-2.069,4.556,1.621,4.556,4.975v7.926Z" fillRule="evenodd" />
      </svg>
    ),
  },
  {
    key: "facebookUrl" as const,
    label: "Facebook",
    placeholder: "https://facebook.com/yourorg",
    color: "#1877F2",
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" className="fill-current">
        <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
      </svg>
    ),
  },
  {
    key: "youtubeUrl" as const,
    label: "YouTube",
    placeholder: "https://youtube.com/@yourorg",
    color: "#FF0000",
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" className="fill-current">
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
      </svg>
    ),
  },
  {
    key: "githubUrl" as const,
    label: "GitHub",
    placeholder: "https://github.com/yourorg",
    color: "#111111",
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 32 32" className="fill-current">
        <path d="M16,2.345c7.735,0,14,6.265,14,14-.002,6.015-3.839,11.359-9.537,13.282-.7,.14-.963-.298-.963-.665,0-.473,.018-1.978,.018-3.85,0-1.312-.437-2.152-.945-2.59,3.115-.35,6.388-1.54,6.388-6.912,0-1.54-.543-2.783-1.435-3.762,.14-.35,.63-1.785-.14-3.71,0,0-1.173-.385-3.85,1.435-1.12-.315-2.31-.472-3.5-.472s-2.38,.157-3.5,.472c-2.677-1.802-3.85-1.435-3.85-1.435-.77,1.925-.28,3.36-.14,3.71-.892,.98-1.435,2.24-1.435,3.762,0,5.355,3.255,6.563,6.37,6.913-.403,.35-.77,.963-.893,1.872-.805,.368-2.818,.963-4.077-1.155-.263-.42-1.05-1.452-2.152-1.435-1.173,.018-.472,.665,.017,.927,.595,.332,1.277,1.575,1.435,1.978,.28,.787,1.19,2.293,4.707,1.645,0,1.173,.018,2.275,.018,2.607,0,.368-.263,.787-.963,.665-5.719-1.904-9.576-7.255-9.573-13.283,0-7.735,6.265-14,14-14Z" />
      </svg>
    ),
  },
];

function getInitials(name?: string | null) {
  if (!name) return "O";
  return name.split(" ").map((n) => n[0]).join("").toUpperCase().substring(0, 2);
}

function normalizeUrl(url?: string | null) {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function SectionCard({
  id,
  title,
  optional,
  children,
}: {
  id: string;
  title: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div id={id} className="bg-white rounded-[20px] border border-[#E5E5EA] scroll-mt-[160px] w-full min-w-0">
      <div className="px-6 py-4 border-b border-[#E5E5EA] flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-[#111111]">
            {title}
            {optional && <span className="text-[12px] font-normal text-[#9E9EA7] ml-1.5">(Optional)</span>}
          </h2>
        </div>
      </div>
      <div className="p-6 flex flex-col gap-5 min-w-0">{children}</div>
    </div>
  );
}

function AutoTextarea({
  value,
  onChange,
  placeholder,
  className,
  minHeight = 112,
  maxLength,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  minHeight?: number;
  maxLength?: number;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, minHeight)}px`;
  }, [value, minHeight]);

  return (
    <textarea
      ref={ref}
      value={value}
      disabled={disabled}
      readOnly={disabled}
      maxLength={maxLength}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      style={{ minHeight }}
      className={className}
    />
  );
}

const BANNER_ASPECT = IMAGE_PRESETS.orgBanner.aspectRatio;
const TAGLINE_MAX_LENGTH = 120;
const DESCRIPTION_MAX_LENGTH = 1500;

function TwoCol({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">{children}</div>;
}

function GroupDivider({ label }: { label: string }) {
  return <h3 className="text-[13px] font-bold text-[#111111] border-b border-[#E5E5EA] pb-2 mb-1">{label}</h3>;
}

function MediaSpecTooltip({ text }: { text: string }) {
  return (
    <span className="group/tip relative inline-flex items-center">
      <button
        type="button"
        aria-label={text}
        className="text-[#9E9EA7] hover:text-[#6E6E73] focus:outline-none inline-flex items-center justify-center"
      >
        <Info size={13} />
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-1/2 bottom-full mb-1.5 -translate-x-1/2 z-30 whitespace-nowrap rounded-lg bg-[#111111] px-2.5 py-1 text-[10px] font-medium text-white shadow-md opacity-0 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 transition-opacity"
      >
        {text}
      </span>
    </span>
  );
}

type FormState = {
  name: string;
  tagline: string;
  description: string;
  category: string;
  contactEmail: string;
  phone: string;
  website: string;
  location: string;
  instagramUrl: string;
  linkedinUrl: string;
  facebookUrl: string;
  youtubeUrl: string;
  githubUrl: string;
  mission: string;
  vision: string;
};

type ImageUploadState = {
  file: File | null;
  preview: string | null;
  removed: boolean;
};

function toFormState(about: OrgAbout): FormState {
  return {
    name: about.name || "",
    tagline: about.tagline || "",
    description: about.description || "",
    category: about.category || "Tech",
    contactEmail: about.contactEmail || about.email || "",
    phone: about.phone || "",
    website: about.website || "",
    location: about.location || "",
    instagramUrl: about.instagramUrl || "",
    linkedinUrl: about.linkedinUrl || "",
    facebookUrl: about.facebookUrl || "",
    youtubeUrl: about.youtubeUrl || "",
    githubUrl: about.githubUrl || "",
    mission: about.mission || "",
    vision: about.vision || "",
  };
}

function isValidHttpOrDomainUrl(raw: string): boolean {
  const normalized = normalizeUrl(raw);
  if (!normalized) return false;
  try {
    const parsed = new URL(normalized);
    return Boolean(parsed.hostname && parsed.hostname.includes("."));
  } catch {
    return false;
  }
}

function isValidContactPhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const cleaned = trimmed.replace(/[\s-]/g, "");
  // Reject bare dialing prefix like "+91" without subscriber digits
  if (/^\+\d{1,4}$/.test(cleaned)) return false;
  try {
    if (isValidPhoneNumber(cleaned, "IN")) return true;
  } catch {
    // Fall through to length check for edge formatting
  }
  const digits = cleaned.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

export function OrgAboutPage({ initialAbout }: { initialAbout: OrgAbout }) {
  const router = useRouter();
  const [savedSnapshot, setSavedSnapshot] = useState<OrgAbout>(initialAbout);
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState<FormState>(() => toFormState(initialAbout));
  const [logo, setLogo] = useState<ImageUploadState>({
    file: null,
    preview: initialAbout.logoUrl || null,
    removed: false,
  });
  const [banner, setBanner] = useState<ImageUploadState>({
    file: null,
    preview: initialAbout.bannerUrl || null,
    removed: false,
  });

  const [activeSection, setActiveSection] = useState("basic");
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState("");
  const [mediaError, setMediaError] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [cropSession, setCropSession] = useState<{ target: "logo" | "banner"; sourceUrl: string } | null>(null);
  const [logoOriginalUrl, setLogoOriginalUrl] = useState<string | null>(initialAbout.logoUrl || null);
  const [bannerOriginalUrl, setBannerOriginalUrl] = useState<string | null>(initialAbout.bannerUrl || null);
  const [logoDragOver, setLogoDragOver] = useState(false);
  const [bannerDragOver, setBannerDragOver] = useState(false);

  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isProgrammaticScrollRef = useRef(false);
  const scrollUnlockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      if (scrollUnlockTimerRef.current) clearTimeout(scrollUnlockTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (previewOpen || cropSession) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [previewOpen, cropSession]);

  useEffect(() => {
    let rafId = 0;

    const updateActiveFromScroll = () => {
      rafId = 0;
      if (isProgrammaticScrollRef.current) return;

      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;
      if (atBottom) {
        const lastId = SECTIONS[SECTIONS.length - 1]?.id;
        if (lastId) setActiveSection(lastId);
        return;
      }

      const anchorY = 190;
      let current = SECTIONS[0].id;
      for (const { id } of SECTIONS) {
        const el = sectionRefs.current[id];
        if (!el) continue;
        if (el.getBoundingClientRect().top <= anchorY) {
          current = id;
        }
      }
      setActiveSection(current);
    };

    const handleScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateActiveFromScroll);
      }
    };

    const handleScrollEnd = () => {
      isProgrammaticScrollRef.current = false;
      if (scrollUnlockTimerRef.current) {
        clearTimeout(scrollUnlockTimerRef.current);
        scrollUnlockTimerRef.current = null;
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("scrollend", handleScrollEnd);
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("scrollend", handleScrollEnd);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const setField = <K extends keyof FormState>(key: K, val: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const scrollTo = (id: string) => {
    setActiveSection(id);
    const el = sectionRefs.current[id];
    if (!el) return;
    isProgrammaticScrollRef.current = true;
    if (scrollUnlockTimerRef.current) clearTimeout(scrollUnlockTimerRef.current);
    scrollUnlockTimerRef.current = setTimeout(() => {
      isProgrammaticScrollRef.current = false;
    }, 850);
    const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 156);
    window.scrollTo({ top, behavior: "smooth" });
  };

  const handleSelectImageFile = (target: "logo" | "banner", file: File | undefined | null) => {
    if (!file) return;
    const preset = target === "logo" ? IMAGE_PRESETS.orgLogo : IMAGE_PRESETS.orgBanner;
    const validationError = validateImageFile(file, {
      maxBytes: preset.maxBytes,
      label: preset.label,
    });
    if (validationError) {
      setMediaError(validationError);
      return;
    }

    setMediaError("");
    const objUrl = URL.createObjectURL(file);
    if (target === "logo") {
      setLogoOriginalUrl(objUrl);
    } else {
      setBannerOriginalUrl(objUrl);
    }
    setCropSession({ target, sourceUrl: objUrl });
  };

  function validateBeforeSave(): { message: string; section: string } | null {
    if (!form.name.trim()) {
      return { message: "Organization Name is required.", section: "basic" };
    }
    if (!form.category.trim()) {
      return { message: "Organization Category is required.", section: "basic" };
    }
    if (!form.tagline.trim()) {
      return { message: "Short Description / Tagline is required.", section: "basic" };
    }
    if (!form.description.trim()) {
      return { message: "Full Description is required.", section: "basic" };
    }
    if (!banner.preview && !banner.file) {
      return { message: "Cover / Banner Image is required.", section: "basic" };
    }
    if (!logo.preview && !logo.file) {
      return { message: "Organization Logo is required.", section: "basic" };
    }

    const email = form.contactEmail.trim();
    if (!email) {
      return { message: "Official Email Address is required.", section: "contact" };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { message: "Please enter a valid Official Email Address.", section: "contact" };
    }

    if (!form.phone.trim()) {
      return { message: "Contact Number is required.", section: "contact" };
    }
    if (!isValidContactPhone(form.phone)) {
      return { message: "Please enter a valid Contact Number.", section: "contact" };
    }

    if (!form.website.trim()) {
      return { message: "Website URL is required.", section: "contact" };
    }
    if (!isValidHttpOrDomainUrl(form.website)) {
      return { message: "Please enter a valid Website URL (e.g. https://yourorg.com).", section: "contact" };
    }

    for (const { key, label } of SOCIAL_FIELDS) {
      const val = form[key].trim();
      if (val && !isValidHttpOrDomainUrl(val)) {
        return { message: `Please enter a valid ${label} URL.`, section: "social" };
      }
    }

    return null;
  }

  async function handleSave() {
    const validation = validateBeforeSave();
    if (validation) {
      setError(validation.message);
      scrollTo(validation.section);
      return;
    }

    setSaving(true);
    setError("");
    try {
      let logoKey: string | undefined;
      let bannerKey: string | undefined;

      if (logo.file) {
        logoKey = await uploadImageAsset({
          targetType: "org_image",
          file: logo.file,
          maxBytes: IMAGE_PRESETS.orgLogo.maxBytes,
          label: IMAGE_PRESETS.orgLogo.label,
          optimize: {
            maxWidth: IMAGE_PRESETS.orgLogo.targetWidth,
            maxHeight: IMAGE_PRESETS.orgLogo.targetHeight,
            baseName: "org-logo",
          },
        });
      }
      if (banner.file) {
        bannerKey = await uploadImageAsset({
          targetType: "org_image",
          file: banner.file,
          maxBytes: IMAGE_PRESETS.orgBanner.maxBytes,
          label: IMAGE_PRESETS.orgBanner.label,
          optimize: {
            maxWidth: IMAGE_PRESETS.orgBanner.targetWidth,
            maxHeight: IMAGE_PRESETS.orgBanner.targetHeight,
            baseName: "org-banner",
          },
        });
      }

      const payload: Record<string, string | null | undefined> = {
        name: form.name.trim(),
        tagline: form.tagline.trim() || null,
        description: form.description.trim() || null,
        category: form.category || null,
        contactEmail: form.contactEmail.trim() || null,
        phone: form.phone.trim() || null,
        website: form.website.trim() || null,
        location: form.location.trim() || null,
        instagramUrl: form.instagramUrl.trim() || null,
        linkedinUrl: form.linkedinUrl.trim() || null,
        facebookUrl: form.facebookUrl.trim() || null,
        youtubeUrl: form.youtubeUrl.trim() || null,
        githubUrl: form.githubUrl.trim() || null,
        mission: form.mission.trim() || null,
        vision: form.vision.trim() || null,
      };

      if (logoKey) {
        payload.logoKey = logoKey;
      } else if (logo.removed) {
        payload.logoUrl = null;
      }

      if (bannerKey) {
        payload.bannerKey = bannerKey;
      } else if (banner.removed) {
        payload.bannerUrl = null;
      }

      const res = await api.org.updateAbout(payload);
      setSavedSnapshot(res.about);
      setForm(toFormState(res.about));
      setLogo({ file: null, preview: res.about.logoUrl || null, removed: false });
      setBanner({ file: null, preview: res.about.bannerUrl || null, removed: false });
      setLogoOriginalUrl(res.about.logoUrl || null);
      setBannerOriginalUrl(res.about.bannerUrl || null);
      setIsEditing(false);
      setSavedNotice(true);
      router.refresh();
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      savedTimerRef.current = setTimeout(() => setSavedNotice(false), 2200);
    } catch (err) {
      setError(getErrorMessage(err, "Failed to save organisation details"));
    } finally {
      setSaving(false);
    }
  }

  function handleCancelEdit() {
    setForm(toFormState(savedSnapshot));
    setLogo({ file: null, preview: savedSnapshot.logoUrl || null, removed: false });
    setBanner({ file: null, preview: savedSnapshot.bannerUrl || null, removed: false });
    setLogoOriginalUrl(savedSnapshot.logoUrl || null);
    setBannerOriginalUrl(savedSnapshot.bannerUrl || null);
    setCropSession(null);
    setError("");
    setMediaError("");
    setIsEditing(false);
  }

  const inputCls = isEditing
    ? "h-11 w-full px-4 rounded-xl border border-[#E5E5EA] bg-white text-[14px] text-[#111111] placeholder:text-[#9E9EA7] shadow-none focus-visible:ring-0 focus:outline-none focus:border-[#9E9EA7] transition-colors"
    : "h-11 w-full px-4 rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] text-[14px] text-[#111111] placeholder:text-[#9E9EA7] shadow-none focus-visible:ring-0 focus:outline-none cursor-default disabled:opacity-100";
  const textareaCls = isEditing
    ? "w-full px-4 py-3 rounded-xl border border-[#E5E5EA] bg-white text-[14px] text-[#111111] placeholder:text-[#9E9EA7] focus:outline-none focus:border-[#9E9EA7] transition-colors resize-y overflow-hidden leading-relaxed"
    : "w-full px-4 py-3 rounded-xl border border-[#EFEFF2] bg-[#FAFAFB] text-[14px] text-[#111111] placeholder:text-[#9E9EA7] focus:outline-none resize-none overflow-hidden leading-relaxed cursor-default";

  const activeSocials = SOCIAL_FIELDS.filter((s) => Boolean(form[s.key]?.trim()));

  const renderActionButtons = (mobile = false) => (
    <>
      <button
        type="button"
        onClick={() => setPreviewOpen(true)}
        className={`inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-[#E5E5EA] text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-all ${
          mobile ? "h-10 w-full px-3" : "px-3 py-1.5 rounded-[8px]"
        }`}
      >
        <Eye size={13} />
        Preview
      </button>
      {isEditing ? (
        <>
          <button
            type="button"
            onClick={handleCancelEdit}
            disabled={saving}
            className={`inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-all disabled:opacity-50 ${
              mobile ? "h-10 w-full px-3" : "px-3 py-1.5 rounded-[8px]"
            }`}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className={`inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold text-[#111111] transition-all hover:opacity-90 disabled:opacity-50 ${
              mobile ? "h-10 w-full px-3 rounded-[10px] col-span-2" : "px-3.5 py-1.5 rounded-[8px]"
            }`}
            style={{ background: "linear-gradient(135deg, #cfe467 0%, #c0d955 100%)" }}
          >
            {saving ? (
              <>
                <Loader2 size={13} className="animate-spin" />
                Saving...
              </>
            ) : (
              "Save Changes"
            )}
          </button>
        </>
      ) : (
        <>
          {savedNotice && !mobile && (
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#4d6208] mr-1">
              <Check size={13} />
              Saved
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setSavedNotice(false);
              setIsEditing(true);
            }}
            className={`inline-flex items-center justify-center gap-1.5 text-[13px] font-semibold text-[#111111] transition-all hover:opacity-90 ${
              mobile ? "h-10 w-full px-3 rounded-[10px]" : "px-3.5 py-1.5 rounded-[8px]"
            }`}
            style={{ background: "linear-gradient(135deg, #cfe467 0%, #c0d955 100%)" }}
          >
            <Pencil size={13} />
            Edit
          </button>
        </>
      )}
    </>
  );

  return (
    <div className="min-h-screen w-full min-w-0 bg-[#F7F7F8] flex flex-col items-center lg:-mt-8">
      {/* Sticky Topbar (Desktop) */}
      <div className="hidden lg:block sticky top-[56px] z-20 w-full max-w-7xl mx-auto px-0 sm:px-2 pt-6 pb-2 bg-[#F7F7F8]">
        <div className="bg-white rounded-[20px] border border-[#E5E5EA] px-4 h-[64px] flex items-center justify-end gap-2 shadow-sm">
          <div className="flex items-center gap-2 shrink-0">
            {renderActionButtons(false)}
          </div>
        </div>
        {error && (
          <div className="mt-2 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-600 text-[13px] font-medium flex items-center justify-between gap-3">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} className="text-red-500 hover:text-red-700">
              <X size={14} />
            </button>
          </div>
        )}
      </div>

      {/* Mobile Validation Error Banner (only renders when error exists) */}
      {error && (
        <div className="lg:hidden sticky top-[56px] z-20 w-full max-w-7xl mx-auto pt-4 bg-[#F7F7F8]">
          <div className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-600 text-[13px] font-medium flex items-center justify-between gap-3 shadow-sm">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} className="text-red-500 hover:text-red-700 shrink-0">
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Main Content: Profile-style 30% Sticky Sidebar + 70% Section Cards */}
      <div className="flex flex-col lg:flex-row gap-5 lg:gap-6 max-w-7xl mx-auto w-full px-0 sm:px-2 lg:pt-3 pb-4 lg:pb-20 items-start min-w-0">
        {/* Left 30%: Sticky Identity Card + Nav */}
        <aside className="w-full lg:w-[30%] shrink-0 lg:sticky lg:top-[138px] flex flex-col gap-4">
          <div className="bg-white rounded-[20px] border border-[#E5E5EA] overflow-hidden">
            {/* Mini Banner */}
            <div className="h-24 w-full bg-[#F5F5F7] relative border-b border-[#E5E5EA]">
              {banner.preview ? (
                <img src={banner.preview} alt="Cover banner" className="w-full h-full object-cover" />
              ) : (
                <div
                  className="w-full h-full"
                  style={{ background: "linear-gradient(135deg, #F5F5F7 0%, #EBF2C2 100%)" }}
                />
              )}
            </div>
            <div className="p-6 pt-0">
              <div className="-mt-7 mb-3 flex items-end justify-between gap-3">
                <div className="relative group">
                  <Avatar className="w-[56px] h-[56px] rounded-full border-2 border-white shadow-sm bg-white">
                    {logo.preview && <AvatarImage src={logo.preview} alt={form.name} className="object-cover" />}
                    <AvatarFallback className="bg-[#F5F5F7] text-[#111111] font-bold text-base rounded-full">
                      {getInitials(form.name)}
                    </AvatarFallback>
                  </Avatar>
                  {isEditing && (
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      title="Upload logo"
                      className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-white border border-[#E5E5EA] flex items-center justify-center text-[#111111] shadow-sm hover:bg-[#F5F5F7] transition-colors"
                    >
                      <Camera size={11} />
                    </button>
                  )}
                </div>
                {form.category && (
                  <span className="translate-y-2 px-2.5 py-1 rounded-lg bg-[#cfe467]/30 text-[#111111] text-[11px] font-semibold">
                    {form.category}
                  </span>
                )}
              </div>

              <p className="text-[15px] font-bold text-[#111111] truncate">
                {form.name || "Organisation Name"}
              </p>
              <p className="text-[12px] text-[#6E6E73] mt-0.5 line-clamp-2">
                {form.tagline || "Add a short tagline describing your organisation"}
              </p>
              {form.location && (
                <p className="text-[11px] text-[#9E9EA7] mt-2 flex items-center gap-1 truncate">
                  <MapPin size={11} className="shrink-0" />
                  {form.location}
                </p>
              )}
            </div>
          </div>

          <div className="hidden lg:flex lg:flex-col bg-white rounded-[20px] border border-[#E5E5EA] p-2 gap-1">
            {SECTIONS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => scrollTo(id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all text-left whitespace-nowrap ${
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
                <Icon size={14} strokeWidth={1.8} />
                {label}
              </button>
            ))}
          </div>
        </aside>

        {/* Right 70%: Section Cards */}
        <div className="flex-1 min-w-0 flex flex-col gap-5 w-full">
          {/* 1. Basic Information */}
          <div ref={(el) => { sectionRefs.current["basic"] = el; }}>
            <SectionCard id="basic" title="Basic Information">
              <TwoCol>
                <div className="flex flex-col gap-2">
                  <label className="text-[12px] font-semibold text-[#6E6E73]">
                    Organization Name <span className="text-red-500">*</span>
                  </label>
                  <Input
                    value={form.name}
                    disabled={!isEditing}
                    readOnly={!isEditing}
                    onChange={(e) => setField("name", e.target.value)}
                    placeholder="e.g. IEEE Student Branch"
                    className={inputCls}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-[12px] font-semibold text-[#6E6E73]">
                    Organization Category <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={form.category}
                    disabled={!isEditing}
                    onChange={(e) => setField("category", e.target.value)}
                    className={`${inputCls} ${!isEditing ? "appearance-none" : ""}`}
                  >
                    {ORG_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </TwoCol>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[12px] font-semibold text-[#6E6E73]">
                    Short Description / Tagline <span className="text-red-500">*</span>
                  </label>
                  {isEditing && (
                    <span
                      className={`text-[11px] font-medium tabular-nums ${
                        form.tagline.length >= TAGLINE_MAX_LENGTH
                          ? "text-red-500"
                          : form.tagline.length >= TAGLINE_MAX_LENGTH - 20
                            ? "text-amber-600"
                            : "text-[#9E9EA7]"
                      }`}
                    >
                      {form.tagline.length} / {TAGLINE_MAX_LENGTH}
                    </span>
                  )}
                </div>
                <Input
                  value={form.tagline}
                  disabled={!isEditing}
                  readOnly={!isEditing}
                  maxLength={TAGLINE_MAX_LENGTH}
                  onChange={(e) => setField("tagline", e.target.value.slice(0, TAGLINE_MAX_LENGTH))}
                  placeholder="A crisp one-line summary of your community or club"
                  className={inputCls}
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[12px] font-semibold text-[#6E6E73]">
                    Full Description <span className="text-red-500">*</span>
                  </label>
                  {isEditing && (
                    <span
                      className={`text-[11px] font-medium tabular-nums ${
                        form.description.length >= DESCRIPTION_MAX_LENGTH
                          ? "text-red-500"
                          : form.description.length >= DESCRIPTION_MAX_LENGTH - 100
                            ? "text-amber-600"
                            : "text-[#9E9EA7]"
                      }`}
                    >
                      {form.description.length} / {DESCRIPTION_MAX_LENGTH}
                    </span>
                  )}
                </div>
                <AutoTextarea
                  minHeight={112}
                  disabled={!isEditing}
                  maxLength={DESCRIPTION_MAX_LENGTH}
                  value={form.description}
                  onChange={(val) => setField("description", val.slice(0, DESCRIPTION_MAX_LENGTH))}
                  placeholder="Tell students and attendees about your organisation, what events you host, and who can join..."
                  className={textareaCls}
                />
              </div>

              <GroupDivider label="Brand Media" />
              {mediaError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-600 text-[12px] font-medium flex items-center justify-between gap-3">
                  <span>{mediaError}</span>
                  <button type="button" onClick={() => setMediaError("")} className="text-red-500 hover:text-red-700 shrink-0">
                    <X size={13} />
                  </button>
                </div>
              )}

              <div className="flex flex-col gap-6">
                {/* Banner Upload — full card width */}
                <div className="flex flex-col gap-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <label className="text-[12px] font-semibold text-[#6E6E73]">
                        Cover / Banner Image <span className="text-red-500">*</span>
                      </label>
                      <MediaSpecTooltip text={IMAGE_PRESETS.orgBanner.recommendedText} />
                    </div>
                    {banner.file && (
                      <span className="text-[10px] font-medium text-[#6E6E73]">
                        {formatFileSize(banner.file.size)}
                      </span>
                    )}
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
                    onClick={() => isEditing && bannerInputRef.current?.click()}
                    onDragOver={(e) => {
                      if (!isEditing) return;
                      e.preventDefault();
                      setBannerDragOver(true);
                    }}
                    onDragLeave={() => setBannerDragOver(false)}
                    onDrop={(e) => {
                      if (!isEditing) return;
                      e.preventDefault();
                      setBannerDragOver(false);
                      handleSelectImageFile("banner", e.dataTransfer.files?.[0]);
                    }}
                    style={{ aspectRatio: `${BANNER_ASPECT}` }}
                    className={`relative w-full rounded-2xl border-2 bg-[#F7F7F8] overflow-hidden transition-colors flex flex-col items-center justify-center group ${
                      isEditing
                        ? `border-dashed cursor-pointer ${bannerDragOver ? "border-[#cfe467] bg-[#cfe467]/10" : "border-[#E5E5EA] hover:border-[#cfe467]"}`
                        : "border-solid border-[#EFEFF2] cursor-default"
                    }`}
                  >
                    {banner.preview ? (
                      <>
                        <img src={banner.preview} alt="Organization banner" className="w-full h-full object-cover" />
                        {isEditing && (
                          <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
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
                                const src = bannerOriginalUrl || banner.preview;
                                if (src) setCropSession({ target: "banner", sourceUrl: src });
                              }}
                              className="h-7 px-2.5 rounded-full bg-black/65 text-white text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-black/85 transition-colors"
                            >
                              <Crop size={12} />
                              Frame
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setBanner({ file: null, preview: null, removed: true });
                                setBannerOriginalUrl(null);
                              }}
                              className="w-7 h-7 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/85 transition-colors"
                              aria-label="Remove banner"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className={`flex flex-col items-center gap-1.5 text-[#6E6E73] px-4 text-center ${isEditing ? "group-hover:text-[#111111]" : ""}`}>
                        <Upload size={22} className="opacity-60" />
                        <span className="text-[13px] font-medium">
                          {isEditing ? "Upload or drag & drop Cover Banner" : "No cover banner uploaded"}
                        </span>
                        {isEditing && (
                          <span className="text-[11px] opacity-70">1600 × 500 px · Crop & frame after upload</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Logo / Profile Picture Upload — single card */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-1.5">
                    <label className="text-[12px] font-semibold text-[#6E6E73]">
                      Organization Logo <span className="text-red-500">*</span>
                    </label>
                    <MediaSpecTooltip text={IMAGE_PRESETS.orgLogo.recommendedText} />
                  </div>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept={IMAGE_ACCEPT}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      handleSelectImageFile("logo", file);
                    }}
                  />
                  <div
                    onClick={() => isEditing && logoInputRef.current?.click()}
                    onDragOver={(e) => {
                      if (!isEditing) return;
                      e.preventDefault();
                      setLogoDragOver(true);
                    }}
                    onDragLeave={() => setLogoDragOver(false)}
                    onDrop={(e) => {
                      if (!isEditing) return;
                      e.preventDefault();
                      setLogoDragOver(false);
                      handleSelectImageFile("logo", e.dataTransfer.files?.[0]);
                    }}
                    className={`relative w-36 h-36 sm:w-40 sm:h-40 rounded-2xl border-2 bg-[#F7F7F8] overflow-hidden transition-colors flex flex-col items-center justify-center group ${
                      isEditing
                        ? `border-dashed cursor-pointer ${logoDragOver ? "border-[#cfe467] bg-[#cfe467]/10" : "border-[#E5E5EA] hover:border-[#cfe467]"}`
                        : "border-solid border-[#EFEFF2] cursor-default"
                    }`}
                  >
                    {logo.preview ? (
                      <>
                        <img src={logo.preview} alt="Organization logo" className="w-full h-full object-cover" />
                        {isEditing && (
                          <>
                            <div className="absolute top-2 right-2 flex items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const src = logoOriginalUrl || logo.preview;
                                  if (src) setCropSession({ target: "logo", sourceUrl: src });
                                }}
                                title="Frame logo"
                                className="h-7 px-2 rounded-full bg-black/65 text-white text-[10px] font-semibold inline-flex items-center gap-1 hover:bg-black/85 transition-colors"
                              >
                                <Crop size={11} />
                                Frame
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setLogo({ file: null, preview: null, removed: true });
                                  setLogoOriginalUrl(null);
                                }}
                                aria-label="Remove logo"
                                className="w-7 h-7 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/85 transition-colors"
                              >
                                <X size={13} />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                logoInputRef.current?.click();
                              }}
                              className="absolute bottom-2 left-2 right-2 h-7 rounded-lg bg-black/65 text-white text-[11px] font-semibold opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1"
                            >
                              <Upload size={11} />
                              Replace
                            </button>
                          </>
                        )}
                      </>
                    ) : (
                      <div className={`flex flex-col items-center gap-1 text-[#6E6E73] px-3 text-center ${isEditing ? "group-hover:text-[#111111]" : ""}`}>
                        <Upload size={18} className="opacity-60" />
                        <span className="text-[12px] font-medium">
                          {isEditing ? "Upload Logo" : "No logo"}
                        </span>
                        {isEditing && <span className="text-[10px] opacity-65">1:1 Square</span>}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </SectionCard>
          </div>

          {/* 2. Contact Information */}
          <div ref={(el) => { sectionRefs.current["contact"] = el; }}>
            <SectionCard id="contact" title="Contact Information">
              <TwoCol>
                <div className="flex flex-col gap-2">
                  <label className="text-[12px] font-semibold text-[#6E6E73]">
                    Official Email Address <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-2.5">
                    <div className="w-11 h-11 rounded-xl bg-[#F5F5F7] flex items-center justify-center shrink-0">
                      <Mail size={15} className="text-[#6E6E73]" />
                    </div>
                    <Input
                      type="email"
                      value={form.contactEmail}
                      disabled={!isEditing}
                      readOnly={!isEditing}
                      onChange={(e) => setField("contactEmail", e.target.value)}
                      placeholder="contact@yourorg.edu"
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-[12px] font-semibold text-[#6E6E73]">
                    Contact Number <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-2.5">
                    <div className="w-11 h-11 rounded-xl bg-[#F5F5F7] flex items-center justify-center shrink-0">
                      <Phone size={15} className="text-[#6E6E73]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <PhoneInput
                        value={form.phone}
                        disabled={!isEditing}
                        readOnly={!isEditing}
                        onChange={(val) => setField("phone", val)}
                        placeholder="+91 00000 00000"
                        className="h-11"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-[12px] font-semibold text-[#6E6E73]">
                    Website URL <span className="text-red-500">*</span>
                  </label>
                  <div className="flex items-center gap-2.5">
                    <div className="w-11 h-11 rounded-xl bg-[#F5F5F7] flex items-center justify-center shrink-0">
                      <Globe size={15} className="text-[#6E6E73]" />
                    </div>
                    <Input
                      type="url"
                      value={form.website}
                      disabled={!isEditing}
                      readOnly={!isEditing}
                      onChange={(e) => setField("website", e.target.value)}
                      placeholder="https://yourorg.com"
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-[12px] font-semibold text-[#6E6E73]">
                    Location / Address <span className="text-[#9E9EA7] font-normal">(Optional)</span>
                  </label>
                  <div className="flex items-center gap-2.5">
                    <div className="w-11 h-11 rounded-xl bg-[#F5F5F7] flex items-center justify-center shrink-0">
                      <MapPin size={15} className="text-[#6E6E73]" />
                    </div>
                    <Input
                      value={form.location}
                      disabled={!isEditing}
                      readOnly={!isEditing}
                      onChange={(e) => setField("location", e.target.value)}
                      placeholder="e.g. Block B, Main Campus, Kochi"
                      className={inputCls}
                    />
                  </div>
                </div>
              </TwoCol>
            </SectionCard>
          </div>

          {/* 3. Social Media Links */}
          <div ref={(el) => { sectionRefs.current["social"] = el; }}>
            <SectionCard id="social" title="Social Media Links" optional>
              <div className="flex flex-col gap-4">
                {SOCIAL_FIELDS.map(({ key, label, placeholder, icon, color }) => (
                  <div key={key} className="flex items-center gap-3">
                    <div
                      className="w-11 h-11 rounded-xl bg-[#F5F5F7] flex items-center justify-center shrink-0"
                      style={{ color }}
                    >
                      {icon}
                    </div>
                    <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-[110px_1fr] items-center gap-2 sm:gap-4">
                      <label className="text-[13px] font-semibold text-[#111111]">
                        {label}
                      </label>
                      <Input
                        type="url"
                        value={form[key]}
                        disabled={!isEditing}
                        readOnly={!isEditing}
                        onChange={(e) => setField(key, e.target.value)}
                        placeholder={placeholder}
                        className={inputCls}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>

          {/* 4. Mission & Vision */}
          <div ref={(el) => { sectionRefs.current["mission"] = el; }}>
            <SectionCard id="mission" title="Mission & Vision" optional>
              <div className="flex flex-col gap-5">
                <div className="flex flex-col gap-2">
                  <label className="text-[12px] font-semibold text-[#6E6E73]">
                    Mission Statement
                  </label>
                  <AutoTextarea
                    minHeight={108}
                    disabled={!isEditing}
                    value={form.mission}
                    onChange={(val) => setField("mission", val)}
                    placeholder="What drives your organisation today..."
                    className={textareaCls}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-[12px] font-semibold text-[#6E6E73]">
                    Vision Statement
                  </label>
                  <AutoTextarea
                    minHeight={108}
                    disabled={!isEditing}
                    value={form.vision}
                    onChange={(val) => setField("vision", val)}
                    placeholder="Where your organisation aims to go in the future..."
                    className={textareaCls}
                  />
                </div>
              </div>
            </SectionCard>
          </div>

          {/* Mobile Bottom Action Card (after scrolling all sections) */}
          <div className="lg:hidden bg-white rounded-[20px] border border-[#E5E5EA] p-2.5 grid grid-cols-2 gap-2.5">
            {renderActionButtons(true)}
          </div>
        </div>
      </div>

      {/* Big Wide & Full-Height User Preview Modal */}
      {previewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
          <div
            className="absolute inset-0 bg-black/45 backdrop-blur-sm"
            onClick={() => setPreviewOpen(false)}
          />
          <div className="relative w-[96vw] max-w-6xl h-[92vh] bg-[#F7F7F8] rounded-[24px] border border-[#E5E5EA] shadow-lg flex flex-col overflow-hidden">
            {/* Preview Modal Header */}
            <div className="px-5 sm:px-6 py-3.5 bg-white border-b border-[#E5E5EA] flex items-center justify-between gap-4 shrink-0">
              <p className="text-[14px] font-normal text-[#6E6E73]">
                User Side View
              </p>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#111111] hover:bg-[#E5E5EA] flex items-center justify-center transition-colors shrink-0"
                aria-label="Close preview"
              >
                <X size={15} />
              </button>
            </div>

            {/* Preview Modal Scrollable Content */}
            <div className="flex-1 overflow-y-auto">
              <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 flex flex-col gap-6">
                {/* Hero Cover + Identity Card */}
                <div className="bg-white rounded-[20px] border border-[#E5E5EA] overflow-hidden">
                  <div style={{ aspectRatio: `${BANNER_ASPECT}` }} className="w-full bg-[#F5F5F7] relative">
                    {banner.preview ? (
                      <img src={banner.preview} alt="Cover banner" className="w-full h-full object-cover" />
                    ) : (
                      <div
                        className="w-full h-full"
                        style={{ background: "linear-gradient(135deg, #F5F5F7 0%, #E5E5EA 100%)" }}
                      />
                    )}
                  </div>

                  <div className="px-6 sm:px-8 pb-7 pt-0">
                    <div className="-mt-12 sm:-mt-14 mb-4 flex items-end justify-between gap-4">
                      <Avatar className="w-24 h-24 sm:w-28 sm:h-28 rounded-full border-4 border-white bg-[#F5F5F7] shadow-sm">
                        {logo.preview && <AvatarImage src={logo.preview} alt={form.name} className="object-cover" />}
                        <AvatarFallback className="bg-[#F5F5F7] text-[#6E6E73] font-semibold text-2xl rounded-full">
                          {getInitials(form.name)}
                        </AvatarFallback>
                      </Avatar>
                      {form.category && (
                        <span className="translate-y-1.5 h-7 inline-flex items-center px-3 bg-[#F5F5F7] text-[#6E6E73] text-[11px] font-semibold rounded-lg uppercase tracking-wider">
                          {form.category}
                        </span>
                      )}
                    </div>

                    <h1 className="text-2xl sm:text-[32px] font-bold text-[#111111] tracking-tight leading-tight">
                      {form.name || "Organisation Name"}
                    </h1>
                    {form.tagline && (
                      <p className="text-[15px] sm:text-[16px] text-[#6E6E73] font-normal mt-2 leading-relaxed max-w-3xl">
                        {form.tagline}
                      </p>
                    )}
                    {form.location && (
                      <div className="mt-4 pt-4 border-t border-[#F0F0F2] flex flex-wrap items-center gap-4 text-[13px] text-[#6E6E73]">
                        <span className="inline-flex items-center gap-2 font-medium">
                          <span className="w-7 h-7 rounded-lg bg-[#F5F5F7] flex items-center justify-center shrink-0">
                            <MapPin size={13} className="text-[#6E6E73]" strokeWidth={1.6} />
                          </span>
                          {form.location}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                  {/* Left 2/3: About + Mission & Vision */}
                  <div className="lg:col-span-2 flex flex-col gap-6">
                    <div className="bg-white rounded-[20px] border border-[#E5E5EA] p-6 sm:p-7">
                      <h2 className="text-[16px] font-bold text-[#111111] tracking-tight mb-3">About</h2>
                      <div className="h-px w-full bg-[#F0F0F2] mb-4" />
                      {form.description ? (
                        <p className="text-[14.5px] text-[#3A3A3C] whitespace-pre-line leading-[1.75]">
                          {form.description}
                        </p>
                      ) : (
                        <p className="text-[14px] text-[#9E9EA7] italic">
                          No description added yet.
                        </p>
                      )}
                    </div>

                    {(form.mission.trim() || form.vision.trim()) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        {form.mission.trim() && (
                          <div className="bg-white rounded-[20px] border border-[#E5E5EA] p-6 flex flex-col gap-3">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-[10px] bg-[#F5F5F7] flex items-center justify-center text-[#6E6E73] shrink-0">
                                <Target size={16} strokeWidth={1.6} />
                              </div>
                              <h3 className="text-[15px] font-bold text-[#111111] tracking-tight">Our Mission</h3>
                            </div>
                            <p className="text-[14px] text-[#3A3A3C] whitespace-pre-line leading-relaxed">
                              {form.mission}
                            </p>
                          </div>
                        )}
                        {form.vision.trim() && (
                          <div className="bg-white rounded-[20px] border border-[#E5E5EA] p-6 flex flex-col gap-3">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-[10px] bg-[#F5F5F7] flex items-center justify-center text-[#6E6E73] shrink-0">
                                <Lightbulb size={16} strokeWidth={1.6} />
                              </div>
                              <h3 className="text-[15px] font-bold text-[#111111] tracking-tight">Our Vision</h3>
                            </div>
                            <p className="text-[14px] text-[#3A3A3C] whitespace-pre-line leading-relaxed">
                              {form.vision}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right 1/3: Contact + Social Links */}
                  <div className="flex flex-col gap-6">
                    <div className="bg-white rounded-[20px] border border-[#E5E5EA] p-6 flex flex-col gap-3">
                      <h2 className="text-[15px] font-bold text-[#111111] tracking-tight">Contact Information</h2>
                      {!form.contactEmail && !form.phone && !form.website && !form.location ? (
                        <p className="text-[13px] text-[#9E9EA7] italic">No contact details added yet.</p>
                      ) : (
                        <div className="flex flex-col gap-1">
                          {form.contactEmail && (
                            <a
                              href={`mailto:${form.contactEmail}`}
                              className="-mx-2 px-2 py-2 rounded-xl flex items-center gap-3 text-[13px] text-[#111111] hover:bg-[#F7F7F8] transition-colors"
                            >
                              <div className="w-9 h-9 rounded-[10px] bg-[#F5F5F7] flex items-center justify-center shrink-0">
                                <Mail size={14} className="text-[#6E6E73]" strokeWidth={1.6} />
                              </div>
                              <span className="truncate font-medium">{form.contactEmail}</span>
                            </a>
                          )}
                          {form.phone && (
                            <a
                              href={`tel:${form.phone}`}
                              className="-mx-2 px-2 py-2 rounded-xl flex items-center gap-3 text-[13px] text-[#111111] hover:bg-[#F7F7F8] transition-colors"
                            >
                              <div className="w-9 h-9 rounded-[10px] bg-[#F5F5F7] flex items-center justify-center shrink-0">
                                <Phone size={14} className="text-[#6E6E73]" strokeWidth={1.6} />
                              </div>
                              <span className="truncate font-medium">{form.phone}</span>
                            </a>
                          )}
                          {form.website && (
                            <a
                              href={normalizeUrl(form.website)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="-mx-2 px-2 py-2 rounded-xl flex items-center gap-3 text-[13px] text-[#111111] hover:bg-[#F7F7F8] transition-colors"
                            >
                              <div className="w-9 h-9 rounded-[10px] bg-[#F5F5F7] flex items-center justify-center shrink-0">
                                <Globe size={14} className="text-[#6E6E73]" strokeWidth={1.6} />
                              </div>
                              <span className="truncate font-medium flex-1">
                                {form.website.replace(/^https?:\/\/(www\.)?/i, "")}
                              </span>
                              <ArrowUpRight size={13} className="text-[#9E9EA7] shrink-0" />
                            </a>
                          )}
                          {form.location && (
                            <div className="-mx-2 px-2 py-2 rounded-xl flex items-start gap-3 text-[13px] text-[#111111] hover:bg-[#F7F7F8] transition-colors">
                              <div className="w-9 h-9 rounded-[10px] bg-[#F5F5F7] flex items-center justify-center shrink-0">
                                <MapPin size={14} className="text-[#6E6E73]" strokeWidth={1.6} />
                              </div>
                              <span className="font-medium leading-snug pt-1.5">{form.location}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {activeSocials.length > 0 && (
                      <div className="bg-white rounded-[20px] border border-[#E5E5EA] p-6 flex flex-col gap-3">
                        <h2 className="text-[15px] font-bold text-[#111111] tracking-tight">Social Links</h2>
                        <div className="flex flex-col gap-1">
                          {activeSocials.map(({ key, label, icon, color }) => (
                            <a
                              key={key}
                              href={normalizeUrl(form[key])}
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
                                    {form[key].replace(/^https?:\/\/(www\.)?/i, "")}
                                  </p>
                                </div>
                              </div>
                              <ArrowUpRight size={13} className="text-[#9E9EA7] shrink-0" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Logo / Banner Framing & Crop Popup */}
      <ImageCropModal
        key={cropSession ? `${cropSession.target}:${cropSession.sourceUrl}` : "closed"}
        open={Boolean(cropSession)}
        sourceUrl={cropSession?.sourceUrl || null}
        aspectRatio={
          cropSession?.target === "logo"
            ? IMAGE_PRESETS.orgLogo.aspectRatio
            : IMAGE_PRESETS.orgBanner.aspectRatio
        }
        targetWidth={
          cropSession?.target === "logo"
            ? IMAGE_PRESETS.orgLogo.targetWidth
            : IMAGE_PRESETS.orgBanner.targetWidth
        }
        targetHeight={
          cropSession?.target === "logo"
            ? IMAGE_PRESETS.orgLogo.targetHeight
            : IMAGE_PRESETS.orgBanner.targetHeight
        }
        baseFileName={cropSession?.target === "logo" ? "org-logo" : "org-banner"}
        circularGuide={cropSession?.target === "logo"}
        onCancel={() => setCropSession(null)}
        onApply={(croppedFile, previewUrl) => {
          if (cropSession?.target === "logo") {
            setLogo({ file: croppedFile, preview: previewUrl, removed: false });
          } else if (cropSession?.target === "banner") {
            setBanner({ file: croppedFile, preview: previewUrl, removed: false });
          }
          setCropSession(null);
        }}
      />
    </div>
  );
}
