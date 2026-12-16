import crypto from "node:crypto";
import { StorageProvider } from "../ports/storage.provider";
import { CallerContext } from "./auth.service";
import { badRequest, forbidden } from "../errors";

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

const MAX_SIZE_BY_TARGET: Record<
  "profile_image" | "event_image" | "payment_proof" | "org_image",
  number
> = {
  profile_image: 5 * 1024 * 1024,
  payment_proof: 5 * 1024 * 1024,
  event_image: 8 * 1024 * 1024,
  org_image: 8 * 1024 * 1024,
};

export class UploadService {
  constructor(private readonly storageProvider: StorageProvider) {}

  async requestUpload(
    input: {
      targetType: "profile_image" | "event_image" | "payment_proof" | "org_image";
      fileName: string;
      contentType: string;
      sizeBytes: number;
    },
    caller: CallerContext
  ): Promise<any> {
    if (input.targetType === "org_image") {
      if (!caller.orgId || !caller.isOrgApproved) {
        throw forbidden("Only authorized organisation admins can upload organisation images");
      }
    }

    const normalizedType = input.contentType.split(";")[0]?.trim().toLowerCase();
    if (!ALLOWED_IMAGE_MIME_TYPES.has(normalizedType)) {
      throw badRequest("Only PNG, JPG, and WebP images are supported.");
    }

    const maxBytes = MAX_SIZE_BY_TARGET[input.targetType];
    if (input.sizeBytes > maxBytes) {
      const maxMb = Math.round(maxBytes / (1024 * 1024));
      throw badRequest(`File size exceeds the ${maxMb} MB maximum upload limit.`);
    }

    const ext = input.fileName.split(".").pop() || "bin";
    const fileId = crypto.randomUUID();

    let prefix = "misc";
    if (input.targetType === "profile_image") {
      prefix = `profiles/${caller.userId}`;
    } else if (input.targetType === "event_image") {
      prefix = `events/${caller.orgId || caller.userId}`;
    } else if (input.targetType === "org_image") {
      prefix = `orgs/${caller.orgId || caller.userId}`;
    } else if (input.targetType === "payment_proof") {
      prefix = `payments/${caller.userId}`;
    }

    const key = `${prefix}/${fileId}.${ext}`;

    const target = await this.storageProvider.createUploadTarget({
      key,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
    });

    return {
      key: target.key,
      uploadUrl: target.uploadUrl,
      method: target.method,
      headers: target.headers || {},
      publicUrl: target.publicUrl,
      expiresAt: target.expiresAt.toISOString(),
    };
  }
}
