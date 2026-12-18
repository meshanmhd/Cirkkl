import {
  EventRepo,
  MemberRepo,
  NotificationRepo,
  OrgInviteRepo,
  OrganisationRepo,
  ProfileRepo,
  RegistrationRepo,
  TeamRepo,
  TicketRepo,
  TransactionRunner,
} from "../ports/repositories";
import { StorageProvider } from "../ports/storage.provider";
import { RealtimeProvider } from "../ports/realtime.provider";
import {
  Event,
  OrgActivityLog,
  OrgJoinRequest,
  OrgRole,
  Organisation,
  Profile,
} from "../ports/domain";
import { ORG_PERMISSION_KEYS, OrgPermission } from "@cirkkl/contracts";
import { CallerContext } from "./auth.service";
import { assertEventManagementAccess, EventAccessRole } from "./event-access";
import { badRequest, conflict, forbidden, notFound } from "../errors";

const MANAGEMENT_ROLES = new Set(["manager", "volunteer", "viewer"]);

const MEMBER_ROLE_LABELS: Record<string, string> = {
  ceo: "CEO",
  lead: "Lead",
  "co-lead": "Co-Lead",
  member: "Member",
};

export class OrgService {
  constructor(
    private readonly eventRepo: EventRepo,
    private readonly registrationRepo: RegistrationRepo,
    private readonly ticketRepo: TicketRepo,
    private readonly teamRepo: TeamRepo,
    private readonly memberRepo: MemberRepo,
    private readonly profileRepo: ProfileRepo,
    private readonly notificationRepo: NotificationRepo,
    private readonly transactionRunner: TransactionRunner,
    private readonly orgRepo?: OrganisationRepo,
    private readonly storageProvider?: StorageProvider,
    private readonly orgInviteRepo?: OrgInviteRepo,
    private readonly realtimeProvider?: RealtimeProvider
  ) { }

  private async assertEventAccess(
    eventId: string,
    caller: CallerContext,
    allowedRoles: readonly EventAccessRole[],
    requiredOrgPermission?: OrgPermission
  ): Promise<{ event: Event; role: EventAccessRole }> {
    return assertEventManagementAccess(
      eventId,
      caller,
      allowedRoles,
      this.eventRepo,
      this.memberRepo,
      this.orgRepo,
      requiredOrgPermission
    );
  }

  async getEventRegistrations(eventId: string, caller: CallerContext, pagination?: any): Promise<any> {
    await this.assertEventAccess(eventId, caller, ["owner", "manager", "volunteer", "viewer"]);

    const result = await this.registrationRepo.findByEvent(eventId, undefined, pagination);

    const items = await Promise.all(
      result.items.map(async (reg) => {
        const profile = await this.profileRepo.findByUserId(reg.userId);
        let teamMembers: any[] = [];
        let teamName: string | undefined;

        if (reg.isTeam && reg.teamId) {
          const team = await this.teamRepo.findById(reg.teamId);
          teamName = team?.name;
          const members = await this.teamRepo.findMembers(reg.teamId);
          teamMembers = await Promise.all(
            members.map(async (m) => {
              const p = await this.profileRepo.findByUserId(m.userId);
              return {
                id: m.id,
                userId: m.userId,
                name: p?.fullName || "Teammate",
                email: p?.email || "",
                status: m.status,
                cklId: p?.cklId,
              };
            })
          );
        }

        return {
          id: reg.id,
          userId: reg.userId,
          userName: profile?.fullName || "Participant",
          userEmail: profile?.email || "",
          userPhone: profile?.phoneNumber,
          cklId: profile?.cklId,
          status: reg.status,
          attended: Boolean(reg.attended),
          ticketCode: reg.ticketCode,
          isTeam: reg.isTeam,
          teamId: reg.teamId,
          teamName,
          teamMembers,
          fieldValues: reg.fieldValues || {},
          paymentProofUrl: reg.paymentProofKey || null,
          createdAt: reg.createdAt.toISOString(),
        };
      })
    );

    return {
      items,
      meta: {
        total: result.total,
        page: result.page,
        limit: result.limit,
        totalPages: result.totalPages,
        hasNextPage: result.hasNextPage,
        hasPreviousPage: result.hasPreviousPage,
      },
    };
  }

  async approveRegistration(
    eventId: string,
    registrationId: string,
    caller: CallerContext
  ): Promise<{ success: boolean; registrationId: string; status: "approved" }> {
    await this.assertEventAccess(eventId, caller, ["owner", "manager"], "events.manage_registrations");

    return this.transactionRunner.run(async (uow) => {
      const reg = await uow.registrationRepo.findById(registrationId);
      if (!reg || reg.eventId !== eventId) {
        throw notFound("Registration not found");
      }

      if (reg.status === "approved") {
        return {
          success: true,
          registrationId,
          status: "approved",
        };
      }

      await uow.registrationRepo.update(registrationId, { status: "approved" });

      await uow.notificationRepo.create({
        userId: reg.userId,
        type: "registration_approved",
        title: "Registration Approved",
        message: "Your registration has been approved by the organiser.",
        isRead: false,
        eventId,
      });

      if (reg.isTeam && reg.teamId) {
        const members = await uow.teamRepo.findMembers(reg.teamId);
        for (const m of members) {
          if (m.userId !== reg.userId) {
            await uow.notificationRepo.create({
              userId: m.userId,
              type: "registration_approved",
              title: "Team Registration Approved",
              message: "Your team registration has been approved.",
              isRead: false,
              eventId,
              teamId: reg.teamId,
            });
          }
        }
      }

      return {
        success: true,
        registrationId,
        status: "approved",
      };
    });
  }

  async rejectRegistration(
    eventId: string,
    registrationId: string,
    caller: CallerContext
  ): Promise<{ success: boolean; registrationId: string; status: "rejected" }> {
    await this.assertEventAccess(eventId, caller, ["owner", "manager"], "events.manage_registrations");

    return this.transactionRunner.run(async (uow) => {
      const reg = await uow.registrationRepo.findById(registrationId);
      if (!reg || reg.eventId !== eventId) {
        throw notFound("Registration not found");
      }

      if (reg.status === "rejected") {
        return {
          success: true,
          registrationId,
          status: "rejected",
        };
      }

      await uow.registrationRepo.update(registrationId, { status: "rejected" });

      await uow.notificationRepo.create({
        userId: reg.userId,
        type: "registration_rejected",
        title: "Registration Rejected",
        message: "Your registration was not approved by the organiser.",
        isRead: false,
        eventId,
      });

      if (reg.isTeam && reg.teamId) {
        await uow.notificationRepo.deleteByEventAndTeam(eventId, reg.teamId, "team_invite");
      }

      return {
        success: true,
        registrationId,
        status: "rejected",
      };
    });
  }

  async cancelRegistration(
    eventId: string,
    registrationId: string,
    caller: CallerContext
  ): Promise<{ success: boolean; registrationId: string; status: "cancelled" }> {
    await this.assertEventAccess(eventId, caller, ["owner", "manager"], "events.manage_registrations");

    return this.transactionRunner.run(async (uow) => {
      const reg = await uow.registrationRepo.findById(registrationId);
      if (!reg || reg.eventId !== eventId) {
        throw notFound("Registration not found");
      }

      if (reg.status === "cancelled") {
        return {
          success: true,
          registrationId,
          status: "cancelled",
        };
      }

      if (reg.attended) {
        throw conflict("Cannot cancel a registration after attendance has been marked");
      }

      await uow.registrationRepo.update(registrationId, { status: "cancelled" });

      if (reg.ticketId) {
        const ticket = await uow.ticketRepo.findById(reg.ticketId);
        if (ticket && ticket.availableQuantity !== null) {
          await uow.ticketRepo.update(ticket.id, {
            availableQuantity: ticket.availableQuantity + 1,
          });
        }
      }

      if (reg.isTeam && reg.teamId) {
        await uow.notificationRepo.deleteByEventAndTeam(eventId, reg.teamId, "team_invite");
      }

      return {
        success: true,
        registrationId,
        status: "cancelled",
      };
    });
  }

  async toggleAttendance(
    eventId: string,
    registrationId: string,
    attended: boolean,
    caller: CallerContext
  ): Promise<{ success: boolean; registrationId: string; attended: boolean }> {
    await this.assertEventAccess(eventId, caller, ["owner", "manager", "volunteer"], "events.scan_attendance");

    const reg = await this.registrationRepo.findById(registrationId);
    if (!reg || reg.eventId !== eventId) {
      throw notFound("Registration not found");
    }

    await this.registrationRepo.update(registrationId, {
      attended,
      attendedAt: attended ? new Date() : null,
    });

    return { success: true, registrationId, attended };
  }

