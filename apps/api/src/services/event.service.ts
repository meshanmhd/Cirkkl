import { EventRepo, MemberRepo, OrganisationRepo, TicketRepo, TransactionRunner } from "../ports/repositories";
import { StorageProvider } from "../ports/storage.provider";
import { Event, EventStatus, Organisation, Ticket } from "../ports/domain";
import { CallerContext } from "./auth.service";
import {
  assertEventManagementAccess,
  assertPrivateEventAccess,
  mapOrgPermissionsToEventManagementRole,
} from "./event-access";
import { buildLocalDateTime, parseDateStr, parseTimeStr } from "./event-dates";
import { badRequest, conflict, forbidden, notFound, unauthorized } from "../errors";

export class EventService {
  constructor(
    private readonly eventRepo: EventRepo,
    private readonly ticketRepo: TicketRepo,
    private readonly transactionRunner: TransactionRunner,
    private readonly memberRepo?: MemberRepo,
    private readonly orgRepo?: OrganisationRepo,
    private readonly storageProvider?: StorageProvider
  ) {}

  private async resolveMediaUrl(val?: string | null): Promise<string | null> {
    if (!val || typeof val !== "string") return null;
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/") || trimmed.startsWith("data:")) {
      return trimmed;
    }
    return this.storageProvider ? await this.storageProvider.getPublicUrl(trimmed) : trimmed;
  }

  private async resolveSpeakers(speakers: any[] | undefined | null): Promise<any[]> {
    if (!Array.isArray(speakers)) return [];
    return Promise.all(
      speakers.map(async (s) => ({
        ...s,
        imageUrl: s?.imageUrl ? await this.resolveMediaUrl(s.imageUrl) : undefined,
      }))
    );
  }

  private async resolveOrgBranding(
    organisationId: string,
    cache?: Map<string, Organisation | null>
  ): Promise<{ name?: string; logoUrl: string | null; bannerUrl: string | null }> {
    if (!this.orgRepo || !organisationId) {
      return { logoUrl: null, bannerUrl: null };
    }
    let org = cache?.get(organisationId);
    if (org === undefined) {
      org = await this.orgRepo.findById(organisationId);
      cache?.set(organisationId, org);
    }
    return {
      name: org?.name,
      logoUrl: await this.resolveMediaUrl(org?.logoUrl),
      bannerUrl: await this.resolveMediaUrl(org?.bannerUrl),
    };
  }

  async listEvents(
    input: {
      search?: string;
      category?: string;
      timeFilter?: "upcoming" | "past" | "all";
      cursor?: string;
      limit?: number;
    },
    caller?: CallerContext
  ): Promise<{ items: any[]; nextCursor: string | null }> {
    let allowedOrgIds: string[] | undefined = undefined;
    if (caller?.userId) {
      const orgIds = new Set<string>();
      if (caller.orgId) {
        orgIds.add(caller.orgId);
      }
      if (this.memberRepo) {
        const memberOrgIds = await this.memberRepo.findOrgIdsForUser(caller.userId);
        for (const id of memberOrgIds) {
          orgIds.add(id);
        }
      }
      allowedOrgIds = Array.from(orgIds);
    }
    const res = await this.eventRepo.findPublicEvents({ ...input, allowedOrgIds });
    const orgCache = new Map<string, Organisation | null>();
    const items = await Promise.all(res.items.map((e) => this.enrichSummary(e, orgCache)));
    return {
      items,
      nextCursor: res.nextCursor,
    };
  }

  async getEvent(idOrSlug: string, caller?: CallerContext): Promise<any> {
    const event = await this.eventRepo.findPublicByIdOrSlug(idOrSlug);
    if (!event) {
      throw notFound("Event not found");
    }

    await assertPrivateEventAccess(event, caller, this.memberRepo);

    const [tickets, hosts] = await Promise.all([
      this.ticketRepo.findByEventId(event.id),
      this.eventRepo.findHosts(event.id),
    ]);

    return this.enrichDetail(event, tickets, hosts);
  }

  async getForOrg(id: string, caller: CallerContext): Promise<any> {
    const { event, role } = await assertEventManagementAccess(
      id,
      caller,
      ["owner", "manager", "volunteer", "viewer"],
      this.eventRepo,
      this.memberRepo,
      this.orgRepo
    );

    const [tickets, hosts] = await Promise.all([
      this.ticketRepo.findByEventId(event.id),
      this.eventRepo.findHosts(event.id),
    ]);

    const detail = await this.enrichDetail(event, tickets, hosts);
    return {
      ...detail,
      orgId: event.organisationId,
      myRole: role,
    };
  }

  async listManagedEvents(caller: CallerContext): Promise<{ items: any[] }> {
    if (!caller?.userId) {
      throw unauthorized("Authentication required");
    }

    const assigned = await this.eventRepo.findManagedByUser(caller.userId);
    const orgNameCache = new Map<string, string>();
    const items: any[] = [];

    for (const { event, role } of assigned) {
      if (this.memberRepo) {
        const membership = await this.memberRepo.findByOrgAndUser(event.organisationId, caller.userId);
        if (!membership) continue;
      }

      let orgName = orgNameCache.get(event.organisationId);
      if (orgName === undefined) {
        const org = this.orgRepo ? await this.orgRepo.findById(event.organisationId) : null;
        orgName = org?.name || event.organizer || "Organisation";
        orgNameCache.set(event.organisationId, orgName);
      }

      items.push({
        id: event.id,
        title: event.title,
        slug: event.slug,
        date: parseDateStr(event.startDate),
        startDate: parseDateStr(event.startDate),
        endDate: parseDateStr(event.endDate),
        time: parseTimeStr(event.time),
        endTime: parseTimeStr(event.endTime),
        category: event.category || "General",
        status: event.status,
        visibility: event.visibility,
        price: event.price || (event.isPaid ? "paid" : "free"),
        organisationId: event.organisationId,
        organisationName: orgName,
        role,
      });
    }

    return { items };
  }

  private async assertOrgPermission(caller: CallerContext, permission: "events.view" | "events.create" | "events.edit" | "events.delete"): Promise<string> {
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
    if (this.memberRepo && this.orgRepo?.findRoleBySlug) {
      const membership = await this.memberRepo.findByOrgAndUser(caller.orgId, caller.userId);
      if (!membership) {
        throw forbidden("Organisation membership required");
      }
      const role = await this.orgRepo.findRoleBySlug(caller.orgId, membership.role);
      if (role && !role.permissions.includes(permission)) {
        throw forbidden(`Missing required permission: ${permission}`);
      }
    }
    return caller.orgId;
  }

  private async assignDefaultEventRoles(eventId: string, orgId: string): Promise<void> {
    if (!this.memberRepo || !this.orgRepo?.listRoles) return;

    const orgRoles = await this.orgRepo.listRoles(orgId);
    const roleMap = new Map<string, "manager" | "volunteer">();
    for (const orgRole of orgRoles) {
      const slug = orgRole.slug.toLowerCase();
      if (slug === "member") continue;
      const mapped = mapOrgPermissionsToEventManagementRole(orgRole.permissions ?? []);
      if (mapped) {
        roleMap.set(slug, mapped);
      }
    }

    if (roleMap.size === 0) return;

    let page = 1;
    const limit = 200;
    while (true) {
      const res = await this.memberRepo.findManyByOrg(orgId, undefined, { page, limit });
      for (const member of res.items) {
        if (!member.userId) continue;
        const normalizedRole = (member.role || "member").toLowerCase();
        if (normalizedRole === "member") continue;
        const eventRole = roleMap.get(normalizedRole);
        if (eventRole) {
          await this.eventRepo.assignRole(eventId, member.userId, eventRole);
        }
      }
      if (page >= res.totalPages || res.items.length === 0) break;
      page += 1;
    }
  }

  async createEvent(input: any, caller: CallerContext): Promise<any> {
    if (!caller.orgId || !caller.isOrgApproved) {
      throw forbidden("Approved organisation required to create events");
    }
    await this.assertOrgPermission(caller, "events.create");
    if (this.orgRepo) {
      const org = await this.orgRepo.findById(caller.orgId);
      if (org?.isArchived) {
        throw badRequest("This community is archived. Unarchive it before hosting new events.");
      }
      if (org?.isDisabled) {
        throw badRequest("This community is disabled. Reactivate it before hosting new events.");
      }
    }

    const normDate = parseDateStr(input.date);
    const normEndDate = parseDateStr(input.endDate);
    const normRegDeadline = parseDateStr(input.registrationDeadline);

    if (normDate && normEndDate) {
      if (normEndDate < normDate) {
        throw badRequest("End date must be on or after the start date");
      }
      if (normEndDate === normDate && input.time && input.endTime) {
        if (input.endTime <= input.time) {
          throw badRequest("End time must be after the start time");
        }
      }
    }

    if (normDate && normRegDeadline) {
      const effectiveEndDate = normEndDate || normDate;
      const effectiveEndTime = input.endTime || "23:59";
      const eventStartDate = buildLocalDateTime(normDate, input.time, "00:00:00");
      const eventEndDate = buildLocalDateTime(effectiveEndDate, effectiveEndTime, "23:59:59");
      const regEndDate = buildLocalDateTime(normRegDeadline, input.registrationEndTime, "23:59:59");

      if (regEndDate.getTime() < eventStartDate.getTime() || regEndDate.getTime() > eventEndDate.getTime()) {
        throw badRequest("Registration deadline must be between the event start date and end date");
      }
    }

    const slug = input.slug || input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Math.floor(1000 + Math.random() * 9000);

    const created = await this.eventRepo.create({
      organisationId: caller.orgId,
      title: input.title,
      slug,
      tagline: input.tagline ?? null,
      category: input.category ?? null,
      description: input.description,
      venue: input.venue ?? null,
      city: input.city ?? null,
      startDate: normDate ? buildLocalDateTime(normDate, input.time, "00:00:00") : new Date(),
      endDate: normEndDate ? buildLocalDateTime(normEndDate, input.endTime, "23:59:59") : null,
      time: parseTimeStr(input.time),
      endTime: parseTimeStr(input.endTime),
      locationType: input.locationType ?? "physical",
      locationLink: input.locationLink ?? null,
      meetingLink: input.meetingLink ?? null,
      platform: input.platform ?? null,
      registrationDeadline: normRegDeadline ? buildLocalDateTime(normRegDeadline, input.registrationEndTime, "23:59:59") : null,
      registrationEndTime: parseTimeStr(input.registrationEndTime),
      status: input.isDraft ? "draft" : "published",
      visibility: input.visibility || "public",
      isFeatured: false,
      isPaid: input.price === "paid",
      price: input.price ?? (input.price === "paid" ? "paid" : "free"),
      seats: input.capacity !== undefined && input.capacity !== null && input.capacity !== "" ? Number(input.capacity) : null,
      seatsAvailable: input.capacity !== undefined && input.capacity !== null && input.capacity !== "" ? Number(input.capacity) : null,
      approvalRequired: input.price === "paid" ? true : Boolean(input.approvalRequired),
      cancellationPolicy: input.cancellationPolicy ?? null,
      refundPolicy: input.refundPolicy ?? null,
      photographyPolicy: input.photographyPolicy ?? null,
      tags: input.tags ?? [],
      isTeamEvent: Boolean(input.isTeamEvent),
      minTeamSize: input.teamMinSize ?? 1,
      maxTeamSize: input.teamMaxSize ?? 1,
      bannerUrl: await this.resolveMediaUrl(input.imageKey),
      posterUrl: await this.resolveMediaUrl(input.posterImageKey),
      speakers: await this.resolveSpeakers(input.speakers),
      customFields: input.customFields ?? [],
      hosts: input.hosts ?? [],
    });

    if (input.hosts && Array.isArray(input.hosts) && input.hosts.length > 0) {
      await this.eventRepo.setHosts(created.id, input.hosts);
    }

    await this.assignDefaultEventRoles(created.id, caller.orgId);

    let tickets: Ticket[] = [];
    if (input.tickets && Array.isArray(input.tickets) && input.tickets.length > 0) {
      tickets = await this.ticketRepo.createMany(
        input.tickets.map((t: any) => {
          const qty = t.quantity != null && !isNaN(t.quantity) ? t.quantity : null;
          return {
            eventId: created.id,
            name: t.name,
            price: t.price,
            currency: "INR",
            totalQuantity: qty,
            availableQuantity: qty,
            unlimited: t.unlimited ?? qty == null,
          };
        })
      );
    }

    const hosts = await this.eventRepo.findHosts(created.id);
    return this.enrichDetail(created, tickets, hosts);
  }

  async updateEvent(id: string, input: any, caller: CallerContext): Promise<any> {
    const { event: existing } = await assertEventManagementAccess(
      id,
      caller,
      ["owner", "manager"],
      this.eventRepo,
      this.memberRepo,
      this.orgRepo,
      "events.edit"
    );
    await this.assertOrgPermission(caller, "events.edit");

    const effStartDate = input.date !== undefined ? (parseDateStr(input.date) || "") : (parseDateStr(existing.startDate) || "");
    const effEndDate = input.endDate !== undefined ? (parseDateStr(input.endDate) || "") : (parseDateStr(existing.endDate) || "");
    const effStartTime = input.time !== undefined ? input.time : (existing.time || "");
    const effEndTime = input.endTime !== undefined ? (input.endTime || "") : (existing.endTime || "");
    const effRegDate = input.registrationDeadline !== undefined ? (parseDateStr(input.registrationDeadline) || "") : (parseDateStr(existing.registrationDeadline) || "");
    const effRegEndTime = input.registrationEndTime !== undefined ? (input.registrationEndTime || "") : (existing.registrationEndTime || "");

    if (effStartDate && effEndDate) {
      if (effEndDate < effStartDate) {
        throw badRequest("End date must be on or after the start date");
      }
      if (effEndDate === effStartDate && effStartTime && effEndTime) {
        if (effEndTime <= effStartTime) {
          throw badRequest("End time must be after the start time");
        }
      }
    }

    if (effStartDate && effRegDate) {
      const targetEndDate = effEndDate || effStartDate;
      const targetEndTime = effEndTime || "23:59";
      const eventStartDate = buildLocalDateTime(effStartDate, effStartTime, "00:00:00");
      const eventEndDate = buildLocalDateTime(targetEndDate, targetEndTime, "23:59:59");
      const regEndDate = buildLocalDateTime(effRegDate, effRegEndTime, "23:59:59");

      if (regEndDate.getTime() < eventStartDate.getTime() || regEndDate.getTime() > eventEndDate.getTime()) {
        throw badRequest("Registration deadline must be between the event start date and end date");
      }
    }

    return this.transactionRunner.run(async (uow) => {
      const updateData: Partial<Event> = {};
      if (input.title !== undefined) updateData.title = input.title;
      if (input.slug !== undefined) updateData.slug = input.slug;
      if (input.tagline !== undefined) updateData.tagline = input.tagline;
      if (input.category !== undefined) updateData.category = input.category;
      if (input.description !== undefined) updateData.description = input.description;
      if (input.venue !== undefined) updateData.venue = input.venue;
      if (input.city !== undefined) updateData.city = input.city;
      if (input.date !== undefined) {
        const dStr = parseDateStr(input.date);
        const timePart = input.time !== undefined ? input.time : (existing.time || "");
        updateData.startDate = dStr ? buildLocalDateTime(dStr, timePart, "00:00:00") : existing.startDate;
      }
      if (input.time !== undefined) updateData.time = parseTimeStr(input.time);
      if (input.endDate !== undefined) {
        const dStr = parseDateStr(input.endDate);
        const endTPart = input.endTime !== undefined ? input.endTime : (existing.endTime || "");
        updateData.endDate = dStr ? buildLocalDateTime(dStr, endTPart, "23:59:59") : null;
      }
      if (input.endTime !== undefined) updateData.endTime = parseTimeStr(input.endTime);
      if (input.locationType !== undefined) updateData.locationType = input.locationType;
      if (input.locationLink !== undefined) updateData.locationLink = input.locationLink;
      if (input.meetingLink !== undefined) updateData.meetingLink = input.meetingLink;
      if (input.platform !== undefined) updateData.platform = input.platform;
      if (input.registrationDeadline !== undefined) {
        const dStr = parseDateStr(input.registrationDeadline);
        const regEndTPart = input.registrationEndTime !== undefined ? input.registrationEndTime : (existing.registrationEndTime || "");
        updateData.registrationDeadline = dStr ? buildLocalDateTime(dStr, regEndTPart, "23:59:59") : null;
      }
      if (input.registrationEndTime !== undefined) updateData.registrationEndTime = parseTimeStr(input.registrationEndTime);
      if (input.status !== undefined) {
        updateData.status = input.status;
      } else if (input.isDraft !== undefined) {
        updateData.status = input.isDraft ? "draft" : "published";
      }
      if (input.visibility !== undefined) updateData.visibility = input.visibility;
      if (input.price !== undefined) {
        updateData.price = input.price;
        updateData.isPaid = input.price === "paid";
      }
      if (input.capacity !== undefined) {
        const cap = input.capacity !== null && input.capacity !== "" ? Number(input.capacity) : null;
        updateData.seats = cap;
        updateData.seatsAvailable = cap;
      }
      if (input.approvalRequired !== undefined) updateData.approvalRequired = Boolean(input.approvalRequired);
      if (input.cancellationPolicy !== undefined) updateData.cancellationPolicy = input.cancellationPolicy;
      if (input.refundPolicy !== undefined) updateData.refundPolicy = input.refundPolicy;
      if (input.photographyPolicy !== undefined) updateData.photographyPolicy = input.photographyPolicy;
      if (input.tags !== undefined) updateData.tags = input.tags;
      if (input.isTeamEvent !== undefined) updateData.isTeamEvent = Boolean(input.isTeamEvent);
      if (input.teamMinSize !== undefined) updateData.minTeamSize = input.teamMinSize;
      if (input.teamMaxSize !== undefined) updateData.maxTeamSize = input.teamMaxSize;
      if (input.imageKey !== undefined) updateData.bannerUrl = await this.resolveMediaUrl(input.imageKey);
      if (input.posterImageKey !== undefined) updateData.posterUrl = await this.resolveMediaUrl(input.posterImageKey);
      if (input.speakers !== undefined) updateData.speakers = await this.resolveSpeakers(input.speakers);
      if (input.customFields !== undefined) updateData.customFields = input.customFields;
      if (input.hosts !== undefined) updateData.hosts = input.hosts;

      const updatedEvent = await uow.eventRepo.update(id, updateData);

      if (input.hosts && Array.isArray(input.hosts)) {
        await uow.eventRepo.setHosts(id, input.hosts);
      }

      if (input.tickets && Array.isArray(input.tickets)) {
        const existingTickets = await uow.ticketRepo.findByEventId(id);
        const existingById = new Map(existingTickets.map((t) => [t.id, t]));
        const incomingIds = new Set(input.tickets.filter((t: any) => t.id).map((t: any) => t.id));

        for (const existingTicket of existingTickets) {
          if (!incomingIds.has(existingTicket.id)) {
            const hasRegistrations = await uow.ticketRepo.hasRegistrationsOrPayments(existingTicket.id);
            if (hasRegistrations) {
              throw conflict(`Cannot delete ticket tier '${existingTicket.name}' as it has existing registrations or payments`);
            }
            await uow.ticketRepo.delete(existingTicket.id);
          }
        }

        for (const incomingTicket of input.tickets) {
          const qty = incomingTicket.quantity != null && !isNaN(incomingTicket.quantity) ? incomingTicket.quantity : null;
          const isUnlimited = incomingTicket.unlimited ?? qty == null;
          if (incomingTicket.id && existingById.has(incomingTicket.id)) {
            await uow.ticketRepo.update(incomingTicket.id, {
              name: incomingTicket.name,
              price: incomingTicket.price,
              totalQuantity: qty,
              availableQuantity: qty,
              unlimited: isUnlimited,
            });
          } else {
            await uow.ticketRepo.create({
              eventId: id,
              name: incomingTicket.name,
              price: incomingTicket.price,
              currency: "INR",
              totalQuantity: qty,
              availableQuantity: qty,
              unlimited: isUnlimited,
            });
          }
        }
      }

      const [tickets, hosts] = await Promise.all([
        uow.ticketRepo.findByEventId(id),
        uow.eventRepo.findHosts(id),
      ]);

      return this.enrichDetail(updatedEvent, tickets, hosts);
    });
  }

  async deleteEvent(id: string, caller: CallerContext): Promise<{ success: boolean }> {
    const { event } = await assertEventManagementAccess(
      id,
      caller,
      ["owner", "manager"],
      this.eventRepo,
      this.memberRepo,
      this.orgRepo,
      "events.delete"
    );
    await this.assertOrgPermission(caller, "events.delete");

    await this.eventRepo.delete(event.id);
    return { success: true };
  }

  async updateEventStatus(id: string, status: EventStatus, caller: CallerContext): Promise<{ success: boolean; status: EventStatus }> {
    const { event } = await assertEventManagementAccess(
      id,
      caller,
      ["owner", "manager"],
      this.eventRepo,
      this.memberRepo,
      this.orgRepo,
      "events.edit"
    );
    await this.assertOrgPermission(caller, "events.edit");

    const updated = await this.eventRepo.update(event.id, { status });
    return { success: true, status: updated.status };
  }

  async listOrgEvents(
    filters: { search?: string; status?: string; cursor?: string; limit?: number },
    caller: CallerContext
  ): Promise<{ items: any[]; nextCursor: string | null }> {
    const orgId = await this.assertOrgPermission(caller, "events.view");

    const res = await this.eventRepo.findOrgEvents(orgId, filters);
    const items = res.items.map((e) => ({
      id: e.id,
      title: e.title,
      slug: e.slug,
      date: parseDateStr(e.startDate),
      startDate: parseDateStr(e.startDate),
      endDate: parseDateStr(e.endDate),
      time: parseTimeStr(e.time),
      endTime: parseTimeStr(e.endTime),
      category: e.category || "General",
      status: e.status,
      visibility: e.visibility,
      price: e.price || (e.isPaid ? "paid" : "free"),
      createdAt: e.createdAt.toISOString(),
    }));

    return {
      items,
      nextCursor: res.nextCursor,
    };
  }

  private async enrichSummary(event: Event, orgCache?: Map<string, Organisation | null>): Promise<any> {
    const [imageUrl, posterUrl, branding] = await Promise.all([
      this.resolveMediaUrl(event.bannerUrl),
      this.resolveMediaUrl(event.posterUrl),
      this.resolveOrgBranding(event.organisationId, orgCache),
    ]);
    return {
      ...this.mapToSummary(event),
      organizer: branding.name || event.organizer || "",
      organizerLogoUrl: branding.logoUrl,
      organizerBannerUrl: branding.bannerUrl,
      image: imageUrl || "",
      posterImage: posterUrl,
    };
  }

  private async enrichDetail(event: Event, tickets: Ticket[], hosts: any[]): Promise<any> {
    const [summary, speakers, ticketUsageFlags] = await Promise.all([
      this.enrichSummary(event),
      this.resolveSpeakers(event.speakers),
      Promise.all(tickets.map((t) => this.ticketRepo.hasRegistrationsOrPayments(t.id))),
    ]);
    const base = this.mapToDetail(event, tickets, hosts, ticketUsageFlags);
    return {
      ...base,
      ...summary,
      speakers,
      organisationId: event.organisationId,
    };
  }

  private mapToSummary(event: Event): any {
    return {
      id: event.id,
      title: event.title,
      slug: event.slug,
      tagline: event.tagline,
      category: event.category || "",
      organizer: event.organizer || "",
      image: event.bannerUrl || "",
      posterImage: event.posterUrl || null,
      date: parseDateStr(event.startDate || (event as any).date) || "",
      time: parseTimeStr(event.time),
      endDate: parseDateStr(event.endDate),
      endTime: parseTimeStr(event.endTime),
      location: event.location || event.venue || event.city || "Online",
      locationType:
        event.locationType === "online" || event.locationType === "hybrid" || event.locationType === "physical"
          ? event.locationType
          : "physical",
      price: event.price || (event.isPaid ? "paid" : "free"),
      priceAmount: event.priceAmount,
      status: event.status,
      featured: event.isFeatured,
      visibility: event.visibility,
      createdAt: event.createdAt ? event.createdAt.toISOString() : undefined,
    };
  }

  private mapToDetail(event: Event, tickets: Ticket[], hosts: any[], ticketUsageFlags?: boolean[]): any {
    return {
      ...this.mapToSummary(event),
      description: event.description,
      tags: event.tags || [],
      venue: event.venue,
      city: event.city,
      locationLink: event.locationLink,
      meetingLink: event.meetingLink,
      platform: event.platform,
      seats: event.seats,
      seatsAvailable: event.seatsAvailable,
      approvalRequired: Boolean(event.approvalRequired),
      registrationDeadline: parseDateStr(event.registrationDeadline),
      registrationEndTime: parseTimeStr(event.registrationEndTime),
      cancellationPolicy: event.cancellationPolicy,
      refundPolicy: event.refundPolicy,
      photographyPolicy: event.photographyPolicy,
      visibility: event.visibility || "public",
      isTeamEvent: event.isTeamEvent,
      teamMinSize: Math.max(1, event.minTeamSize ?? 1),
      teamMaxSize: Math.max(1, event.maxTeamSize ?? 1),
      customFields: event.customFields || [],
      speakers: event.speakers || [],
      hosts: hosts || [],
      ticketTypes: tickets.map((t, idx) => ({
        id: t.id,
        name: t.name,
        price: t.price,
        quantity: t.totalQuantity != null && !isNaN(t.totalQuantity) ? t.totalQuantity : null,
        unlimited: t.unlimited ?? (t.totalQuantity == null || isNaN(t.totalQuantity)),
        hasRegistrationsOrPayments: ticketUsageFlags ? Boolean(ticketUsageFlags[idx]) : false,
      })),
      totalRegistrations: 0,
      isFull: false,
    };
  }
}
