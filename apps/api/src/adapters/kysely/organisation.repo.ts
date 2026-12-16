import { timingSafeEqual } from "crypto";
import { Kysely, sql } from "kysely";
import { Database } from "./database";
import { OrganisationRepo, VerifyOtpResult } from "../../ports/repositories";
import { Organisation, OrgStatus } from "../../ports/domain";
import { decryptOtp, verifyLegacyHmac } from "../../crypto";

export class KyselyOrganisationRepo implements OrganisationRepo {
  private schemaEnsured: Promise<void> | null = null;

  constructor(private readonly db: Kysely<Database>) {}

  private ensureAboutSchema(): Promise<void> {
    if (!this.schemaEnsured) {
      this.schemaEnsured = (async () => {
        try {
          await sql`
            ALTER TABLE organisations
              ADD COLUMN IF NOT EXISTS logo_url text,
              ADD COLUMN IF NOT EXISTS banner_url text,
              ADD COLUMN IF NOT EXISTS tagline text,
              ADD COLUMN IF NOT EXISTS description text,
              ADD COLUMN IF NOT EXISTS category text,
              ADD COLUMN IF NOT EXISTS contact_email text,
              ADD COLUMN IF NOT EXISTS phone text,
              ADD COLUMN IF NOT EXISTS website text,
              ADD COLUMN IF NOT EXISTS location text,
              ADD COLUMN IF NOT EXISTS instagram_url text,
              ADD COLUMN IF NOT EXISTS linkedin_url text,
              ADD COLUMN IF NOT EXISTS facebook_url text,
              ADD COLUMN IF NOT EXISTS youtube_url text,
              ADD COLUMN IF NOT EXISTS github_url text,
              ADD COLUMN IF NOT EXISTS mission text,
              ADD COLUMN IF NOT EXISTS vision text,
              ADD COLUMN IF NOT EXISTS ckl_verified boolean NOT NULL DEFAULT false
          `.execute(this.db);
        } catch {
          // Ignore if DB user lacks DDL or columns already exist
        }
      })();
    }
    return this.schemaEnsured;
  }

  private mapRow(row: any): Organisation {
    return {
      id: row.id,
      ownerId: row.id,
      name: row.name,
      email: row.email,
      status: (row.is_approved ? "approved" : "pending") as OrgStatus,
      isOtpVerified: Boolean(row.is_otp_verified),
      cklVerified: Boolean(row.ckl_verified),
      otp: row.org_otp,
      otpExpiresAt: row.otp_expires_at ? new Date(row.otp_expires_at) : null,
      otpFailedAttempts: row.otp_failed_attempts ?? 0,
      logoUrl: row.logo_url ?? null,
      bannerUrl: row.banner_url ?? null,
      tagline: row.tagline ?? null,
      description: row.description ?? null,
      category: row.category ?? null,
      contactEmail: row.contact_email ?? null,
      phone: row.phone ?? null,
      website: row.website ?? null,
      location: row.location ?? null,
      instagramUrl: row.instagram_url ?? null,
      linkedinUrl: row.linkedin_url ?? null,
      facebookUrl: row.facebook_url ?? null,
      youtubeUrl: row.youtube_url ?? null,
      githubUrl: row.github_url ?? null,
      mission: row.mission ?? null,
      vision: row.vision ?? null,
      createdAt: new Date(row.created_at),
    };
  }

  async findById(id: string): Promise<Organisation | null> {
    await this.ensureAboutSchema();
    const row = await this.db.selectFrom("organisations").selectAll().where("id", "=", id).executeTakeFirst();
    console.log(`[OrgRepo] findById(${id}):`, row ? "FOUND" : "NOT FOUND");
    return row ? this.mapRow(row) : null;
  }

  async findByOwnerId(ownerId: string): Promise<Organisation | null> {
    return this.findById(ownerId);
  }

