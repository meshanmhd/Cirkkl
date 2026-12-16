import { api } from "@/lib/api";
import { MembersTable } from "@/components/dashboard/MembersTable";

export const dynamic = "force-dynamic";

export default async function MembersPage() {
  const [data, invitesRes] = await Promise.all([
    api.org.listMembers(),
    api.org.listMemberInvites().catch(() => ({ items: [] })),
  ]);

  const members = data.items.map((m) => ({
    id: m.id,
    ckl_id: m.cklId ?? null,
    full_name: m.name,
    avatar_url: m.avatarUrl ?? null,
    email: m.email ?? null,
    role: m.role ?? null,
    joined_at: m.createdAt ?? null,
    department: m.department ?? null,
  }));

  return <MembersTable members={members} initialInvites={invitesRes.items} />;
}
