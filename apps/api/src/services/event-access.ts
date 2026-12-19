import { Event } from "../ports/domain";
import { EventRepo, MemberRepo, OrganisationRepo } from "../ports/repositories";
import { OrgPermission } from "@cirkkl/contracts";
import { CallerContext } from "./auth.service";
import { forbidden, notFound, unauthorized } from "../errors";

export type EventManagementRole = "manager" | "volunteer" | "viewer";
export type EventAccessRole = "owner" | EventManagementRole;

const MANAGEMENT_ROLE_SET = new Set<string>(["manager", "volunteer", "viewer"]);
const ROLE_PRIORITY: Record<EventManagementRole, number> = {
  manager: 3,
  volunteer: 2,
  viewer: 1,
};

/**
 * Ensures callers can access a private event only if they belong to the hosting organisation.
 */
export async function assertPrivateEventAccess(
  event: Pick<Event, "organisationId" | "visibility">,
  caller: CallerContext | undefined,
  memberRepo?: MemberRepo
): Promise<void> {
  if (event.visibility !== "private") return;

  if (!caller) {
    throw unauthorized("Authentication required to view this private event");
  }

  if (caller.orgId === event.organisationId || caller.userId === event.organisationId) {
    return;
  }

  const membership = memberRepo
    ? await memberRepo.findByOrgAndUser(event.organisationId, caller.userId)
    : null;

  if (!membership) {
    throw forbidden("This private event is only accessible to members of the hosting organisation");
  }
}

export function mapOrgPermissionsToEventManagementRole(
  perms: string[]
): "manager" | "volunteer" | null {
  if (
    perms.includes("events.edit") ||
    perms.includes("events.manage_registrations") ||
    perms.includes("events.create")
  ) {
    return "manager";
  }
  if (perms.includes("events.scan_attendance")) {
    return "volunteer";
  }
  return null;
}

/**
 * Resolves the caller's management role on an event ("owner" | "admin" | "manager" | "viewer").
 * Returns null if the caller has no management access on the event.
 */
export async function resolveEventManagementRole(
  event: Pick<Event, "id" | "organisationId">,
  caller: CallerContext | undefined,
  eventRepo: EventRepo,
  memberRepo?: MemberRepo,
  orgRepo?: OrganisationRepo,
  requiredOrgPermission?: OrgPermission
): Promise<EventAccessRole | null> {
  if (!caller) return null;

  if (caller.orgId && event.organisationId === caller.orgId) {
    if (caller.isOrgApproved === false) {
      throw forbidden("Organisation is pending approval or OTP verification");
    }
    if (caller.role === "organiser" || caller.userId === caller.orgId) {
      return "owner";
    }
  }

  let bestRole: EventManagementRole | null = null;

  if (memberRepo) {
    const membership = await memberRepo.findByOrgAndUser(event.organisationId, caller.userId);
    if (!membership) {
      return null;
    }

    if (orgRepo?.findRoleBySlug && caller.orgId === event.organisationId) {
      const orgRole = await orgRepo.findRoleBySlug(event.organisationId, membership.role);
      const perms = orgRole?.permissions ?? [];
      if (requiredOrgPermission) {
        if (perms.includes(requiredOrgPermission)) {
          return "manager";
        }
      } else {
        const mapped = mapOrgPermissionsToEventManagementRole(perms);
        if (mapped) {
          bestRole = mapped;
        } else if (perms.includes("events.view")) {
          bestRole = "viewer";
        }
      }
    }
  }

  const roles = await eventRepo.findRoles(event.id);
  for (const r of roles) {
    if (r.userId !== caller.userId || !MANAGEMENT_ROLE_SET.has(r.role)) continue;
    const candidate = r.role as EventManagementRole;
    if (!bestRole || ROLE_PRIORITY[candidate] > ROLE_PRIORITY[bestRole]) {
      bestRole = candidate;
    }
  }
  return bestRole;
}

/**
 * Verifies the caller has one of the allowed management roles for the given event.
 */
export async function assertEventManagementAccess(
  eventIdOrSlug: string,
  caller: CallerContext | undefined,
  allowedRoles: readonly EventAccessRole[],
  eventRepo: EventRepo,
  memberRepo?: MemberRepo,
  orgRepo?: OrganisationRepo,
  requiredOrgPermission?: OrgPermission
): Promise<{ event: Event; role: EventAccessRole }> {
  if (!caller) {
    throw unauthorized("Authentication required");
  }

  const event = (await eventRepo.findById(eventIdOrSlug)) ?? (await eventRepo.findBySlug(eventIdOrSlug));
  if (!event) {
    throw notFound("Event not found");
  }

  const role = await resolveEventManagementRole(
    event,
    caller,
    eventRepo,
    memberRepo,
    orgRepo,
    requiredOrgPermission
  );
  if (!role) {
    if (caller.orgId && event.organisationId !== caller.orgId) {
      throw forbidden("You do not own this event");
    }
    throw forbidden("You do not have permission to manage this event");
  }

  if (!allowedRoles.includes(role)) {
    throw forbidden("Insufficient permissions for this action");
  }

  return { event, role };
}