  async findPublicCommunities(filters?: {
    search?: string;
    category?: string;
    verifiedFilter?: "all" | "verified" | "independent";
    sort?: "popular" | "recent" | "alphabetical";
    page?: number;
    limit?: number;
  }): Promise<{
    items: Array<Organisation & { memberCount: number; eventCount: number }>;
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  }> {
    await this.ensureAboutSchema();
    const page = filters?.page ?? 1;
    const limit = filters?.limit ?? 24;
    const offset = (page - 1) * limit;

    let query = this.db
      .selectFrom("organisations")
      .selectAll()
      .where("is_approved", "=", true);

    if (filters?.category && filters.category.toLowerCase() !== "all") {
      query = query.where(sql`lower(category)`, "=", filters.category.toLowerCase());
    }

    if (filters?.verifiedFilter === "verified") {
      query = query.where("ckl_verified", "=", true);
    } else if (filters?.verifiedFilter === "independent") {
      query = query.where((eb: any) =>
        eb.or([eb("ckl_verified", "=", false), eb("ckl_verified", "is", null)])
      );
    }

    if (filters?.search && filters.search.trim()) {
      const pattern = `%${filters.search.trim()}%`;
      query = query.where((eb: any) =>
        eb.or([
          eb("name", "ilike", pattern),
          eb("tagline", "ilike", pattern),
          eb("description", "ilike", pattern),
          eb("category", "ilike", pattern),
          eb("location", "ilike", pattern),
        ])
      );
    }

    const rows = await query.execute();
    const orgIds = rows.map((r: any) => r.id);

    const memberCountMap = new Map<string, number>();
    const eventCountMap = new Map<string, number>();
    if (orgIds.length > 0) {
      const [memberCounts, eventCounts] = await Promise.all([
        this.db
          .selectFrom("members")
          .select(["org_id", sql<number>`count(*)`.as("count")])
          .where("org_id", "in", orgIds)
          .groupBy("org_id")
          .execute()
          .catch(() => []),
        this.db
          .selectFrom("events")
          .select(["org_id", sql<number>`count(*)`.as("count")])
          .where("org_id", "in", orgIds)
          .where("status", "=", "published")
          .where((eb) => eb.or([eb("visibility", "is", null), eb("visibility", "!=", "private")]))
          .groupBy("org_id")
          .execute()
          .catch(() => []),
      ]);
      for (const c of memberCounts) {
        if (c?.org_id) {
          memberCountMap.set(c.org_id, Number(c.count ?? 0));
        }
      }
      for (const c of eventCounts) {
        if (c?.org_id) {
          eventCountMap.set(c.org_id, Number(c.count ?? 0));
        }
      }
    }

    const enriched = rows.map((r: any) => ({
      ...this.mapRow(r),
      memberCount: memberCountMap.get(r.id) ?? 0,
      eventCount: eventCountMap.get(r.id) ?? 0,
    }));

    const sort = filters?.sort ?? "popular";
    enriched.sort((a, b) => {
      if (sort === "alphabetical") {
        return a.name.localeCompare(b.name);
      }
      if (sort === "recent") {
        return b.createdAt.getTime() - a.createdAt.getTime();
      }
      // popular
      if (b.memberCount !== a.memberCount) {
        return b.memberCount - a.memberCount;
      }
      return b.createdAt.getTime() - a.createdAt.getTime();
    });

    const total = enriched.length;
    const totalPages = Math.ceil(total / limit);
    const items = enriched.slice(offset, offset + limit);

    return {
      items,
      total,
      page,
      limit,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    };
  }

  async create(data: Omit<Organisation, "id" | "createdAt" | "updatedAt">): Promise<Organisation> {
    const id = data.ownerId;
    await this.db
      .insertInto("organisations")
      .values({
        id,
        name: data.name,
        email: data.email,
        is_approved: data.status === "approved",
        is_otp_verified: data.isOtpVerified,
        org_otp: data.otp ?? null,
        otp_expires_at: data.otpExpiresAt ?? null,
        otp_failed_attempts: data.otpFailedAttempts ?? 0,
      })
      .execute();

    const created = await this.findById(id);
    if (!created) {
      throw new Error("Failed to retrieve created organisation");
    }
    return created;
  }

