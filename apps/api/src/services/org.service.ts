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
import { Event, Organisation, Profile } from "../ports/domain";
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
  ) {}

  private async assertEventAccess(
    eventId: string,
    caller: CallerContext,
    allowedRoles: readonly EventAccessRole[]
  ): Promise<{ event: Event; role: EventAccessRole }> {
    return assertEventManagementAccess(eventId, caller, allowedRoles, this.eventRepo, this.memberRepo);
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
    await this.assertEventAccess(eventId, caller, ["owner", "manager"]);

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
    await this.assertEventAccess(eventId, caller, ["owner", "manager"]);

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
    await this.assertEventAccess(eventId, caller, ["owner", "manager"]);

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
    await this.assertEventAccess(eventId, caller, ["owner", "manager", "volunteer"]);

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
    if (!caller.orgId) {
      throw forbidden("Organisation access required");
    }

    const res = await this.memberRepo.findManyByOrg(caller.orgId, filters);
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
    if (!caller.orgId) {
      throw forbidden("Organisation access required");
    }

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
    if (!caller.orgId) {
      throw forbidden("Organisation access required");
    }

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
          .catch(() => {});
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
    if (!caller.orgId) {
      throw forbidden("Organisation access required");
    }

    const profile = await this.resolveCandidateProfile(identifier);
    if (!profile || profile.userId === caller.orgId) {
      return { found: false, candidate: null };
    }

    const [existingMember, pendingInvite] = await Promise.all([
      this.memberRepo.findByOrgAndUser(caller.orgId, profile.userId),
      this.orgInviteRepo
        ? this.orgInviteRepo.findPendingByOrgAndUser(caller.orgId, profile.userId)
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
    if (!this.orgInviteRepo) {
      throw notFound("Organisation invites repository unavailable");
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

    const org = this.orgRepo ? await this.orgRepo.findById(caller.orgId) : null;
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
        .catch(() => {});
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
    if (!caller.orgId) {
      throw forbidden("Organisation access required");
    }
    if (!this.orgInviteRepo) {
      return { items: [] };
    }

    const [allInvites, membersRes] = await Promise.all([
      this.orgInviteRepo.findByOrg(caller.orgId),
      this.memberRepo.findManyByOrg(caller.orgId, {}, { page: 1, limit: 1000 }),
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
    if (!caller.orgId) {
      throw forbidden("Organisation access required");
    }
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
    await this.assertEventAccess(eventId, caller, ["owner", "manager", "volunteer"]);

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
    if (!caller.orgId) {
      throw forbidden("Organisation access required");
    }
    if (!this.orgRepo) {
      throw notFound("Organisation repository unavailable");
    }
    const org = await this.orgRepo.findById(caller.orgId);
    if (!org) {
      throw notFound("Organisation not found");
    }
    return { about: this.mapOrgAbout(org) };
  }

  async updateOrgAbout(input: any, caller: CallerContext): Promise<{ about: any }> {
    if (!caller.orgId) {
      throw forbidden("Organisation access required");
    }
    if (!this.orgRepo) {
      throw notFound("Organisation repository unavailable");
    }
    const existing = await this.orgRepo.findById(caller.orgId);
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

    const updated = await this.orgRepo.update(caller.orgId, updateData);
    return { about: this.mapOrgAbout(updated) };
  }

  async confirmAttendance(eventId: string, registrationId: string, caller: CallerContext): Promise<any> {
    await this.assertEventAccess(eventId, caller, ["owner", "manager", "volunteer"]);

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

    const [membersRes, eventsRes, membership, announcements] = await Promise.all([
      this.memberRepo.findManyByOrg(orgId, undefined, { page: 1, limit: 200 }),
      this.eventRepo.findMany({ orgId, status: "published" }, { page: 1, limit: 100 }),
      caller?.userId ? this.memberRepo.findByOrgAndUser(orgId, caller.userId) : Promise.resolve(null),
      this.orgRepo?.listAnnouncements
        ? this.orgRepo.listAnnouncements(orgId).catch(() => [])
        : Promise.resolve([]),
    ]);

    const coreMembersRaw = (membersRes.items || []).filter((m) => {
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

    const isOwner = Boolean(caller?.userId && caller.userId === org.id);
    const isMember = Boolean(membership || isOwner);
    const membershipRole = isOwner ? "owner" : membership?.role ?? null;

    const visibleEvents = (eventsRes.items || []).filter((ev) => {
      if (ev.visibility === "private") {
        return isMember;
      }
      return ev.visibility !== "unlisted";
    });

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
      announcements: announcements.map((a) => ({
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
    if (!this.orgRepo?.createAnnouncement) {
      throw badRequest("Announcements are not supported");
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
    if (this.orgRepo?.deleteAnnouncement) {
      await this.orgRepo.deleteAnnouncement(caller.orgId, announcementId);
    }
    return { success: true };
  }

  async joinCommunity(orgId: string, caller: CallerContext): Promise<{ joined: boolean; role: string }> {
    const org = this.orgRepo ? await this.orgRepo.findById(orgId) : null;
    if (!org || org.status !== "approved") {
      throw notFound("Community not found");
    }

    if (caller.userId === org.id) {
      return { joined: true, role: "owner" };
    }

    const existing = await this.memberRepo.findByOrgAndUser(orgId, caller.userId);
    if (existing) {
      return { joined: true, role: existing.role };
    }

    const profile = await this.profileRepo.findByUserId(caller.userId);
    const created = await this.memberRepo.create({
      organisationId: orgId,
      userId: caller.userId,
      name: profile?.fullName || caller.email || "Member",
      email: profile?.email || caller.email || "",
      role: "member",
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
}
