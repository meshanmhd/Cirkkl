import {
  College,
  Event,
  EventHost,
  EventStatus,
  Member,
  MerchantSettings,
  Notification,
  NotificationType,
  OrgActivityLog,
  OrgJoinRequest,
  OrgJoinRequestStatus,
  OrgMemberInvite,
  OrgMemberInviteStatus,
  OrgRole,
  Organisation,
  PaginatedResult,
  PaginationOptions,
  Payment,
  PaymentStatus,
  Profile,
  Registration,
  RegistrationStatus,
  Team,
  TeamMember,
  TeamMemberStatus,
  Ticket,
} from "./domain";

export interface EventRepo {
  findById(id: string): Promise<Event | null>;
  findBySlug(slug: string): Promise<Event | null>;
  findPublicByIdOrSlug(idOrSlug: string): Promise<Event | null>;
  findOrgEvent(id: string, orgId: string): Promise<Event | null>;
  findPublicEvents(filters: {
    search?: string;
    category?: string;
    timeFilter?: "upcoming" | "past" | "all";
    cursor?: string;
    limit?: number;
    allowedOrgIds?: string[];
  }): Promise<{ items: Event[]; nextCursor: string | null }>;
  findMany(
    filters?: {
      status?: EventStatus;
      isFeatured?: boolean;
      search?: string;
      startDateGte?: Date;
      orgId?: string;
    },
    pagination?: PaginationOptions
  ): Promise<PaginatedResult<Event>>;
  findOrgEvents(
    orgId: string,
    filters?: { search?: string; status?: string; cursor?: string; limit?: number }
  ): Promise<{ items: Event[]; nextCursor: string | null }>;
  create(data: Omit<Event, "id" | "createdAt" | "updatedAt">): Promise<Event>;
  update(id: string, data: Partial<Event>): Promise<Event>;
  delete(id: string): Promise<void>;
  findHosts(eventId: string): Promise<EventHost[]>;
  setHosts(eventId: string, hostUserIds: string[]): Promise<void>;
  findRoles(
    eventId: string
  ): Promise<Array<{ id: string; eventId: string; userId: string; role: string }>>;
  findManagedByUser(
    userId: string
  ): Promise<Array<{ event: Event; role: "manager" | "volunteer" | "viewer" }>>;
  assignRole(
    eventId: string,
    userId: string,
    role: string
  ): Promise<{ id: string; eventId: string; userId: string; role: string }>;
  removeRole(eventId: string, roleId: string): Promise<void>;
  removeRolesForUserInOrg(orgId: string, userId: string): Promise<void>;
}

export interface TicketRepo {
  findById(id: string): Promise<Ticket | null>;
  findByEventId(eventId: string): Promise<Ticket[]>;
  create(data: Omit<Ticket, "id" | "createdAt">): Promise<Ticket>;
  createMany(data: Array<Omit<Ticket, "id" | "createdAt">>): Promise<Ticket[]>;
  update(id: string, data: Partial<Ticket>): Promise<Ticket>;
  delete(id: string): Promise<void>;
  decrementAvailable(id: string, quantity: number): Promise<void>;
  hasRegistrationsOrPayments(ticketId: string): Promise<boolean>;
}

export interface RegistrationRepo {
  findById(id: string): Promise<Registration | null>;
  findByTicketCode(ticketCode: string): Promise<Registration | null>;
  findByUserAndEvent(userId: string, eventId: string): Promise<Registration | null>;
  findMine(userId: string, eventId: string): Promise<Registration | null>;
  lookupTeammate(
    eventId: string,
    cklId: string
  ): Promise<{ id: string; displayName: string; isRegistered: boolean; isInTeam: boolean } | null>;
  findByEvent(
    eventId: string,
    filters?: { status?: RegistrationStatus; search?: string },
    pagination?: PaginationOptions
  ): Promise<PaginatedResult<Registration>>;
  findUserTickets(
    userId: string
  ): Promise<Array<Registration & {
    eventTitle: string;
    eventDate?: Date;
    endDate?: Date | null;
    endTime?: string | null;
    dateStr?: string | null;
    timeStr?: string | null;
  }>>;
  countByEvent(eventId: string, status?: RegistrationStatus): Promise<number>;
  create(
    data: Omit<Registration, "id" | "createdAt" | "updatedAt">
  ): Promise<Registration>;
  update(id: string, data: Partial<Registration>): Promise<Registration>;
  delete(id: string): Promise<void>;
}

