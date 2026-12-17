import { z } from "zod";
import { Operation, PaginationMetaSchema, PaginationQuerySchema } from "./common";
import { RegistrationStatusSchema } from "./registrations";

export const OrgEventRegistrationItemSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  userName: z.string(),
  userEmail: z.string().nullable().optional().default(""),
  userPhone: z.string().nullable().optional(),
  cklId: z.string().nullable().optional(),
  status: RegistrationStatusSchema,
  attended: z.boolean().default(false),
  ticketCode: z.string(),
  ticketName: z.string().nullable().optional(),
  ticketPrice: z.number().nullable().optional(),
  isTeam: z.boolean(),
  teamId: z.string().uuid().nullable().optional(),
  teamName: z.string().nullable().optional(),
  teamLeaderId: z.string().uuid().nullable().optional(),
  teamMembers: z.array(
    z.object({
      id: z.string().uuid(),
      userId: z.string().uuid(),
      name: z.string(),
      email: z.string().nullable().optional().default(""),
      status: z.string(),
      cklId: z.string().nullable().optional(),
    })
  ).default([]),
  fieldValues: z.record(z.string(), z.any()).default({}),
  paymentProofUrl: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type OrgEventRegistrationItem = z.infer<typeof OrgEventRegistrationItemSchema>;

export const GetOrgEventRegistrationsInputSchema = PaginationQuerySchema.extend({
  eventId: z.string(),
  status: RegistrationStatusSchema.optional(),
  search: z.string().optional(),
});
export type GetOrgEventRegistrationsInput = z.infer<typeof GetOrgEventRegistrationsInputSchema>;

export const GetOrgEventRegistrationsOutputSchema = z.object({
  items: z.array(OrgEventRegistrationItemSchema),
  meta: PaginationMetaSchema,
});
export type GetOrgEventRegistrationsOutput = z.infer<typeof GetOrgEventRegistrationsOutputSchema>;

export const ApproveRegistrationInputSchema = z.object({
  eventId: z.string().uuid(),
  registrationId: z.string().uuid(),
});
export type ApproveRegistrationInput = z.infer<typeof ApproveRegistrationInputSchema>;

export const ApproveRegistrationOutputSchema = z.object({
  success: z.boolean(),
  registrationId: z.string().uuid(),
  status: z.literal("approved"),
});
export type ApproveRegistrationOutput = z.infer<typeof ApproveRegistrationOutputSchema>;

export const RejectRegistrationInputSchema = z.object({
  eventId: z.string().uuid(),
  registrationId: z.string().uuid(),
});
export type RejectRegistrationInput = z.infer<typeof RejectRegistrationInputSchema>;

export const RejectRegistrationOutputSchema = z.object({
  success: z.boolean(),
  registrationId: z.string().uuid(),
  status: z.literal("rejected"),
});
export type RejectRegistrationOutput = z.infer<typeof RejectRegistrationOutputSchema>;

export const CancelRegistrationInputSchema = z.object({
  eventId: z.string().uuid(),
  registrationId: z.string().uuid(),
});
export type CancelRegistrationInput = z.infer<typeof CancelRegistrationInputSchema>;

export const CancelRegistrationOutputSchema = z.object({
  success: z.boolean(),
  registrationId: z.string().uuid(),
  status: z.literal("cancelled"),
});
export type CancelRegistrationOutput = z.infer<typeof CancelRegistrationOutputSchema>;

export const ToggleAttendanceInputSchema = z.object({
  eventId: z.string().uuid(),
  registrationId: z.string().uuid(),
  attended: z.boolean(),
});
export type ToggleAttendanceInput = z.infer<typeof ToggleAttendanceInputSchema>;

export const ToggleAttendanceOutputSchema = z.object({
  success: z.boolean(),
  registrationId: z.string().uuid(),
  attended: z.boolean(),
});
export type ToggleAttendanceOutput = z.infer<typeof ToggleAttendanceOutputSchema>;

