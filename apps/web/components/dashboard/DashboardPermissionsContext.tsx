"use client";

import React, { createContext, useContext, useMemo } from "react";
import type { GetOrgContextOutput, OrgPermission } from "@/lib/api";

interface DashboardPermissionsContextValue {
  context: GetOrgContextOutput;
  hasPermission: (permission: OrgPermission) => boolean;
  hasAnyPermission: (permissions: OrgPermission[]) => boolean;
}

const DashboardPermissionsContext = createContext<DashboardPermissionsContextValue | null>(null);

export function DashboardPermissionsProvider({
  context,
  children,
}: {
  context: GetOrgContextOutput;
  children: React.ReactNode;
}) {
  const value = useMemo<DashboardPermissionsContextValue>(() => {
    const permSet = new Set<OrgPermission>(context.permissions);
    return {
      context,
      hasPermission: (permission: OrgPermission) => context.isOwner || permSet.has(permission),
      hasAnyPermission: (permissions: OrgPermission[]) =>
        context.isOwner || permissions.some((p) => permSet.has(p)),
    };
  }, [context]);

  return (
    <DashboardPermissionsContext.Provider value={value}>
      {children}
    </DashboardPermissionsContext.Provider>
  );
}

export function useDashboardPermissions() {
  const ctx = useContext(DashboardPermissionsContext);
  if (!ctx) {
    throw new Error("useDashboardPermissions must be used within DashboardPermissionsProvider");
  }
  return ctx;
}