  async getEventRoles(eventId: string, caller: CallerContext): Promise<{ roles: any[]; availableMembers: any[]; orgAdmin: any }> {
    const { event } = await this.assertEventAccess(eventId, caller, ["owner"]);

    const [roles, membersRes, org] = await Promise.all([
      this.eventRepo.findRoles(event.id),
      this.memberRepo.findManyByOrg(event.organisationId, undefined, { page: 1, limit: 500 }),
      this.orgRepo ? this.orgRepo.findById(event.organisationId) : Promise.resolve(null),
    ]);

    const memberByUserId = new Map(membersRes.items.map((m) => [m.userId, m]));
    const managementRoles = roles.filter((r) => MANAGEMENT_ROLES.has(r.role));

    const mappedRoles = await Promise.all(
      managementRoles.map(async (r) => {
        const profile = await this.profileRepo.findByUserId(r.userId);
        const member = memberByUserId.get(r.userId);
        return {
          id: r.id,
          eventId: r.eventId,
          userId: r.userId,
          name: profile?.fullName || member?.name || "Member",
          email: profile?.email || member?.email || "",
          role: r.role,
        };
      })
    );

    const availableMembers = membersRes.items.map((m) => ({
      id: m.id,
      userId: m.userId,
      name: m.name,
      email: m.email,
      role: m.role,
      department: m.department,
      avatarUrl: m.avatarUrl ?? null,
    }));

    return {
      roles: mappedRoles,
      availableMembers,
      orgAdmin: {
        id: event.organisationId,
        name: org?.name || event.organizer || "Organisation",
        email: org?.email || "",
        role: "admin" as const,
      },
    };
  }

  async createEventRole(eventId: string, userId: string, role: string, caller: CallerContext): Promise<any> {
    if (!MANAGEMENT_ROLES.has(role)) {
      throw badRequest("Role must be manager, volunteer, or viewer");
    }

    const { event } = await this.assertEventAccess(eventId, caller, ["owner"]);

    const member = await this.memberRepo.findByOrgAndUser(event.organisationId, userId);
    if (!member) {
      throw badRequest("Selected user is not a member of this organisation");
    }

    const created = await this.eventRepo.assignRole(event.id, member.userId, role);

    const org = this.orgRepo ? await this.orgRepo.findById(event.organisationId) : null;
    const orgName = org?.name || event.organizer || "An organisation";
    const roleLabel = role.charAt(0).toUpperCase() + role.slice(1);

    await this.notificationRepo.create({
      userId: member.userId,
      type: "general",
      title: `Assigned as Event ${roleLabel}`,
      message: `${orgName} assigned you the ${roleLabel} role for "${event.title}".`,
      isRead: false,
      eventId: event.id,
    });

    return {
      roleId: created.id,
      eventId: created.eventId,
      userId: created.userId,
      role: created.role,
    };
  }

  async deleteEventRole(eventId: string, roleId: string, caller: CallerContext): Promise<{ success: boolean }> {
    const { event } = await this.assertEventAccess(eventId, caller, ["owner"]);
    await this.eventRepo.removeRole(event.id, roleId);
    return { success: true };
  }

  async listMembers(caller: CallerContext, filters?: any): Promise<any> {
    const orgId = await this.assertOrgPermission(caller, "members.view");

    const res = await this.memberRepo.findManyByOrg(orgId, filters);
    const seenUserIds = new Set<string>();
    const uniqueMembers = [];
    for (const m of res.items) {
      const key = m.userId || m.id;
      if (seenUserIds.has(key)) continue;
      seenUserIds.add(key);
      uniqueMembers.push(m);
    }

    const items = await Promise.all(
      uniqueMembers.map(async (m) => {
        const profile = await this.profileRepo.findByUserId(m.userId);
        return {
          id: m.id,
          userId: m.userId,
          name: profile?.fullName || m.name,
          email: profile?.email || m.email,
          role: m.role,
          department: profile?.branch || m.department || null,
          avatarUrl: profile?.avatarUrl || m.avatarUrl || null,
          cklId: profile?.cklId ?? null,
          college: profile?.college ?? null,
          academicYear: profile?.academicYear ?? null,
          phoneNumber: profile?.phoneNumber ?? null,
          linkedinUrl: profile?.linkedinUrl ?? null,
          githubUrl: profile?.githubUrl ?? null,
          bio: profile?.bio ?? null,
          createdAt: m.createdAt.toISOString(),
        };
      })
    );

    return {
      items,
      meta: {
        total: res.total,
        page: res.page,
        limit: res.limit,
        totalPages: res.totalPages,
        hasNextPage: res.hasNextPage,
        hasPreviousPage: res.hasPreviousPage,
      },
    };
  }

  async updateMemberRole(memberId: string, role: string, caller: CallerContext): Promise<any> {
    await this.assertOrgPermission(caller, "members.manage_roles");

    const member = await this.memberRepo.findById(memberId);
    if (!member || member.organisationId !== caller.orgId) {
      throw notFound("Member not found in organisation");
    }

    const updated = await this.memberRepo.updateRole(memberId, role);
    return {
      success: true,
      memberId: updated.id,
      role: updated.role,
    };
  }

  async removeMember(
    memberId: string,
    caller: CallerContext
  ): Promise<{ success: boolean; memberId: string }> {
    await this.assertOrgPermission(caller, "members.remove");

    const member = await this.memberRepo.findById(memberId);
    if (!member || member.organisationId !== caller.orgId) {
      throw notFound("Member not found in organisation");
    }

    if (member.userId === caller.orgId) {
      throw badRequest("Cannot remove organisation owner");
    }

    if (this.memberRepo.deleteByOrgAndUser && member.userId) {
      await this.memberRepo.deleteByOrgAndUser(caller.orgId, member.userId);
    } else {
      await this.memberRepo.delete(memberId);
    }

    if (member.userId) {
      const org = this.orgRepo ? await this.orgRepo.findById(caller.orgId) : null;
      const orgName = org?.name || "the organisation";

      const notif = await this.notificationRepo.create({
        userId: member.userId,
        type: "general",
        title: "Removed from Organisation",
        message: `You have been removed from ${orgName}.`,
        isRead: false,
        orgId: caller.orgId,
      });

      if (this.realtimeProvider) {
        this.realtimeProvider
          .publish(member.userId, "notification", {
            id: notif.id,
            type: notif.type,
            title: notif.title,
            message: notif.message,
            orgId: caller.orgId,
          })
          .catch(() => { });
      }
    }

    return {
      success: true,
      memberId,
    };
  }

  private async resolveCandidateProfile(identifier: string): Promise<Profile | null> {
    const trimmed = identifier.trim();
    if (!trimmed) return null;

    const byCkl = await this.profileRepo.findByCklId(trimmed);
    if (byCkl) return byCkl;

    if (trimmed.includes("@")) {
      const byEmail = await this.profileRepo.findByEmail(trimmed);
      if (byEmail) return byEmail;
    }

    return null;
  }

  async lookupMemberCandidate(identifier: string, caller: CallerContext): Promise<any> {
    const orgId = await this.assertOrgPermission(caller, "members.invite");

    const profile = await this.resolveCandidateProfile(identifier);
    if (!profile || profile.userId === orgId) {
      return { found: false, candidate: null };
    }

    const [existingMember, pendingInvite] = await Promise.all([
      this.memberRepo.findByOrgAndUser(orgId, profile.userId),
      this.orgInviteRepo
        ? this.orgInviteRepo.findPendingByOrgAndUser(orgId, profile.userId)
        : Promise.resolve(null),
    ]);

    return {
      found: true,
      candidate: {
        userId: profile.userId,
        name: profile.fullName || profile.email.split("@")[0] || "User",
        email: profile.email || "",
        cklId: profile.cklId ?? null,
        college: profile.college ?? null,
        department: profile.branch ?? null,
        avatarUrl: profile.avatarUrl ?? null,
        alreadyMember: Boolean(existingMember),
        invitePending: Boolean(pendingInvite),
      },
    };
  }

  async inviteMember(
    input: { identifier: string; role?: string; department?: string | null },
    caller: CallerContext
  ): Promise<any> {
    if (!caller.orgId || !caller.isOrgApproved) {
      throw forbidden("Approved organisation access required");
    }
    await this.assertOrgPermission(caller, "members.invite");
    if (!this.orgInviteRepo) {
      throw notFound("Organisation invites repository unavailable");
    }

    const org = this.orgRepo ? await this.orgRepo.findById(caller.orgId) : null;
    if (org?.isArchived) {
      throw badRequest("This community is archived and cannot invite members");
    }
    if (org?.isDisabled) {
      throw badRequest("This community is currently disabled");
    }

    const profile = await this.resolveCandidateProfile(input.identifier);
    if (!profile) {
      throw notFound("No user found with that CKL ID or email");
    }
    if (profile.userId === caller.orgId) {
      throw badRequest("You cannot invite the organisation account itself");
    }

    const existingMember = await this.memberRepo.findByOrgAndUser(caller.orgId, profile.userId);
    if (existingMember) {
      throw conflict("This user is already a member of your organisation");
    }

    const existingInvite = await this.orgInviteRepo.findPendingByOrgAndUser(caller.orgId, profile.userId);
    if (existingInvite) {
      throw conflict("A membership invite is already pending for this user");
    }

    const normalizedRole = (input.role || "member").toLowerCase();
    const department = input.department?.trim() || profile.branch || null;
    const invite = await this.orgInviteRepo.create({
      orgId: caller.orgId,
      userId: profile.userId,
      invitedBy: caller.userId,
      role: normalizedRole,
      department,
      status: "pending",
    });

    const orgName = org?.name || "An organisation";
    const roleLabel = MEMBER_ROLE_LABELS[normalizedRole] || normalizedRole;

    if (this.notificationRepo.markOrgInvitesReadByOrgAndUser) {
      await this.notificationRepo.markOrgInvitesReadByOrgAndUser(profile.userId, caller.orgId);
    }

    const notif = await this.notificationRepo.create({
      userId: profile.userId,
      type: "org_invite",
      title: `Invite to join ${orgName}`,
      message: `${orgName} invited you to join as ${roleLabel}.`,
      isRead: false,
      orgId: caller.orgId,
      orgName,
      orgLogoUrl: org?.logoUrl ?? null,
      inviteId: invite.id,
      inviteRole: normalizedRole,
      inviteStatus: "pending",
      senderId: caller.userId,
    });

    if (this.realtimeProvider) {
      this.realtimeProvider
        .publish(profile.userId, "notification", {
          id: notif.id,
          type: notif.type,
          title: notif.title,
          message: notif.message,
          orgId: caller.orgId,
          inviteId: invite.id,
        })
        .catch(() => { });
    }

    return {
      invite: {
        id: invite.id,
        orgId: invite.orgId,
        userId: invite.userId,
        name: profile.fullName || profile.email.split("@")[0] || "User",
        email: profile.email || "",
        cklId: profile.cklId ?? null,
        avatarUrl: profile.avatarUrl ?? null,
        role: invite.role,
        department: invite.department ?? null,
        status: invite.status,
        createdAt: invite.createdAt.toISOString(),
      },
    };
  }

