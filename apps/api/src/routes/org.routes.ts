import { Hono } from "hono";
import {
  ApproveRegistrationInputSchema,
  CancelOrgMemberInviteInputSchema,
  CancelRegistrationInputSchema,
  ConfirmAttendanceInputSchema,
  CreateAnnouncementInputSchema,
  CreateEventRoleInputSchema,
  CreateOrgRoleInputSchema,
  DeleteCommunityInputSchema,
  DeleteEventRoleInputSchema,
  GetEventRolesInputSchema,
  GetOrgAboutInputSchema,
  GetOrgEventRegistrationsInputSchema,
  InviteOrgMemberInputSchema,
  ListMembersInputSchema,
  ListOrgActivityLogsInputSchema,
  ListOrgJoinRequestsInputSchema,
  LookupMemberCandidateInputSchema,
  RejectRegistrationInputSchema,
  RemoveMemberInputSchema,
  RespondOrgInviteInputSchema,
  ScanAttendanceInputSchema,
  ToggleAttendanceInputSchema,
  UpdateAnnouncementInputSchema,
  UpdateMemberRoleInputSchema,
  UpdateOrgAboutInputSchema,
  UpdateOrgRoleInputSchema,
  UpdateOrgSettingsInputSchema,
} from "@cirkkl/contracts";
import { OrgService } from "../services/org.service";
import { requireOrg, requireUser } from "./middleware/auth";