export const EventManagementRoleSchema = z.enum(["manager", "volunteer", "viewer"]);
export type EventManagementRole = z.infer<typeof EventManagementRoleSchema>;

export const EventAccessRoleSchema = z.enum(["owner", "manager", "volunteer", "viewer"]);
export type EventAccessRole = z.infer<typeof EventAccessRoleSchema>;

export const EventRoleMemberSchema = z.object({
  id: z.string().uuid(),
  eventId: z.string(),
  userId: z.string().uuid(),
  name: z.string(),
  email: z.string().nullable().optional().default(""),
  role: EventManagementRoleSchema,
});
export type EventRoleMember = z.infer<typeof EventRoleMemberSchema>;

export const AvailableOrgMemberSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  name: z.string(),
  email: z.string().nullable().optional().default(""),
  role: z.string(),
  department: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
});
export type AvailableOrgMember = z.infer<typeof AvailableOrgMemberSchema>;

export const GetEventRolesInputSchema = z.object({
  eventId: z.string(),
});
export type GetEventRolesInput = z.infer<typeof GetEventRolesInputSchema>;

export const GetEventRolesOutputSchema = z.object({
  roles: z.array(EventRoleMemberSchema),
  availableMembers: z.array(AvailableOrgMemberSchema),
  orgAdmin: z
    .object({
      id: z.string(),
      name: z.string(),
      email: z.string().nullable().optional().default(""),
      role: z.literal("admin"),
    })
    .optional(),
});
export type GetEventRolesOutput = z.infer<typeof GetEventRolesOutputSchema>;

export const CreateEventRoleInputSchema = z.object({
  eventId: z.string().uuid(),
  userId: z.string().uuid(),
  role: EventManagementRoleSchema,
});
export type CreateEventRoleInput = z.infer<typeof CreateEventRoleInputSchema>;

export const CreateEventRoleOutputSchema = z.object({
  roleId: z.string().uuid(),
  eventId: z.string().uuid(),
  userId: z.string().uuid(),
  role: z.string(),
});
export type CreateEventRoleOutput = z.infer<typeof CreateEventRoleOutputSchema>;

export const DeleteEventRoleInputSchema = z.object({
  eventId: z.string().uuid(),
  roleId: z.string().uuid(),
});
export type DeleteEventRoleInput = z.infer<typeof DeleteEventRoleInputSchema>;

export const DeleteEventRoleOutputSchema = z.object({
  success: z.boolean(),
});
export type DeleteEventRoleOutput = z.infer<typeof DeleteEventRoleOutputSchema>;

export const OrgAboutSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  email: z.string().nullable().optional().default(""),
  logoUrl: z.string().nullable().optional(),
  bannerUrl: z.string().nullable().optional(),
  tagline: z.string().max(120, "Tagline must be 120 characters or less").nullable().optional(),
  description: z.string().max(1500, "Description must be 1500 characters or less").nullable().optional(),
  category: z.string().nullable().optional(),
  contactEmail: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  website: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  instagramUrl: z.string().nullable().optional(),
  linkedinUrl: z.string().nullable().optional(),
  facebookUrl: z.string().nullable().optional(),
  youtubeUrl: z.string().nullable().optional(),
  githubUrl: z.string().nullable().optional(),
  mission: z.string().nullable().optional(),
  vision: z.string().nullable().optional(),
});
export type OrgAbout = z.infer<typeof OrgAboutSchema>;

export const GetOrgAboutInputSchema = z.object({});
export type GetOrgAboutInput = z.infer<typeof GetOrgAboutInputSchema>;

export const GetOrgAboutOutputSchema = z.object({
  about: OrgAboutSchema,
});
export type GetOrgAboutOutput = z.infer<typeof GetOrgAboutOutputSchema>;