  async listMemberInvites(caller: CallerContext): Promise<any> {
    const orgId = await this.assertOrgPermission(caller, "members.view");
    if (!this.orgInviteRepo) {
      return { items: [] };
    }

    const [allInvites, membersRes] = await Promise.all([
      this.orgInviteRepo.findByOrg(orgId),
      this.memberRepo.findManyByOrg(orgId, {}, { page: 1, limit: 1000 }),
    ]);
    const activeMemberUserIds = new Set(membersRes.items.map((m) => m.userId));
    const seenUsers = new Set<string>();
    const invites = [];
    for (const inv of allInvites) {
      if (activeMemberUserIds.has(inv.userId) || seenUsers.has(inv.userId)) {
        continue;
      }
      seenUsers.add(inv.userId);
      if (inv.status === "pending" || inv.status === "rejected") {
        invites.push(inv);
      }
    }
    const items = await Promise.all(
      invites.map(async (inv) => {
        const profile = await this.profileRepo.findByUserId(inv.userId);
        return {
          id: inv.id,
          orgId: inv.orgId,
          userId: inv.userId,
          name: profile?.fullName || profile?.email?.split("@")[0] || "User",
          email: profile?.email || "",
          cklId: profile?.cklId ?? null,
          avatarUrl: profile?.avatarUrl ?? null,
          role: inv.role,
          department: inv.department ?? null,
          status: inv.status,
          createdAt: inv.createdAt.toISOString(),
        };
      })
    );

    return { items };
  }

  async cancelMemberInvite(inviteId: string, caller: CallerContext): Promise<{ success: boolean }> {
    await this.assertOrgPermission(caller, "members.invite");
    if (!this.orgInviteRepo) {
      throw notFound("Organisation invites repository unavailable");
    }

    const invite = await this.orgInviteRepo.findById(inviteId);
    if (!invite || invite.orgId !== caller.orgId) {
      throw notFound("Invite not found");
    }

    await this.orgInviteRepo.delete(inviteId);
    if (this.notificationRepo.deleteByInviteId) {
      await this.notificationRepo.deleteByInviteId(inviteId);
    }

    return { success: true };
  }

  async acceptOrgInvite(inviteId: string, caller: CallerContext): Promise<any> {
    if (!this.orgInviteRepo) {
      throw notFound("Organisation invites repository unavailable");
    }

    const invite = await this.orgInviteRepo.findById(inviteId);
    if (!invite) {
      throw notFound("Organisation invite not found");
    }
    if (invite.userId !== caller.userId) {
      throw forbidden("You cannot accept an invite sent to another user");
    }
    if (invite.status !== "pending") {
      throw badRequest(`This invite has already been ${invite.status}`);
    }

    const existingMember = await this.memberRepo.findByOrgAndUser(invite.orgId, caller.userId);
    if (!existingMember) {
      const profile = await this.profileRepo.findByUserId(caller.userId);
      await this.memberRepo.create({
        organisationId: invite.orgId,
        userId: caller.userId,
        name: profile?.fullName || caller.email?.split("@")[0] || "Member",
        email: profile?.email || caller.email || "",
        role: invite.role || "member",
        department: invite.department ?? profile?.branch ?? null,
        avatarUrl: profile?.avatarUrl ?? null,
      });
    }

    await this.orgInviteRepo.updateStatus(inviteId, "approved");
    if (this.orgInviteRepo.deleteRejectedByOrgAndUser) {
      await this.orgInviteRepo.deleteRejectedByOrgAndUser(invite.orgId, caller.userId);
    }
    if (this.notificationRepo.markReadByInviteId) {
      await this.notificationRepo.markReadByInviteId(inviteId, caller.userId, "approved");
    }
    if (this.notificationRepo.markOrgInvitesReadByOrgAndUser) {
      await this.notificationRepo.markOrgInvitesReadByOrgAndUser(caller.userId, invite.orgId);
    }

    const org = this.orgRepo ? await this.orgRepo.findById(invite.orgId) : null;
    return {
      success: true,
      orgId: invite.orgId,
      orgName: org?.name || "Organisation",
      role: invite.role,
    };
  }

  async declineOrgInvite(inviteId: string, caller: CallerContext): Promise<{ success: boolean }> {
    if (!this.orgInviteRepo) {
      throw notFound("Organisation invites repository unavailable");
    }

    const invite = await this.orgInviteRepo.findById(inviteId);
    if (!invite) {
      throw notFound("Organisation invite not found");
    }
    if (invite.userId !== caller.userId) {
      throw forbidden("You cannot decline an invite sent to another user");
    }
    if (invite.status !== "pending") {
      throw badRequest(`This invite has already been ${invite.status}`);
    }

    await this.orgInviteRepo.updateStatus(inviteId, "rejected");
    if (this.notificationRepo.markReadByInviteId) {
      await this.notificationRepo.markReadByInviteId(inviteId, caller.userId, "rejected");
    }
    if (this.notificationRepo.markOrgInvitesReadByOrgAndUser) {
      await this.notificationRepo.markOrgInvitesReadByOrgAndUser(caller.userId, invite.orgId);
    }

    return { success: true };
  }

  async scanAttendance(eventId: string, ticketCode: string, caller: CallerContext): Promise<any> {
    await this.assertEventAccess(eventId, caller, ["owner", "manager", "volunteer"], "events.scan_attendance");

    const trimmed = ticketCode.trim();
    let reg = await this.registrationRepo.findByTicketCode(trimmed);
    let attendeeUserId = reg ? reg.userId : null;

    if (!reg || reg.eventId !== eventId) {
      const profile = await this.profileRepo.findByCklId(trimmed)
        || await this.profileRepo.findByCklId(trimmed.toUpperCase())
        || await this.profileRepo.findByUserId(trimmed);
      if (profile) {
        attendeeUserId = profile.userId;
        const directReg = await this.registrationRepo.findByUserAndEvent(profile.userId, eventId);
        if (directReg) {
          reg = directReg;
        } else {
          const userTickets = await this.registrationRepo.findUserTickets(profile.userId);
          const eventTicket = userTickets.find((t) => t.eventId === eventId);
          if (eventTicket) {
            reg = eventTicket;
          }
        }
      }
    }

    if (!reg || reg.eventId !== eventId) {
      throw notFound("Invalid ticket code for this event");
    }

    const profile = await this.profileRepo.findByUserId(attendeeUserId || reg.userId);

    return {
      registrationId: reg.id,
      ticketCode: reg.ticketCode,
      attended: reg.attended,
      registeredAt: reg.createdAt.toISOString(),
      participant: {
        id: profile?.userId || reg.userId,
        name: profile?.fullName || "Attendee",
        email: profile?.email || "",
        cklId: profile?.cklId,
        college: profile?.college,
      },
    };
  }

  private mapOrgAbout(org: Organisation) {
    return {
      id: org.id,
      name: org.name,
      email: org.email || "",
      logoUrl: org.logoUrl ?? null,
      bannerUrl: org.bannerUrl ?? null,
      tagline: org.tagline ?? null,
      description: org.description ?? null,
      category: org.category ?? null,
      contactEmail: org.contactEmail ?? null,
      phone: org.phone ?? null,
      website: org.website ?? null,
      location: org.location ?? null,
      instagramUrl: org.instagramUrl ?? null,
      linkedinUrl: org.linkedinUrl ?? null,
      facebookUrl: org.facebookUrl ?? null,
      youtubeUrl: org.youtubeUrl ?? null,
      githubUrl: org.githubUrl ?? null,
      mission: org.mission ?? null,
      vision: org.vision ?? null,
    };
  }