export function createOrgRoutes(orgService: OrgService) {
  const router = new Hono();

  router.use("*", requireUser());

  router.get("/context", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const result = await orgService.getOrgManagementContext(caller);
    return c.json(result, 200);
  });

  router.get("/events/:eventId/registrations", async (c) => {
    const caller = c.get("caller");
    const eventId = c.req.param("eventId");
    const query = c.req.query();
    const parsed = GetOrgEventRegistrationsInputSchema.parse({ ...query, eventId });
    const result = await orgService.getEventRegistrations(eventId, caller, parsed);
    return c.json(result, 200);
  });

  router.post("/events/:eventId/registrations/:registrationId/approve", async (c) => {
    const caller = c.get("caller");
    const eventId = c.req.param("eventId");
    const registrationId = c.req.param("registrationId");
    const parsed = ApproveRegistrationInputSchema.parse({ eventId, registrationId });
    const result = await orgService.approveRegistration(parsed.eventId, parsed.registrationId, caller);
    return c.json(result, 200);
  });

  router.post("/events/:eventId/registrations/:registrationId/reject", async (c) => {
    const caller = c.get("caller");
    const eventId = c.req.param("eventId");
    const registrationId = c.req.param("registrationId");
    const parsed = RejectRegistrationInputSchema.parse({ eventId, registrationId });
    const result = await orgService.rejectRegistration(parsed.eventId, parsed.registrationId, caller);
    return c.json(result, 200);
  });

  router.post("/events/:eventId/registrations/:registrationId/cancel", async (c) => {
    const caller = c.get("caller");
    const eventId = c.req.param("eventId");
    const registrationId = c.req.param("registrationId");
    const parsed = CancelRegistrationInputSchema.parse({ eventId, registrationId });
    const result = await orgService.cancelRegistration(parsed.eventId, parsed.registrationId, caller);
    return c.json(result, 200);
  });

  router.patch("/events/:eventId/registrations/:registrationId/attendance", async (c) => {
    const caller = c.get("caller");
    const eventId = c.req.param("eventId");
    const registrationId = c.req.param("registrationId");
    const body = await c.req.json();
    const parsed = ToggleAttendanceInputSchema.parse({ ...body, eventId, registrationId });
    const result = await orgService.toggleAttendance(parsed.eventId, parsed.registrationId, parsed.attended, caller);
    return c.json(result, 200);
  });

  router.get("/events/:eventId/roles", async (c) => {
    const caller = c.get("caller");
    const eventId = c.req.param("eventId");
    const parsed = GetEventRolesInputSchema.parse({ eventId });
    const result = await orgService.getEventRoles(parsed.eventId, caller);
    return c.json(result, 200);
  });

  router.post("/events/:eventId/roles", async (c) => {
    const caller = c.get("caller");
    const eventId = c.req.param("eventId");
    const body = await c.req.json();
    const parsed = CreateEventRoleInputSchema.parse({ ...body, eventId });
    const result = await orgService.createEventRole(parsed.eventId, parsed.userId, parsed.role, caller);
    return c.json(result, 201);
  });

  router.delete("/events/:eventId/roles/:roleId", async (c) => {
    const caller = c.get("caller");
    const eventId = c.req.param("eventId");
    const roleId = c.req.param("roleId");
    const parsed = DeleteEventRoleInputSchema.parse({ eventId, roleId });
    const result = await orgService.deleteEventRole(parsed.eventId, parsed.roleId, caller);
    return c.json(result, 200);
  });

  router.get("/members", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const query = c.req.query();
    const parsed = ListMembersInputSchema.parse(query);
    const result = await orgService.listMembers(caller, parsed);
    return c.json(result, 200);
  });

  router.patch("/members/:memberId/role", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const memberId = c.req.param("memberId");
    const body = await c.req.json();
    const parsed = UpdateMemberRoleInputSchema.parse({ ...body, memberId });
    const result = await orgService.updateMemberRole(parsed.memberId, parsed.role, caller);
    return c.json(result, 200);
  });

  router.delete("/members/:memberId", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const memberId = c.req.param("memberId");
    const parsed = RemoveMemberInputSchema.parse({ memberId });
    const result = await orgService.removeMember(parsed.memberId, caller);
    return c.json(result, 200);
  });

  router.get("/members/lookup", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const identifier = c.req.query("identifier") || "";
    const parsed = LookupMemberCandidateInputSchema.parse({ identifier });
    const result = await orgService.lookupMemberCandidate(parsed.identifier, caller);
    return c.json(result, 200);
  });

  router.get("/members/invites", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const result = await orgService.listMemberInvites(caller);
    return c.json(result, 200);
  });

  router.post("/members/invite", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const body = await c.req.json();
    const parsed = InviteOrgMemberInputSchema.parse(body);
    const result = await orgService.inviteMember(parsed, caller);
    return c.json(result, 201);
  });

  router.delete("/members/invites/:inviteId", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const inviteId = c.req.param("inviteId");
    const parsed = CancelOrgMemberInviteInputSchema.parse({ inviteId });
    const result = await orgService.cancelMemberInvite(parsed.inviteId, caller);
    return c.json(result, 200);
  });

  router.post("/invites/:inviteId/accept", async (c) => {
    const caller = c.get("caller");
    const inviteId = c.req.param("inviteId");
    const parsed = RespondOrgInviteInputSchema.parse({ inviteId });
    const result = await orgService.acceptOrgInvite(parsed.inviteId, caller);
    return c.json(result, 200);
  });

  router.post("/invites/:inviteId/decline", async (c) => {
    const caller = c.get("caller");
    const inviteId = c.req.param("inviteId");
    const parsed = RespondOrgInviteInputSchema.parse({ inviteId });
    const result = await orgService.declineOrgInvite(parsed.inviteId, caller);
    return c.json(result, 200);
  });

  router.post("/events/:eventId/attendance/scan", async (c) => {
    const caller = c.get("caller");
    const eventId = c.req.param("eventId");
    const body = await c.req.json();
    const parsed = ScanAttendanceInputSchema.parse({ ...body, eventId });
    const result = await orgService.scanAttendance(parsed.eventId, parsed.ticketCode, caller);
    return c.json(result, 200);
  });

  router.post("/events/:eventId/attendance/confirm", async (c) => {
    const caller = c.get("caller");
    const eventId = c.req.param("eventId");
    const body = await c.req.json();
    const parsed = ConfirmAttendanceInputSchema.parse({ ...body, eventId });
    const result = await orgService.confirmAttendance(parsed.eventId, parsed.registrationId, caller);
    return c.json(result, 200);
  });

  router.get("/about", requireOrg(), async (c) => {
    const caller = c.get("caller");
    GetOrgAboutInputSchema.parse({});
    const result = await orgService.getOrgAbout(caller);
    return c.json(result, 200);
  });

  router.put("/about", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const body = await c.req.json();
    const parsed = UpdateOrgAboutInputSchema.parse(body);
    const result = await orgService.updateOrgAbout(parsed, caller);
    return c.json(result, 200);
  });

  router.get("/announcements", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const result = await orgService.listOrgAnnouncements(caller);
    return c.json(result, 200);
  });

  router.post("/announcements", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const body = await c.req.json();
    const parsed = CreateAnnouncementInputSchema.parse(body);
    const result = await orgService.createOrgAnnouncement(parsed, caller);
    return c.json(result, 201);
  });

  router.patch("/announcements/:announcementId", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const announcementId = c.req.param("announcementId")!;
    const body = await c.req.json();
    const parsed = UpdateAnnouncementInputSchema.parse(body);
    const result = await orgService.updateOrgAnnouncement(announcementId, parsed, caller);
    return c.json(result, 200);
  });

  router.delete("/announcements/:announcementId", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const announcementId = c.req.param("announcementId")!;
    const result = await orgService.deleteOrgAnnouncement(announcementId, caller);
    return c.json(result, 200);
  });

  router.get("/settings", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const result = await orgService.getOrgSettings(caller);
    return c.json(result, 200);
  });

  router.put("/settings", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const body = await c.req.json();
    const parsed = UpdateOrgSettingsInputSchema.parse(body);
    const result = await orgService.updateOrgSettings(parsed, caller);
    return c.json(result, 200);
  });

  router.get("/join-requests", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const query = c.req.query();
    const parsed = ListOrgJoinRequestsInputSchema.parse(query);
    const result = await orgService.listJoinRequests(caller, parsed.status);
    return c.json(result, 200);
  });

  router.post("/join-requests/:requestId/approve", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const requestId = c.req.param("requestId")!;
    const result = await orgService.approveJoinRequest(requestId, caller);
    return c.json(result, 200);
  });

  router.post("/join-requests/:requestId/reject", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const requestId = c.req.param("requestId")!;
    const result = await orgService.rejectJoinRequest(requestId, caller);
    return c.json(result, 200);
  });

  router.get("/roles", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const result = await orgService.listOrgRoles(caller);
    return c.json(result, 200);
  });

  router.post("/roles", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const body = await c.req.json();
    const parsed = CreateOrgRoleInputSchema.parse(body);
    const result = await orgService.createOrgRole(parsed, caller);
    return c.json(result, 201);
  });

  router.patch("/roles/:roleId", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const roleId = c.req.param("roleId")!;
    const body = await c.req.json();
    const parsed = UpdateOrgRoleInputSchema.parse(body);
    const result = await orgService.updateOrgRole(roleId, parsed, caller);
    return c.json(result, 200);
  });

  router.delete("/roles/:roleId", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const roleId = c.req.param("roleId")!;
    const result = await orgService.deleteOrgRole(roleId, caller);
    return c.json(result, 200);
  });

  router.get("/activity-logs", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const query = c.req.query();
    const parsed = ListOrgActivityLogsInputSchema.parse(query);
    const result = await orgService.listOrgActivityLogs(caller, parsed);
    return c.json(result, 200);
  });

  router.post("/archive", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const result = await orgService.archiveCommunity(caller);
    return c.json(result, 200);
  });

  router.post("/unarchive", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const result = await orgService.unarchiveCommunity(caller);
    return c.json(result, 200);
  });

  router.post("/disable", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const result = await orgService.disableCommunity(caller);
    return c.json(result, 200);
  });

  router.post("/enable", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const result = await orgService.enableCommunity(caller);
    return c.json(result, 200);
  });

  router.delete("/community", requireOrg(), async (c) => {
    const caller = c.get("caller");
    const body = await c.req.json();
    const parsed = DeleteCommunityInputSchema.parse(body);
    const result = await orgService.deleteCommunity(parsed.confirmText, caller);
    return c.json(result, 200);
  });

  return router;
}