export const UpdateOrgAboutInputSchema = z.object({
  name: z.string().min(1).optional(),
  logoKey: z.string().nullable().optional(),
  bannerKey: z.string().nullable().optional(),
  logoUrl: z.string().nullable().optional(),
  bannerUrl: z.string().nullable().optional(),
  tagline: z.string().max(120, "Tagline must be 120 characters or less").nullable().optional(),
  description: z.string().max(1500, "Description must be 1500 characters or less").nullable().optional(),
  category: z.string().nullable().optional(),
  contactEmail: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  website: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  instagramUrl: z.string().nullable().optional(),
  linkedinUrl: z.string().nullable().optional(),
  facebookUrl: z.string().nullable().optional(),
  youtubeUrl: z.string().nullable().optional(),
  githubUrl: z.string().nullable().optional(),
  mission: z.string().nullable().optional(),
  vision: z.string().nullable().optional(),
});
export type UpdateOrgAboutInput = z.infer<typeof UpdateOrgAboutInputSchema>;

export const UpdateOrgAboutOutputSchema = z.object({
  about: OrgAboutSchema,
});
export type UpdateOrgAboutOutput = z.infer<typeof UpdateOrgAboutOutputSchema>;

export const OrgMemberItemSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  name: z.string(),
  email: z.string().nullable().optional().default(""),
  role: z.string(),
  department: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  cklId: z.string().nullable().optional(),
  college: z.string().nullable().optional(),
  academicYear: z.string().nullable().optional(),
  phoneNumber: z.string().nullable().optional(),
  linkedinUrl: z.string().nullable().optional(),
  githubUrl: z.string().nullable().optional(),
  bio: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type OrgMemberItem = z.infer<typeof OrgMemberItemSchema>;

export const ListMembersInputSchema = PaginationQuerySchema.extend({
  search: z.string().optional(),
  department: z.string().optional(),
  role: z.string().optional(),
});
export type ListMembersInput = z.infer<typeof ListMembersInputSchema>;

export const ListMembersOutputSchema = z.object({
  items: z.array(OrgMemberItemSchema),
  meta: PaginationMetaSchema,
});
export type ListMembersOutput = z.infer<typeof ListMembersOutputSchema>;

export const UpdateMemberRoleInputSchema = z.object({
  memberId: z.string().uuid(),
  role: z.string(),
});
export type UpdateMemberRoleInput = z.infer<typeof UpdateMemberRoleInputSchema>;

export const UpdateMemberRoleOutputSchema = z.object({
  success: z.boolean(),
  memberId: z.string().uuid(),
  role: z.string(),
});
export type UpdateMemberRoleOutput = z.infer<typeof UpdateMemberRoleOutputSchema>;

export const RemoveMemberInputSchema = z.object({
  memberId: z.string().uuid(),
});
export type RemoveMemberInput = z.infer<typeof RemoveMemberInputSchema>;

export const RemoveMemberOutputSchema = z.object({
  success: z.boolean(),
  memberId: z.string().uuid(),
});
export type RemoveMemberOutput = z.infer<typeof RemoveMemberOutputSchema>;

export const OrgMemberInviteRoleSchema = z.enum(["ceo", "lead", "co-lead", "member"]);
export type OrgMemberInviteRole = z.infer<typeof OrgMemberInviteRoleSchema>;

export const OrgMemberInviteStatusSchema = z.enum(["pending", "approved", "rejected"]);
export type OrgMemberInviteStatus = z.infer<typeof OrgMemberInviteStatusSchema>;

export const LookupMemberCandidateInputSchema = z.object({
  identifier: z.string().trim().min(1),
});
export type LookupMemberCandidateInput = z.infer<typeof LookupMemberCandidateInputSchema>;

export const MemberInviteCandidateSchema = z.object({
  userId: z.string().uuid(),
  name: z.string(),
  email: z.string(),
  cklId: z.string().nullable().optional(),
  college: z.string().nullable().optional(),
  department: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  alreadyMember: z.boolean(),
  invitePending: z.boolean(),
});
export type MemberInviteCandidate = z.infer<typeof MemberInviteCandidateSchema>;

