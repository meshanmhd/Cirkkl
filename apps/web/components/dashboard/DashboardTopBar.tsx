"use client";

import { Building2, Check, ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { signOutAction } from "@/app/actions/auth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useDashboardPermissions } from "./DashboardPermissionsContext";

export interface DashboardUser {
  id: string;
  email?: string | null;
  avatar_url?: string | null;
  user_metadata?: {
    full_name?: string;
    avatar_url?: string;
    [key: string]: unknown;
  };
}

function getInitials(name: string) {
  return (
    name
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .substring(0, 2) || "C"
  );
}

export interface ManagingOrgOption {
  id: string;
  name: string;
  logoUrl?: string | null;
  membershipRole?: string | null;
}

interface DashboardTopBarProps {
  user: DashboardUser;
  managingOrgs?: ManagingOrgOption[];
}

export function DashboardTopBar({ user, managingOrgs = [] }: DashboardTopBarProps) {
  const router = useRouter();
  const { context } = useDashboardPermissions();

  const fullName = user.user_metadata?.full_name || user.email?.split("@")[0] || "Organization";
  const initials = getInitials(fullName);
  const avatarUrl = user.user_metadata?.avatar_url || user.avatar_url || `https://api.dicebear.com/7.x/notionists/svg?seed=${user.id || fullName}`;

  const handleSignOut = async () => {
    await signOutAction();
    router.push("/login");
  };

  const handleSwitchOrg = (orgId: string) => {
    if (orgId === context.orgId) return;
    window.location.href = `/dashboard?orgId=${encodeURIComponent(orgId)}`;
  };

  return (
    <header
      className="sticky top-0 z-30 flex items-center justify-end px-6 md:px-8 border-b border-[#E5E5EA] bg-white"
      style={{ height: "56px" }}
    >

      <div className="flex items-center gap-3">
        {!context.isOwner && context.role?.name && (
          <span className="text-[13px] font-medium text-[#6E6E73]">
            {context.role.name}
          </span>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-2.5 rounded-full border border-[#E5E5EA] bg-white py-1 pl-1 pr-2.5 outline-none hover:bg-[#F5F5F7] focus-visible:ring-2 focus-visible:ring-[#cfe467] transition-all cursor-pointer">
            <Avatar className="h-7 w-7 border border-[#E5E5EA]">
              <AvatarImage src={avatarUrl} alt={fullName} />
              <AvatarFallback className="bg-[#F5F5F7] text-[#111111] font-medium text-xs">
                {initials}
              </AvatarFallback>
            </Avatar>
            <span className="text-[13.5px] font-semibold text-[#111111] max-w-[160px] truncate">
              {fullName}
            </span>
            <ChevronDown className="w-4 h-4 text-[#6E6E73] shrink-0" strokeWidth={2} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60 rounded-xl border-[#E5E5EA] p-2 bg-white mt-1">
            {managingOrgs.length > 0 && (
              <>
                <div className="max-h-52 overflow-y-auto flex flex-col gap-0.5">
                  {managingOrgs.map((org) => {
                    const isCurrent = org.id === context.orgId;
                    return (
                      <DropdownMenuItem
                        key={org.id}
                        onClick={() => handleSwitchOrg(org.id)}
                        className="cursor-pointer rounded-lg px-2 py-2 text-sm text-[#111111] hover:bg-[#F5F5F7] focus:bg-[#F5F5F7] flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar className="h-6 w-6 border border-[#E5E5EA] shrink-0">
                            {org.logoUrl ? <AvatarImage src={org.logoUrl} alt={org.name} /> : null}
                            <AvatarFallback className="bg-[#F5F5F7] text-[#6E6E73] text-[10px]">
                              <Building2 className="w-3 h-3" />
                            </AvatarFallback>
                          </Avatar>
                          <span className="truncate font-medium">{org.name}</span>
                        </div>
                        {isCurrent && <Check className="w-4 h-4 text-[#111111] shrink-0" />}
                      </DropdownMenuItem>
                    );
                  })}
                </div>
                <DropdownMenuSeparator className="bg-[#E5E5EA] my-1" />
              </>
            )}
            <DropdownMenuItem
              className="cursor-pointer rounded-lg px-2 py-2 text-sm text-red-600 hover:bg-red-50 focus:bg-red-50 focus:text-red-600"
              onClick={handleSignOut}
            >
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
