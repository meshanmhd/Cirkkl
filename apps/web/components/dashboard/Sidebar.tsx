"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { OrgPermission } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useDashboardPermissions } from "./DashboardPermissionsContext";

const navItems: Array<{
  name: string;
  href: string;
  permissions: OrgPermission[];
}> = [
  { name: "Events", href: "/dashboard/events", permissions: ["events.view"] },
  { name: "Announcements", href: "/dashboard/announcements", permissions: ["announcements.view"] },
  { name: "Members", href: "/dashboard/members", permissions: ["members.view"] },
  { name: "About", href: "/dashboard/about", permissions: ["community.edit_about"] },
];

export function Sidebar() {
  const pathname = usePathname();
  const { context, hasAnyPermission } = useDashboardPermissions();

  const visibleNavItems = navItems.filter((item) => hasAnyPermission(item.permissions));
  const canViewSettings = hasAnyPermission([
    "community.manage_settings",
    "community.manage_join_requests",
    "members.manage_roles",
  ]);

  return (
    <aside className="fixed inset-y-0 left-0 z-50 w-60 hidden md:flex flex-col bg-white border-r border-[#E5E5EA]">
      <div className="flex flex-col h-full">
        <div className="h-[56px] flex items-center px-6 border-b border-[#E5E5EA]">
          <Link href="/dashboard" className="flex items-center">
            <span className="text-[20px] font-bold tracking-tight text-[#111111] font-geist">Cirkkl Hub</span>
          </Link>
        </div>

        <nav className="flex-1 px-3 py-4 flex flex-col gap-0.5 overflow-y-auto scrollbar-hide">
          {visibleNavItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  "group flex items-center px-3 py-2.5 rounded-[10px] text-[14px] font-medium transition-all duration-200",
                  isActive
                    ? "text-[#111111]"
                    : "text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7]"
                )}
                style={isActive ? { background: "linear-gradient(135deg, #cfe467 0%, #c8de58 100%)" } : {}}
              >
                {item.name}
              </Link>
            );
          })}
        </nav>

        {(canViewSettings || !context.isOwner) && (
          <div className="px-3 pb-4 border-t border-[#E5E5EA] pt-3 flex flex-col gap-1">
            {canViewSettings && (
              <Link
                href="/dashboard/settings"
                className={cn(
                  "group flex items-center px-3 py-2.5 rounded-[10px] text-[14px] font-medium transition-all duration-200",
                  pathname.startsWith("/dashboard/settings")
                    ? "text-[#111111]"
                    : "text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7]"
                )}
                style={pathname.startsWith("/dashboard/settings") ? { background: "linear-gradient(135deg, #cfe467 0%, #c8de58 100%)" } : {}}
              >
                Settings
              </Link>
            )}
            {!context.isOwner && (
              <Link
                href="/profile"
                className="group flex items-center px-3 py-2.5 rounded-[10px] text-[14px] font-medium text-[#6E6E73] hover:text-[#111111] hover:bg-[#F5F5F7] transition-all duration-200"
              >
                Back to Profile
              </Link>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