  async getOrgAbout(caller: CallerContext): Promise<{ about: any }> {
    const orgId = await this.assertOrgPermission(caller, "community.edit_about");
    if (!this.orgRepo) {
      throw notFound("Organisation repository unavailable");
    }
    const org = await this.orgRepo.findById(orgId);
    if (!org) {
      throw notFound("Organisation not found");
    }
    return { about: this.mapOrgAbout(org) };
  }

  async updateOrgAbout(input: any, caller: CallerContext): Promise<{ about: any }> {
    const orgId = await this.assertOrgPermission(caller, "community.edit_about");
    if (!this.orgRepo) {
      throw notFound("Organisation repository unavailable");
    }
    const existing = await this.orgRepo.findById(orgId);
    if (!existing) {
      throw notFound("Organisation not found");
    }

    const updateData: Partial<Organisation> = {};
    const normalizeText = (val: unknown) =>
      typeof val === "string" ? (val.trim() || null) : (val === null ? null : undefined);

    if (input.name !== undefined && typeof input.name === "string" && input.name.trim()) {
      updateData.name = input.name.trim();
    }
    if (input.logoKey) {
      if (!String(input.logoKey).startsWith(`orgs/${caller.orgId}/`)) {
        throw badRequest(`Logo key must start with orgs/${caller.orgId}/`);
      }
      updateData.logoUrl = this.storageProvider
        ? await this.storageProvider.getPublicUrl(input.logoKey)
        : input.logoKey;
    } else if (input.logoUrl !== undefined) {
      updateData.logoUrl = normalizeText(input.logoUrl);
    }

    if (input.bannerKey) {
      if (!String(input.bannerKey).startsWith(`orgs/${caller.orgId}/`)) {
        throw badRequest(`Banner key must start with orgs/${caller.orgId}/`);
      }
      updateData.bannerUrl = this.storageProvider
        ? await this.storageProvider.getPublicUrl(input.bannerKey)
        : input.bannerKey;
    } else if (input.bannerUrl !== undefined) {
      updateData.bannerUrl = normalizeText(input.bannerUrl);
    }

    const textFields: Array<[string, keyof Organisation]> = [
      ["tagline", "tagline"],
      ["description", "description"],
      ["category", "category"],
      ["contactEmail", "contactEmail"],
      ["phone", "phone"],
      ["website", "website"],
      ["location", "location"],
      ["instagramUrl", "instagramUrl"],
      ["linkedinUrl", "linkedinUrl"],
      ["facebookUrl", "facebookUrl"],
      ["youtubeUrl", "youtubeUrl"],
      ["githubUrl", "githubUrl"],
      ["mission", "mission"],
      ["vision", "vision"],
    ];

    for (const [inputKey, domainKey] of textFields) {
      if (input[inputKey] !== undefined) {
        (updateData as any)[domainKey] = normalizeText(input[inputKey]);
      }
    }

    const updated = await this.orgRepo.update(caller.orgId!, updateData);
    return { about: this.mapOrgAbout(updated) };
  }

  async confirmAttendance(eventId: string, registrationId: string, caller: CallerContext): Promise<any> {
    await this.assertEventAccess(eventId, caller, ["owner", "manager", "volunteer"], "events.scan_attendance");

    const reg = await this.registrationRepo.findById(registrationId);
    if (!reg || reg.eventId !== eventId) {
      throw notFound("Registration not found");
    }

    if (reg.attended) {
      throw badRequest("Attendee has already been checked in");
    }

    const now = new Date();
    await this.registrationRepo.update(registrationId, {
      attended: true,
      attendedAt: now,
    });

    return {
      success: true,
      registrationId,
      attended: true,
      attendedAt: now.toISOString(),
    };
  }

