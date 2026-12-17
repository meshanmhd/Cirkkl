import { redirect } from "next/navigation";
import { ORG_PERMISSION_KEYS } from "@cirkkl/contracts";
import { getAuthContext, type AuthUserRecord } from "@/lib/auth/server";
import { api, type GetOrgContextOutput } from "@/lib/api";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { DashboardTopBar } from "@/components/dashboard/DashboardTopBar";
import { DashboardPermissionsProvider } from "@/components/dashboard/DashboardPermissionsContext";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const context = await getAuthContext();

  let orgContext: GetOrgContextOutput | null = null;
  try {
    orgContext = await api.org.getContext();
  } catch {
    if (context.role !== "organisation") {
      const managingRes = await api.communities
        .mine({ relation: "managing", sort: "recent", limit: 1 })
        .catch(() => ({ items: [] }));
      if (managingRes.items.length > 0) {
        redirect(`/dashboard?orgId=${managingRes.items[0].id}`);
      }
      redirect("/profile");
    }
  }

  if (!orgContext) {
    orgContext = {
      orgId: context.org?.id || context.userId || "",
      orgName: context.org?.name || "Organisation",
      logoUrl: context.org?.logo_url ?? null,
      bannerUrl: context.org?.banner_url ?? null,
      isOwner: true,
      role: { name: "Owner", slug: "owner", color: "#111111" },
      permissions: [...ORG_PERMISSION_KEYS],
    };
  }

  const managingOrgs = !orgContext.isOwner
    ? await api.communities
        .mine({ relation: "managing", sort: "recent", limit: 50 })
        .then((res) =>
          res.items.map((item) => ({
            id: item.id,
            name: item.name,
            logoUrl: item.logoUrl ?? null,
            membershipRole: item.membershipRole ?? null,
          }))
        )
        .catch(() => [])
    : [];

  const user: AuthUserRecord = context.user || {
    id: "",
    email: "",
    user_metadata: { full_name: orgContext.orgName || "Organization" },
  };

  if (user) {
    const resolvedAvatar =
      orgContext.logoUrl ||
      context.org?.logo_url ||
      (typeof user.avatar_url === "string" ? user.avatar_url : undefined);
    user.avatar_url = resolvedAvatar ?? null;
    user.user_metadata = {
      ...user.user_metadata,
      ...(orgContext.orgName ? { full_name: orgContext.orgName } : {}),
      ...(resolvedAvatar ? { avatar_url: resolvedAvatar } : {}),
    };
  }

  return (
    <DashboardPermissionsProvider context={orgContext}>
      <div className="flex min-h-screen w-full bg-[#F7F7F8] overflow-x-clip">
        <Sidebar />
        <div className="flex-1 min-w-0 md:pl-60 flex flex-col min-h-screen">
          <DashboardTopBar user={user} managingOrgs={managingOrgs} />
          <main className="flex-1 min-w-0 px-6 py-6 md:px-8 md:py-8">
            {children}
          </main>
        </div>
      </div>
    </DashboardPermissionsProvider>
  );
}