export interface TeamRepo {
  findById(id: string): Promise<Team | null>;
  findByLeaderAndEvent(leaderId: string, eventId: string): Promise<Team | null>;
  findActiveMembership(userId: string, eventId: string): Promise<TeamMember | null>;
  findByEvent(eventId: string): Promise<Team[]>;
  create(data: { name: string; eventId: string; leaderId: string }): Promise<Team>;
  delete(id: string): Promise<void>;
  findMembers(teamId: string): Promise<TeamMember[]>;
  addMember(data: {
    teamId: string;
    userId: string;
    status: TeamMemberStatus;
  }): Promise<TeamMember>;
  updateMemberStatus(
    teamId: string,
    userId: string,
    status: TeamMemberStatus
  ): Promise<TeamMember>;
  removeMember(teamId: string, userId: string): Promise<void>;
}

export type VerifyOtpReason = "expired" | "max_attempts" | "invalid" | "not_found";

export interface VerifyOtpResult {
  success: boolean;
  reason?: VerifyOtpReason;
}

export interface OrganisationRepo {
  findById(id: string): Promise<Organisation | null>;
  findByOwnerId(ownerId: string): Promise<Organisation | null>;
  findPublicCommunities?(filters?: {
    search?: string;
    category?: string;
    verifiedFilter?: "all" | "verified" | "independent" | "joined";
    sort?: "popular" | "recent" | "alphabetical";
    page?: number;
    limit?: number;
    callerUserId?: string;
  }): Promise<PaginatedResult<Organisation & { memberCount: number; eventCount: number }>>;
  findUserCommunities?(
    userId: string,
    filters?: {
      relation?: "all" | "joined" | "managing";
      search?: string;
      category?: string;
      sort?: "recent" | "alphabetical" | "popular" | "events";
      page?: number;
      limit?: number;
    }
  ): Promise<
    PaginatedResult<
      Organisation & {
        memberCount: number;
        eventCount: number;
        relation: "joined" | "managing";
        membershipRole: string;
      }
    >
  >;
  create(
    data: Omit<Organisation, "id" | "createdAt" | "updatedAt">
  ): Promise<Organisation>;
  update(id: string, data: Partial<Organisation>): Promise<Organisation>;
  verifyOtp(orgId: string, otp: string): Promise<VerifyOtpResult>;
  listAnnouncements?(orgId: string): Promise<
    Array<{
      id: string;
      orgId: string;
      title: string;
      body: string;
      links: string[];
      isPinned: boolean;
      isEdited: boolean;
      createdAt: Date;
      updatedAt: Date;
    }>
  >;
  createAnnouncement?(
    orgId: string,
    data: { title: string; body: string; links: string[]; isPinned: boolean }
  ): Promise<{
    id: string;
    orgId: string;
    title: string;
    body: string;
    links: string[];
    isPinned: boolean;
    isEdited: boolean;
    createdAt: Date;
    updatedAt: Date;
  }>;
  updateAnnouncement?(
    orgId: string,
    announcementId: string,
    data: { title: string; body: string; links: string[]; isPinned: boolean }
  ): Promise<{
    id: string;
    orgId: string;
    title: string;
    body: string;
    links: string[];
    isPinned: boolean;
    isEdited: boolean;
    createdAt: Date;
    updatedAt: Date;
  } | null>;
  deleteAnnouncement?(orgId: string, announcementId: string): Promise<void>;
  delete?(id: string): Promise<void>;
  listJoinRequests?(orgId: string, status?: OrgJoinRequestStatus | "all"): Promise<OrgJoinRequest[]>;
  findJoinRequestById?(orgId: string, requestId: string): Promise<OrgJoinRequest | null>;
  findPendingJoinRequest?(orgId: string, userId: string): Promise<OrgJoinRequest | null>;
  findLatestJoinRequest?(orgId: string, userId: string): Promise<OrgJoinRequest | null>;
  createJoinRequest?(data: {
    orgId: string;
    userId: string;
    status: OrgJoinRequestStatus;
    reviewerId?: string | null;
    reviewedAt?: Date | null;
  }): Promise<OrgJoinRequest>;
  updateJoinRequest?(
    orgId: string,
    requestId: string,
    data: { status: OrgJoinRequestStatus; reviewerId?: string | null; reviewedAt?: Date | null }
  ): Promise<OrgJoinRequest | null>;
  listRoles?(orgId: string): Promise<OrgRole[]>;
  findRoleById?(orgId: string, roleId: string): Promise<OrgRole | null>;
  findRoleBySlug?(orgId: string, slug: string): Promise<OrgRole | null>;
  createRole?(
    orgId: string,
    data: { name: string; slug: string; description?: string | null; color?: string; permissions: string[] }
  ): Promise<OrgRole>;
  updateRole?(
    orgId: string,
    roleId: string,
    data: { name?: string; slug?: string; description?: string | null; color?: string; permissions?: string[] }
  ): Promise<OrgRole | null>;
  deleteRole?(orgId: string, roleId: string): Promise<void>;
  listActivityLogs?(
    orgId: string,
    filters?: { action?: string; search?: string },
    pagination?: PaginationOptions
  ): Promise<PaginatedResult<OrgActivityLog>>;
  createActivityLog?(data: Omit<OrgActivityLog, "id" | "createdAt">): Promise<OrgActivityLog>;
}