export const LookupMemberCandidateOutputSchema = z.object({
  found: z.boolean(),
  candidate: MemberInviteCandidateSchema.nullable(),
});
export type LookupMemberCandidateOutput = z.infer<typeof LookupMemberCandidateOutputSchema>;

export const InviteOrgMemberInputSchema = z.object({
  identifier: z.string().trim().min(1),
  role: OrgMemberInviteRoleSchema.default("member"),
  department: z.string().trim().max(80).nullable().optional(),
});
export type InviteOrgMemberInput = z.infer<typeof InviteOrgMemberInputSchema>;

export const OrgMemberInviteItemSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  userId: z.string().uuid(),
  name: z.string(),
  email: z.string(),
  cklId: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  role: z.string(),
  department: z.string().nullable().optional(),
  status: OrgMemberInviteStatusSchema,
  createdAt: z.string(),
});
export type OrgMemberInviteItem = z.infer<typeof OrgMemberInviteItemSchema>;

export const InviteOrgMemberOutputSchema = z.object({
  invite: OrgMemberInviteItemSchema,
});
export type InviteOrgMemberOutput = z.infer<typeof InviteOrgMemberOutputSchema>;

export const ListOrgMemberInvitesInputSchema = z.object({});
export type ListOrgMemberInvitesInput = z.infer<typeof ListOrgMemberInvitesInputSchema>;

export const ListOrgMemberInvitesOutputSchema = z.object({
  items: z.array(OrgMemberInviteItemSchema),
});
export type ListOrgMemberInvitesOutput = z.infer<typeof ListOrgMemberInvitesOutputSchema>;

export const CancelOrgMemberInviteInputSchema = z.object({
  inviteId: z.string().uuid(),
});
export type CancelOrgMemberInviteInput = z.infer<typeof CancelOrgMemberInviteInputSchema>;

export const CancelOrgMemberInviteOutputSchema = z.object({
  success: z.boolean(),
});
export type CancelOrgMemberInviteOutput = z.infer<typeof CancelOrgMemberInviteOutputSchema>;

export const RespondOrgInviteInputSchema = z.object({
  inviteId: z.string().uuid(),
});
export type RespondOrgInviteInput = z.infer<typeof RespondOrgInviteInputSchema>;

export const AcceptOrgInviteOutputSchema = z.object({
  success: z.boolean(),
  orgId: z.string().uuid(),
  orgName: z.string(),
  role: z.string(),
});
export type AcceptOrgInviteOutput = z.infer<typeof AcceptOrgInviteOutputSchema>;

export const DeclineOrgInviteOutputSchema = z.object({
  success: z.boolean(),
});
export type DeclineOrgInviteOutput = z.infer<typeof DeclineOrgInviteOutputSchema>;

export const ScanAttendanceInputSchema = z.object({
  eventId: z.string().uuid(),
  ticketCode: z.string(),
});
export type ScanAttendanceInput = z.infer<typeof ScanAttendanceInputSchema>;

export const ScanAttendanceOutputSchema = z.object({
  registrationId: z.string().uuid(),
  ticketCode: z.string(),
  attended: z.boolean(),
  ticketTitle: z.string().nullable().optional(),
  registeredAt: z.string(),
  participant: z.object({
    id: z.string().uuid(),
    name: z.string(),
    email: z.string(),
    cklId: z.string().nullable().optional(),
    college: z.string().nullable().optional(),
  }),
});
export type ScanAttendanceOutput = z.infer<typeof ScanAttendanceOutputSchema>;

export const ConfirmAttendanceInputSchema = z.object({
  eventId: z.string().uuid(),
  registrationId: z.string().uuid(),
});
export type ConfirmAttendanceInput = z.infer<typeof ConfirmAttendanceInputSchema>;

export const ConfirmAttendanceOutputSchema = z.object({
  success: z.boolean(),
  registrationId: z.string().uuid(),
  attended: z.literal(true),
  attendedAt: z.string(),
});
export type ConfirmAttendanceOutput = z.infer<typeof ConfirmAttendanceOutputSchema>;

