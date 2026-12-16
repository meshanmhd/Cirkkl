import type { UploadTargetType } from "@cirkkl/contracts";
import { api } from "@/lib/api";

export const MB = 1024 * 1024;

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

const ALLOWED_IMAGE_EXTENSIONS = /\.(png|jpe?g|webp)$/i;

export const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp";

export const IMAGE_PRESETS = {
  orgLogo: {
    label: "Organization Profile Picture",
    maxBytes: 5 * MB,
    maxMbLabel: "5 MB",
    targetWidth: 512,
    targetHeight: 512,
    aspectRatio: 1,
    aspectLabel: "1:1",
    recommendedText: "512 × 512 px (1:1) · PNG, JPG, WebP · Max 5 MB",
  },
  orgBanner: {
    label: "Cover / Banner Image",
    maxBytes: 8 * MB,
    maxMbLabel: "8 MB",
    targetWidth: 1600,
    targetHeight: 500,
    aspectRatio: 16 / 5,
    aspectLabel: "3.2:1",
    recommendedText: "1600 × 500 px (3.2:1) · PNG, JPG, WebP · Max 8 MB",
  },
  profileAvatar: {
    label: "Profile Picture",
    maxBytes: 5 * MB,
    maxMbLabel: "5 MB",
    maxWidth: 512,
    maxHeight: 512,
  },
  eventBanner: {
    label: "Event Banner",
    maxBytes: 8 * MB,
    maxMbLabel: "8 MB",
    maxWidth: 1920,
    maxHeight: 1080,
  },
  eventPoster: {
    label: "Event Poster",
    maxBytes: 8 * MB,
    maxMbLabel: "8 MB",
    maxWidth: 1200,
    maxHeight: 2134,
  },
  speakerAvatar: {
    label: "Speaker Photo",
    maxBytes: 5 * MB,
    maxMbLabel: "5 MB",
    maxWidth: 512,
    maxHeight: 512,
  },
  paymentProof: {
    label: "Payment Screenshot",
    maxBytes: 5 * MB,
    maxMbLabel: "5 MB",
    maxWidth: 1600,
    maxHeight: 1600,
  },
} as const;

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / MB).toFixed(2)} MB`;
}

/**
 * Validates file format (PNG, JPG, WebP) and maximum size before processing or uploading.
 * Returns null if valid, or a user-facing error message naming the allowed formats & max size.
 */
export function validateImageFile(
  file: File,
  { maxBytes, label = "Image" }: { maxBytes: number; label?: string }
): string | null {
  const mime = (file.type || "").split(";")[0]?.trim().toLowerCase();
  const hasValidMime = mime ? ALLOWED_IMAGE_MIME_TYPES.has(mime) : false;
  const hasValidExt = ALLOWED_IMAGE_EXTENSIONS.test(file.name || "");

  if (!hasValidMime && (!mime || mime === "application/octet-stream" ? !hasValidExt : true)) {
    return `${label} must be in PNG, JPG, or WebP format.`;
  }

  if (file.size <= 0) {
    return `${label} appears to be empty. Please choose a valid PNG, JPG, or WebP file.`;
  }

  if (file.size > maxBytes) {
    const maxMb = Number.isInteger(maxBytes / MB)
      ? String(maxBytes / MB)
      : (maxBytes / MB).toFixed(1);
    return `${label} is too large (${formatFileSize(file.size)}). Maximum allowed size is ${maxMb} MB.`;
  }

  return null;
}

export async function canvasToOptimizedFile(
  canvas: HTMLCanvasElement,
  baseName: string,
  quality = 0.85
): Promise<File> {
  const encode = (type: string, q: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, q));

  const webpBlob = await encode("image/webp", quality);
  if (webpBlob && webpBlob.type === "image/webp") {
    return new File([webpBlob], `${baseName}.webp`, { type: "image/webp" });
  }

  const jpegBlob = await encode("image/jpeg", Math.min(0.92, quality + 0.03));
  if (jpegBlob) {
    return new File([jpegBlob], `${baseName}.jpg`, { type: "image/jpeg" });
  }

  throw new Error("Could not process image in this browser.");
}

/**
 * Downscales an image to fit within maxWidth x maxHeight (never upscales)
 * and exports a compressed WebP (or JPEG fallback) before uploading to storage.
 */
export async function optimizeImageFile(
  file: File,
  {
    maxWidth = 1600,
    maxHeight = 1600,
    baseName,
    quality = 0.85,
  }: { maxWidth?: number; maxHeight?: number; baseName?: string; quality?: number } = {}
): Promise<File> {
  const srcUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read the selected image."));
      el.src = srcUrl;
    });

    const scale = Math.min(1, maxWidth / img.naturalWidth, maxHeight / img.naturalHeight);
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas image optimization is unavailable.");

    ctx.drawImage(img, 0, 0, width, height);
    const cleanBase =
      baseName ||
      file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]/g, "-") ||
      "upload";

    return await canvasToOptimizedFile(canvas, cleanBase, quality);
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}

/**
 * Validates size & format on the client first, optionally optimizes to WebP,
 * requests a presigned upload target from the API, and PUTs the file to storage.
 */
export async function uploadImageAsset({
  targetType,
  file,
  maxBytes,
  label,
  optimize,
}: {
  targetType: UploadTargetType;
  file: File;
  maxBytes: number;
  label: string;
  optimize?: { maxWidth: number; maxHeight: number; baseName?: string; quality?: number } | false;
}): Promise<string> {
  const validationError = validateImageFile(file, { maxBytes, label });
  if (validationError) {
    throw new Error(validationError);
  }

  let fileToUpload = file;
  if (optimize !== false) {
    try {
      fileToUpload = await optimizeImageFile(file, optimize);
    } catch {
      fileToUpload = file;
    }
  }

  const contentType = fileToUpload.type || "image/webp";
  const uploadRes = await api.uploads.requestUpload({
    targetType,
    fileName: fileToUpload.name,
    contentType,
    sizeBytes: fileToUpload.size,
  });

  const headers: Record<string, string> = { ...(uploadRes.headers || {}) };
  headers["Content-Type"] = contentType;

  const putRes = await fetch(uploadRes.uploadUrl, {
    method: uploadRes.method || "PUT",
    headers,
    body: fileToUpload,
  });

  if (!putRes.ok) {
    throw new Error(`Failed to upload ${label} (${fileToUpload.name}). Existing image was preserved.`);
  }

  return uploadRes.key;
}
