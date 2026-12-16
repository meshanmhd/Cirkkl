import {
  EventRepo,
  MemberRepo,
  NotificationRepo,
  OrganisationRepo,
  ProfileRepo,
  RegistrationRepo,
  TeamRepo,
  TicketRepo,
  TransactionRunner,
} from "../ports/repositories";
import { StorageProvider } from "../ports/storage.provider";
import { Event, Organisation } from "../ports/domain";
import { CallerContext } from "./auth.service";
import { assertEventManagementAccess, EventAccessRole } from "./event-access";
import { badRequest, forbidden, notFound } from "../errors";

const MANAGEMENT_ROLES = new Set(["manager", "volunteer", "viewer"]);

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
    private readonly storageProvider?: StorageProvider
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
    const items = await Promise.all(
      res.items.map(async (m) => {
        const profile = await this.profileRepo.findByUserId(m.userId);
        return {
          id: m.id,
          userId: m.userId,
          name: m.name,
          email: m.email,
          role: m.role,
          department: m.department,
          avatarUrl: m.avatarUrl,
          cklId: profile?.cklId ?? null,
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
}
