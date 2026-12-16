import { Kysely } from "kysely";
import { Database } from "./database";
import { ProfileRepo } from "../../ports/repositories";
import { College, Profile } from "../../ports/domain";

export class KyselyProfileRepo implements ProfileRepo {
  constructor(private readonly db: Kysely<Database>) {}

  private mapRow(row: any, email: string = "", cklId: string | null = null): Profile {
    const rawCreated = row.created_at ? new Date(row.created_at) : new Date();
    const createdAt = isNaN(rawCreated.getTime()) ? new Date() : rawCreated;
    const rawUpdated = row.updated_at ? new Date(row.updated_at) : undefined;
    const updatedAt = rawUpdated && !isNaN(rawUpdated.getTime()) ? rawUpdated : undefined;

    return {
      userId: row.id,
      email,
      fullName: row.full_name ?? row.name ?? null,
      cklId: cklId ?? row.ckl_id ?? row.qr_code ?? null,
      college: row.college ?? row.college_name ?? null,
      branch: row.branch ?? row.department ?? null,
      academicYear: row.academic_year ?? row.semester ?? null,
      phoneNumber: row.phone_number ?? row.phone ?? null,
      gender: row.gender ?? null,
      avatarUrl: row.avatar_url ?? null,
      isProfileCompleted: Boolean(row.is_profile_completed),
      linkedinUrl: row.linkedin_url ?? row.linkedin ?? null,
      githubUrl: row.github_url ?? row.github ?? null,
      bio: row.bio ?? null,
      createdAt,
      updatedAt,
    };
  }

  private buildCklCandidates(cklId: string): string[] {
    const trimmed = cklId.trim();
    if (!trimmed) return [];
    const upper = trimmed.toUpperCase();
    const withoutPrefix = upper.startsWith("CKL-") ? upper.slice(4) : upper;
    const withPrefix = `CKL-${withoutPrefix}`;
    return [...new Set([trimmed, upper, withoutPrefix, withPrefix])];
  }

  private async getUserFallback(
    userId: string
  ): Promise<{ email?: string; full_name?: string | null; qr_code?: string | null; ckl_id?: string | null } | null> {
    try {
      const row = await (this.db as any)
        .selectFrom("users")
        .selectAll()
        .where("id", "=", userId)
        .executeTakeFirst();
      return row ?? null;
    } catch {
      return null;
    }
  }

  private async syncUserCklId(userId: string, cklId: string | null | undefined): Promise<void> {
    if (!cklId) return;
    try {
      await (this.db as any)
        .updateTable("users")
        .set({ ckl_id: cklId })
        .where("id", "=", userId)
        .execute();
    } catch {
    }
    try {
      await (this.db as any)
        .updateTable("users")
        .set({ qr_code: cklId })
        .where("id", "=", userId)
        .where("qr_code", "is", null)
        .execute();
    } catch {
    }
  }

  private isMissingCklIdColumnError(err: unknown): boolean {
    const msg = err instanceof Error ? err.message : String(err);
    const code = (err as { code?: string } | null)?.code;
    return code === "42703" || msg.includes("ckl_id");
  }

  async findByUserId(userId: string): Promise<Profile | null> {
    try {
      const row = await this.db
        .selectFrom("profiles")
        .selectAll()
        .where("id", "=", userId)
        .executeTakeFirst();

      const userRow = await this.getUserFallback(userId);
      const qrOrCkl = userRow?.qr_code ?? (row as any)?.ckl_id ?? userRow?.ckl_id ?? null;

      if (!row) {
        if (!userRow) return null;
        return this.mapRow(
          {
            id: userId,
            full_name: userRow.full_name ?? null,
            is_profile_completed: false,
            created_at: new Date(),
          },
          userRow.email ?? "",
          qrOrCkl
        );
      }

      const email = userRow?.email ?? "";
      return this.mapRow(row, email, qrOrCkl);
    } catch (error) {
      console.error(`Error finding profile for userId ${userId}:`, error);
      return null;
    }
  }

  async findByCklId(cklId: string): Promise<Profile | null> {
    const candidates = this.buildCklCandidates(cklId);
    if (candidates.length === 0) return null;
    const trimmed = cklId.trim().toUpperCase();
    const digits = trimmed.startsWith("CKL-") ? trimmed.slice(4) : trimmed;

    try {
      const userByQr = await (this.db as any)
        .selectFrom("users")
        .select(["id", "email", "qr_code"])
        .where((eb: any) =>
          eb.or([
            eb("qr_code", "in", candidates),
            eb("qr_code", "ilike", `%-${digits}`),
          ])
        )
        .executeTakeFirst();

      if (userByQr) {
        const byUser = await this.findByUserId(userByQr.id);
        if (byUser) return byUser;
      }
    } catch {
    }

    try {
      const profileRow = await this.db
        .selectFrom("profiles")
        .selectAll()
        .where("ckl_id", "in", candidates)
        .executeTakeFirst();

      if (profileRow) {
        const userRow = await this.getUserFallback(profileRow.id);
        return this.mapRow(
          profileRow,
          userRow?.email ?? "",
          userRow?.qr_code ?? (profileRow as any).ckl_id ?? userRow?.ckl_id ?? null
        );
      }

      const userRow = await (this.db as any)
        .selectFrom("users")
        .select(["id", "email", "ckl_id"])
        .where("ckl_id", "in", candidates)
        .executeTakeFirst();

      if (userRow) {
        const byUser = await this.findByUserId(userRow.id);
        if (byUser) return byUser;
      }

      const profileById = await this.db
        .selectFrom("profiles")
        .select(["id"])
        .where("id", "=", cklId.trim())
        .executeTakeFirst();

      if (profileById) {
        return this.findByUserId(profileById.id);
      }
    } catch (error) {
      console.error(`Error finding profile for cklId ${cklId}:`, error);
    }
    return null;
  }

