import { timingSafeEqual } from "crypto";
import { Kysely, sql } from "kysely";
import { Database } from "./database";
import { OrganisationRepo, VerifyOtpResult } from "../../ports/repositories";
import {
  OrgActivityLog,
  OrgJoinRequest,
  OrgJoinRequestStatus,
  OrgRole,
  Organisation,
  OrgStatus,
  PaginatedResult,
  PaginationOptions,
} from "../../ports/domain";
import { ORG_PERMISSION_KEYS } from "@cirkkl/contracts";
import { decryptOtp, verifyLegacyHmac } from "../../crypto";

export class KyselyOrganisationRepo implements OrganisationRepo {
  private schemaEnsured: Promise<void> | null = null;
  private announcementsSchemaEnsured: Promise<void> | null = null;
  private settingsSchemaEnsured: Promise<void> | null = null;

  constructor(private readonly db: Kysely<Database>) { }

  private ensureSettingsSchema(): Promise<void> {
    if (!this.settingsSchemaEnsured) {
      this.settingsSchemaEnsured = (async () => {
        try {
          await sql`
            ALTER TABLE organisations
              ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'public',
              ADD COLUMN IF NOT EXISTS hidden_from_discovery boolean NOT NULL DEFAULT false,
              ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false,
              ADD COLUMN IF NOT EXISTS archived_at timestamptz,
              ADD COLUMN IF NOT EXISTS is_disabled boolean NOT NULL DEFAULT false,
              ADD COLUMN IF NOT EXISTS disabled_at timestamptz,
              ADD COLUMN IF NOT EXISTS joining_method text NOT NULL DEFAULT 'direct',
              ADD COLUMN IF NOT EXISTS registrations_enabled boolean NOT NULL DEFAULT true,
              ADD COLUMN IF NOT EXISTS join_requests_enabled boolean NOT NULL DEFAULT true,
              ADD COLUMN IF NOT EXISTS join_request_approval_mode text NOT NULL DEFAULT 'manual',
              ADD COLUMN IF NOT EXISTS default_role text NOT NULL DEFAULT 'member',
              ADD COLUMN IF NOT EXISTS settings_updated_at timestamptz NOT NULL DEFAULT now()
          `.execute(this.db);
          await sql`
            CREATE TABLE IF NOT EXISTS org_join_requests (
              id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
              org_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
              user_id uuid NOT NULL,
              status text NOT NULL DEFAULT 'pending',
              reviewer_id uuid,
              reviewed_at timestamptz,
              created_at timestamptz NOT NULL DEFAULT now(),
              updated_at timestamptz NOT NULL DEFAULT now()
            )
          `.execute(this.db);
          await sql`
            CREATE TABLE IF NOT EXISTS org_roles (
              id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
              org_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
              name text NOT NULL,
              slug text NOT NULL,
              description text,
              color text NOT NULL DEFAULT '#6E6E73',
              is_system boolean NOT NULL DEFAULT false,
              permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
              created_at timestamptz NOT NULL DEFAULT now(),
              updated_at timestamptz NOT NULL DEFAULT now(),
              UNIQUE(org_id, slug)
            )
          `.execute(this.db);
          await sql`
            CREATE TABLE IF NOT EXISTS org_activity_logs (
              id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
              org_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
              actor_user_id uuid,
              actor_name text,
              actor_email text,
              action text NOT NULL,
              target_type text,
              target_id text,
              summary text NOT NULL,
              metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
              created_at timestamptz NOT NULL DEFAULT now()
            )
          `.execute(this.db);
        } catch {
          // Ignore if DB user lacks DDL or tables already exist
        }
      })();
    }
    return this.settingsSchemaEnsured;
  }

