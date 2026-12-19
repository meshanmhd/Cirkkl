export type UserRole = "member" | "organisation" | "attendee" | "organiser";

export interface AuthUser {
  id: string;
  email?: string | null;
  name?: string;
  role: UserRole;
  qrCode?: string | null;
  avatarUrl?: string | null;
}

export interface OrgStatus {
  id?: string;
  name?: string;
  isApproved: boolean;
  isOtpVerified: boolean;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginOutput {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  token?: string;
  user?: AuthUser;
  orgStatus?: OrgStatus | null;
}

export interface SignupInput {
  email: string;
  password: string;
  name: string;
  role?: UserRole;
  orgName?: string;
}

export interface SignupOutput {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  user?: AuthUser;
  requiresEmailVerification: boolean;
}

export interface RefreshOutput {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface LogoutOutput {
  success: boolean;
}

export interface MeOutput {
  userId: string;
  email?: string | null;
  role: UserRole;
  org?: {
    name?: string;
    logoUrl?: string | null;
    bannerUrl?: string | null;
    isOtpVerified: boolean;
    isApproved: boolean;
  };
  user?: {
    id: string;
    email?: string | null;
    name?: string;
    avatarUrl?: string | null;
    role: UserRole;
    qrCode?: string | null;
  };
}

export type EventStatus = "draft" | "published" | "cancelled" | "completed";
export type EventVisibility = "public" | "unlisted" | "private";
export type EventPriceType = "free" | "paid";
export type LocationType = "physical" | "online" | "hybrid";

export interface Speaker {
  id: string;
  name: string;
  subtext?: string | null;
  imageUrl?: string | null;
}

export interface CustomField {
  id: string;
  label: string;
  type: string;
  required: boolean;
  options?: string | null;
}

export interface TicketType {
  id?: string | null;
  name: string;
  price: number;
  quantity?: number | null;
  unlimited: boolean;
  hasRegistrationsOrPayments?: boolean;
}

export interface EventHost {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

export interface EventSummary {
  id: string;
  title: string;
  slug: string;
  tagline?: string | null;
  category: string;
  organizer: string;
  organizerLogoUrl?: string | null;
  organizerBannerUrl?: string | null;
  image: string;
  posterImage?: string | null;
  date: string;
  time?: string | null;
  endDate?: string | null;
  endTime?: string | null;
  location: string;
  locationType: LocationType;
  price: EventPriceType;
  priceAmount?: number | null;
  status: EventStatus;
  featured: boolean;
  visibility?: EventVisibility;
  createdAt?: string;
}

export interface EventDetail extends EventSummary {
  description?: string | null;
  tags: string[];
  venue?: string | null;
  locationLink?: string | null;
  city?: string | null;
  meetingLink?: string | null;
  platform?: string | null;
  seats?: number | null;
  seatsAvailable?: number | null;
  approvalRequired: boolean;
  registrationDeadline?: string | null;
  registrationEndTime?: string | null;
  cancellationPolicy?: string | null;
  refundPolicy?: string | null;
  photographyPolicy?: string | null;
  visibility: EventVisibility;
  isTeamEvent: boolean;
  teamMinSize: number;
  teamMaxSize: number;
  customFields: CustomField[];
  speakers: Speaker[];
  hosts: EventHost[];
  ticketTypes: TicketType[];
  totalRegistrations: number;
  isFull: boolean;
  organisationId?: string;
}

export interface ListEventsInput {
  search?: string;
  category?: string;
  timeFilter?: "upcoming" | "past" | "all";
  cursor?: string;
  limit?: number;
}

export interface ListEventsOutput {
  items: EventSummary[];
  nextCursor: string | null;
}

export type RegistrationStatus = "pending" | "approved" | "rejected" | "cancelled" | "attended";

export interface TeamMateInput {
  id: string;
  name: string;
  cklId?: string;
}

export interface RegisterForEventInput {
  eventId: string;
  fieldValues?: Record<string, string>;
  transactionId?: string | null;
  ticketTierId?: string | null;
  paymentProofKey?: string | null;
  isTeamEvent?: boolean;
  teamName?: string;
  teamMates?: TeamMateInput[];
}

export interface RegisterForEventOutput {
  registrationId: string;
  status: RegistrationStatus;
  ticketCode: string;
}

export interface UserTicketItem {
  ticketCode: string;
  eventId: string;
  eventTitle: string;
  status: RegistrationStatus;
  startDate?: string | null;
  endDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  dateStr?: string | null;
  createdAt?: string | null;
}

export interface MyTicketsOutput {
  tickets: UserTicketItem[];
}

export interface MyRegistration {
  id: string;
  status: RegistrationStatus;
  attended: boolean;
  ticketCode: string;
  teamId?: string | null;
  ticketTierId?: string | null;
}

export interface GetMineRegistrationOutput {
  registration: MyRegistration | null;
}

export interface UserProfile {
  id: string;
  email: string;
  role: UserRole;
  fullName?: string | null;
  cklId?: string | null;
  college?: string | null;
  branch?: string | null;
  academicYear?: string | null;
  phoneNumber?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  country?: string | null;
  state?: string | null;
  city?: string | null;
  pincode?: string | null;
  admissionYear?: string | null;
  graduationYear?: string | null;
  alternateEmail?: string | null;
  whatsapp?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  isProfileCompleted: boolean;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  bio?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface GetProfileOutput {
  profile: UserProfile;
}

export interface UpdateProfileInput {
  fullName?: string;
  college?: string;
  branch?: string;
  academicYear?: string;
  phoneNumber?: string;
  gender?: string;
  dateOfBirth?: string;
  country?: string;
  state?: string;
  city?: string;
  pincode?: string;
  admissionYear?: string;
  graduationYear?: string;
  alternateEmail?: string;
  whatsapp?: string;
  bannerKey?: string;
  bannerUrl?: string | null;
  linkedinUrl?: string;
  githubUrl?: string;
  bio?: string;
}

export interface UpdateProfileOutput {
  profile: UserProfile;
}

export interface ManagedEventItem {
  id: string;
  title: string;
  slug: string;
  date: string | null;
  startDate?: string | null;
  endDate?: string | null;
  time?: string | null;
  endTime?: string | null;
  category: string | null;
  status: EventStatus;
  visibility: EventVisibility | null;
  price: EventPriceType | null;
  organisationId: string;
  organisationName: string;
  role: "manager" | "volunteer" | "viewer";
}

export interface ListManagedEventsOutput {
  items: ManagedEventItem[];
}

export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
  message?: string;
}
