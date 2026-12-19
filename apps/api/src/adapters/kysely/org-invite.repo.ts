import { Kysely, sql } from "kysely";
import { Database } from "./database";
import { OrgInviteRepo } from "../../ports/repositories";
import { OrgMemberInvite, OrgMemberInviteStatus } from "../../ports/domain";

export class KyselyOrgInviteRepo implements OrgInviteRepo {
  private schemaEnsured: Promise<void> | null = null;

  constructor(private readonly db: Kysely<Database>) {}

  private ensureSchema(): Promise<void> {
    if (!this.schemaEnsured) {
      this.schemaEnsured = (async () => {
        try {
          await sql`
            CREATE TABLE IF NOT EXISTS org_member_invites (
              id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
              org_id uuid NOT NULL REFERENCES organisations(id) ON DELETE CASCADE,
              user_id uuid NOT NULL,
              invited_by uuid,
              role text NOT NULL DEFAULT 'member',
              department text,
              status text NOT NULL DEFAULT 'pending',
              created_at timestamptz NOT NULL DEFAULT now(),
              responded_at timestamptz
            )
          `.execute(this.db);
        } catch {
          // Ignore if table already exists or DDL is restricted
        }
      })();
    }
    return this.schemaEnsured;
  }

  private mapRow(row: any): OrgMemberInvite {
    return {
      id: row.id,
      orgId: row.org_id,
      userId: row.user_id,
      invitedBy: row.invited_by ?? null,
      role: row.role || "member",
      department: row.department ?? null,
      status: (row.status || "pending") as OrgMemberInviteStatus,
      createdAt: new Date(row.created_at ?? Date.now()),
      respondedAt: row.responded_at ? new Date(row.responded_at) : null,
    };
  }

  async findById(id: string): Promise<OrgMemberInvite | null> {
    await this.ensureSchema();
    const row = await this.db
      .selectFrom("org_member_invites")
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirst();
    return row ? this.mapRow(row) : null;
  }

  async findPendingByOrgAndUser(orgId: string, userId: string): Promise<OrgMemberInvite | null> {
    await this.ensureSchema();
    const row = await this.db
      .selectFrom("org_member_invites")
      .selectAll()
      .where("org_id", "=", orgId)
      .where("user_id", "=", userId)
      .where("status", "=", "pending")
      .executeTakeFirst();
    return row ? this.mapRow(row) : null;
  }

  async findByOrg(orgId: string, status?: OrgMemberInviteStatus): Promise<OrgMemberInvite[]> {
    await this.ensureSchema();
    let query = this.db
      .selectFrom("org_member_invites")
      .selectAll()
      .where("org_id", "=", orgId);

    if (status) {
      query = query.where("status", "=", status);
    }

    const rows = await query.orderBy("created_at", "desc").execute();
    return rows.map((r) => this.mapRow(r));
  }

  async create(data: Omit<OrgMemberInvite, "id" | "createdAt" | "respondedAt">): Promise<OrgMemberInvite> {
    await this.ensureSchema();
    const id = crypto.randomUUID();
    await this.db
      .insertInto("org_member_invites")
      .values({
        id,
        org_id: data.orgId,
        user_id: data.userId,
        invited_by: data.invitedBy ?? null,
        role: data.role,
        department: data.department ?? null,
        status: data.status,
        responded_at: null,
      })
      .execute();

    const created = await this.findById(id);
    if (!created) {
      throw new Error("Failed to retrieve created invite");
    }
    return created;
  }

  async updateStatus(id: string, status: OrgMemberInviteStatus): Promise<OrgMemberInvite> {
    await this.ensureSchema();
    await this.db
      .updateTable("org_member_invites")
      .set({
        status,
        responded_at: new Date(),
      })
      .where("id", "=", id)
      .execute();

    const updated = await this.findById(id);
    if (!updated) {
      throw new Error("Failed to retrieve updated invite");
    }
    return updated;
  }

  async delete(id: string): Promise<void> {
    await this.ensureSchema();
    await this.db.deleteFrom("org_member_invites").where("id", "=", id).execute();
  }

  async deleteRejectedByOrgAndUser(orgId: string, userId: string): Promise<void> {
    await this.ensureSchema();
    await this.db
      .deleteFrom("org_member_invites")
      .where("org_id", "=", orgId)
      .where("user_id", "=", userId)
      .where("status", "=", "rejected")
      .execute();
  }
}