  async update(id: string, data: Partial<Organisation>): Promise<Organisation> {
    await this.ensureAboutSchema();
    const values: Record<string, unknown> = {};
    if (data.name !== undefined) values.name = data.name;
    if (data.email !== undefined) values.email = data.email;
    if (data.status !== undefined) values.is_approved = data.status === "approved";
    if (data.isOtpVerified !== undefined) values.is_otp_verified = data.isOtpVerified;
    if (data.cklVerified !== undefined) values.ckl_verified = data.cklVerified;
    if (data.otp !== undefined) values.org_otp = data.otp;
    if (data.otpExpiresAt !== undefined) values.otp_expires_at = data.otpExpiresAt;
    if (data.otpFailedAttempts !== undefined) values.otp_failed_attempts = data.otpFailedAttempts;
    if (data.logoUrl !== undefined) values.logo_url = data.logoUrl;
    if (data.bannerUrl !== undefined) values.banner_url = data.bannerUrl;
    if (data.tagline !== undefined) values.tagline = data.tagline;
    if (data.description !== undefined) values.description = data.description;
    if (data.category !== undefined) values.category = data.category;
    if (data.contactEmail !== undefined) values.contact_email = data.contactEmail;
    if (data.phone !== undefined) values.phone = data.phone;
    if (data.website !== undefined) values.website = data.website;
    if (data.location !== undefined) values.location = data.location;
    if (data.instagramUrl !== undefined) values.instagram_url = data.instagramUrl;
    if (data.linkedinUrl !== undefined) values.linkedin_url = data.linkedinUrl;
    if (data.facebookUrl !== undefined) values.facebook_url = data.facebookUrl;
    if (data.youtubeUrl !== undefined) values.youtube_url = data.youtubeUrl;
    if (data.githubUrl !== undefined) values.github_url = data.githubUrl;
    if (data.mission !== undefined) values.mission = data.mission;
    if (data.vision !== undefined) values.vision = data.vision;

    if (Object.keys(values).length > 0) {
      await this.db.updateTable("organisations").set(values).where("id", "=", id).execute();
    }

    const updated = await this.findById(id);
    if (!updated) {
      throw new Error("Failed to retrieve updated organisation");
    }
    return updated;
  }

  async verifyOtp(orgId: string, otp: string): Promise<VerifyOtpResult> {
    return this.db.transaction().execute(async (trx) => {
      const row = await trx
        .selectFrom("organisations")
        .select([
          "id",
          "org_otp",
          "otp_expires_at",
          "otp_failed_attempts",
          "is_otp_verified",
        ])
        .where("id", "=", orgId)
        .forUpdate()
        .executeTakeFirst();

      if (!row || !row.org_otp) {
        return { success: false, reason: "not_found" };
      }

      if ((row.otp_failed_attempts ?? 0) >= 10) {
        return { success: false, reason: "max_attempts" };
      }

      if (row.otp_expires_at && new Date(row.otp_expires_at).getTime() < Date.now()) {
        return { success: false, reason: "expired" };
      }

      let isMatch = false;
      if (row.org_otp.startsWith("v1:")) {
        try {
          const decrypted = decryptOtp(row.org_otp);
          const decBuf = Buffer.from(decrypted, "utf8");
          const inBuf = Buffer.from(otp, "utf8");
          if (decBuf.length === inBuf.length) {
            isMatch = timingSafeEqual(decBuf, inBuf);
          }
        } catch {
          isMatch = false;
        }
      } else {
        isMatch = verifyLegacyHmac(otp, row.org_otp);
      }
      if (isMatch) {
        await trx
          .updateTable("organisations")
          .set({
            is_otp_verified: true,
            org_otp: null,
            otp_expires_at: null,
            otp_failed_attempts: 0,
          })
          .where("id", "=", orgId)
          .execute();
        return { success: true };
      }

      const nextAttempts = (row.otp_failed_attempts ?? 0) + 1;
      await trx
        .updateTable("organisations")
        .set({
          otp_failed_attempts: nextAttempts,
        })
        .where("id", "=", orgId)
        .execute();

      if (nextAttempts >= 10) {
        return { success: false, reason: "max_attempts" };
      }
      return { success: false, reason: "invalid" };
    });
  }
}