  private ensureAnnouncementsSchema(): Promise<void> {
    if (!this.announcementsSchemaEnsured) {
      this.announcementsSchemaEnsured = (async () => {
        try {
          await sql`
            CREATE TABLE IF NOT EXISTS org_announcements (
              id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
              org_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
              title text NOT NULL,
              body text NOT NULL,
              links jsonb NOT NULL DEFAULT '[]'::jsonb,
              is_pinned boolean NOT NULL DEFAULT false,
              created_at timestamptz NOT NULL DEFAULT now(),
              updated_at timestamptz NOT NULL DEFAULT now()
            )
          `.execute(this.db);
          await sql`
            ALTER TABLE org_announcements
              ADD COLUMN IF NOT EXISTS links jsonb NOT NULL DEFAULT '[]'::jsonb
          `.execute(this.db);
        } catch {
          // Ignore if DB user lacks DDL or table already exists
        }
      })();
    }
    return this.announcementsSchemaEnsured;
  }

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

  private parseJsonArray(raw: unknown): string[] {
    if (Array.isArray(raw)) return raw.filter((v): v is string => typeof v === "string");
    if (typeof raw === "string") {
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
      } catch {
        return [];
      }
    }
    return [];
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
      visibility: row.visibility === "private" ? "private" : "public",
      hiddenFromDiscovery: Boolean(row.hidden_from_discovery),
      isArchived: Boolean(row.is_archived),
      archivedAt: row.archived_at ? new Date(row.archived_at) : null,
      isDisabled: Boolean(row.is_disabled),
      disabledAt: row.disabled_at ? new Date(row.disabled_at) : null,
      joiningMethod: row.joining_method === "request" ? "request" : "direct",
      registrationsEnabled: row.registrations_enabled !== false,
      joinRequestsEnabled: row.join_requests_enabled !== false,
      joinRequestApprovalMode: row.join_request_approval_mode === "auto" ? "auto" : "manual",
      defaultRole: row.default_role || "member",
      settingsUpdatedAt: row.settings_updated_at ? new Date(row.settings_updated_at) : new Date(row.created_at),
      createdAt: new Date(row.created_at),
    };
  }

  async findById(id: string): Promise<Organisation | null> {
    await Promise.all([this.ensureAboutSchema(), this.ensureSettingsSchema()]);
    const row = await this.db.selectFrom("organisations").selectAll().where("id", "=", id).executeTakeFirst();
    console.log(`[OrgRepo] findById(${id}):`, row ? "FOUND" : "NOT FOUND");
    return row ? this.mapRow(row) : null;
  }

  async findByOwnerId(ownerId: string): Promise<Organisation | null> {
    return this.findById(ownerId);
  }

  private async enrichAndSortCommunities<T extends Organisation>(
    items: T[],
    sort: "popular" | "recent" | "alphabetical" | "events" = "popular"
  ): Promise<Array<T & { memberCount: number; eventCount: number }>> {
    const orgIds = items.map((r) => r.id);
    const memberCountMap = new Map<string, number>();
    const eventCountMap = new Map<string, number>();
    const lastActivityMap = new Map<string, number>();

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
          .select([
            "org_id",
            sql<number>`count(*)`.as("count"),
            sql<string>`max(created_at)`.as("last_activity"),
          ])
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
          if (c.last_activity) {
            lastActivityMap.set(c.org_id, new Date(c.last_activity).getTime());
          }
        }
      }
    }

    const enriched = items.map((item) => ({
      ...item,
      memberCount: memberCountMap.get(item.id) ?? 0,
      eventCount: eventCountMap.get(item.id) ?? 0,
      _lastActivity: Math.max(
        lastActivityMap.get(item.id) ?? 0,
        item.createdAt.getTime()
      ),
    }));

    enriched.sort((a, b) => {
      if (sort === "alphabetical") {
        return a.name.localeCompare(b.name);
      }
      if (sort === "recent") {
        return b._lastActivity - a._lastActivity;
      }
      if (sort === "events") {
        if (b.eventCount !== a.eventCount) {
          return b.eventCount - a.eventCount;
        }
        return b._lastActivity - a._lastActivity;
      }
      if (b.memberCount !== a.memberCount) {
        return b.memberCount - a.memberCount;
      }
      return b.createdAt.getTime() - a.createdAt.getTime();
    });

    return enriched.map(({ _lastActivity: _, ...rest }) => rest as unknown as T & { memberCount: number; eventCount: number });
  }

  private paginateCommunities<T>(items: T[], page: number, limit: number) {
    const offset = (page - 1) * limit;
    const total = items.length;
    const totalPages = Math.ceil(total / limit);
    return {
      items: items.slice(offset, offset + limit),
      total,
      page,
      limit,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    };
  }

  async findPublicCommunities(filters?: {
    search?: string;
    category?: string;
    verifiedFilter?: "all" | "verified" | "independent" | "joined";
    sort?: "popular" | "recent" | "alphabetical";
    page?: number;
    limit?: number;
    callerUserId?: string;
  }): Promise<{
    items: Array<Organisation & { memberCount: number; eventCount: number }>;
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  }> {
    await Promise.all([this.ensureAboutSchema(), this.ensureSettingsSchema()]);
    const page = filters?.page ?? 1;
    const limit = filters?.limit ?? 24;

    let query = this.db
      .selectFrom("organisations")
      .selectAll()
      .where("is_approved", "=", true)
      .where("hidden_from_discovery", "=", false)
      .where("is_archived", "=", false);

    if (filters?.category && filters.category.toLowerCase() !== "all") {
      query = query.where(sql`lower(category)`, "=", filters.category.toLowerCase());
    }

    if (filters?.verifiedFilter === "verified") {
      query = query.where("ckl_verified", "=", true);
    } else if (filters?.verifiedFilter === "independent") {
      query = query.where((eb: any) =>
        eb.or([eb("ckl_verified", "=", false), eb("ckl_verified", "is", null)])
      );
    } else if (filters?.verifiedFilter === "joined") {
      if (!filters.callerUserId) {
        return this.paginateCommunities([], page, limit);
      }
      const userId = filters.callerUserId;
      const memberRows = await this.db
        .selectFrom("members")
        .select("org_id")
        .where((eb) => eb.or([eb("user_id", "=", userId), eb("id", "=", userId)]))
        .execute()
        .catch(() => []);
      const joinedOrgIds = memberRows.map((r) => r.org_id).filter(Boolean);
      query = query.where((eb: any) =>
        joinedOrgIds.length > 0
          ? eb.or([eb("id", "=", userId), eb("id", "in", joinedOrgIds)])
          : eb("id", "=", userId)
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
    const mapped = rows.map((r: any) => this.mapRow(r));
    const enriched = await this.enrichAndSortCommunities(mapped, filters?.sort ?? "recent");
    return this.paginateCommunities(enriched, page, limit);
  }

  async findUserCommunities(
    userId: string,
    filters?: {
      relation?: "all" | "joined" | "managing";
      search?: string;
      category?: string;
      sort?: "recent" | "alphabetical" | "popular" | "events";
      page?: number;
      limit?: number;
    }
  ): Promise<{
    items: Array<
      Organisation & {
        memberCount: number;
        eventCount: number;
        relation: "joined" | "managing";
        membershipRole: string;
      }
    >;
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
    const MANAGING_ROLES = new Set(["ceo", "lead", "co-lead", "owner"]);
    const VIEW_ONLY_PERMISSIONS = new Set(["events.view", "announcements.view", "members.view"]);

    const memberRows = await this.db
      .selectFrom("members")
      .select(["org_id", "role"])
      .where((eb) => eb.or([eb("user_id", "=", userId), eb("id", "=", userId)]))
      .execute()
      .catch(() => []);

    const memberOrgIdsRaw = Array.from(new Set(memberRows.map((r) => r.org_id).filter(Boolean))) as string[];
    const managingRoleKeysByOrg = new Map<string, Set<string>>();
    if (memberOrgIdsRaw.length > 0) {
      const roleRows = await this.db
        .selectFrom("org_roles")
        .select(["org_id", "slug", "permissions"])
        .where("org_id", "in", memberOrgIdsRaw)
        .execute()
        .catch(() => []);

      for (const rr of roleRows as Array<{ org_id: string; slug: string; permissions: unknown }>) {
        const perms = Array.isArray(rr.permissions)
          ? rr.permissions
          : typeof rr.permissions === "string"
            ? (() => {
                try {
                  return JSON.parse(rr.permissions);
                } catch {
                  return [];
                }
              })()
            : [];
        const hasManagementPerm = perms.some((p: unknown) => typeof p === "string" && !VIEW_ONLY_PERMISSIONS.has(p));
        if (hasManagementPerm) {
          const set = managingRoleKeysByOrg.get(rr.org_id) ?? new Set<string>();
          set.add(String(rr.slug).toLowerCase());
          managingRoleKeysByOrg.set(rr.org_id, set);
        }
      }
    }

    const roleByOrgId = new Map<string, { relation: "joined" | "managing"; membershipRole: string }>();
    for (const row of memberRows) {
      if (!row.org_id) continue;
      const normalizedRole = (row.role || "member").toLowerCase();
      const orgManagingRoles = managingRoleKeysByOrg.get(row.org_id);
      const isManaging =
        MANAGING_ROLES.has(normalizedRole) || (orgManagingRoles?.has(normalizedRole) ?? false);
      const relation: "joined" | "managing" = isManaging ? "managing" : "joined";
      const existing = roleByOrgId.get(row.org_id);
      if (!existing || (existing.relation === "joined" && relation === "managing")) {
        roleByOrgId.set(row.org_id, {
          relation,
          membershipRole: row.role || "member",
        });
      }
    }

    const memberOrgIds = Array.from(roleByOrgId.keys());
    let query = this.db
      .selectFrom("organisations")
      .selectAll()
      .where("is_approved", "=", true)
      .where((eb: any) =>
        memberOrgIds.length > 0
          ? eb.or([eb("id", "=", userId), eb("id", "in", memberOrgIds)])
          : eb("id", "=", userId)
      );

    if (filters?.category && filters.category.toLowerCase() !== "all") {
      query = query.where(sql`lower(category)`, "=", filters.category.toLowerCase());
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
    let mapped = rows.map((r: any) => {
      const org = this.mapRow(r);
      const isOwner = org.id === userId;
      const memberMeta = roleByOrgId.get(org.id);
      const relation: "joined" | "managing" = isOwner ? "managing" : memberMeta?.relation ?? "joined";
      const membershipRole = isOwner ? "owner" : memberMeta?.membershipRole ?? "member";
      return {
        ...org,
        relation,
        membershipRole,
      };
    });

    if (filters?.relation === "joined") {
      mapped = mapped.filter((item) => roleByOrgId.has(item.id));
    } else if (filters?.relation === "managing") {
      mapped = mapped.filter((item) => item.relation === "managing");
    }

    const enriched = await this.enrichAndSortCommunities(mapped, filters?.sort ?? "recent");
    return this.paginateCommunities(enriched, page, limit);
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
    await Promise.all([this.ensureAboutSchema(), this.ensureSettingsSchema()]);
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
    if (data.visibility !== undefined) values.visibility = data.visibility;
    if (data.hiddenFromDiscovery !== undefined) values.hidden_from_discovery = data.hiddenFromDiscovery;
    if (data.isArchived !== undefined) values.is_archived = data.isArchived;
    if (data.archivedAt !== undefined) values.archived_at = data.archivedAt;
    if (data.isDisabled !== undefined) values.is_disabled = data.isDisabled;
    if (data.disabledAt !== undefined) values.disabled_at = data.disabledAt;
    if (data.joiningMethod !== undefined) values.joining_method = data.joiningMethod;
    if (data.registrationsEnabled !== undefined) values.registrations_enabled = data.registrationsEnabled;
    if (data.joinRequestsEnabled !== undefined) values.join_requests_enabled = data.joinRequestsEnabled;
    if (data.joinRequestApprovalMode !== undefined) values.join_request_approval_mode = data.joinRequestApprovalMode;
    if (data.defaultRole !== undefined) values.default_role = data.defaultRole;
    if (data.settingsUpdatedAt !== undefined) values.settings_updated_at = data.settingsUpdatedAt;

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

  private parseAnnouncementLinks(raw: unknown): string[] {
    if (Array.isArray(raw)) {
      return raw.filter((v): v is string => typeof v === "string" && v.trim().length > 0).slice(0, 2);
    }
    if (typeof raw === "string") {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((v): v is string => typeof v === "string" && v.trim().length > 0).slice(0, 2);
        }
      } catch {
        return [];
      }
    }
    return [];
  }

  private mapAnnouncementRow(r: any) {
    const createdAt = new Date(r.created_at);
    const updatedAt = r.updated_at ? new Date(r.updated_at) : createdAt;
    return {
      id: r.id,
      orgId: r.org_id,
      title: r.title,
      body: r.body,
      links: this.parseAnnouncementLinks(r.links),
      isPinned: Boolean(r.is_pinned),
      isEdited: updatedAt.getTime() - createdAt.getTime() > 1000,
      createdAt,
      updatedAt,
    };
  }

  async listAnnouncements(orgId: string) {
    await this.ensureAnnouncementsSchema();
    const rows = await this.db
      .selectFrom("org_announcements")
      .selectAll()
      .where("org_id", "=", orgId)
      .orderBy("is_pinned", "desc")
      .orderBy("created_at", "desc")
      .execute();
    return rows.map((r) => this.mapAnnouncementRow(r));
  }

  async createAnnouncement(
    orgId: string,
    data: { title: string; body: string; links: string[]; isPinned: boolean }
  ) {
    await this.ensureAnnouncementsSchema();
    const id = crypto.randomUUID();
    const sanitizedLinks = (data.links || []).map((l) => l.trim()).filter(Boolean).slice(0, 2);
    const now = new Date();
    await this.db
      .insertInto("org_announcements")
      .values({
        id,
        org_id: orgId,
        title: data.title,
        body: data.body,
        links: JSON.stringify(sanitizedLinks),
        is_pinned: data.isPinned,
        created_at: now,
        updated_at: now,
      })
      .execute();

    const row = await this.db
      .selectFrom("org_announcements")
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirstOrThrow();

    return this.mapAnnouncementRow(row);
  }

  async updateAnnouncement(
    orgId: string,
    announcementId: string,
    data: { title: string; body: string; links: string[]; isPinned: boolean }
  ) {
    await this.ensureAnnouncementsSchema();
    const sanitizedLinks = (data.links || []).map((l) => l.trim()).filter(Boolean).slice(0, 2);
    await this.db
      .updateTable("org_announcements")
      .set({
        title: data.title,
        body: data.body,
        links: JSON.stringify(sanitizedLinks),
        is_pinned: data.isPinned,
        updated_at: new Date(),
      })
      .where("id", "=", announcementId)
      .where("org_id", "=", orgId)
      .execute();

    const row = await this.db
      .selectFrom("org_announcements")
      .selectAll()
      .where("id", "=", announcementId)
      .where("org_id", "=", orgId)
      .executeTakeFirst();

    return row ? this.mapAnnouncementRow(row) : null;
  }

  async deleteAnnouncement(orgId: string, announcementId: string): Promise<void> {
    await this.ensureAnnouncementsSchema();
    await this.db
      .deleteFrom("org_announcements")
      .where("id", "=", announcementId)
      .where("org_id", "=", orgId)
      .execute();
  }

  async delete(id: string): Promise<void> {
    await this.ensureSettingsSchema();
    await this.db.deleteFrom("organisations").where("id", "=", id).execute();
  }

  private mapJoinRequestRow(row: any): OrgJoinRequest {
    return {
      id: row.id,
      orgId: row.org_id,
      userId: row.user_id,
      status: (row.status || "pending") as OrgJoinRequestStatus,
      reviewerId: row.reviewer_id ?? null,
      reviewedAt: row.reviewed_at ? new Date(row.reviewed_at) : null,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }

  async listJoinRequests(orgId: string, status?: OrgJoinRequestStatus | "all"): Promise<OrgJoinRequest[]> {
    await this.ensureSettingsSchema();
    let query = this.db
      .selectFrom("org_join_requests")
      .selectAll()
      .where("org_id", "=", orgId);

    if (status && status !== "all") {
      query = query.where("status", "=", status);
    }

    const rows = await query.orderBy("created_at", "desc").execute();
    return rows.map((r) => this.mapJoinRequestRow(r));
  }

  async findJoinRequestById(orgId: string, requestId: string): Promise<OrgJoinRequest | null> {
    await this.ensureSettingsSchema();
    const row = await this.db
      .selectFrom("org_join_requests")
      .selectAll()
      .where("id", "=", requestId)
      .where("org_id", "=", orgId)
      .executeTakeFirst();
    return row ? this.mapJoinRequestRow(row) : null;
  }

  async findPendingJoinRequest(orgId: string, userId: string): Promise<OrgJoinRequest | null> {
    await this.ensureSettingsSchema();
    const row = await this.db
      .selectFrom("org_join_requests")
      .selectAll()
      .where("org_id", "=", orgId)
      .where("user_id", "=", userId)
      .where("status", "=", "pending")
      .executeTakeFirst();
    return row ? this.mapJoinRequestRow(row) : null;
  }

  async findLatestJoinRequest(orgId: string, userId: string): Promise<OrgJoinRequest | null> {
    await this.ensureSettingsSchema();
    const row = await this.db
      .selectFrom("org_join_requests")
      .selectAll()
      .where("org_id", "=", orgId)
      .where("user_id", "=", userId)
      .orderBy("created_at", "desc")
      .executeTakeFirst();
    return row ? this.mapJoinRequestRow(row) : null;
  }

  async createJoinRequest(data: {
    orgId: string;
    userId: string;
    status: OrgJoinRequestStatus;
    reviewerId?: string | null;
    reviewedAt?: Date | null;
  }): Promise<OrgJoinRequest> {
    await this.ensureSettingsSchema();
    const id = crypto.randomUUID();
    const now = new Date();
    await this.db
      .insertInto("org_join_requests")
      .values({
        id,
        org_id: data.orgId,
        user_id: data.userId,
        status: data.status,
        reviewer_id: data.reviewerId ?? null,
        reviewed_at: data.reviewedAt ?? null,
        created_at: now,
        updated_at: now,
      })
      .execute();

    const row = await this.db
      .selectFrom("org_join_requests")
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirstOrThrow();
    return this.mapJoinRequestRow(row);
  }

  async updateJoinRequest(
    orgId: string,
    requestId: string,
    data: { status: OrgJoinRequestStatus; reviewerId?: string | null; reviewedAt?: Date | null }
  ): Promise<OrgJoinRequest | null> {
    await this.ensureSettingsSchema();
    await this.db
      .updateTable("org_join_requests")
      .set({
        status: data.status,
        reviewer_id: data.reviewerId ?? null,
        reviewed_at: data.reviewedAt ?? null,
        updated_at: new Date(),
      })
      .where("id", "=", requestId)
      .where("org_id", "=", orgId)
      .execute();

    return this.findJoinRequestById(orgId, requestId);
  }

  private mapRoleRow(row: any, memberCount = 0): OrgRole {
    return {
      id: row.id,
      orgId: row.org_id,
      name: row.name,
      slug: row.slug,
      description: row.description ?? null,
      color: row.color || "#6E6E73",
      isSystem: Boolean(row.is_system),
      permissions: this.parseJsonArray(row.permissions),
      memberCount,
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  }

  private async seedDefaultRoles(orgId: string): Promise<void> {
    const defaults = [
      {
        name: "Owner",
        slug: "owner",
        description: "Community owner with full, irrevocable administrative control.",
        color: "#111111",
        is_system: true,
        permissions: [...ORG_PERMISSION_KEYS],
      },
      {
        name: "CEO",
        slug: "ceo",
        description: "Full administrative access across community settings, members, events, and logs.",
        color: "#0F172A",
        is_system: true,
        permissions: [...ORG_PERMISSION_KEYS],
      },
      {
        name: "Lead",
        slug: "lead",
        description: "Can create and manage events, announcements, registrations, and join requests.",
        color: "#2563EB",
        is_system: true,
        permissions: [
          "events.view",
          "events.create",
          "events.edit",
          "events.manage_registrations",
          "events.scan_attendance",
          "announcements.view",
          "announcements.create",
          "announcements.edit",
          "members.view",
          "community.manage_join_requests",
        ],
      },
      {
        name: "Co-Lead",
        slug: "co-lead",
        description: "Assists leads with event operations, attendance scanning, and announcements.",
        color: "#7C3AED",
        is_system: true,
        permissions: [
          "events.view",
          "events.create",
          "events.edit",
          "events.manage_registrations",
          "events.scan_attendance",
          "announcements.view",
          "announcements.create",
          "announcements.edit",
          "members.view",
        ],
      },
      {
        name: "Member",
        slug: "member",
        description: "Standard community member with view access to events and announcements.",
        color: "#6E6E73",
        is_system: true,
        permissions: ["events.view", "announcements.view", "members.view"],
      },
    ];

    const now = new Date();
    for (const def of defaults) {
      await this.db
        .insertInto("org_roles")
        .values({
          id: crypto.randomUUID(),
          org_id: orgId,
          name: def.name,
          slug: def.slug,
          description: def.description,
          color: def.color,
          is_system: def.is_system,
          permissions: JSON.stringify(def.permissions),
          created_at: now,
          updated_at: now,
        })
        .onConflict((oc) => oc.columns(["org_id", "slug"]).doNothing())
        .execute();
    }
  }

  private async getRoleMemberCounts(orgId: string): Promise<Map<string, number>> {
    const counts = await this.db
      .selectFrom("members")
      .select([sql<string>`lower(role::text)`.as("role_slug"), sql<number>`count(*)`.as("count")])
      .where("org_id", "=", orgId)
      .groupBy(sql`lower(role::text)`)
      .execute();
    const map = new Map<string, number>();
    for (const row of counts) {
      if (row.role_slug) {
        map.set(row.role_slug, Number(row.count ?? 0));
      }
    }
    return map;
  }

  async listRoles(orgId: string): Promise<OrgRole[]> {
    await this.ensureSettingsSchema();
    let rows = await this.db
      .selectFrom("org_roles")
      .selectAll()
      .where("org_id", "=", orgId)
      .orderBy("is_system", "desc")
      .orderBy("created_at", "asc")
      .execute();

    if (rows.length === 0) {
      await this.seedDefaultRoles(orgId);
      rows = await this.db
        .selectFrom("org_roles")
        .selectAll()
        .where("org_id", "=", orgId)
        .orderBy("is_system", "desc")
        .orderBy("created_at", "asc")
        .execute();
    }

    const counts = await this.getRoleMemberCounts(orgId);
    return rows.map((row) => this.mapRoleRow(row, counts.get(String(row.slug).toLowerCase()) ?? 0));
  }

  async findRoleById(orgId: string, roleId: string): Promise<OrgRole | null> {
    await this.ensureSettingsSchema();
    const row = await this.db
      .selectFrom("org_roles")
      .selectAll()
      .where("id", "=", roleId)
      .where("org_id", "=", orgId)
      .executeTakeFirst();
    if (!row) return null;
    const counts = await this.getRoleMemberCounts(orgId);
    return this.mapRoleRow(row, counts.get(String(row.slug).toLowerCase()) ?? 0);
  }

  async findRoleBySlug(orgId: string, slug: string): Promise<OrgRole | null> {
    await this.ensureSettingsSchema();
    await this.listRoles(orgId);
    const row = await this.db
      .selectFrom("org_roles")
      .selectAll()
      .where("org_id", "=", orgId)
      .where(sql`lower(slug)`, "=", slug.toLowerCase())
      .executeTakeFirst();
    if (!row) return null;
    const counts = await this.getRoleMemberCounts(orgId);
    return this.mapRoleRow(row, counts.get(String(row.slug).toLowerCase()) ?? 0);
  }

  async createRole(
    orgId: string,
    data: { name: string; slug: string; description?: string | null; color?: string; permissions: string[] }
  ): Promise<OrgRole> {
    await this.ensureSettingsSchema();
    const id = crypto.randomUUID();
    const now = new Date();
    await this.db
      .insertInto("org_roles")
      .values({
        id,
        org_id: orgId,
        name: data.name,
        slug: data.slug,
        description: data.description ?? null,
        color: data.color || "#6E6E73",
        is_system: false,
        permissions: JSON.stringify(data.permissions),
        created_at: now,
        updated_at: now,
      })
      .execute();

    const created = await this.findRoleById(orgId, id);
    if (!created) throw new Error("Failed to retrieve created role");
    return created;
  }

  async updateRole(
    orgId: string,
    roleId: string,
    data: { name?: string; slug?: string; description?: string | null; color?: string; permissions?: string[] }
  ): Promise<OrgRole | null> {
    await this.ensureSettingsSchema();
    const values: Record<string, unknown> = { updated_at: new Date() };
    if (data.name !== undefined) values.name = data.name;
    if (data.slug !== undefined) values.slug = data.slug;
    if (data.description !== undefined) values.description = data.description;
    if (data.color !== undefined) values.color = data.color;
    if (data.permissions !== undefined) values.permissions = JSON.stringify(data.permissions);

    await this.db
      .updateTable("org_roles")
      .set(values)
      .where("id", "=", roleId)
      .where("org_id", "=", orgId)
      .execute();

    return this.findRoleById(orgId, roleId);
  }

  async deleteRole(orgId: string, roleId: string): Promise<void> {
    await this.ensureSettingsSchema();
    await this.db
      .deleteFrom("org_roles")
      .where("id", "=", roleId)
      .where("org_id", "=", orgId)
      .execute();
  }

  private mapActivityLogRow(row: any): OrgActivityLog {
    let metadata: Record<string, unknown> = {};
    if (row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)) {
      metadata = row.metadata;
    } else if (typeof row.metadata === "string") {
      try {
        const parsed = JSON.parse(row.metadata);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) metadata = parsed;
      } catch { }
    }

    return {
      id: row.id,
      orgId: row.org_id,
      actorUserId: row.actor_user_id ?? null,
      actorName: row.actor_name ?? null,
      actorEmail: row.actor_email ?? null,
      action: row.action,
      targetType: row.target_type ?? null,
      targetId: row.target_id ?? null,
      summary: row.summary,
      metadata,
      createdAt: new Date(row.created_at),
    };
  }

  async listActivityLogs(
    orgId: string,
    filters?: { action?: string; search?: string },
    pagination?: PaginationOptions
  ): Promise<PaginatedResult<OrgActivityLog>> {
    await this.ensureSettingsSchema();
    const page = pagination?.page ?? 1;
    const limit = pagination?.limit ?? 20;
    const offset = (page - 1) * limit;

    let query = this.db
      .selectFrom("org_activity_logs")
      .selectAll()
      .where("org_id", "=", orgId);

    if (filters?.action && filters.action !== "all") {
      query = query.where("action", "=", filters.action);
    }

    if (filters?.search && filters.search.trim()) {
      const q = `%${filters.search.trim().toLowerCase()}%`;
      query = query.where((eb) =>
        eb.or([
          eb(sql`lower(summary)`, "like", q),
          eb(sql`lower(coalesce(actor_name, ''))`, "like", q),
          eb(sql`lower(coalesce(actor_email, ''))`, "like", q),
          eb(sql`lower(action)`, "like", q),
        ])
      );
    }

    const allRows = await query.orderBy("created_at", "desc").execute();
    const total = allRows.length;
    const totalPages = Math.ceil(total / limit);
    const sliced = allRows.slice(offset, offset + limit);

    return {
      items: sliced.map((r) => this.mapActivityLogRow(r)),
      total,
      page,
      limit,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    };
  }

  async createActivityLog(data: Omit<OrgActivityLog, "id" | "createdAt">): Promise<OrgActivityLog> {
    await this.ensureSettingsSchema();
    const id = crypto.randomUUID();
    const now = new Date();
    await this.db
      .insertInto("org_activity_logs")
      .values({
        id,
        org_id: data.orgId,
        actor_user_id: data.actorUserId ?? null,
        actor_name: data.actorName ?? null,
        actor_email: data.actorEmail ?? null,
        action: data.action,
        target_type: data.targetType ?? null,
        target_id: data.targetId ?? null,
        summary: data.summary,
        metadata: JSON.stringify(data.metadata ?? {}),
        created_at: now,
      })
      .execute();

    const row = await this.db
      .selectFrom("org_activity_logs")
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirstOrThrow();

    return this.mapActivityLogRow(row);
  }
}