  async findByEmail(email: string): Promise<Profile | null> {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) return null;
    try {
      const userRow = await (this.db as any)
        .selectFrom("users")
        .select(["id", "email"])
        .where("email", "ilike", trimmed)
        .executeTakeFirst();

      if (userRow?.id) {
        return this.findByUserId(userRow.id);
      }
    } catch (error) {
      console.error(`Error finding profile for email ${email}:`, error);
    }
    return null;
  }

  async create(data: Omit<Profile, "createdAt" | "updatedAt">): Promise<Profile> {
    const baseValues = {
      id: data.userId,
      is_profile_completed: data.isProfileCompleted,
      full_name: data.fullName ?? null,
      college: data.college ?? null,
      branch: data.branch ?? null,
      academic_year: data.academicYear ?? null,
      phone_number: data.phoneNumber ?? null,
      gender: data.gender ?? null,
      avatar_url: data.avatarUrl ?? null,
      linkedin_url: data.linkedinUrl ?? null,
      github_url: data.githubUrl ?? null,
      bio: data.bio ?? null,
    };

    try {
      await this.db
        .insertInto("profiles")
        .values({ ...baseValues, ckl_id: data.cklId ?? null })
        .execute();
    } catch (err) {
      if (!this.isMissingCklIdColumnError(err)) throw err;
      await this.db.insertInto("profiles").values(baseValues).execute();
    }

    await this.syncUserCklId(data.userId, data.cklId);

    const created = await this.db
      .selectFrom("profiles")
      .selectAll()
      .where("id", "=", data.userId)
      .executeTakeFirst();

    if (!created) {
      throw new Error("Failed to retrieve created profile");
    }

    const userRow = await this.getUserFallback(data.userId);
    const resolvedCklId = userRow?.qr_code ?? data.cklId ?? (created as any).ckl_id ?? userRow?.ckl_id ?? null;

    return this.mapRow(created, data.email || userRow?.email || "", resolvedCklId);
  }

  async update(userId: string, data: Partial<Profile>): Promise<Profile> {
    const values: Record<string, unknown> = {};
    if (data.cklId !== undefined) values.ckl_id = data.cklId;
    if (data.isProfileCompleted !== undefined) values.is_profile_completed = data.isProfileCompleted;
    if (data.fullName !== undefined) values.full_name = data.fullName;
    if (data.college !== undefined) values.college = data.college;
    if (data.branch !== undefined) values.branch = data.branch;
    if (data.academicYear !== undefined) values.academic_year = data.academicYear;
    if (data.phoneNumber !== undefined) values.phone_number = data.phoneNumber;
    if (data.gender !== undefined) values.gender = data.gender;
    if (data.avatarUrl !== undefined) values.avatar_url = data.avatarUrl;
    if (data.linkedinUrl !== undefined) values.linkedin_url = data.linkedinUrl;
    if (data.githubUrl !== undefined) values.github_url = data.githubUrl;
    if (data.bio !== undefined) values.bio = data.bio;

    if (Object.keys(values).length > 0) {
      try {
        await this.db.updateTable("profiles").set(values).where("id", "=", userId).execute();
      } catch (err) {
        if (!this.isMissingCklIdColumnError(err) || values.ckl_id === undefined) {
          throw err;
        }
        const { ckl_id: _omitted, ...rest } = values;
        if (Object.keys(rest).length > 0) {
          await this.db.updateTable("profiles").set(rest).where("id", "=", userId).execute();
        }
      }
    }

    if (data.cklId !== undefined) {
      await this.syncUserCklId(userId, data.cklId);
    }

    const updated = await this.db
      .selectFrom("profiles")
      .selectAll()
      .where("id", "=", userId)
      .executeTakeFirst();

    if (!updated) {
      throw new Error("Failed to retrieve updated profile");
    }

    const userRow = await this.getUserFallback(userId);
    const email = data.email || userRow?.email || "";
    const cklId = userRow?.qr_code ?? (updated as any).ckl_id ?? data.cklId ?? userRow?.ckl_id ?? null;

    return this.mapRow(updated, email, cklId);
  }

  async updateAvatar(userId: string, avatarUrl: string): Promise<string> {
    await this.db.updateTable("profiles").set({ avatar_url: avatarUrl }).where("id", "=", userId).execute();
    return avatarUrl;
  }

  async searchColleges(query: string, limit?: number): Promise<College[]> {
    const defaultColleges: College[] = [
      { name: "Indian Institute of Technology Bombay", city: "Mumbai", state: "Maharashtra" },
      { name: "Indian Institute of Technology Delhi", city: "New Delhi", state: "Delhi" },
      { name: "Indian Institute of Technology Madras", city: "Chennai", state: "Tamil Nadu" },
      { name: "Indian Institute of Science", city: "Bengaluru", state: "Karnataka" },
      { name: "National Institute of Technology Calicut", city: "Calicut", state: "Kerala" },
      { name: "College of Engineering Trivandrum", city: "Trivandrum", state: "Kerala" },
      { name: "Model Engineering College", city: "Kochi", state: "Kerala" },
      { name: "Government Engineering College Thrissur", city: "Thrissur", state: "Kerala" },
    ];

    const q = query.toLowerCase();
    const filtered = defaultColleges.filter((c) => c.name.toLowerCase().includes(q));
    return filtered.slice(0, limit ?? 10);
  }
}
