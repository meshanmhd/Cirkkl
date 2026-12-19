"use client";

import { useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import { ImageCropModal } from "@/components/ui/image-crop-modal";
import {
  formatFileSize,
  IMAGE_ACCEPT,
  MB,
  validateImageFile,
} from "@/lib/image-upload";

export interface ImageZoneValue {
  file: File | null;
  preview: string | null;
}

export interface ImageZoneCropConfig {
  aspectRatio: number;
  targetWidth: number;
  targetHeight: number;
  baseFileName: string;
}

export function ImageUploadZone({
  label,
  hint,
  aspectClass,
  value,
  onChange,
  required,
  maxBytes = 8 * MB,
  crop,
}: {
  label: string;
  hint: string;
  aspectClass: string;
  value: ImageZoneValue;
  onChange: (v: ImageZoneValue) => void;
  required?: boolean;
  maxBytes?: number;
  crop?: ImageZoneCropConfig;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [localError, setLocalError] = useState("");
  const [pendingCropUrl, setPendingCropUrl] = useState<string | null>(null);

  const maxMb = Number.isInteger(maxBytes / MB) ? maxBytes / MB : (maxBytes / MB).toFixed(1);

  const handleFile = (file: File | undefined | null) => {
    if (!file) return;
    const err = validateImageFile(file, { maxBytes, label });
    if (err) {
      setLocalError(err);
      return;
    }
    setLocalError("");
    const previewUrl = URL.createObjectURL(file);
    if (crop) {
      if (pendingCropUrl) URL.revokeObjectURL(pendingCropUrl);
      setPendingCropUrl(previewUrl);
      return;
    }
    onChange({ file, preview: previewUrl });
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-2">
        <label className="block text-[13px] font-semibold text-[#111111]">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
        {value.file && (
          <span className="text-[11px] font-medium text-[#6E6E73]">
            {formatFileSize(value.file.size)}
          </span>
        )}
      </div>
      <div
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        className={`relative w-full ${aspectClass} rounded-2xl border-2 border-dashed bg-[#F7F7F8] overflow-hidden group transition-colors cursor-pointer ${
          dragOver ? "border-[#cfe467] bg-[#cfe467]/10" : "border-[#E5E5EA] hover:border-[#cfe467]"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={IMAGE_ACCEPT}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            handleFile(file);
          }}
          className="hidden"
        />
        {value.preview ? (
          <>
            <img src={value.preview} alt={`${label} preview`} className="w-full h-full object-cover" />
            <div className="absolute top-2 right-2 z-20 flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  inputRef.current?.click();
                }}
                className="h-7 px-2.5 rounded-full bg-black/65 text-white text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-black/85 transition"
              >
                <Upload size={11} />
                Replace
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLocalError("");
                  onChange({ file: null, preview: null });
                }}
                aria-label={`Remove ${label}`}
                className="w-7 h-7 bg-black/65 rounded-full flex items-center justify-center text-white hover:bg-black/85 transition"
              >
                <X size={13} />
              </button>
            </div>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-[#6E6E73] group-hover:text-[#111111] transition-colors gap-1.5 px-4 text-center">
            <Upload size={22} className="opacity-50" />
            <p className="text-[13px] font-medium">Upload or drop {label}</p>
            <p className="text-[11px] opacity-60">
              {hint} · PNG, JPG, WebP · Max {maxMb} MB
            </p>
          </div>
        )}
      </div>
      {localError && (
        <p className="mt-1.5 text-[12px] font-medium text-red-600">{localError}</p>
      )}
      {crop && (
        <ImageCropModal
          key={pendingCropUrl || "closed"}
          open={Boolean(pendingCropUrl)}
          sourceUrl={pendingCropUrl}
          aspectRatio={crop.aspectRatio}
          targetWidth={crop.targetWidth}
          targetHeight={crop.targetHeight}
          baseFileName={crop.baseFileName}
          onCancel={() => {
            if (pendingCropUrl) URL.revokeObjectURL(pendingCropUrl);
            setPendingCropUrl(null);
          }}
          onApply={(croppedFile, previewUrl) => {
            if (pendingCropUrl) URL.revokeObjectURL(pendingCropUrl);
            setPendingCropUrl(null);
            onChange({ file: croppedFile, preview: previewUrl });
          }}
        />
      )}
    </div>
  );
}
