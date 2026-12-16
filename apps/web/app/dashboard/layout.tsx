import { getAuthContext } from "@/lib/auth/server";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { DashboardTopBar } from "@/components/dashboard/DashboardTopBar";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Middleware handles authentication - if we reach here, user is authenticated
  // We can't reliably call requireOrg() here due to Next.js cookie timing issues
  // after server action redirects
  const context = await getAuthContext()
  
  // Create user object with org name if available
  const user = context.user || { 
    id: '', 
    email: '',
    user_metadata: { full_name: context.org?.name || 'Organization' }
  }
  
  // If org name/logo exists, use it in topbar user metadata
  if (user) {
    const resolvedAvatar = context.org?.logo_url || (typeof user.avatar_url === "string" ? user.avatar_url : undefined)
    user.avatar_url = resolvedAvatar ?? null
    user.user_metadata = {
      ...user.user_metadata,
      ...(context.org?.name ? { full_name: context.org.name } : {}),
      ...(resolvedAvatar ? { avatar_url: resolvedAvatar } : {}),
    }
  }

  return (
    <div className="flex min-h-screen w-full bg-[#F7F7F8] overflow-x-clip">
      <Sidebar />
      <div className="flex-1 min-w-0 md:pl-60 flex flex-col min-h-screen">
        <DashboardTopBar user={user} />
        <main className="flex-1 min-w-0 px-6 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
