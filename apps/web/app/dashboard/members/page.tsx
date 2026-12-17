import { api } from "@/lib/api";
import { MembersTable } from "@/components/dashboard/MembersTable";
import { NoDashboardAccess } from "@/components/dashboard/NoDashboardAccess";

export const dynamic = "force-dynamic";

export default async function MembersPage() {
  try {
    const ctx = await api.org.getContext();
    if (!ctx.isOwner && !ctx.permissions.includes("members.view")) {
      return <NoDashboardAccess />;
    }
  } catch {
    // Fallback if context fails
  }

  const [data, invitesRes, rolesRes] = await Promise.all([
    api.org.listMembers().catch((err) => {
      console.warn(
        "[MembersPage] Failed to load members:",
        err instanceof Error ? err.message : String(err)
      );
      return { items: [] };
    }),
    api.org.listMemberInvites().catch(() => ({ items: [] })),
    api.org.listRoles().catch(() => ({ items: [] })),
  ]);

  const members = data.items.map((m) => ({
    id: m.id,
    user_id: m.userId,
    ckl_id: m.cklId ?? null,
    full_name: m.name,
    avatar_url: m.avatarUrl ?? null,
    email: m.email ?? null,
    role: m.role ?? null,
    joined_at: m.createdAt ?? null,
    department: m.department ?? null,
    college: m.college ?? null,
    academic_year: m.academicYear ?? null,
    phone_number: m.phoneNumber ?? null,
    linkedin_url: m.linkedinUrl ?? null,
    github_url: m.githubUrl ?? null,
    bio: m.bio ?? null,
  }));

  return <MembersTable members={members} initialInvites={invitesRes.items} orgRoles={rolesRes.items} />;
}