  async listPublicCommunities(
    input: {
      search?: string;
      category?: string;
      verifiedFilter?: "all" | "verified" | "independent" | "joined";
      sort?: "popular" | "recent" | "alphabetical";
      page?: number;
      limit?: number;
    },
    caller?: CallerContext
  ): Promise<any> {
    if (!this.orgRepo?.findPublicCommunities) {
      return {
        items: [],
        meta: {
          total: 0,
          page: input.page ?? 1,
          limit: input.limit ?? 24,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      };
    }

    const res = await this.orgRepo.findPublicCommunities({
      ...input,
      callerUserId: caller?.userId,
    });
    return {
      items: res.items.map((org) => ({
        id: org.id,
        name: org.name,
        logoUrl: org.logoUrl ?? null,
        bannerUrl: org.bannerUrl ?? null,
        tagline: org.tagline ?? null,
        description: org.description ?? null,
        category: org.category ?? null,
        location: org.location ?? null,
        memberCount: org.memberCount,
        eventCount: org.eventCount,
        cklVerified: Boolean(org.cklVerified),
        visibility: org.visibility === "private" ? "private" : "public",
        createdAt: org.createdAt.toISOString(),
      })),
      meta: {
        total: res.total,
        page: res.page,
        limit: res.limit,
        totalPages: res.totalPages,
        hasNextPage: res.hasNextPage,
        hasPreviousPage: res.hasPreviousPage,
      },
    };
  }

  async listMyCommunities(
    input: {
      relation?: "all" | "joined" | "managing";
      search?: string;
      category?: string;
      sort?: "recent" | "alphabetical" | "popular" | "events";
      page?: number;
      limit?: number;
    },
    caller: CallerContext
  ): Promise<any> {
    if (!this.orgRepo?.findUserCommunities) {
      return {
        items: [],
        meta: {
          total: 0,
          page: input.page ?? 1,
          limit: input.limit ?? 24,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      };
    }

    const res = await this.orgRepo.findUserCommunities(caller.userId, input);
    return {
      items: res.items.map((org) => ({
        id: org.id,
        name: org.name,
        logoUrl: org.logoUrl ?? null,
        bannerUrl: org.bannerUrl ?? null,
        tagline: org.tagline ?? null,
        description: org.description ?? null,
        category: org.category ?? null,
        location: org.location ?? null,
        memberCount: org.memberCount,
        eventCount: org.eventCount,
        cklVerified: Boolean(org.cklVerified),
        visibility: org.visibility === "private" ? "private" : "public",
        createdAt: org.createdAt.toISOString(),
        relation: org.relation,
        membershipRole: org.membershipRole,
      })),
      meta: {
        total: res.total,
        page: res.page,
        limit: res.limit,
        totalPages: res.totalPages,
        hasNextPage: res.hasNextPage,
        hasPreviousPage: res.hasPreviousPage,
      },
    };
  }

  async getCommunityDetail(orgId: string, caller?: CallerContext): Promise<any> {
    const org = this.orgRepo ? await this.orgRepo.findById(orgId) : null;
    if (!org || org.status !== "approved") {
      throw notFound("Community not found");
    }

    const isOwner = Boolean(caller?.userId && caller.userId === org.id);
    if (org.isArchived && !isOwner) {
      throw forbidden("This community is archived");
    }

    const [membersRes, eventsRes, membership, announcements, latestJoinRequest] = await Promise.all([
      this.memberRepo.findManyByOrg(orgId, undefined, { page: 1, limit: 200 }),
      this.eventRepo.findMany({ orgId, status: "published" }, { page: 1, limit: 100 }),
      caller?.userId ? this.memberRepo.findByOrgAndUser(orgId, caller.userId) : Promise.resolve(null),
      this.orgRepo?.listAnnouncements
        ? this.orgRepo.listAnnouncements(orgId).catch(() => [])
        : Promise.resolve([]),
      caller?.userId && this.orgRepo?.findLatestJoinRequest
        ? this.orgRepo.findLatestJoinRequest(orgId, caller.userId).catch(() => null)
        : Promise.resolve(null),
    ]);

    const isMember = Boolean(membership || isOwner);
    const membershipRole = isOwner ? "owner" : membership?.role ?? null;
    const isPrivateRestricted = org.visibility === "private" && !isMember;

    const coreMembersRaw = isPrivateRestricted
      ? []
      : (membersRes.items || []).filter((m) => {
        const normalized = (m.role || "member").toLowerCase();
        return normalized !== "member" && normalized !== "admin" && m.userId !== org.id;
      });

    const coreMembers = await Promise.all(
      coreMembersRaw.map(async (m) => {
        const profile = await this.profileRepo.findByUserId(m.userId).catch(() => null);
        return {
          id: m.id,
          userId: m.userId,
          name: profile?.fullName || m.name,
          role: MEMBER_ROLE_LABELS[m.role.toLowerCase()] || m.role,
          bio: profile?.bio ?? null,
          avatarUrl: profile?.avatarUrl ?? m.avatarUrl ?? null,
          bannerUrl: profile?.bannerUrl ?? null,
          linkedinUrl: profile?.linkedinUrl ?? null,
          githubUrl: profile?.githubUrl ?? null,
        };
      })
    );

    const visibleEvents = isPrivateRestricted
      ? []
      : (eventsRes.items || []).filter((ev) => {
        if (ev.visibility === "private") {
          return isMember;
        }
        return ev.visibility !== "unlisted";
      });

    const visibleAnnouncements = isPrivateRestricted ? [] : announcements;

    return {
      community: {
        id: org.id,
        name: org.name,
        logoUrl: org.logoUrl ?? null,
        bannerUrl: org.bannerUrl ?? null,
        tagline: org.tagline ?? null,
        description: org.description ?? null,
        category: org.category ?? null,
        location: org.location ?? null,
        contactEmail: org.contactEmail ?? null,
        phone: org.phone ?? null,
        website: org.website ?? null,
        instagramUrl: org.instagramUrl ?? null,
        linkedinUrl: org.linkedinUrl ?? null,
        facebookUrl: org.facebookUrl ?? null,
        youtubeUrl: org.youtubeUrl ?? null,
        githubUrl: org.githubUrl ?? null,
        mission: org.mission ?? null,
        vision: org.vision ?? null,
        memberCount: membersRes.total,
        eventCount: visibleEvents.length,
        cklVerified: Boolean(org.cklVerified),
        visibility: org.visibility === "private" ? "private" : "public",
        isArchived: Boolean(org.isArchived),
        isDisabled: Boolean(org.isDisabled),
        joiningMethod: org.joiningMethod === "request" ? "request" : "direct",
        registrationsEnabled: org.registrationsEnabled !== false,
        joinRequestsEnabled: org.joinRequestsEnabled !== false,
        joinRequestStatus: latestJoinRequest?.status ?? null,
        createdAt: org.createdAt.toISOString(),
        isMember,
        membershipRole,
      },
      events: visibleEvents.map((e) => ({
        id: e.id,
        title: e.title,
        slug: e.slug ?? null,
        description: e.tagline ?? e.description ?? e.title,
        category: e.category ?? null,
        organizer: e.organizer ?? org.name,
        organizerLogoUrl: org.logoUrl ?? null,
        organizerBannerUrl: org.bannerUrl ?? null,
        image: e.bannerUrl ?? null,
        posterImage: e.posterUrl ?? null,
        date: e.startDate ? e.startDate.toISOString().split("T")[0] : null,
        time: e.time ?? null,
        location: e.location ?? null,
        locationType: e.locationType ?? null,
        price: e.price ?? (e.isPaid ? "paid" : "free"),
        status: e.status,
        featured: Boolean(e.isFeatured),
        visibility: e.visibility ?? "public",
        createdAt: e.createdAt.toISOString(),
      })),
      announcements: visibleAnnouncements.map((a) => ({
        id: a.id,
        orgId: a.orgId,
        title: a.title,
        body: a.body,
        links: a.links ?? [],
        isPinned: a.isPinned,
        isEdited: Boolean(a.isEdited),
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt?.toISOString(),
      })),
      coreMembers,
    };
  }

  async listOrgAnnouncements(caller: CallerContext): Promise<{ items: any[] }> {
    if (!caller.orgId || !caller.isOrgApproved) {
      throw forbidden("Approved organisation required");
    }
    await this.assertOrgPermission(caller, "announcements.view");
    if (!this.orgRepo?.listAnnouncements) {
      return { items: [] };
    }
    const rows = await this.orgRepo.listAnnouncements(caller.orgId);
    return {
      items: rows.map((a) => ({
        id: a.id,
        orgId: a.orgId,
        title: a.title,
        body: a.body,
        links: a.links ?? [],
        isPinned: a.isPinned,
        isEdited: Boolean(a.isEdited),
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt?.toISOString(),
      })),
    };
  }

  async createOrgAnnouncement(
    input: { title: string; body: string; links?: string[]; isPinned: boolean },
    caller: CallerContext
  ): Promise<{ announcement: any }> {
    if (!caller.orgId || !caller.isOrgApproved) {
      throw forbidden("Approved organisation required");
    }
    await this.assertOrgPermission(caller, "announcements.create");
    if (!this.orgRepo?.createAnnouncement) {
      throw badRequest("Announcements are not supported");
    }
    const org = this.orgRepo ? await this.orgRepo.findById(caller.orgId) : null;
    if (org?.isArchived) {
      throw badRequest("This community is archived and cannot invite members");
    }
    if (org?.isDisabled) {
      throw badRequest("This community is currently disabled");
    }
    const created = await this.orgRepo.createAnnouncement(caller.orgId, {
      title: input.title,
      body: input.body,
      links: input.links ?? [],
      isPinned: input.isPinned,
    });
    return {
      announcement: {
        id: created.id,
        orgId: created.orgId,
        title: created.title,
        body: created.body,
        links: created.links ?? [],
        isPinned: created.isPinned,
        isEdited: Boolean(created.isEdited),
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt?.toISOString(),
      },
    };
  }

  async updateOrgAnnouncement(
    announcementId: string,
    input: { title: string; body: string; links?: string[]; isPinned: boolean },
    caller: CallerContext
  ): Promise<{ announcement: any }> {
    if (!caller.orgId || !caller.isOrgApproved) {
      throw forbidden("Approved organisation required");
    }
    await this.assertOrgPermission(caller, "announcements.edit");
    if (!this.orgRepo?.updateAnnouncement) {
      throw badRequest("Announcements are not supported");
    }
    const updated = await this.orgRepo.updateAnnouncement(caller.orgId, announcementId, {
      title: input.title,
      body: input.body,
      links: input.links ?? [],
      isPinned: input.isPinned,
    });
    if (!updated) {
      throw notFound("Announcement not found");
    }
    return {
      announcement: {
        id: updated.id,
        orgId: updated.orgId,
        title: updated.title,
        body: updated.body,
        links: updated.links ?? [],
        isPinned: updated.isPinned,
        isEdited: Boolean(updated.isEdited),
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt?.toISOString(),
      },
    };
  }

  async deleteOrgAnnouncement(announcementId: string, caller: CallerContext): Promise<{ success: boolean }> {
    if (!caller.orgId || !caller.isOrgApproved) {
      throw forbidden("Approved organisation required");
    }
    await this.assertOrgPermission(caller, "announcements.delete");
    if (this.orgRepo?.deleteAnnouncement) {
      await this.orgRepo.deleteAnnouncement(caller.orgId, announcementId);
    }
    return { success: true };
  }

  async joinCommunity(
    orgId: string,
    caller: CallerContext
  ): Promise<{ joined: boolean; role: string | null; requestStatus?: "pending" | "approved" | null }> {
    const org = this.orgRepo ? await this.orgRepo.findById(orgId) : null;
    if (!org || org.status !== "approved") {
      throw notFound("Community not found");
    }
    if (org.isArchived) {
      throw forbidden("This community is archived and not accepting new members");
    }
    if (org.isDisabled) {
      throw forbidden("This community is currently disabled and not accepting new members");
    }

    if (caller.userId === org.id) {
      return { joined: true, role: "owner" };
    }

    const existing = await this.memberRepo.findByOrgAndUser(orgId, caller.userId);
    if (existing) {
      return { joined: true, role: existing.role };
    }

    if (org.registrationsEnabled === false) {
      throw badRequest("New membership registrations are currently disabled for this community");
    }

    const assignedRole = org.defaultRole || "member";
    const joiningMethod = org.joiningMethod === "request" ? "request" : "direct";

    if (joiningMethod === "request") {
      if (org.joinRequestsEnabled === false) {
        throw badRequest("Join requests are currently disabled for this community");
      }

      if (this.orgRepo?.findPendingJoinRequest) {
        const pending = await this.orgRepo.findPendingJoinRequest(orgId, caller.userId);
        if (pending) {
          throw conflict("You already have a pending join request for this community");
        }
      }

      const approvalMode = org.joinRequestApprovalMode === "auto" ? "auto" : "manual";
      if (approvalMode === "auto") {
        const profile = await this.profileRepo.findByUserId(caller.userId);
        const created = await this.memberRepo.create({
          organisationId: orgId,
          userId: caller.userId,
          name: profile?.fullName || caller.email || "Member",
          email: profile?.email || caller.email || "",
          role: assignedRole,
          department: profile?.branch ?? undefined,
          avatarUrl: profile?.avatarUrl ?? undefined,
        });

        if (this.orgRepo?.createJoinRequest) {
          await this.orgRepo.createJoinRequest({
            orgId,
            userId: caller.userId,
            status: "approved",
            reviewerId: null,
            reviewedAt: new Date(),
          });
        }

        return { joined: true, role: created.role, requestStatus: "approved" };
      }

      if (this.orgRepo?.createJoinRequest) {
        await this.orgRepo.createJoinRequest({
          orgId,
          userId: caller.userId,
          status: "pending",
        });
      }

      return { joined: false, role: null, requestStatus: "pending" };
    }

    const profile = await this.profileRepo.findByUserId(caller.userId);
    const created = await this.memberRepo.create({
      organisationId: orgId,
      userId: caller.userId,
      name: profile?.fullName || caller.email || "Member",
      email: profile?.email || caller.email || "",
      role: assignedRole,
      department: profile?.branch ?? undefined,
      avatarUrl: profile?.avatarUrl ?? undefined,
    });

    return { joined: true, role: created.role };
  }

  async leaveCommunity(orgId: string, caller: CallerContext): Promise<{ joined: boolean }> {
    const org = this.orgRepo ? await this.orgRepo.findById(orgId) : null;
    if (!org || org.status !== "approved") {
      throw notFound("Community not found");
    }

    if (caller.userId === org.id) {
      throw badRequest("Organisation owners cannot leave their own community");
    }

    const existing = await this.memberRepo.findByOrgAndUser(orgId, caller.userId);
    if (existing) {
      await this.memberRepo.delete(existing.id);
    }

    return { joined: false };
  }

  async getOrgManagementContext(caller: CallerContext): Promise<{
    orgId: string;
    orgName: string;
    logoUrl: string | null;
    bannerUrl: string | null;
    isOwner: boolean;
    role: { name: string; slug: string; color: string };
    permissions: OrgPermission[];
  }> {
    if (!caller.orgId) {
      throw forbidden("Organisation access required");
    }
    const org = this.orgRepo ? await this.orgRepo.findById(caller.orgId) : null;
    if (!org) {
      throw notFound("Organisation not found");
    }

    const isOwner = caller.userId === caller.orgId || org.ownerId === caller.userId;
    if (isOwner) {
      return {
        orgId: org.id,
        orgName: org.name,
        logoUrl: org.logoUrl ?? null,
        bannerUrl: org.bannerUrl ?? null,
        isOwner: true,
        role: { name: "Owner", slug: "owner", color: "#111111" },
        permissions: [...ORG_PERMISSION_KEYS],
      };
    }

    const membership = await this.memberRepo.findByOrgAndUser(caller.orgId, caller.userId);
    if (!membership) {
      throw forbidden("Organisation membership required");
    }

    const role = this.orgRepo?.findRoleBySlug
      ? await this.orgRepo.findRoleBySlug(caller.orgId, membership.role)
      : null;

    const validPermSet = new Set<string>(ORG_PERMISSION_KEYS);
    const resolvedPermissions = (
      role?.permissions?.filter((p): p is OrgPermission => validPermSet.has(p)) ??
      (["events.view", "announcements.view", "members.view"] as OrgPermission[])
    );

    return {
      orgId: org.id,
      orgName: org.name,
      logoUrl: org.logoUrl ?? null,
      bannerUrl: org.bannerUrl ?? null,
      isOwner: false,
      role: {
        name: role?.name || membership.role || "Member",
        slug: role?.slug || membership.role || "member",
        color: role?.color || "#6E6E73",
      },
      permissions: resolvedPermissions,
    };
  }

  private async assertAnyOrgPermission(caller: CallerContext, permissions: OrgPermission[]): Promise<string> {
    if (!caller.orgId) {
      throw forbidden("Organisation access required");
    }
    if (caller.role === "organiser" || caller.userId === caller.orgId) {
      return caller.orgId;
    }
    if (this.orgRepo) {
      const org = await this.orgRepo.findById(caller.orgId);
      if (org?.ownerId === caller.userId) {
        return caller.orgId;
      }
    }
    const membership = await this.memberRepo.findByOrgAndUser(caller.orgId, caller.userId);
    if (!membership) {
      throw forbidden("Organisation membership required");
    }
    if (this.orgRepo?.findRoleBySlug) {
      const role = await this.orgRepo.findRoleBySlug(caller.orgId, membership.role);
      if (role && !permissions.some((p) => role.permissions.includes(p))) {
        throw forbidden(`Missing required permission: ${permissions.join(" or ")}`);
      }
    }
    return caller.orgId;
  }

  private async assertOrgOwner(caller: CallerContext): Promise<string> {
    if (!caller.orgId) {
      throw forbidden("Organisation access required");
    }
    if (caller.role === "organiser" || caller.userId === caller.orgId) {
      return caller.orgId;
    }
    if (this.orgRepo) {
      const org = await this.orgRepo.findById(caller.orgId);
      if (org?.ownerId === caller.userId) {
        return caller.orgId;
      }
    }
    throw forbidden("Only the community admin can manage roles");
  }

  private async assertOrgPermission(caller: CallerContext, permission: OrgPermission): Promise<string> {
    return this.assertAnyOrgPermission(caller, [permission]);
  }

  private async logOrgActivity(
    orgId: string,
    caller: CallerContext,
    action: string,
    summary: string,
    options?: {
      targetType?: string;
      targetId?: string;
      metadata?: Record<string, unknown>;
    }
  ): Promise<void> {
    if (!this.orgRepo?.createActivityLog) return;
    try {
      const profile = caller.userId ? await this.profileRepo.findByUserId(caller.userId) : null;
      const org = await this.orgRepo.findById(orgId);
      const actorName =
        profile?.fullName ||
        (caller.userId === orgId ? org?.name : null) ||
        caller.email ||
        "Admin";
      await this.orgRepo.createActivityLog({
        orgId,
        actorUserId: caller.userId ?? null,
        actorName,
        actorEmail: caller.email || org?.email || null,
        action,
        targetType: options?.targetType ?? null,
        targetId: options?.targetId ?? null,
        summary,
        metadata: options?.metadata ?? {},
      });
    } catch {
      // Activity logging should not break primary operations
    }
  }

  private mapOrgSettings(org: Organisation) {
    return {
      id: org.id,
      name: org.name,
      visibility: org.visibility === "private" ? ("private" as const) : ("public" as const),
      hiddenFromDiscovery: Boolean(org.hiddenFromDiscovery),
      isArchived: Boolean(org.isArchived),
      archivedAt: org.archivedAt ? org.archivedAt.toISOString() : null,
      isDisabled: Boolean(org.isDisabled),
      disabledAt: org.disabledAt ? org.disabledAt.toISOString() : null,
      joiningMethod: org.joiningMethod === "request" ? ("request" as const) : ("direct" as const),
      registrationsEnabled: org.registrationsEnabled !== false,
      joinRequestsEnabled: org.joinRequestsEnabled !== false,
      joinRequestApprovalMode:
        org.joinRequestApprovalMode === "auto" ? ("auto" as const) : ("manual" as const),
      defaultRole: org.defaultRole || "member",
      createdAt: org.createdAt.toISOString(),
      updatedAt: (org.settingsUpdatedAt || org.updatedAt || org.createdAt).toISOString(),
    };
  }

  private mapOrgRole(role: OrgRole) {
    return {
      id: role.id,
      orgId: role.orgId,
      name: role.name,
      slug: role.slug,
      description: role.description ?? null,
      color: role.color || "#6E6E73",
      isSystem: Boolean(role.isSystem),
      permissions: role.permissions ?? [],
      memberCount: role.memberCount ?? 0,
      createdAt: role.createdAt.toISOString(),
      updatedAt: role.updatedAt.toISOString(),
    };
  }

  private mapActivityLog(log: OrgActivityLog) {
    return {
      id: log.id,
      orgId: log.orgId,
      actorUserId: log.actorUserId ?? null,
      actorName: log.actorName ?? null,
      actorEmail: log.actorEmail ?? null,
      action: log.action,
      targetType: log.targetType ?? null,
      targetId: log.targetId ?? null,
      summary: log.summary,
      metadata: log.metadata ?? {},
      createdAt: log.createdAt.toISOString(),
    };
  }

  private async mapJoinRequestItem(req: OrgJoinRequest) {
    const profile = await this.profileRepo.findByUserId(req.userId).catch(() => null);
    return {
      id: req.id,
      orgId: req.orgId,
      userId: req.userId,
      userName: profile?.fullName || profile?.email?.split("@")[0] || "User",
      userEmail: profile?.email || "",
      cklId: profile?.cklId ?? null,
      avatarUrl: profile?.avatarUrl ?? null,
      status: req.status,
      reviewerId: req.reviewerId ?? null,
      reviewedAt: req.reviewedAt ? req.reviewedAt.toISOString() : null,
      createdAt: req.createdAt.toISOString(),
      updatedAt: req.updatedAt.toISOString(),
    };
  }

  async getOrgSettings(caller: CallerContext): Promise<{ settings: any }> {
    await this.assertOrgPermission(caller, "community.manage_settings");
    if (!this.orgRepo) {
      throw notFound("Organisation repository unavailable");
    }
    const org = await this.orgRepo.findById(caller.orgId!);
    if (!org) {
      throw notFound("Organisation not found");
    }
    return { settings: this.mapOrgSettings(org) };
  }

  async updateOrgSettings(input: any, caller: CallerContext): Promise<{ settings: any }> {
    await this.assertOrgPermission(caller, "community.manage_settings");
    if (!this.orgRepo) {
      throw notFound("Organisation repository unavailable");
    }
    const existing = await this.orgRepo.findById(caller.orgId!);
    if (!existing) {
      throw notFound("Organisation not found");
    }

    const updateData: Partial<Organisation> = {
      settingsUpdatedAt: new Date(),
    };

    if (input.visibility !== undefined) {
      updateData.visibility = input.visibility;
    }
    if (input.hiddenFromDiscovery !== undefined) {
      updateData.hiddenFromDiscovery = Boolean(input.hiddenFromDiscovery);
    }
    if (input.joiningMethod !== undefined) {
      updateData.joiningMethod = input.joiningMethod;
    }
    if (input.registrationsEnabled !== undefined) {
      updateData.registrationsEnabled = Boolean(input.registrationsEnabled);
    }
    if (input.joinRequestsEnabled !== undefined) {
      updateData.joinRequestsEnabled = Boolean(input.joinRequestsEnabled);
    }
    if (input.joinRequestApprovalMode !== undefined) {
      updateData.joinRequestApprovalMode = input.joinRequestApprovalMode;
    }
    if (input.defaultRole !== undefined) {
      const normalizedSlug = String(input.defaultRole).trim().toLowerCase();
      if (this.orgRepo.findRoleBySlug) {
        const targetRole = await this.orgRepo.findRoleBySlug(caller.orgId!, normalizedSlug);
        if (!targetRole) {
          throw badRequest(`Role "${normalizedSlug}" does not exist in this community`);
        }
      }
      updateData.defaultRole = normalizedSlug;
    }

    const updated = await this.orgRepo.update(caller.orgId!, updateData);

    const changes: string[] = [];
    if (input.visibility !== undefined && input.visibility !== existing.visibility) {
      changes.push(`visibility → ${updated.visibility}`);
    }
    if (
      input.hiddenFromDiscovery !== undefined &&
      Boolean(input.hiddenFromDiscovery) !== Boolean(existing.hiddenFromDiscovery)
    ) {
      changes.push(`hidden from discovery → ${updated.hiddenFromDiscovery ? "ON" : "OFF"}`);
    }
    if (input.joiningMethod !== undefined && input.joiningMethod !== existing.joiningMethod) {
      changes.push(`joining method → ${updated.joiningMethod}`);
    }
    if (
      input.registrationsEnabled !== undefined &&
      Boolean(input.registrationsEnabled) !== (existing.registrationsEnabled !== false)
    ) {
      changes.push(`new registrations → ${updated.registrationsEnabled ? "ON" : "OFF"}`);
    }
    if (
      input.joinRequestsEnabled !== undefined &&
      Boolean(input.joinRequestsEnabled) !== (existing.joinRequestsEnabled !== false)
    ) {
      changes.push(`join requests → ${updated.joinRequestsEnabled ? "ON" : "OFF"}`);
    }
    if (
      input.joinRequestApprovalMode !== undefined &&
      input.joinRequestApprovalMode !== existing.joinRequestApprovalMode
    ) {
      changes.push(`join request approval → ${updated.joinRequestApprovalMode}`);
    }
    if (input.defaultRole !== undefined && input.defaultRole !== existing.defaultRole) {
      changes.push(`default role → ${updated.defaultRole}`);
    }

    if (changes.length > 0) {
      await this.logOrgActivity(
        caller.orgId!,
        caller,
        "settings.updated",
        `Updated community settings: ${changes.join(", ")}`,
        { targetType: "organisation", targetId: caller.orgId!, metadata: { changes } }
      );
    }

    return { settings: this.mapOrgSettings(updated) };
  }

  async listJoinRequests(
    caller: CallerContext,
    status: "all" | "pending" | "approved" | "rejected" = "all"
  ): Promise<{ items: any[] }> {
    await this.assertOrgPermission(caller, "community.manage_join_requests");
    if (!this.orgRepo?.listJoinRequests) {
      return { items: [] };
    }
    const rows = await this.orgRepo.listJoinRequests(caller.orgId!, status);
    const items = await Promise.all(rows.map((r) => this.mapJoinRequestItem(r)));
    return { items };
  }

  async approveJoinRequest(requestId: string, caller: CallerContext): Promise<{ request: any }> {
    await this.assertOrgPermission(caller, "community.manage_join_requests");
    if (!this.orgRepo?.findJoinRequestById || !this.orgRepo?.updateJoinRequest) {
      throw notFound("Join requests repository unavailable");
    }

    const org = await this.orgRepo.findById(caller.orgId!);
    if (!org) throw notFound("Organisation not found");
    if (org.isDisabled) {
      throw badRequest("Cannot approve join requests while the community is disabled");
    }

    const req = await this.orgRepo.findJoinRequestById(caller.orgId!, requestId);
    if (!req) throw notFound("Join request not found");
    if (req.status !== "pending") {
      throw badRequest(`Join request has already been ${req.status}`);
    }
    if (req.userId === caller.userId && caller.userId !== org.id) {
      throw forbidden("You cannot approve your own join request");
    }

    const existingMember = await this.memberRepo.findByOrgAndUser(caller.orgId!, req.userId);
    if (!existingMember) {
      const profile = await this.profileRepo.findByUserId(req.userId);
      await this.memberRepo.create({
        organisationId: caller.orgId!,
        userId: req.userId,
        name: profile?.fullName || profile?.email || "Member",
        email: profile?.email || "",
        role: org.defaultRole || "member",
        department: profile?.branch ?? undefined,
        avatarUrl: profile?.avatarUrl ?? undefined,
      });
    }

    const updated = await this.orgRepo.updateJoinRequest(caller.orgId!, requestId, {
      status: "approved",
      reviewerId: caller.userId,
      reviewedAt: new Date(),
    });
    if (!updated) throw notFound("Join request not found");

    const mapped = await this.mapJoinRequestItem(updated);
    await this.logOrgActivity(
      caller.orgId!,
      caller,
      "join_request.approved",
      `Approved join request from ${mapped.userName}`,
      { targetType: "join_request", targetId: requestId, metadata: { userId: req.userId } }
    );

    return { request: mapped };
  }

  async rejectJoinRequest(requestId: string, caller: CallerContext): Promise<{ request: any }> {
    await this.assertOrgPermission(caller, "community.manage_join_requests");
    if (!this.orgRepo?.findJoinRequestById || !this.orgRepo?.updateJoinRequest) {
      throw notFound("Join requests repository unavailable");
    }

    const req = await this.orgRepo.findJoinRequestById(caller.orgId!, requestId);
    if (!req) throw notFound("Join request not found");
    if (req.status !== "pending") {
      throw badRequest(`Join request has already been ${req.status}`);
    }

    const updated = await this.orgRepo.updateJoinRequest(caller.orgId!, requestId, {
      status: "rejected",
      reviewerId: caller.userId,
      reviewedAt: new Date(),
    });
    if (!updated) throw notFound("Join request not found");

    const mapped = await this.mapJoinRequestItem(updated);
    await this.logOrgActivity(
      caller.orgId!,
      caller,
      "join_request.rejected",
      `Rejected join request from ${mapped.userName}`,
      { targetType: "join_request", targetId: requestId, metadata: { userId: req.userId } }
    );

    return { request: mapped };
  }

  async listOrgRoles(caller: CallerContext): Promise<{ items: any[] }> {
    await this.assertAnyOrgPermission(caller, ["members.view", "members.manage_roles", "community.manage_settings"]);
    if (!this.orgRepo?.listRoles) {
      return { items: [] };
    }
    const roles = await this.orgRepo.listRoles(caller.orgId!);
    return { items: roles.map((r) => this.mapOrgRole(r)) };
  }

  private toRoleSlug(name: string): string {
    return (
      name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 50) || "custom-role"
    );
  }

  private normalizeAndValidatePermissions(permissions: string[]): string[] {
    const unique = Array.from(new Set(permissions));
    const permSet = new Set(unique);
    const prerequisites: Record<string, string> = {
      "events.create": "events.view",
      "events.edit": "events.view",
      "events.delete": "events.view",
      "events.manage_registrations": "events.view",
      "events.scan_attendance": "events.view",
      "announcements.create": "announcements.view",
      "announcements.edit": "announcements.view",
      "announcements.delete": "announcements.view",
      "members.invite": "members.view",
      "members.manage_roles": "members.view",
      "members.remove": "members.view",
    };
    for (const perm of unique) {
      const req = prerequisites[perm];
      if (req && !permSet.has(req)) {
        throw badRequest(`Permission "${perm}" requires "${req}" to be enabled`);
      }
    }
    return unique;
  }

  async createOrgRole(
    input: { name: string; description?: string | null; color?: string; permissions: string[] },
    caller: CallerContext
  ): Promise<{ role: any }> {
    await this.assertOrgOwner(caller);
    if (!this.orgRepo?.createRole || !this.orgRepo?.listRoles) {
      throw notFound("Roles repository unavailable");
    }
    const existingRoles = await this.orgRepo.listRoles(caller.orgId!);
    const baseSlug = this.toRoleSlug(input.name);
    if (
      existingRoles.some(
        (r) => r.slug === baseSlug || r.name.toLowerCase() === input.name.trim().toLowerCase()
      )
    ) {
      throw conflict(`A role named "${input.name.trim()}" already exists`);
    }

    const validatedPermissions = this.normalizeAndValidatePermissions(input.permissions);

    const created = await this.orgRepo.createRole(caller.orgId!, {
      name: input.name.trim(),
      slug: baseSlug,
      description: input.description?.trim() || null,
      color: input.color || "#6E6E73",
      permissions: validatedPermissions,
    });

    await this.logOrgActivity(
      caller.orgId!,
      caller,
      "role.created",
      `Created custom role "${created.name}"`,
      {
        targetType: "role",
        targetId: created.id,
        metadata: { permissionsCount: created.permissions.length },
      }
    );

    return { role: this.mapOrgRole(created) };
  }

  async updateOrgRole(
    roleId: string,
    input: { name?: string; description?: string | null; color?: string; permissions?: string[] },
    caller: CallerContext
  ): Promise<{ role: any }> {
    await this.assertOrgOwner(caller);
    if (!this.orgRepo?.findRoleById || !this.orgRepo?.updateRole || !this.orgRepo?.listRoles) {
      throw notFound("Roles repository unavailable");
    }

    const existing = await this.orgRepo.findRoleById(caller.orgId!, roleId);
    if (!existing) {
      throw notFound("Role not found");
    }

    const updateData: {
      name?: string;
      slug?: string;
      description?: string | null;
      color?: string;
      permissions?: string[];
    } = {};

    if (input.name !== undefined && !existing.isSystem) {
      const nextName = input.name.trim();
      const nextSlug = this.toRoleSlug(nextName);
      const allRoles = await this.orgRepo.listRoles(caller.orgId!);
      if (
        allRoles.some(
          (r) =>
            r.id !== roleId &&
            (r.slug === nextSlug || r.name.toLowerCase() === nextName.toLowerCase())
        )
      ) {
        throw conflict(`A role named "${nextName}" already exists`);
      }
      updateData.name = nextName;
      updateData.slug = nextSlug;
    }
    if (input.description !== undefined) {
      updateData.description = input.description?.trim() || null;
    }
    if (input.color !== undefined) {
      updateData.color = input.color;
    }
    if (input.permissions !== undefined) {
      let nextPerms =
        existing.slug === "owner"
          ? [...ORG_PERMISSION_KEYS]
          : this.normalizeAndValidatePermissions(input.permissions);
      updateData.permissions = nextPerms;
    }

    const updated = await this.orgRepo.updateRole(caller.orgId!, roleId, updateData);
    if (!updated) {
      throw notFound("Role not found");
    }

    await this.logOrgActivity(
      caller.orgId!,
      caller,
      "role.updated",
      `Updated role "${updated.name}"`,
      {
        targetType: "role",
        targetId: updated.id,
        metadata: { permissionsCount: updated.permissions.length },
      }
    );

    return { role: this.mapOrgRole(updated) };
  }

  async deleteOrgRole(roleId: string, caller: CallerContext): Promise<{ success: boolean }> {
    await this.assertOrgOwner(caller);
    if (!this.orgRepo?.findRoleById || !this.orgRepo?.deleteRole) {
      throw notFound("Roles repository unavailable");
    }

    const existing = await this.orgRepo.findRoleById(caller.orgId!, roleId);
    if (!existing) {
      throw notFound("Role not found");
    }
    if (existing.slug === "owner") {
      throw badRequest("The Owner role cannot be deleted");
    }
    if (existing.slug === "member") {
      throw badRequest("The default Member role cannot be deleted");
    }
    const org = await this.orgRepo.findById(caller.orgId!);
    if (org?.defaultRole && existing.slug === org.defaultRole.toLowerCase()) {
      throw badRequest(
        `Cannot delete "${existing.name}" while it is set as the default member role. Change the default role first.`
      );
    }
    const assignedMembers = await this.memberRepo.findManyByOrg(
      caller.orgId!,
      { role: existing.slug },
      { page: 1, limit: 1 }
    );
    const assignedCount = Math.max(existing.memberCount ?? 0, assignedMembers.total ?? 0);
    if (assignedCount > 0) {
      throw badRequest(
        `Cannot delete "${existing.name}" because ${assignedCount} member(s) are currently assigned to it. Reassign those members first.`
      );
    }

    await this.orgRepo.deleteRole(caller.orgId!, roleId);
    await this.logOrgActivity(
      caller.orgId!,
      caller,
      "role.deleted",
      `Deleted custom role "${existing.name}"`,
      { targetType: "role", targetId: roleId }
    );

    return { success: true };
  }

  async listOrgActivityLogs(
    caller: CallerContext,
    filters?: { action?: string; search?: string; page?: number; limit?: number }
  ): Promise<{ items: any[]; meta: any }> {
    await this.assertOrgPermission(caller, "community.manage_settings");
    if (!this.orgRepo?.listActivityLogs) {
      return {
        items: [],
        meta: {
          total: 0,
          page: filters?.page ?? 1,
          limit: filters?.limit ?? 20,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
      };
    }

    const res = await this.orgRepo.listActivityLogs(
      caller.orgId!,
      { action: filters?.action, search: filters?.search },
      { page: filters?.page ?? 1, limit: filters?.limit ?? 20 }
    );

    return {
      items: res.items.map((l) => this.mapActivityLog(l)),
      meta: {
        total: res.total,
        page: res.page,
        limit: res.limit,
        totalPages: res.totalPages,
        hasNextPage: res.hasNextPage,
        hasPreviousPage: res.hasPreviousPage,
      },
    };
  }

  async archiveCommunity(
    caller: CallerContext
  ): Promise<{ success: boolean; isArchived: boolean; archivedAt: string | null }> {
    await this.assertOrgPermission(caller, "community.manage_settings");
    if (!this.orgRepo) {
      throw notFound("Organisation repository unavailable");
    }
    const org = await this.orgRepo.findById(caller.orgId!);
    if (!org) {
      throw notFound("Organisation not found");
    }

    const now = new Date();
    const updated = await this.orgRepo.update(caller.orgId!, {
      isArchived: true,
      archivedAt: now,
      settingsUpdatedAt: now,
    });

    await this.logOrgActivity(
      caller.orgId!,
      caller,
      "community.archived",
      `Archived community "${org.name}"`,
      { targetType: "organisation", targetId: caller.orgId! }
    );

    return {
      success: true,
      isArchived: Boolean(updated.isArchived),
      archivedAt: updated.archivedAt ? updated.archivedAt.toISOString() : now.toISOString(),
    };
  }

  async unarchiveCommunity(
    caller: CallerContext
  ): Promise<{ success: boolean; isArchived: boolean; archivedAt: string | null }> {
    await this.assertOrgPermission(caller, "community.manage_settings");
    if (!this.orgRepo) {
      throw notFound("Organisation repository unavailable");
    }
    const org = await this.orgRepo.findById(caller.orgId!);
    if (!org) {
      throw notFound("Organisation not found");
    }

    const updated = await this.orgRepo.update(caller.orgId!, {
      isArchived: false,
      archivedAt: null,
      settingsUpdatedAt: new Date(),
    });

    await this.logOrgActivity(
      caller.orgId!,
      caller,
      "community.unarchived",
      `Unarchived community "${org.name}"`,
      { targetType: "organisation", targetId: caller.orgId! }
    );

    return {
      success: true,
      isArchived: Boolean(updated.isArchived),
      archivedAt: null,
    };
  }

  async disableCommunity(
    caller: CallerContext
  ): Promise<{ success: boolean; isDisabled: boolean; disabledAt: string | null }> {
    await this.assertOrgPermission(caller, "community.manage_settings");
    if (!this.orgRepo) {
      throw notFound("Organisation repository unavailable");
    }
    const org = await this.orgRepo.findById(caller.orgId!);
    if (!org) {
      throw notFound("Organisation not found");
    }

    const now = new Date();
    const updated = await this.orgRepo.update(caller.orgId!, {
      isDisabled: true,
      disabledAt: now,
      settingsUpdatedAt: now,
    });

    await this.logOrgActivity(
      caller.orgId!,
      caller,
      "community.disabled",
      `Disabled community "${org.name}"`,
      { targetType: "organisation", targetId: caller.orgId! }
    );

    return {
      success: true,
      isDisabled: Boolean(updated.isDisabled),
      disabledAt: updated.disabledAt ? updated.disabledAt.toISOString() : now.toISOString(),
    };
  }

  async enableCommunity(
    caller: CallerContext
  ): Promise<{ success: boolean; isDisabled: boolean; disabledAt: string | null }> {
    await this.assertOrgPermission(caller, "community.manage_settings");
    if (!this.orgRepo) {
      throw notFound("Organisation repository unavailable");
    }
    const org = await this.orgRepo.findById(caller.orgId!);
    if (!org) {
      throw notFound("Organisation not found");
    }

    const updated = await this.orgRepo.update(caller.orgId!, {
      isDisabled: false,
      disabledAt: null,
      settingsUpdatedAt: new Date(),
    });

    await this.logOrgActivity(
      caller.orgId!,
      caller,
      "community.enabled",
      `Reactivated community "${org.name}"`,
      { targetType: "organisation", targetId: caller.orgId! }
    );

    return {
      success: true,
      isDisabled: Boolean(updated.isDisabled),
      disabledAt: null,
    };
  }

  async deleteCommunity(
    confirmText: string,
    caller: CallerContext
  ): Promise<{ success: boolean }> {
    if (!caller.orgId || caller.userId !== caller.orgId) {
      throw forbidden("Only the community owner can permanently delete this community");
    }
    if (!this.orgRepo?.delete) {
      throw notFound("Organisation repository unavailable");
    }
    const org = await this.orgRepo.findById(caller.orgId);
    if (!org) {
      throw notFound("Organisation not found");
    }

    const expected = `delete ${org.name.trim()}`;
    if (confirmText.trim() !== expected) {
      throw badRequest(`Please type "${expected}" to confirm permanent deletion`);
    }

    await this.orgRepo.delete(caller.orgId);
    return { success: true };
  }
}
