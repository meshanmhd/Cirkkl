"use server";

import { api } from "@/lib/api";

export async function updateMemberRole(memberId: string, newRole: string) {
  const normalizedRole = newRole.trim().toLowerCase();
  if (!normalizedRole || normalizedRole === "owner") {
    return { error: `Invalid role: ${newRole}` };
  }

  try {
    await api.org.updateMemberRole(memberId, normalizedRole);
    return { success: true };
  } catch (error: any) {
    return { error: error.message || "Failed to update member role" };
  }
}
