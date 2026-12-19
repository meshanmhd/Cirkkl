import { createHash, randomInt } from "node:crypto";
import { ProfileRepo } from "../ports/repositories";
import { StorageProvider } from "../ports/storage.provider";
import { CallerContext } from "./auth.service";
import { badRequest } from "../errors";

export function generateCklId(): string {
  return `CKL-${randomInt(100000, 1000000)}`;
}

function deterministicCklId(userId: string): string {
  const num = createHash("sha256").update(userId).digest().readUInt32BE(0);
  return `CKL-${100000 + (num % 900000)}`;
}

export class ProfileService {
  constructor(
    private readonly profileRepo: ProfileRepo,
    private readonly storageProvider: StorageProvider
  ) {}

  private async generateUniqueCklId(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateCklId();
      const existing = await this.profileRepo.findByCklId(candidate);
      if (!existing) return candidate;
    }
    return generateCklId();
  }

  async getProfile(caller: CallerContext): Promise<any> {
    let profile = await this.profileRepo.findByUserId(caller.userId);
    if (!profile) {
      const cklId = await this.generateUniqueCklId();
      profile = await this.profileRepo.create({
        userId: caller.userId,
        email: caller.email || "",
        cklId,
        isProfileCompleted: false,
      });
    } else if (!profile.cklId) {
      const cklId = await this.generateUniqueCklId();
      profile = await this.profileRepo.update(caller.userId, {
        cklId,
        email: profile.email || caller.email || "",
      });
    }

    return {
      profile: {
        id: profile.userId,
        email: profile.email || caller.email || "",
        role: caller.role,
        fullName: profile.fullName,
        cklId: profile.cklId || deterministicCklId(caller.userId),
        college: profile.college,
        branch: profile.branch,
        academicYear: profile.academicYear,
        phoneNumber: profile.phoneNumber,
        gender: profile.gender,
        dateOfBirth: profile.dateOfBirth ?? null,
        country: profile.country ?? null,
        state: profile.state ?? null,
        city: profile.city ?? null,
        pincode: profile.pincode ?? null,
        admissionYear: profile.admissionYear ?? null,
        graduationYear: profile.graduationYear ?? null,
        alternateEmail: profile.alternateEmail ?? null,
        whatsapp: profile.whatsapp ?? null,
        avatarUrl: profile.avatarUrl,
        bannerUrl: profile.bannerUrl ?? null,
        isProfileCompleted: profile.isProfileCompleted,
        linkedinUrl: profile.linkedinUrl,
        githubUrl: profile.githubUrl,
        bio: profile.bio,
        createdAt: profile.createdAt.toISOString(),
        updatedAt: profile.updatedAt?.toISOString(),
      },
    };
  }

  async updateProfile(input: any, caller: CallerContext): Promise<any> {
    let existing = await this.profileRepo.findByUserId(caller.userId);
    if (!existing) {
      const cklId = await this.generateUniqueCklId();
      existing = await this.profileRepo.create({
        userId: caller.userId,
        email: caller.email || "",
        cklId,
        isProfileCompleted: false,
      });
    }

    const fullName = input.fullName !== undefined ? input.fullName : existing?.fullName;
    const college = input.college !== undefined ? input.college : existing?.college;
    const branch = input.branch !== undefined ? input.branch : existing?.branch;
    const academicYear = input.academicYear !== undefined ? input.academicYear : existing?.academicYear;
    const phoneNumber = input.phoneNumber !== undefined ? input.phoneNumber : existing?.phoneNumber;
    const gender = input.gender !== undefined ? input.gender : existing?.gender;

    const isProfileCompleted = Boolean(
      fullName &&
      college &&
      branch &&
      academicYear &&
      phoneNumber &&
      gender
    );

    const cklIdToSave = existing.cklId || (await this.generateUniqueCklId());

    let bannerUrlToSave = input.bannerUrl !== undefined ? input.bannerUrl : existing.bannerUrl;
    if (input.bannerKey) {
      if (!String(input.bannerKey).startsWith(`profiles/${caller.userId}/`)) {
        throw badRequest(`Banner key must start with profiles/${caller.userId}/`);
      }
      bannerUrlToSave = await this.storageProvider.getPublicUrl(input.bannerKey);
    }

    const updated = await this.profileRepo.update(caller.userId, {
      email: existing.email || caller.email || "",
      cklId: cklIdToSave,
      fullName: input.fullName,
      college: input.college,
      branch: input.branch,
      academicYear: input.academicYear,
      phoneNumber: input.phoneNumber,
      gender: input.gender,
      dateOfBirth: input.dateOfBirth,
      country: input.country,
      state: input.state,
      city: input.city,
      pincode: input.pincode,
      admissionYear: input.admissionYear,
      graduationYear: input.graduationYear,
      alternateEmail: input.alternateEmail,
      whatsapp: input.whatsapp,
      bannerUrl: bannerUrlToSave,
      linkedinUrl: input.linkedinUrl,
      githubUrl: input.githubUrl,
      bio: input.bio,
      isProfileCompleted,
    });

    return {
      profile: {
        id: updated.userId,
        email: updated.email || caller.email || "",
        role: caller.role,
        fullName: updated.fullName,
        cklId: updated.cklId || cklIdToSave,
        college: updated.college,
        branch: updated.branch,
        academicYear: updated.academicYear,
        phoneNumber: updated.phoneNumber,
        gender: updated.gender,
        dateOfBirth: updated.dateOfBirth ?? null,
        country: updated.country ?? null,
        state: updated.state ?? null,
        city: updated.city ?? null,
        pincode: updated.pincode ?? null,
        admissionYear: updated.admissionYear ?? null,
        graduationYear: updated.graduationYear ?? null,
        alternateEmail: updated.alternateEmail ?? null,
        whatsapp: updated.whatsapp ?? null,
        avatarUrl: updated.avatarUrl,
        bannerUrl: updated.bannerUrl ?? null,
        isProfileCompleted: updated.isProfileCompleted,
        linkedinUrl: updated.linkedinUrl,
        githubUrl: updated.githubUrl,
        bio: updated.bio,
      },
    };
  }

  async updateAvatar(avatarKey: string, caller: CallerContext): Promise<{ avatarUrl: string }> {
    if (!avatarKey.startsWith(`profiles/${caller.userId}/`)) {
      throw badRequest(`Avatar key must start with profiles/${caller.userId}/`);
    }
    const avatarUrl = await this.storageProvider.getPublicUrl(avatarKey);
    await this.profileRepo.updateAvatar(caller.userId, avatarUrl);
    return { avatarUrl };
  }

  async searchColleges(query: string, limit?: number): Promise<{ colleges: any[] }> {
    const colleges = await this.profileRepo.searchColleges(query, limit);
    return { colleges };
  }
}