export interface MemberRepo {
  findById(id: string): Promise<Member | null>;
  findByOrgAndUser(orgId: string, userId: string): Promise<Member | null>;
  findOrgIdsForUser(userId: string): Promise<string[]>;
  findManyByOrg(
    orgId: string,
    filters?: { search?: string; department?: string; role?: string },
    pagination?: PaginationOptions
  ): Promise<PaginatedResult<Member>>;
  create(data: Omit<Member, "id" | "createdAt" | "updatedAt">): Promise<Member>;
  updateRole(memberId: string, role: string): Promise<Member>;
  delete(id: string): Promise<void>;
  deleteByOrgAndUser?(orgId: string, userId: string): Promise<void>;
}

export interface OrgInviteRepo {
  findById(id: string): Promise<OrgMemberInvite | null>;
  findPendingByOrgAndUser(orgId: string, userId: string): Promise<OrgMemberInvite | null>;
  findByOrg(orgId: string, status?: OrgMemberInviteStatus): Promise<OrgMemberInvite[]>;
  create(data: Omit<OrgMemberInvite, "id" | "createdAt" | "respondedAt">): Promise<OrgMemberInvite>;
  updateStatus(id: string, status: OrgMemberInviteStatus): Promise<OrgMemberInvite>;
  delete(id: string): Promise<void>;
  deleteRejectedByOrgAndUser?(orgId: string, userId: string): Promise<void>;
}

export interface NotificationRepo {
  findById(id: string): Promise<Notification | null>;
  findByUser(
    userId: string,
    filters?: {
      type?: NotificationType;
      filter?: "all" | "invites" | "general";
    },
    pagination?: PaginationOptions
  ): Promise<PaginatedResult<Notification>>;
  create(data: Omit<Notification, "id" | "createdAt">): Promise<Notification>;
  createMany(
    data: Array<Omit<Notification, "id" | "createdAt">>
  ): Promise<Notification[]>;
  markRead(id: string, userId: string): Promise<void>;
  markAllRead(userId: string): Promise<number>;
  delete(id: string, userId: string): Promise<void>;
  deleteOldNotifications(userId: string, olderThanDays: number): Promise<number>;
  deleteByEventAndTeam(
    eventId: string,
    teamId: string,
    type: NotificationType
  ): Promise<number>;
  deleteByInviteId?(inviteId: string): Promise<number>;
  markReadByInviteId?(inviteId: string, userId: string, inviteStatus?: "pending" | "approved" | "rejected"): Promise<void>;
  markOrgInvitesReadByOrgAndUser?(userId: string, orgId: string, excludeNotificationId?: string): Promise<void>;
  countUnread(userId: string): Promise<number>;
}

export interface ProfileRepo {
  findByUserId(userId: string): Promise<Profile | null>;
  findByCklId(cklId: string): Promise<Profile | null>;
  findByEmail(email: string): Promise<Profile | null>;
  create(data: Omit<Profile, "createdAt" | "updatedAt">): Promise<Profile>;
  update(userId: string, data: Partial<Profile>): Promise<Profile>;
  updateAvatar(userId: string, avatarKey: string): Promise<string>;
  searchColleges(query: string, limit?: number): Promise<College[]>;
}

export interface PaymentRepo {
  findById(id: string): Promise<Payment | null>;
  findByOrderReference(orderReference: string): Promise<Payment | null>;
  getMerchantSettings(): Promise<MerchantSettings>;
  create(data: Omit<Payment, "id" | "createdAt" | "updatedAt">): Promise<Payment>;
  updateStatus(
    id: string,
    status: PaymentStatus,
    transactionId?: string
  ): Promise<Payment>;
}

export interface UnitOfWork {
  eventRepo: EventRepo;
  ticketRepo: TicketRepo;
  registrationRepo: RegistrationRepo;
  teamRepo: TeamRepo;
  notificationRepo: NotificationRepo;
}

export interface TransactionRunner {
  run<T>(fn: (uow: UnitOfWork) => Promise<T>): Promise<T>;
}

export interface AdminRepo {
  isSuperAdmin(userId: string): Promise<boolean>;
  logAudit(entry: {
    adminUserId: string | null;
    action: string;
    targetOrgId?: string | null;
  }): Promise<void>;
  addPlatformAdmin(userId: string): Promise<void>;
}