export const getOrgEventRegistrationsOperation: Operation<typeof GetOrgEventRegistrationsInputSchema, typeof GetOrgEventRegistrationsOutputSchema> = {
  name: "org.getEventRegistrations",
  method: "GET",
  path: "/api/v1/org/events/:eventId/registrations",
  auth: "org",
  input: GetOrgEventRegistrationsInputSchema,
  output: GetOrgEventRegistrationsOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const approveRegistrationOperation: Operation<typeof ApproveRegistrationInputSchema, typeof ApproveRegistrationOutputSchema> = {
  name: "org.approveRegistration",
  method: "POST",
  path: "/api/v1/org/events/:eventId/registrations/:registrationId/approve",
  auth: "org",
  input: ApproveRegistrationInputSchema,
  output: ApproveRegistrationOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const rejectRegistrationOperation: Operation<typeof RejectRegistrationInputSchema, typeof RejectRegistrationOutputSchema> = {
  name: "org.rejectRegistration",
  method: "POST",
  path: "/api/v1/org/events/:eventId/registrations/:registrationId/reject",
  auth: "org",
  input: RejectRegistrationInputSchema,
  output: RejectRegistrationOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const cancelRegistrationOperation: Operation<typeof CancelRegistrationInputSchema, typeof CancelRegistrationOutputSchema> = {
  name: "org.cancelRegistration",
  method: "POST",
  path: "/api/v1/org/events/:eventId/registrations/:registrationId/cancel",
  auth: "org",
  input: CancelRegistrationInputSchema,
  output: CancelRegistrationOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const toggleAttendanceOperation: Operation<typeof ToggleAttendanceInputSchema, typeof ToggleAttendanceOutputSchema> = {
  name: "org.toggleAttendance",
  method: "PATCH",
  path: "/api/v1/org/events/:eventId/registrations/:registrationId/attendance",
  auth: "org",
  input: ToggleAttendanceInputSchema,
  output: ToggleAttendanceOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const getEventRolesOperation: Operation<typeof GetEventRolesInputSchema, typeof GetEventRolesOutputSchema> = {
  name: "org.getEventRoles",
  method: "GET",
  path: "/api/v1/org/events/:eventId/roles",
  auth: "org",
  input: GetEventRolesInputSchema,
  output: GetEventRolesOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const createEventRoleOperation: Operation<typeof CreateEventRoleInputSchema, typeof CreateEventRoleOutputSchema> = {
  name: "org.createEventRole",
  method: "POST",
  path: "/api/v1/org/events/:eventId/roles",
  auth: "org",
  input: CreateEventRoleInputSchema,
  output: CreateEventRoleOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "CONFLICT", "INTERNAL_SERVER_ERROR"],
};

export const deleteEventRoleOperation: Operation<typeof DeleteEventRoleInputSchema, typeof DeleteEventRoleOutputSchema> = {
  name: "org.deleteEventRole",
  method: "DELETE",
  path: "/api/v1/org/events/:eventId/roles/:roleId",
  auth: "org",
  input: DeleteEventRoleInputSchema,
  output: DeleteEventRoleOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const listMembersOperation: Operation<typeof ListMembersInputSchema, typeof ListMembersOutputSchema> = {
  name: "org.listMembers",
  method: "GET",
  path: "/api/v1/org/members",
  auth: "org",
  input: ListMembersInputSchema,
  output: ListMembersOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "INTERNAL_SERVER_ERROR"],
};

export const updateMemberRoleOperation: Operation<typeof UpdateMemberRoleInputSchema, typeof UpdateMemberRoleOutputSchema> = {
  name: "org.updateMemberRole",
  method: "PATCH",
  path: "/api/v1/org/members/:memberId/role",
  auth: "org",
  input: UpdateMemberRoleInputSchema,
  output: UpdateMemberRoleOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const removeMemberOperation: Operation<typeof RemoveMemberInputSchema, typeof RemoveMemberOutputSchema> = {
  name: "org.removeMember",
  method: "DELETE",
  path: "/api/v1/org/members/:memberId",
  auth: "org",
  input: RemoveMemberInputSchema,
  output: RemoveMemberOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const scanAttendanceOperation: Operation<typeof ScanAttendanceInputSchema, typeof ScanAttendanceOutputSchema> = {
  name: "org.scanAttendance",
  method: "POST",
  path: "/api/v1/org/events/:eventId/attendance/scan",
  auth: "org",
  input: ScanAttendanceInputSchema,
  output: ScanAttendanceOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const confirmAttendanceOperation: Operation<typeof ConfirmAttendanceInputSchema, typeof ConfirmAttendanceOutputSchema> = {
  name: "org.confirmAttendance",
  method: "POST",
  path: "/api/v1/org/events/:eventId/attendance/confirm",
  auth: "org",
  input: ConfirmAttendanceInputSchema,
  output: ConfirmAttendanceOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const getOrgAboutOperation: Operation<typeof GetOrgAboutInputSchema, typeof GetOrgAboutOutputSchema> = {
  name: "org.getAbout",
  method: "GET",
  path: "/api/v1/org/about",
  auth: "org",
  input: GetOrgAboutInputSchema,
  output: GetOrgAboutOutputSchema,
  errorCodes: ["UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const updateOrgAboutOperation: Operation<typeof UpdateOrgAboutInputSchema, typeof UpdateOrgAboutOutputSchema> = {
  name: "org.updateAbout",
  method: "PUT",
  path: "/api/v1/org/about",
  auth: "org",
  input: UpdateOrgAboutInputSchema,
  output: UpdateOrgAboutOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const lookupMemberCandidateOperation: Operation<
  typeof LookupMemberCandidateInputSchema,
  typeof LookupMemberCandidateOutputSchema
> = {
  name: "org.lookupMemberCandidate",
  method: "GET",
  path: "/api/v1/org/members/lookup",
  auth: "org",
  input: LookupMemberCandidateInputSchema,
  output: LookupMemberCandidateOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "INTERNAL_SERVER_ERROR"],
};

export const inviteOrgMemberOperation: Operation<
  typeof InviteOrgMemberInputSchema,
  typeof InviteOrgMemberOutputSchema
> = {
  name: "org.inviteMember",
  method: "POST",
  path: "/api/v1/org/members/invite",
  auth: "org",
  input: InviteOrgMemberInputSchema,
  output: InviteOrgMemberOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "CONFLICT", "INTERNAL_SERVER_ERROR"],
};

export const listOrgMemberInvitesOperation: Operation<
  typeof ListOrgMemberInvitesInputSchema,
  typeof ListOrgMemberInvitesOutputSchema
> = {
  name: "org.listMemberInvites",
  method: "GET",
  path: "/api/v1/org/members/invites",
  auth: "org",
  input: ListOrgMemberInvitesInputSchema,
  output: ListOrgMemberInvitesOutputSchema,
  errorCodes: ["UNAUTHORIZED", "FORBIDDEN", "INTERNAL_SERVER_ERROR"],
};

export const cancelOrgMemberInviteOperation: Operation<
  typeof CancelOrgMemberInviteInputSchema,
  typeof CancelOrgMemberInviteOutputSchema
> = {
  name: "org.cancelMemberInvite",
  method: "DELETE",
  path: "/api/v1/org/members/invites/:inviteId",
  auth: "org",
  input: CancelOrgMemberInviteInputSchema,
  output: CancelOrgMemberInviteOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const acceptOrgInviteOperation: Operation<
  typeof RespondOrgInviteInputSchema,
  typeof AcceptOrgInviteOutputSchema
> = {
  name: "org.acceptInvite",
  method: "POST",
  path: "/api/v1/org/invites/:inviteId/accept",
  auth: "user",
  input: RespondOrgInviteInputSchema,
  output: AcceptOrgInviteOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const declineOrgInviteOperation: Operation<
  typeof RespondOrgInviteInputSchema,
  typeof DeclineOrgInviteOutputSchema
> = {
  name: "org.declineInvite",
  method: "POST",
  path: "/api/v1/org/invites/:inviteId/decline",
  auth: "user",
  input: RespondOrgInviteInputSchema,
  output: DeclineOrgInviteOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "INTERNAL_SERVER_ERROR"],
};

export const PublicCommunityItemSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  logoUrl: z.string().nullable().optional(),
  bannerUrl: z.string().nullable().optional(),
  tagline: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  memberCount: z.number().int().min(0),
  eventCount: z.number().int().min(0),
  cklVerified: z.boolean().default(false),
  createdAt: z.string(),
});
export type PublicCommunityItem = z.infer<typeof PublicCommunityItemSchema>;

export const ListCommunitiesInputSchema = PaginationQuerySchema.extend({
  search: z.string().optional(),
  category: z.string().optional(),
  verifiedFilter: z.enum(["all", "verified", "independent", "joined"]).default("all"),
  sort: z.enum(["popular", "recent", "alphabetical"]).default("popular"),
  limit: z.coerce.number().int().min(1).max(100).default(24),
});
export type ListCommunitiesInput = z.infer<typeof ListCommunitiesInputSchema>;

export const ListCommunitiesOutputSchema = z.object({
  items: z.array(PublicCommunityItemSchema),
  meta: PaginationMetaSchema,
});
export type ListCommunitiesOutput = z.infer<typeof ListCommunitiesOutputSchema>;

export const listCommunitiesOperation: Operation<
  typeof ListCommunitiesInputSchema,
  typeof ListCommunitiesOutputSchema
> = {
  name: "communities.list",
  method: "GET",
  path: "/api/v1/communities",
  auth: "public",
  input: ListCommunitiesInputSchema,
  output: ListCommunitiesOutputSchema,
  errorCodes: ["BAD_REQUEST", "INTERNAL_SERVER_ERROR"],
};

export const MyCommunityItemSchema = PublicCommunityItemSchema.extend({
  relation: z.enum(["joined", "managing"]),
  membershipRole: z.string(),
});
export type MyCommunityItem = z.infer<typeof MyCommunityItemSchema>;

export const ListMyCommunitiesInputSchema = PaginationQuerySchema.extend({
  relation: z.enum(["all", "joined", "managing"]).default("all"),
  search: z.string().optional(),
  category: z.string().optional(),
  sort: z.enum(["recent", "alphabetical", "popular", "events"]).default("recent"),
  limit: z.coerce.number().int().min(1).max(100).default(24),
});
export type ListMyCommunitiesInput = z.infer<typeof ListMyCommunitiesInputSchema>;

export const ListMyCommunitiesOutputSchema = z.object({
  items: z.array(MyCommunityItemSchema),
  meta: PaginationMetaSchema,
});
export type ListMyCommunitiesOutput = z.infer<typeof ListMyCommunitiesOutputSchema>;

export const listMyCommunitiesOperation: Operation<
  typeof ListMyCommunitiesInputSchema,
  typeof ListMyCommunitiesOutputSchema
> = {
  name: "communities.mine",
  method: "GET",
  path: "/api/v1/communities/mine",
  auth: "user",
  input: ListMyCommunitiesInputSchema,
  output: ListMyCommunitiesOutputSchema,
  errorCodes: ["BAD_REQUEST", "UNAUTHORIZED", "INTERNAL_SERVER_ERROR"],
};

export const CommunityDetailSchema = PublicCommunityItemSchema.extend({
  contactEmail: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  website: z.string().nullable().optional(),
  instagramUrl: z.string().nullable().optional(),
  linkedinUrl: z.string().nullable().optional(),
  facebookUrl: z.string().nullable().optional(),
  youtubeUrl: z.string().nullable().optional(),
  githubUrl: z.string().nullable().optional(),
  mission: z.string().nullable().optional(),
  vision: z.string().nullable().optional(),
  isMember: z.boolean().default(false),
  membershipRole: z.string().nullable().optional(),
});
export type CommunityDetail = z.infer<typeof CommunityDetailSchema>;

export const CommunityEventItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  slug: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  organizer: z.string().nullable().optional(),
  organizerLogoUrl: z.string().nullable().optional(),
  organizerBannerUrl: z.string().nullable().optional(),
  image: z.string().nullable().optional(),
  posterImage: z.string().nullable().optional(),
  date: z.string().nullable().optional(),
  time: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  locationType: z.string().nullable().optional(),
  price: z.union([z.number(), z.string()]).nullable().optional(),
  status: z.string().optional(),
  featured: z.boolean().optional(),
  visibility: z.string().nullable().optional(),
  createdAt: z.string().optional(),
});
export type CommunityEventItem = z.infer<typeof CommunityEventItemSchema>;

function isValidAnnouncementLink(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  return /^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?(\/[^\s]*)?$/i.test(trimmed);
}

export const AnnouncementItemSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  title: z.string(),
  body: z.string(),
  links: z.array(z.string()).default([]),
  isPinned: z.boolean().default(false),
  isEdited: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
});
export type AnnouncementItem = z.infer<typeof AnnouncementItemSchema>;

export const CreateAnnouncementInputSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(80, "Title must be 80 characters or fewer"),
  body: z.string().trim().min(1, "Description is required").max(500, "Description must be 500 characters or fewer"),
  links: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .refine(isValidAnnouncementLink, "Please enter a valid URL (e.g. https://example.com)")
    )
    .max(2, "You can attach at most 2 links")
    .default([]),
  isPinned: z.boolean().default(false),
});
export type CreateAnnouncementInput = z.infer<typeof CreateAnnouncementInputSchema>;

export const UpdateAnnouncementInputSchema = CreateAnnouncementInputSchema;
export type UpdateAnnouncementInput = CreateAnnouncementInput;

export const UpdateAnnouncementOutputSchema = z.object({
  announcement: AnnouncementItemSchema,
});
export type UpdateAnnouncementOutput = z.infer<typeof UpdateAnnouncementOutputSchema>;

export const ListAnnouncementsOutputSchema = z.object({
  items: z.array(AnnouncementItemSchema),
});
export type ListAnnouncementsOutput = z.infer<typeof ListAnnouncementsOutputSchema>;

export const CreateAnnouncementOutputSchema = z.object({
  announcement: AnnouncementItemSchema,
});
export type CreateAnnouncementOutput = z.infer<typeof CreateAnnouncementOutputSchema>;

export const DeleteAnnouncementOutputSchema = z.object({
  success: z.boolean(),
});
export type DeleteAnnouncementOutput = z.infer<typeof DeleteAnnouncementOutputSchema>;

export const CoreMemberItemSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  role: z.string(),
  bio: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  bannerUrl: z.string().nullable().optional(),
  linkedinUrl: z.string().nullable().optional(),
  githubUrl: z.string().nullable().optional(),
});
export type CoreMemberItem = z.infer<typeof CoreMemberItemSchema>;

export const GetCommunityDetailOutputSchema = z.object({
  community: CommunityDetailSchema,
  events: z.array(CommunityEventItemSchema),
  announcements: z.array(AnnouncementItemSchema).default([]),
  coreMembers: z.array(CoreMemberItemSchema).default([]),
});
export type GetCommunityDetailOutput = z.infer<typeof GetCommunityDetailOutputSchema>;

export const JoinCommunityOutputSchema = z.object({
  joined: z.boolean(),
  role: z.string().nullable().optional(),
});
export type JoinCommunityOutput = z.infer<typeof JoinCommunityOutputSchema>;
