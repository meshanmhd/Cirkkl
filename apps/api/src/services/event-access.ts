import { Event } from "../ports/domain";
import { MemberRepo } from "../ports/repositories";
import { CallerContext } from "./auth.service";
import { forbidden, unauthorized } from "../errors";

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
