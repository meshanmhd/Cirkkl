import crypto from "node:crypto";
import {
  EventRepo,
  MemberRepo,
  NotificationRepo,
  RegistrationRepo,
  TeamRepo,
  TicketRepo,
  TransactionRunner,
} from "../ports/repositories";
import { CallerContext } from "./auth.service";
import { assertPrivateEventAccess } from "./event-access";
import { badRequest, conflict, forbidden, notFound } from "../errors";

export class RegistrationService {
  constructor(
    private readonly registrationRepo: RegistrationRepo,
    private readonly eventRepo: EventRepo,
    private readonly ticketRepo: TicketRepo,
    private readonly teamRepo: TeamRepo,
    private readonly notificationRepo: NotificationRepo,
    private readonly transactionRunner: TransactionRunner,
    private readonly memberRepo?: MemberRepo
  ) {}

  async registerForEvent(input: any, caller: CallerContext): Promise<{
    registrationId: string;
    status: string;
    ticketCode: string;
  }> {
    const userId = caller.userId;
    const eventId = input.eventId;

    return this.transactionRunner.run(async (uow) => {
      const event = await uow.eventRepo.findById(eventId);
      if (!event) {
        throw notFound("Event not found");
      }

      await assertPrivateEventAccess(event, caller, this.memberRepo);

      if (event.registrationDeadline && new Date() > event.registrationDeadline) {
        throw badRequest("Registration for this event is closed");
      }

      if (event.status !== "published") {
        throw badRequest("Event is not open for registration");
      }

      if (event.visibility === "private" && input.isTeamEvent && input.teamMates && Array.isArray(input.teamMates)) {
        for (const mate of input.teamMates) {
          const mateMember = this.memberRepo
            ? await this.memberRepo.findByOrgAndUser(event.organisationId, mate.id)
            : null;
          if (!mateMember && mate.id !== event.organisationId) {
            throw forbidden("All team members must belong to the organisation for this private event");
          }
        }
      }

      const currentCount = await uow.registrationRepo.countByEvent(eventId, "approved");
      const seatsAvailable = 500;
      if (currentCount >= seatsAvailable) {
        throw badRequest("Event is full");
      }

      if (input.ticketTierId) {
        const ticket = await uow.ticketRepo.findById(input.ticketTierId);
        if (!ticket || ticket.eventId !== eventId) {
          throw badRequest("Invalid ticket tier");
        }
        if (ticket.availableQuantity !== null && ticket.availableQuantity <= 0) {
          throw badRequest("Selected ticket tier is sold out");
        }
        if (ticket.availableQuantity !== null) {
          await uow.ticketRepo.decrementAvailable(ticket.id, 1);
        }
      }

      const existing = await uow.registrationRepo.findByUserAndEvent(userId, eventId);
      if (existing && existing.status !== "cancelled" && existing.status !== "rejected") {
        throw conflict("Already registered for this event");
      }

      let teamId: string | null = null;
      if (input.isTeamEvent) {
        const teamName = input.teamName || "Team";
        const team = await uow.teamRepo.create({
          name: teamName,
          eventId,
          leaderId: userId,
        });
        teamId = team.id;

        if (input.teamMates && Array.isArray(input.teamMates)) {
          for (const mate of input.teamMates) {
            await uow.teamRepo.addMember({
              teamId: team.id,
              userId: mate.id,
              status: "pending",
            });

            await uow.notificationRepo.create({
              userId: mate.id,
              type: "team_invite",
              title: "Team Invitation",
              message: `You were invited to join team ${teamName} for ${event.title}`,
              isRead: false,
              eventId,
              teamId: team.id,
              senderId: userId,
            });
          }
        }
      }

      const autoApprove = !event.isPaid;
      const initialStatus = autoApprove ? "approved" : "pending";

      let registrationId: string;
      let ticketCode: string;

      if (existing && (existing.status === "cancelled" || existing.status === "rejected")) {
        ticketCode = existing.ticketCode;
        const updated = await uow.registrationRepo.update(existing.id, {
          status: initialStatus,
          isTeam: Boolean(input.isTeamEvent),
          teamId,
          fieldValues: input.fieldValues || {},
          ticketId: input.ticketTierId || null,
          transactionId: input.transactionId || null,
          paymentProofKey: input.paymentProofKey || null,
        });
        registrationId = updated.id;
      } else {
        ticketCode = `CRK-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
        const created = await uow.registrationRepo.create({
          eventId,
          userId,
          ticketId: input.ticketTierId || null,
          ticketCode,
          status: initialStatus,
          attended: false,
          isTeam: Boolean(input.isTeamEvent),
          teamId,
          fieldValues: input.fieldValues || {},
          transactionId: input.transactionId || null,
          paymentProofKey: input.paymentProofKey || null,
        });
        registrationId = created.id;
      }

      if (autoApprove) {
        await uow.notificationRepo.create({
          userId,
          type: "registration_approved",
          title: "Registration Approved",
          message: `Your registration for ${event.title} is confirmed. Ticket code: ${ticketCode}`,
          isRead: false,
          eventId,
          teamId,
        });
      }

      return {
        registrationId,
        status: initialStatus,
        ticketCode,
      };
    });
  }

  async acceptTeamInvite(
    teamId: string,
    eventId: string,
    caller: CallerContext
  ): Promise<{ success: boolean }> {
    const event = await this.eventRepo.findById(eventId);
    if (event) {
      await assertPrivateEventAccess(event, caller, this.memberRepo);
    }
    const userId = caller.userId;

    return this.transactionRunner.run(async (uow) => {
      const existing = await uow.registrationRepo.findByUserAndEvent(userId, eventId);
      if (existing && existing.status !== "cancelled" && existing.status !== "rejected") {
        throw conflict("Already registered for this event");
      }

      const team = await uow.teamRepo.findById(teamId);
      if (!team || team.eventId !== eventId) {
        throw notFound("Team not found");
      }

      const event = await uow.eventRepo.findById(eventId);
      if (!event) {
        throw notFound("Event not found");
      }
      await assertPrivateEventAccess(event, caller, this.memberRepo);

      const leaderReg = await uow.registrationRepo.findByUserAndEvent(team.leaderId, eventId);
      if (!leaderReg || (leaderReg.status !== "approved" && leaderReg.status !== "pending")) {
        throw badRequest("Team leader does not have an active registration");
      }

      const members = await uow.teamRepo.findMembers(teamId);
      const member = members.find((m) => m.userId === userId);
      if (!member || member.status !== "pending") {
        throw badRequest("No pending invite found for this team");
      }

      await uow.teamRepo.updateMemberStatus(teamId, userId, "approved");

      await uow.notificationRepo.create({
        userId: team.leaderId,
        type: "general",
        title: "Team Invite Accepted",
        message: `A teammate has accepted your invite to ${team.name}`,
        isRead: false,
        eventId,
        teamId,
        senderId: userId,
      });

      return { success: true };
    });
  }

  async declineTeamInvite(
    teamId: string,
    eventId: string,
    caller: CallerContext
  ): Promise<{ success: boolean }> {
    const members = await this.teamRepo.findMembers(teamId);
    const member = members.find((m) => m.userId === caller.userId);
    if (!member || member.status !== "pending") {
      throw badRequest("No pending invite found for this team");
    }
    await this.teamRepo.updateMemberStatus(teamId, caller.userId, "rejected");
    return { success: true };
  }

  async myTickets(caller: CallerContext): Promise<{ tickets: any[] }> {
    const tickets = await this.registrationRepo.findUserTickets(caller.userId);
    return {
      tickets: tickets.map((t) => ({
        ticketCode: t.ticketCode,
        eventId: t.eventId,
        eventTitle: t.eventTitle,
        status: t.status,
        startDate: t.eventDate ? t.eventDate.toISOString() : (t.dateStr ?? null),
        endDate: t.endDate ? t.endDate.toISOString() : null,
        startTime: t.timeStr ?? null,
        endTime: t.endTime ?? null,
        dateStr: t.dateStr ?? null,
        createdAt: t.createdAt ? t.createdAt.toISOString() : null,
      })),
    };
  }

  async myActivities(
    input: {
      filter?: "all" | "attended" | "organised";
      search?: string;
      sort?: "recent" | "oldest" | "alphabetical" | "reverse_alphabetical";
    },
    caller: CallerContext
  ): Promise<{
    items: Array<{
      id: string;
      title: string;
      slug: string | null;
      date: string | null;
      activityType: "attended" | "organised";
    }>;
  }> {
    const [tickets, managed] = await Promise.all([
      this.registrationRepo.findUserTickets(caller.userId),
      this.eventRepo.findManagedByUser
        ? this.eventRepo.findManagedByUser(caller.userId)
        : Promise.resolve([]),
    ]);

    const byEventId = new Map<
      string,
      {
        id: string;
        title: string;
        slug: string | null;
        date: string | null;
        activityType: "attended" | "organised";
        _sortTime: number;
      }
    >();

    for (const ticket of tickets) {
      if (!ticket.attended) continue;
      const dateStr = ticket.dateStr ?? (ticket.eventDate ? ticket.eventDate.toISOString() : null);
      const sortTime = ticket.attendedAt
        ? ticket.attendedAt.getTime()
        : ticket.eventDate
          ? ticket.eventDate.getTime()
          : ticket.createdAt?.getTime() ?? 0;

      byEventId.set(ticket.eventId, {
        id: ticket.eventId,
        title: ticket.eventTitle,
        slug: null,
        date: dateStr,
        activityType: "attended",
        _sortTime: sortTime,
      });
    }

    for (const { event } of managed) {
      if (this.memberRepo) {
        const membership = await this.memberRepo.findByOrgAndUser(
          event.organisationId,
          caller.userId
        );
        if (!membership) continue;
      }
      const dateStr = event.startDate
        ? event.startDate.toISOString()
        : null;
      const sortTime = event.startDate
        ? event.startDate.getTime()
        : event.createdAt?.getTime() ?? 0;

      byEventId.set(event.id, {
        id: event.id,
        title: event.title,
        slug: event.slug ?? null,
        date: dateStr,
        activityType: "organised",
        _sortTime: sortTime,
      });
    }

    let list = Array.from(byEventId.values());

    if (input.filter === "attended" || input.filter === "organised") {
      list = list.filter((item) => item.activityType === input.filter);
    }

    if (input.search && input.search.trim()) {
      const q = input.search.trim().toLowerCase();
      list = list.filter((item) => item.title.toLowerCase().includes(q));
    }

    if (input.sort === "alphabetical") {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else if (input.sort === "reverse_alphabetical") {
      list.sort((a, b) => b.title.localeCompare(a.title));
    } else if (input.sort === "oldest") {
      list.sort((a, b) => a._sortTime - b._sortTime);
    } else {
      list.sort((a, b) => b._sortTime - a._sortTime);
    }

    return {
      items: list.map(({ _sortTime: _, ...rest }) => rest),
    };
  }

  async getMine(eventId: string, caller: CallerContext): Promise<{ registration: any | null }> {
    const reg = await this.registrationRepo.findMine(caller.userId, eventId);
    if (!reg) {
      return { registration: null };
    }
    return {
      registration: {
        id: reg.id,
        status: reg.status,
        attended: reg.attended,
        ticketCode: reg.ticketCode,
        teamId: reg.teamId,
        ticketTierId: reg.ticketId,
      },
    };
  }

  async lookupTeammate(
    eventId: string,
    cklId: string,
    caller: CallerContext
  ): Promise<{ id: string; displayName: string }> {
    const event = await this.eventRepo.findById(eventId);
    if (!event) {
      throw notFound("Event not found");
    }
    await assertPrivateEventAccess(event, caller, this.memberRepo);

    const result = await this.registrationRepo.lookupTeammate(eventId, cklId);
    if (!result) {
      throw notFound("No user found with this CKL ID");
    }

    if (result.id === caller.userId) {
      throw badRequest("You cannot add yourself as a teammate");
    }

    if (event.visibility === "private" && result.id !== event.organisationId) {
      const mateMembership = this.memberRepo
        ? await this.memberRepo.findByOrgAndUser(event.organisationId, result.id)
        : null;
      if (!mateMembership) {
        throw forbidden("Only members of the hosting organisation can be invited to a private event");
      }
    }

    if (result.isRegistered) {
      throw conflict("User is already registered for this event");
    }

    if (result.isInTeam) {
      throw conflict("User is already part of a team for this event");
    }

    return {
      id: result.id,
      displayName: result.displayName,
    };
  }
}
