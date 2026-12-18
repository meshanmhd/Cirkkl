import { describe, it, expect, beforeEach, vi } from "vitest";
import { createHmac } from "crypto";
import { createContainer } from "../src/container";
import { AuthService } from "../src/services/auth.service";
import { encryptOtp, decryptOtp, verifyLegacyHmac, getOtpSecret } from "../src/crypto";
import { validateProductionSecrets } from "../src/config/env";
import { createAuthRoutes } from "../src/routes/auth.routes";

function hasKeyRecursive(obj: unknown, key: string): boolean {
  if (!obj || typeof obj !== "object") return false;
  if (Object.prototype.hasOwnProperty.call(obj, key)) return true;
  for (const value of Object.values(obj)) {
    if (hasKeyRecursive(value, key)) return true;
  }
  return false;
}

describe("API Service Layer Tests", () => {
  let container: ReturnType<typeof createContainer>;

  beforeEach(() => {
    container = createContainer("memory");
  });

  describe("registerForEvent", () => {
    it("should register a solo attendee successfully", async () => {
      const { services, ports } = container;

      const event = await ports.eventRepo.create({
        organisationId: "org-1",
        title: "Test Tech Meetup",
        slug: "test-meetup",
        description: "A tech meetup",
        startDate: new Date(Date.now() + 86400000),
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const caller = { userId: "user-1", role: "attendee" as const };

      const res = await services.registrationService.registerForEvent(
        {
          eventId: event.id,
          isTeamEvent: false,
        },
        caller
      );

      expect(res.registrationId).toBeDefined();
      expect(res.status).toBe("approved");
      expect(res.ticketCode).toMatch(/^CRK-[A-Z0-9]+$/);

      const reg = await ports.registrationRepo.findById(res.registrationId);
      expect(reg).toBeDefined();
      expect(reg?.userId).toBe("user-1");
      expect(reg?.eventId).toBe(event.id);
    });

    it("should register a team and invite teammates", async () => {
      const { services, ports } = container;

      const event = await ports.eventRepo.create({
        organisationId: "org-1",
        title: "Hackathon",
        slug: "hackathon",
        description: "A team hackathon",
        startDate: new Date(Date.now() + 86400000),
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: true,
      });

      const caller = { userId: "leader-1", role: "attendee" as const };

      const res = await services.registrationService.registerForEvent(
        {
          eventId: event.id,
          isTeamEvent: true,
          teamName: "Code Warriors",
          teamMates: [{ id: "teammate-1", name: "Alice" }],
        },
        caller
      );

      expect(res.status).toBe("approved");

      const leaderReg = await ports.registrationRepo.findById(res.registrationId);
      expect(leaderReg?.teamId).toBeDefined();

      const members = await ports.teamRepo.findMembers(leaderReg!.teamId!);
      expect(members.length).toBe(1);
      expect(members[0].userId).toBe("teammate-1");
      expect(members[0].status).toBe("pending");

      const notifs = await ports.notificationRepo.findByUser("teammate-1");
      expect(notifs.items.length).toBe(1);
      expect(notifs.items[0].type).toBe("team_invite");
    });

    it("should allow re-registering when previous registration was rejected", async () => {
      const { services, ports } = container;

      const event = await ports.eventRepo.create({
        organisationId: "org-1",
        title: "Summit",
        slug: "summit",
        description: "A summit",
        startDate: new Date(Date.now() + 86400000),
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const initial = await ports.registrationRepo.create({
        eventId: event.id,
        userId: "user-re",
        ticketCode: "CRK-EXISTING",
        status: "rejected",
        attended: false,
        isTeam: false,
      });

      const caller = { userId: "user-re", role: "attendee" as const };

      const res = await services.registrationService.registerForEvent(
        {
          eventId: event.id,
          isTeamEvent: false,
        },
        caller
      );

      expect(res.registrationId).toBe(initial.id);
      expect(res.ticketCode).toBe("CRK-EXISTING");
      expect(res.status).toBe("approved");
    });

    it("should rollback transaction if error occurs during registration", async () => {
      const { services, ports } = container;

      const event = await ports.eventRepo.create({
        organisationId: "org-1",
        title: "Closed Conference",
        slug: "closed-conf",
        description: "Closed",
        startDate: new Date(Date.now() - 100000),
        registrationDeadline: new Date(Date.now() - 50000),
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const caller = { userId: "user-late", role: "attendee" as const };

      await expect(
        services.registrationService.registerForEvent(
          {
            eventId: event.id,
            isTeamEvent: false,
          },
          caller
        )
      ).rejects.toThrow("Registration for this event is closed");

      const reg = await ports.registrationRepo.findByUserAndEvent("user-late", event.id);
      expect(reg).toBeNull();
    });
  });

  describe("approve, reject, cancel registration", () => {
    it("should allow organisation owner to approve, reject and cancel a registration", async () => {
      const { services, ports } = container;

      const org = await ports.orgRepo.create({
        ownerId: "org-owner-1",
        name: "Acme Org",
        email: "org@acme.com",
        status: "approved",
        isOtpVerified: true,
      });

      const event = await ports.eventRepo.create({
        organisationId: org.id,
        title: "Keynote",
        slug: "keynote",
        description: "Keynote event",
        startDate: new Date(Date.now() + 86400000),
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: true,
        isTeamEvent: false,
      });

      const reg = await ports.registrationRepo.create({
        eventId: event.id,
        userId: "attendee-1",
        ticketCode: "CRK-TEST",
        status: "pending",
        attended: false,
        isTeam: false,
      });

      const orgCaller = {
        userId: org.ownerId,
        role: "organiser" as const,
        orgId: org.id,
        isOrgApproved: true,
      };

      const approvedRes = await services.orgService.approveRegistration(event.id, reg.id, orgCaller);
      expect(approvedRes.status).toBe("approved");

      let updated = await ports.registrationRepo.findById(reg.id);
      expect(updated?.status).toBe("approved");

      const rejectedRes = await services.orgService.rejectRegistration(event.id, reg.id, orgCaller);
      expect(rejectedRes.status).toBe("rejected");

      updated = await ports.registrationRepo.findById(reg.id);
      expect(updated?.status).toBe("rejected");

      const cancelledRes = await services.orgService.cancelRegistration(event.id, reg.id, orgCaller);
      expect(cancelledRes.status).toBe("cancelled");

      updated = await ports.registrationRepo.findById(reg.id);
      expect(updated?.status).toBe("cancelled");
    });
  });

  describe("attendance scan and confirm", () => {
    it("should scan ticket and confirm attendance", async () => {
      const { services, ports } = container;

      const org = await ports.orgRepo.create({
        ownerId: "org-scan-owner",
        name: "Scan Org",
        email: "scan@org.com",
        status: "approved",
        isOtpVerified: true,
      });

      const event = await ports.eventRepo.create({
        organisationId: org.id,
        title: "Live Concert",
        slug: "live-concert",
        description: "Music concert",
        startDate: new Date(),
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      await ports.profileRepo.create({
        userId: "attendee-scan",
        email: "user@scan.com",
        fullName: "Jane Doe",
        cklId: "CKL-9999",
        isProfileCompleted: true,
      });

      const reg = await ports.registrationRepo.create({
        eventId: event.id,
        userId: "attendee-scan",
        ticketCode: "CRK-SCAN-123",
        status: "approved",
        attended: false,
        isTeam: false,
      });

      const orgCaller = {
        userId: org.ownerId,
        role: "organiser" as const,
        orgId: org.id,
        isOrgApproved: true,
      };

      const scanResult = await services.orgService.scanAttendance(event.id, "crk-scan-123", orgCaller);
      expect(scanResult.registrationId).toBe(reg.id);
      expect(scanResult.attended).toBe(false);
      expect(scanResult.participant.name).toBe("Jane Doe");

      const scanResultByCkl = await services.orgService.scanAttendance(event.id, "ckl-9999", orgCaller);
      expect(scanResultByCkl.registrationId).toBe(reg.id);

      const confirmResult = await services.orgService.confirmAttendance(event.id, reg.id, orgCaller);
      expect(confirmResult.attended).toBe(true);
      expect(confirmResult.attendedAt).toBeDefined();

      const regAfter = await ports.registrationRepo.findById(reg.id);
      expect(regAfter?.attended).toBe(true);

      await expect(
        services.orgService.confirmAttendance(event.id, reg.id, orgCaller)
      ).rejects.toThrow("Attendee has already been checked in");
    });
  });

  describe("authorization failures", () => {
    it("should fail when unauthorized user attempts org operations", async () => {
      const { services, ports } = container;

      const event = await ports.eventRepo.create({
        organisationId: "real-org",
        title: "Private Meeting",
        slug: "private-meeting",
        description: "Restricted",
        startDate: new Date(),
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const wrongOrgCaller = {
        userId: "hacker",
        role: "organiser" as const,
        orgId: "wrong-org",
        isOrgApproved: true,
      };

      const reg = await ports.registrationRepo.create({
        eventId: event.id,
        userId: "target-user",
        ticketCode: "CRK-RESTRICTED-1",
        status: "pending",
        attended: false,
        isTeam: false,
      });

      await expect(
        services.eventService.deleteEvent(event.id, wrongOrgCaller)
      ).rejects.toThrow("You do not own this event");

      await expect(
        services.orgService.approveRegistration(event.id, reg.id, wrongOrgCaller)
      ).rejects.toThrow("You do not own this event");

      await expect(
        services.orgService.rejectRegistration(event.id, reg.id, wrongOrgCaller)
      ).rejects.toThrow("You do not own this event");

      await expect(
        services.orgService.scanAttendance(event.id, "CRK-RESTRICTED-1", wrongOrgCaller)
      ).rejects.toThrow("You do not own this event");

      const attendeeCaller = {
        userId: "regular-user",
        role: "attendee" as const,
      };

      await expect(
        services.eventService.createEvent(
          {
            title: "Illegitimate Event",
            description: "No org permission",
            category: "General",
            imageKey: "key.jpg",
            date: new Date().toISOString(),
          },
          attendeeCaller
        )
      ).rejects.toThrow("Approved organisation required to create events");
    });

    it("approving twice is safe (idempotent)", async () => {
      const { services, ports } = container;

      const org = await ports.orgRepo.create({
        ownerId: "owner-idemp",
        name: "Idemp Org",
        email: "idemp@org.com",
        status: "approved",
        isOtpVerified: true,
      });

      const event = await ports.eventRepo.create({
        organisationId: org.id,
        title: "Idemp Event",
        slug: "idemp-event",
        description: "Testing idempotency",
        startDate: new Date(),
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const reg = await ports.registrationRepo.create({
        eventId: event.id,
        userId: "user-idemp",
        ticketCode: "CRK-IDEMP-1",
        status: "pending",
        attended: false,
        isTeam: false,
      });

      const orgCaller = {
        userId: org.ownerId,
        role: "organiser" as const,
        orgId: org.id,
        isOrgApproved: true,
      };

      const firstApprove = await services.orgService.approveRegistration(event.id, reg.id, orgCaller);
      expect(firstApprove.status).toBe("approved");

      const secondApprove = await services.orgService.approveRegistration(event.id, reg.id, orgCaller);
      expect(secondApprove.status).toBe("approved");

      const notifications = await ports.notificationRepo.findByUser("user-idemp");
      expect(notifications.items.length).toBe(1);
    });

    it("ticket-tier diff handles adding, modifying and deleting tiers with and without registrations", async () => {
      const { services, ports } = container;

      const org = await ports.orgRepo.create({
        ownerId: "owner-diff",
        name: "Diff Org",
        email: "diff@org.com",
        status: "approved",
        isOtpVerified: true,
      });

      const orgCaller = {
        userId: org.ownerId,
        role: "organiser" as const,
        orgId: org.id,
        isOrgApproved: true,
      };

      const created = await services.eventService.createEvent(
        {
          title: "Tier Event",
          description: "Tier diff test",
          date: new Date().toISOString(),
          price: "paid",
          tickets: [
            { name: "Early Bird", price: 100, quantity: 50 },
            { name: "Regular", price: 200, quantity: 100 },
          ],
        },
        orgCaller
      );

      const initialTickets = await ports.ticketRepo.findByEventId(created.id);
      expect(initialTickets.length).toBe(2);
      const earlyBird = initialTickets.find((t) => t.name === "Early Bird")!;
      const regular = initialTickets.find((t) => t.name === "Regular")!;

      const updateRes1 = await services.eventService.updateEvent(
        created.id,
        {
          tickets: [
            { id: earlyBird.id, name: "Early Bird VIP", price: 120, quantity: 40 },
            { name: "Student", price: 50, quantity: 30 },
          ],
        },
        orgCaller
      );

      const afterDiff1 = await ports.ticketRepo.findByEventId(created.id);
      expect(afterDiff1.length).toBe(2);
      expect(afterDiff1.some((t) => t.name === "Early Bird VIP")).toBe(true);
      expect(afterDiff1.some((t) => t.name === "Student")).toBe(true);
      expect(afterDiff1.some((t) => t.id === regular.id)).toBe(false);

      const studentTicket = afterDiff1.find((t) => t.name === "Student")!;
      await ports.registrationRepo.create({
        eventId: created.id,
        userId: "student-user",
        ticketCode: "CRK-STUDENT-1",
        ticketId: studentTicket.id,
        status: "approved",
        attended: false,
        isTeam: false,
      });

      await expect(
        services.eventService.updateEvent(
          created.id,
          {
            tickets: [
              { id: earlyBird.id, name: "Early Bird VIP", price: 120, quantity: 40 },
            ],
          },
          orgCaller
        )
      ).rejects.toThrow(`Cannot delete ticket tier 'Student' as it has existing registrations or payments`);
    });
  });

  describe("registration deadline validation", () => {
    it("should reject registration deadline when not between start date and end date", async () => {
      const { services, ports } = container;

      const org = await ports.orgRepo.create({
        ownerId: "owner-deadline-test",
        name: "Deadline Org",
        email: "deadline@org.com",
        status: "approved",
        isOtpVerified: true,
      });

      const orgCaller = {
        userId: org.ownerId,
        role: "organiser" as const,
        orgId: org.id,
        isOrgApproved: true,
      };

      await expect(
        services.eventService.createEvent(
          {
            title: "Deadline Test Before Start",
            description: "Test deadline",
            date: "2026-11-10",
            time: "10:00",
            endDate: "2026-11-15",
            endTime: "18:00",
            registrationDeadline: "2026-11-08",
            registrationEndTime: "12:00",
            price: "free",
          },
          orgCaller
        )
      ).rejects.toThrow("Registration deadline must be between the event start date and end date");

      await expect(
        services.eventService.createEvent(
          {
            title: "Deadline Test After End",
            description: "Test deadline",
            date: "2026-11-10",
            time: "10:00",
            endDate: "2026-11-15",
            endTime: "18:00",
            registrationDeadline: "2026-11-16",
            registrationEndTime: "11:00",
            price: "free",
          },
          orgCaller
        )
      ).rejects.toThrow("Registration deadline must be between the event start date and end date");

      const validEvent = await services.eventService.createEvent(
        {
          title: "Valid Deadline",
          description: "Test deadline",
          date: "2026-11-10",
          time: "10:00",
          endDate: "2026-11-15",
          endTime: "18:00",
          registrationDeadline: "2026-11-12",
          registrationEndTime: "18:00",
          price: "free",
        },
        orgCaller
      );
      expect(validEvent.id).toBeDefined();

      await expect(
        services.eventService.updateEvent(
          validEvent.id,
          {
            registrationDeadline: "2026-11-09",
          },
          orgCaller
        )
      ).rejects.toThrow("Registration deadline must be between the event start date and end date");

      await expect(
        services.eventService.updateEvent(
          validEvent.id,
          {
            registrationDeadline: "2026-11-16",
          },
          orgCaller
        )
      ).rejects.toThrow("Registration deadline must be between the event start date and end date");
    });
  });

  describe("profileService", () => {
    it("should compute isProfileCompleted only when all required fields are present", async () => {
      const { services, ports } = container;
      const caller = { userId: "user-profile-1", role: "attendee" as const };

      await ports.profileRepo.create({
        userId: caller.userId,
        email: "user1@example.com",
        isProfileCompleted: false,
      });

      const partialRes = await services.profileService.updateProfile(
        { bio: "Just a short bio" },
        caller
      );
      expect(partialRes.profile.isProfileCompleted).toBe(false);

      const completeRes = await services.profileService.updateProfile(
        {
          fullName: "Jane Doe",
          college: "MIT",
          branch: "CS",
          academicYear: "4",
          phoneNumber: "+919876543210",
          gender: "Female",
        },
        caller
      );
      expect(completeRes.profile.isProfileCompleted).toBe(true);
    });

    it("should reject avatar key that does not start with profiles/<userId>/", async () => {
      const { services, ports } = container;
      const caller = { userId: "user-profile-2", role: "attendee" as const };

      await ports.profileRepo.create({
        userId: caller.userId,
        email: "user2@example.com",
        isProfileCompleted: false,
      });

      await expect(
        services.profileService.updateAvatar("other-folder/avatar.png", caller)
      ).rejects.toThrow(`Avatar key must start with profiles/${caller.userId}/`);

      await expect(
        services.profileService.updateAvatar(`profiles/victim-id/avatar.png`, caller)
      ).rejects.toThrow(`Avatar key must start with profiles/${caller.userId}/`);

      const validRes = await services.profileService.updateAvatar(
        `profiles/${caller.userId}/my-avatar.png`,
        caller
      );
      expect(validRes.avatarUrl).toBeDefined();
    });

    it("generates and persists a CKL ID for new signups and backfills missing CKL IDs on getProfile", async () => {
      const { services, ports } = container;

      const signupRes = await services.authService.signup({
        email: "qr-member@test.com",
        password: "password123",
        name: "QR Member",
        role: "member",
      });

      const newProfileRes = await services.profileService.getProfile({
        userId: signupRes.userId!,
        email: signupRes.email,
        role: "attendee",
      });
      expect(newProfileRes.profile.cklId).toMatch(/^CKL-\d{6}$/);

      // Existing account without cklId gets backfilled and preserved across updateProfile
      await ports.profileRepo.create({
        userId: "legacy-user-no-ckl",
        email: "legacy@test.com",
        isProfileCompleted: false,
      });

      const firstGet = await services.profileService.getProfile({
        userId: "legacy-user-no-ckl",
        email: "legacy@test.com",
        role: "attendee",
      });
      expect(firstGet.profile.cklId).toMatch(/^CKL-\d{6}$/);

      const afterUpdate = await services.profileService.updateProfile(
        { bio: "Updated bio" },
        { userId: "legacy-user-no-ckl", email: "legacy@test.com", role: "attendee" }
      );
      expect(afterUpdate.profile.cklId).toBe(firstGet.profile.cklId);

      // Account with no profile row at all gets auto-created with a cklId
      const createdOnRead = await services.profileService.getProfile({
        userId: "missing-profile-user",
        email: "missing@test.com",
        role: "attendee",
      });
      expect(createdOnRead.profile.cklId).toMatch(/^CKL-\d{6}$/);
    });
  });

  describe("authService", () => {
    it("compensates and deletes auth user if organisation creation fails during signup", async () => {
      const { services, ports } = container;

      const originalCreate = ports.orgRepo.create;
      ports.orgRepo.create = async () => {
        throw new Error("DB failure on organisation create");
      };

      await expect(
        services.authService.signup({
          email: "compensate@org.com",
          password: "password123",
          role: "organisation",
          orgName: "Failed Org",
        })
      ).rejects.toThrow("DB failure on organisation create");

      ports.orgRepo.create = originalCreate;

      await expect(
        services.authService.login({
          email: "compensate@org.com",
          password: "password123",
        })
      ).rejects.toThrow("Invalid email or password");
    });

    it("enforces rate limiting on login, signup, and verifyOrgOtp", async () => {
      const { services } = container;

      for (let i = 0; i < 5; i++) {
        await services.authService.signup({
          email: `ratelimit-signup-${i}@test.com`,
          password: "password123",
          role: "member",
          clientIp: "192.168.1.100",
        });
      }

      await expect(
        services.authService.signup({
          email: "ratelimit-signup-blocked@test.com",
          password: "password123",
          role: "member",
          clientIp: "192.168.1.100",
        })
      ).rejects.toThrow("Too many requests. Please try again later.");

      for (let i = 0; i < 5; i++) {
        try {
          await services.authService.login({
            email: "target-user@login.com",
            password: "wrong-password",
            clientIp: `10.0.0.${i}`,
          });
        } catch (e: any) {
          if (e.message?.includes("Too many")) throw e;
        }
      }

      await expect(
        services.authService.login({
          email: "target-user@login.com",
          password: "wrong-password",
          clientIp: "10.0.0.99",
        })
      ).rejects.toThrow("Too many requests. Please try again later.");

      for (let i = 0; i < 5; i++) {
        try {
          await services.authService.verifyOrgOtp("caller-1", "0000", "172.16.0.1");
        } catch (e: any) {
          if (e.message?.includes("Too many")) throw e;
        }
      }

      await expect(
        services.authService.verifyOrgOtp("caller-1", "0000", "172.16.0.1")
      ).rejects.toThrow("Too many requests. Please try again later.");
    });

    it("supports token refresh", async () => {
      const { services } = container;

      const signupRes = await services.authService.signup({
        email: "refresh-user@test.com",
        password: "password123",
        role: "member",
      });

      expect(signupRes.refreshToken).toBeDefined();

      const refreshRes = await services.authService.refresh(signupRes.refreshToken!);
      expect(refreshRes.accessToken).toBeDefined();
      expect(refreshRes.refreshToken).toBeDefined();
      expect(refreshRes.expiresAt).toBeGreaterThan(0);
    });

    it("generates a 6-digit org OTP on signup, stores it encrypted in DB without leaking in return values, and verifies it", async () => {
      const { services, ports } = container;

      const signupRes = await services.authService.signup({
        email: "org-otp-success@test.com",
        password: "password123",
        role: "organisation",
        orgName: "OTP Test Org",
      });

      expect(hasKeyRecursive(signupRes, "otp")).toBe(false);

      const org = await ports.orgRepo.findById(signupRes.userId!);
      expect(org).toBeDefined();
      expect(org!.otp?.startsWith("v1:")).toBe(true);
      expect(org!.otpExpiresAt).toBeDefined();
      expect(org!.otpFailedAttempts).toBe(0);

      const code = decryptOtp(org!.otp!);
      expect(code).toMatch(/^\d{6}$/);

      const freshAuthService = new AuthService(ports.authProvider, ports.orgRepo, ports.profileRepo);
      const verified = await freshAuthService.verifyOrgOtp(signupRes.userId!, code);
      expect(verified).toBe(true);

      const updatedOrg = await ports.orgRepo.findById(signupRes.userId!);
      expect(updatedOrg!.isOtpVerified).toBe(true);
      expect(updatedOrg!.otp).toBeNull();
      expect(updatedOrg!.otpExpiresAt).toBeNull();
      expect(updatedOrg!.otpFailedAttempts).toBe(0);
    });

    it("rejects OTP after 10-minute expiry and requires a new OTP across AuthService re-instantiations", async () => {
      vi.useFakeTimers();
      try {
        const { services, ports } = container;

        const signupRes = await services.authService.signup({
          email: "org-otp-expire@test.com",
          password: "password123",
          role: "organisation",
          orgName: "Expire Org",
        });

        const org = await ports.orgRepo.findById(signupRes.userId!);
        const rawOtp = decryptOtp(org!.otp!);

        vi.advanceTimersByTime(10 * 60 * 1000 + 1000);

        const freshAuthService = new AuthService(ports.authProvider, ports.orgRepo, ports.profileRepo);
        await expect(
          freshAuthService.verifyOrgOtp(signupRes.userId!, rawOtp)
        ).rejects.toThrow("OTP code has expired. Please request a new OTP");

        const resendRes = await freshAuthService.resendOrgOtp(signupRes.userId!);
        expect(resendRes.success).toBe(true);
        expect(hasKeyRecursive(resendRes, "otp")).toBe(false);

        const refreshedOrg = await ports.orgRepo.findById(signupRes.userId!);
        expect(refreshedOrg!.otp?.startsWith("v1:")).toBe(true);
        expect(refreshedOrg!.otpFailedAttempts).toBe(0);
        const newCode = decryptOtp(refreshedOrg!.otp!);

        const restartAuthService = new AuthService(ports.authProvider, ports.orgRepo, ports.profileRepo);
        const verified = await restartAuthService.verifyOrgOtp(signupRes.userId!, newCode);
        expect(verified).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });

    it("enforces max of 10 failed attempts across new AuthService instances then requires a new OTP", async () => {
      vi.useFakeTimers();
      try {
        const { services, ports } = container;

        const signupRes = await services.authService.signup({
          email: "org-otp-attempts@test.com",
          password: "password123",
          role: "organisation",
          orgName: "Attempts Org",
        });

        const org = await ports.orgRepo.findById(signupRes.userId!);
        const correctOtp = decryptOtp(org!.otp!);

        for (let i = 0; i < 9; i++) {
          if (i > 0 && i % 4 === 0) {
            vi.advanceTimersByTime(65000);
          }
          const instance = new AuthService(ports.authProvider, ports.orgRepo, ports.profileRepo);
          await expect(
            instance.verifyOrgOtp(signupRes.userId!, "000000")
          ).rejects.toThrow("Invalid OTP code");
        }

        vi.advanceTimersByTime(65000);
        const instance10 = new AuthService(ports.authProvider, ports.orgRepo, ports.profileRepo);
        await expect(
          instance10.verifyOrgOtp(signupRes.userId!, "000000")
        ).rejects.toThrow("Maximum failed attempts exceeded. Please request a new OTP");

        vi.advanceTimersByTime(65000);
        const freshInstance = new AuthService(ports.authProvider, ports.orgRepo, ports.profileRepo);
        await expect(
          freshInstance.verifyOrgOtp(signupRes.userId!, correctOtp)
        ).rejects.toThrow("Maximum failed attempts exceeded. Please request a new OTP");

        const resendRes = await freshInstance.resendOrgOtp(signupRes.userId!);
        expect(resendRes.success).toBe(true);
        expect(hasKeyRecursive(resendRes, "otp")).toBe(false);

        const refreshedOrg = await ports.orgRepo.findById(signupRes.userId!);
        expect(refreshedOrg!.otpFailedAttempts).toBe(0);
        const newOtp = decryptOtp(refreshedOrg!.otp!);

        const anotherInstance = new AuthService(ports.authProvider, ports.orgRepo, ports.profileRepo);
        const verified = await anotherInstance.verifyOrgOtp(signupRes.userId!, newOtp);
        expect(verified).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });

    it("crypto round-trips correctly, rejects tampered ciphertext and wrong key, and verifies legacy HMAC", async () => {
      const plain = "738291";
      const encrypted = encryptOtp(plain);
      expect(encrypted.startsWith("v1:")).toBe(true);
      expect(decryptOtp(encrypted)).toBe(plain);

      const parts = encrypted.split(":");
      const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${Buffer.from("tampered").toString("base64")}`;
      expect(() => decryptOtp(tampered)).toThrow();

      const wrongSecret = "another-secret-at-least-32-chars-long";
      expect(() => decryptOtp(encrypted, wrongSecret)).toThrow();

      const secret = getOtpSecret();
      const legacyHmac = createHmac("sha256", secret).update("123456").digest("hex");
      expect(verifyLegacyHmac("123456", legacyHmac)).toBe(true);
      expect(verifyLegacyHmac("654321", legacyHmac)).toBe(false);

      const { ports } = container;
      const legacyOrg = await ports.orgRepo.create({
        ownerId: "legacy-org-user",
        name: "Legacy Org",
        email: "legacy@org.com",
        status: "pending",
        isOtpVerified: false,
        otp: legacyHmac,
        otpExpiresAt: new Date(Date.now() + 600000),
        otpFailedAttempts: 0,
      });

      const verifyRes = await ports.orgRepo.verifyOtp(legacyOrg.id, "123456");
      expect(verifyRes.success).toBe(true);
    });

    it("ensures signup and resend routes never contain otp field in JSON body", async () => {
      const app = container.app;
      const signupRes = await app.request("/api/v1/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "no-leak-org@test.com",
          password: "password123",
          name: "No Leak",
          orgName: "No Leak Org",
          role: "organisation",
        }),
      });

      expect(signupRes.status).toBe(201);
      const signupBody = await signupRes.json();
      expect(hasKeyRecursive(signupBody, "otp")).toBe(false);

      const token = signupBody.accessToken;
      const resendRes = await app.request("/api/v1/auth/resend-org-otp", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      expect(resendRes.status).toBe(200);
      const resendBody = await resendRes.json();
      expect(hasKeyRecursive(resendBody, "otp")).toBe(false);
    });

    it("resend resets attempts and expiry, rejects verified orgs, and enforces rate limit", async () => {
      const { services, ports } = container;
      const signupRes = await services.authService.signup({
        email: "resend-test@org.com",
        password: "password123",
        role: "organisation",
        orgName: "Resend Test Org",
      });

      const orgId = signupRes.userId!;
      await ports.orgRepo.update(orgId, { otpFailedAttempts: 8 });

      const resendRes = await services.authService.resendOrgOtp(orgId);
      expect(resendRes.success).toBe(true);

      const refreshed = await ports.orgRepo.findById(orgId);
      expect(refreshed!.otpFailedAttempts).toBe(0);
      expect(refreshed!.otpExpiresAt!.getTime()).toBeGreaterThan(Date.now());

      await ports.orgRepo.update(orgId, { isOtpVerified: true });
      await expect(services.authService.resendOrgOtp(orgId)).rejects.toThrow("Organisation is already verified");

      const unverified = await services.authService.signup({
        email: "rate-resend@org.com",
        password: "password123",
        role: "organisation",
        orgName: "Rate Org",
      });

      for (let i = 0; i < 5; i++) {
        await services.authService.resendOrgOtp(unverified.userId!);
      }
      await expect(services.authService.resendOrgOtp(unverified.userId!)).rejects.toThrow();
    });

    it("admin endpoint enforces auth levels, audit logging, unverified-only, and legacy message", async () => {
      const app = container.app;
      const { ports, services } = container;

      const orgSignup = await services.authService.signup({
        email: "admin-view@org.com",
        password: "password123",
        role: "organisation",
        orgName: "Admin View Org",
      });
      const orgId = orgSignup.userId!;
      const orgToken = orgSignup.accessToken!;

      const memberSignup = await services.authService.signup({
        email: "regular-member@test.com",
        password: "password123",
        role: "member",
        name: "Member User",
      });
      const memberToken = memberSignup.accessToken!;

      const unauthRes = await app.request(`/api/v1/admin/organisations/${orgId}/otp`);
      expect(unauthRes.status).toBe(401);

      const memberRes = await app.request(`/api/v1/admin/organisations/${orgId}/otp`, {
        headers: { Authorization: `Bearer ${memberToken}` },
      });
      expect(memberRes.status).toBe(403);

      const orgRes = await app.request(`/api/v1/admin/organisations/${orgId}/otp`, {
        headers: { Authorization: `Bearer ${orgToken}` },
      });
      expect(orgRes.status).toBe(403);

      const adminUser = await ports.authProvider.signup({
        email: "superadmin@platform.com",
        password: "password123",
        role: "attendee",
      });
      await ports.adminRepo.addPlatformAdmin(adminUser.userId);

      const adminLogin = await services.authService.login({
        email: "superadmin@platform.com",
        password: "password123",
      });
      const adminToken = adminLogin.accessToken;

      const successRes = await app.request(`/api/v1/admin/organisations/${orgId}/otp`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(successRes.status).toBe(200);
      const data = await successRes.json();
      expect(data.code).toMatch(/^\d{6}$/);
      expect(data.legacy).toBe(false);

      expect(ports.adminRepo.auditLogs.length).toBeGreaterThan(0);
      const audit = ports.adminRepo.auditLogs[ports.adminRepo.auditLogs.length - 1];
      expect(audit.action).toBe("get_org_otp");
      expect(audit.targetOrgId).toBe(orgId);
      expect(audit.adminUserId).toBe(adminUser.userId);

      const legacyOrg = await ports.orgRepo.create({
        ownerId: "legacy-admin-org",
        name: "Legacy Admin Org",
        email: "legacyadmin@org.com",
        status: "pending",
        isOtpVerified: false,
        otp: "a".repeat(64),
        otpExpiresAt: new Date(Date.now() + 600000),
        otpFailedAttempts: 0,
      });

      const legacyRes = await app.request(`/api/v1/admin/organisations/${legacyOrg.id}/otp`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(legacyRes.status).toBe(200);
      const legacyData = await legacyRes.json();
      expect(legacyData.legacy).toBe(true);
      expect(legacyData.message).toBe("legacy code, ask the org to request a new one");

      await ports.orgRepo.update(orgId, { isOtpVerified: true });
      const verifiedRes = await app.request(`/api/v1/admin/organisations/${orgId}/otp`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(verifiedRes.status).toBe(400);
    });

    it("fails production startup validation without strong secrets", () => {
      expect(() =>
        validateProductionSecrets({
          NODE_ENV: "production",
          OTP_SECRET: undefined,
          INTERNAL_PROXY_SECRET: "strong-proxy-secret-with-more-than-32-chars",
        })
      ).toThrow();

      expect(() =>
        validateProductionSecrets({
          NODE_ENV: "production",
          OTP_SECRET: "short",
          INTERNAL_PROXY_SECRET: "strong-proxy-secret-with-more-than-32-chars",
        })
      ).toThrow();

      expect(() =>
        validateProductionSecrets({
          NODE_ENV: "production",
          OTP_SECRET: "cirkkl-otp-hmac-secret-min-32-chars",
          INTERNAL_PROXY_SECRET: "strong-proxy-secret-with-more-than-32-chars",
        })
      ).toThrow();

      expect(() =>
        validateProductionSecrets({
          NODE_ENV: "production",
          OTP_SECRET: "valid-production-secret-with-over-32-characters",
          INTERNAL_PROXY_SECRET: "cirkkl-shared-proxy-secret",
        })
      ).toThrow();

      expect(() =>
        validateProductionSecrets({
          NODE_ENV: "production",
          OTP_SECRET: "valid-production-secret-with-over-32-characters",
          INTERNAL_PROXY_SECRET: "valid-proxy-secret-with-over-32-characters",
        })
      ).not.toThrow();
    });

    it("accepts client IP only with valid INTERNAL_PROXY_SECRET and uses last entry", async () => {
      const originalSecret = process.env.INTERNAL_PROXY_SECRET;
      process.env.INTERNAL_PROXY_SECRET = "secret-test-key";

      try {
        const app = container.app;

        for (let i = 0; i < 6; i++) {
          const res = await app.request("/api/v1/auth/signup", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-forwarded-for": "203.0.113.5",
            },
            body: JSON.stringify({
              email: `untrusted-${i}@test.com`,
              password: "password123",
              name: `User ${i}`,
              role: "member",
            }),
          });
          expect(res.status).toBe(201);
        }

        for (let i = 0; i < 5; i++) {
          const res = await app.request("/api/v1/auth/signup", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-forwarded-for": "10.0.0.1, 198.51.100.99",
              "x-internal-proxy-secret": "secret-test-key",
            },
            body: JSON.stringify({
              email: `trusted-${i}@test.com`,
              password: "password123",
              name: `User ${i}`,
              role: "member",
            }),
          });
          expect(res.status).toBe(201);
        }

        const blockedRes = await app.request("/api/v1/auth/signup", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": "10.0.0.1, 198.51.100.99",
            "x-internal-proxy-secret": "secret-test-key",
          },
          body: JSON.stringify({
            email: "trusted-blocked@test.com",
            password: "password123",
            name: "User Blocked",
            role: "member",
          }),
        });
        expect(blockedRes.status).toBe(429);
      } finally {
        process.env.INTERNAL_PROXY_SECRET = originalSecret;
      }
    });
  });

  describe("event visibility", () => {
    it("hides unlisted and private events from public listings while keeping unlisted events accessible by direct link", async () => {
      const { services, ports } = container;

      const publicEvent = await ports.eventRepo.create({
        organisationId: "org-vis-1",
        title: "Public Event",
        slug: "public-event",
        description: "Visible everywhere",
        startDate: new Date(Date.now() + 86400000),
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const unlistedEvent = await ports.eventRepo.create({
        organisationId: "org-vis-1",
        title: "Unlisted Event",
        slug: "unlisted-event",
        description: "Only via link",
        startDate: new Date(Date.now() + 86400000),
        status: "published",
        visibility: "unlisted",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const privateEvent = await ports.eventRepo.create({
        organisationId: "org-vis-1",
        title: "Private Event",
        slug: "private-event",
        description: "Org members only",
        startDate: new Date(Date.now() + 86400000),
        status: "published",
        visibility: "private",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const listRes = await services.eventService.listEvents({ timeFilter: "all" });
      const listedIds = listRes.items.map((e) => e.id);
      expect(listedIds).toContain(publicEvent.id);
      expect(listedIds).not.toContain(unlistedEvent.id);
      expect(listedIds).not.toContain(privateEvent.id);

      const directById = await services.eventService.getEvent(unlistedEvent.id);
      expect(directById.id).toBe(unlistedEvent.id);
      expect(directById.visibility).toBe("unlisted");

      const directBySlug = await services.eventService.getEvent(unlistedEvent.slug);
      expect(directBySlug.id).toBe(unlistedEvent.id);

      const orgList = await services.eventService.listOrgEvents(
        {},
        { userId: "org-owner", role: "organiser", orgId: "org-vis-1", isOrgApproved: true }
      );
      expect(orgList.items.find((e) => e.id === unlistedEvent.id)?.visibility).toBe("unlisted");
      expect(orgList.items.find((e) => e.id === privateEvent.id)?.visibility).toBe("private");
    });

    it("lists private events only for hosting organisation members or owner and keeps unlisted hidden", async () => {
      const { services, ports } = container;

      const pubEvent = await ports.eventRepo.create({
        organisationId: "org-vis-list",
        title: "Public Event",
        slug: "pub-vis-list",
        description: "A public event",
        startDate: new Date(Date.now() + 86400000),
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const unlistedEvent = await ports.eventRepo.create({
        organisationId: "org-vis-list",
        title: "Unlisted Event",
        slug: "unlisted-vis-list",
        description: "An unlisted event",
        startDate: new Date(Date.now() + 86400000),
        status: "published",
        visibility: "unlisted",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const privEvent = await ports.eventRepo.create({
        organisationId: "org-vis-list",
        title: "Private Event",
        slug: "priv-vis-list",
        description: "A private event",
        startDate: new Date(Date.now() + 86400000),
        status: "published",
        visibility: "private",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      await ports.memberRepo.create({
        organisationId: "org-vis-list",
        userId: "member-vis-list",
        name: "Org Member",
        email: "member-vis@org.com",
        role: "admin",
      });

      const anonList = await services.eventService.listEvents({});
      expect(anonList.items.some((e: any) => e.id === pubEvent.id)).toBe(true);
      expect(anonList.items.some((e: any) => e.id === unlistedEvent.id)).toBe(false);
      expect(anonList.items.some((e: any) => e.id === privEvent.id)).toBe(false);

      const otherUserCaller = { userId: "other-vis-user", role: "attendee" as const };
      const otherList = await services.eventService.listEvents({}, otherUserCaller);
      expect(otherList.items.some((e: any) => e.id === pubEvent.id)).toBe(true);
      expect(otherList.items.some((e: any) => e.id === unlistedEvent.id)).toBe(false);
      expect(otherList.items.some((e: any) => e.id === privEvent.id)).toBe(false);

      const memberCaller = { userId: "member-vis-list", role: "attendee" as const };
      const memberList = await services.eventService.listEvents({}, memberCaller);
      expect(memberList.items.some((e: any) => e.id === pubEvent.id)).toBe(true);
      expect(memberList.items.some((e: any) => e.id === unlistedEvent.id)).toBe(false);
      expect(memberList.items.some((e: any) => e.id === privEvent.id)).toBe(true);

      const ownerCaller = { userId: "org-vis-list", orgId: "org-vis-list", isOrgApproved: true, role: "organiser" as const };
      const ownerList = await services.eventService.listEvents({}, ownerCaller);
      expect(ownerList.items.some((e: any) => e.id === pubEvent.id)).toBe(true);
      expect(ownerList.items.some((e: any) => e.id === unlistedEvent.id)).toBe(false);
      expect(ownerList.items.some((e: any) => e.id === privEvent.id)).toBe(true);
    });

    it("restricts private event viewing and registration to members of the hosting organisation", async () => {
      const { app, services, ports } = container;

      const org = await ports.orgRepo.create({
        ownerId: "org-priv-owner",
        name: "Private Org",
        email: "priv@org.com",
        status: "approved",
        isOtpVerified: true,
      });

      const privateEvent = await ports.eventRepo.create({
        organisationId: org.id,
        title: "Members Only Meetup",
        slug: "members-only-meetup",
        description: "Secret org event",
        startDate: new Date(Date.now() + 86400000),
        status: "published",
        visibility: "private",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      await ports.memberRepo.create({
        organisationId: org.id,
        userId: "org-member-1",
        name: "Alice Member",
        email: "alice@org.com",
        role: "member",
      });

      // Unauthenticated access via HTTP fails with 401
      const unauthRes = await app.request(`/api/v1/events/${privateEvent.id}`);
      expect(unauthRes.status).toBe(401);

      // Non-member fails to view or register (403)
      const outsider = { userId: "outsider-1", role: "attendee" as const };
      await expect(
        services.eventService.getEvent(privateEvent.id, outsider)
      ).rejects.toThrow("This private event is only accessible to members of the hosting organisation");

      await expect(
        services.registrationService.registerForEvent(
          { eventId: privateEvent.id, isTeamEvent: false },
          outsider
        )
      ).rejects.toThrow("This private event is only accessible to members of the hosting organisation");

      // Member of a different org fails to view
      await ports.memberRepo.create({
        organisationId: "other-org",
        userId: "other-org-member",
        name: "Bob Outsider",
        email: "bob@other.com",
        role: "member",
      });
      await expect(
        services.eventService.getEvent(privateEvent.slug, {
          userId: "other-org-member",
          role: "attendee" as const,
        })
      ).rejects.toThrow("This private event is only accessible to members of the hosting organisation");

      // Member of hosting org can view by ID or slug and register
      const memberCaller = { userId: "org-member-1", role: "attendee" as const };
      const viewed = await services.eventService.getEvent(privateEvent.slug, memberCaller);
      expect(viewed.id).toBe(privateEvent.id);

      const regRes = await services.registrationService.registerForEvent(
        { eventId: privateEvent.id, isTeamEvent: false },
        memberCaller
      );
      expect(regRes.status).toBe("approved");

      // Hosting org owner can also view
      const ownerViewed = await services.eventService.getEvent(privateEvent.id, {
        userId: org.ownerId,
        role: "organiser" as const,
        orgId: org.id,
        isOrgApproved: true,
      });
      expect(ownerViewed.id).toBe(privateEvent.id);
    });

    it("filters and sorts upcoming, past, all, and category accurately across single-day and multi-day events", async () => {
      const { services, ports } = container;
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const toLocalDateStr = (d: Date) =>
        `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

      const twoDaysAgo = new Date(now.getTime() - 2 * 86400000);
      const yesterday = new Date(now.getTime() - 86400000);
      const tomorrow = new Date(now.getTime() + 86400000);
      const nextWeek = new Date(now.getTime() + 7 * 86400000);

      const oldPastEvent = await ports.eventRepo.create({
        organisationId: "org-sort",
        title: "Old Past Event",
        slug: "old-past",
        description: "Ended two days ago",
        category: "Workshops",
        startDate: new Date(`${toLocalDateStr(twoDaysAgo)}T10:00:00`),
        time: "10:00",
        endDate: new Date(`${toLocalDateStr(twoDaysAgo)}T16:00:00`),
        endTime: "16:00",
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const recentPastEvent = await ports.eventRepo.create({
        organisationId: "org-sort",
        title: "Recent Past Event",
        slug: "recent-past",
        description: "Ended yesterday",
        category: "Hackathons",
        startDate: new Date(`${toLocalDateStr(yesterday)}T09:00:00`),
        time: "09:00",
        endDate: new Date(`${toLocalDateStr(yesterday)}T18:00:00`),
        endTime: "18:00",
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const ongoingMultiDay = await ports.eventRepo.create({
        organisationId: "org-sort",
        title: "Ongoing Multi-Day",
        slug: "ongoing-multi",
        description: "Started yesterday, ends tomorrow",
        category: "Workshops",
        startDate: new Date(`${toLocalDateStr(yesterday)}T10:00:00`),
        time: "10:00",
        endDate: new Date(`${toLocalDateStr(tomorrow)}T18:00:00`),
        endTime: "18:00",
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const laterUpcoming = await ports.eventRepo.create({
        organisationId: "org-sort",
        title: "Later Upcoming",
        slug: "later-upcoming",
        description: "Next week",
        category: "Workshops",
        startDate: new Date(`${toLocalDateStr(nextWeek)}T10:00:00`),
        time: "10:00",
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const soonUpcoming = await ports.eventRepo.create({
        organisationId: "org-sort",
        title: "Soon Upcoming",
        slug: "soon-upcoming",
        description: "Tomorrow",
        category: "Hackathons",
        startDate: new Date(`${toLocalDateStr(tomorrow)}T10:00:00`),
        time: "10:00",
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const upcomingRes = await services.eventService.listEvents({ timeFilter: "upcoming" });
      expect(upcomingRes.items.map((e) => e.id)).toEqual([
        ongoingMultiDay.id,
        soonUpcoming.id,
        laterUpcoming.id,
      ]);

      const pastRes = await services.eventService.listEvents({ timeFilter: "past" });
      expect(pastRes.items.map((e) => e.id)).toEqual([
        recentPastEvent.id,
        oldPastEvent.id,
      ]);

      const allRes = await services.eventService.listEvents({ timeFilter: "all" });
      expect(allRes.items.map((e) => e.id)).toEqual([
        ongoingMultiDay.id,
        soonUpcoming.id,
        laterUpcoming.id,
        recentPastEvent.id,
        oldPastEvent.id,
      ]);

      const workshopsRes = await services.eventService.listEvents({
        timeFilter: "all",
        category: "Workshops",
      });
      expect(workshopsRes.items.map((e) => e.id)).toEqual([
        ongoingMultiDay.id,
        laterUpcoming.id,
        oldPastEvent.id,
      ]);
    });
  });

  describe("event edit validation", () => {
    it("allows updating single-day event with registration deadline, nullable customFields/speakers, and draft toggle, and returns detailed field validation on bad input", async () => {
      const { app, services, ports } = container;

      const org = await ports.orgRepo.create({
        ownerId: "org-edit-owner",
        name: "Edit Org",
        email: "edit@org.com",
        status: "approved",
        isOtpVerified: true,
      });

      const orgCaller = {
        userId: org.ownerId,
        role: "organiser" as const,
        orgId: org.id,
        isOrgApproved: true,
      };

      const created = await services.eventService.createEvent(
        {
          title: "Editable Event",
          description: "Initial desc",
          category: "Technical",
          imageKey: "events/banner.jpg",
          date: "2026-12-20",
          time: "00:30",
          registrationDeadline: "2026-12-20",
          registrationEndTime: "18:00",
          price: "free",
        },
        orgCaller
      );

      expect(created.date).toBe("2026-12-20");

      const updated = await services.eventService.updateEvent(
        created.id,
        {
          title: "Editable Event Updated",
          customFields: [
            { id: "cf-1", label: "Roll No", type: "text", required: true, options: null as any },
          ],
          speakers: [
            { id: "sp-1", name: "Jane", subtext: null as any, imageUrl: null as any },
          ],
          isDraft: true,
        },
        orgCaller
      );

      expect(updated.title).toBe("Editable Event Updated");
      expect(updated.status).toBe("draft");
      expect(updated.date).toBe("2026-12-20");

      // Bad PUT payload through Hono returns descriptive validation message
      vi.spyOn(ports.authProvider, "verifyToken").mockResolvedValueOnce({
        userId: org.ownerId,
        email: org.email,
      });
      const badRes = await app.request(`/api/v1/events/${created.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-org-token",
        },
        body: JSON.stringify({ title: "" }),
      });
      expect(badRes.status).toBe(400);
      const badJson = await badRes.json();
      expect(badJson.error.message).toContain("title");
    });

    it("allows creating and updating an event with blank optional date and time fields and unlisted visibility through Hono routes", async () => {
      const { app, services, ports } = container;

      const org = await ports.orgRepo.create({
        ownerId: "owner-blank",
        name: "Blank Fields Org",
        email: "blank@org.com",
        status: "approved",
        isOtpVerified: true,
      });

      const orgCaller = {
        userId: org.ownerId,
        role: "organiser" as const,
        orgId: org.id,
        isOrgApproved: true,
      };

      vi.spyOn(ports.authProvider, "verifyToken").mockResolvedValueOnce({
        userId: org.ownerId,
        email: org.email,
      });
      const createRes = await app.request("/api/v1/events", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-blank-org-token",
        },
        body: JSON.stringify({
          title: "Unlisted Blank Fields Event",
          description: "Testing blank date time fields and unlisted visibility",
          category: "General",
          imageKey: "events/banner.jpg",
          date: "2026-12-25",
          time: null,
          endDate: null,
          endTime: null,
          registrationDeadline: null,
          registrationEndTime: null,
          cancellationPolicy: null,
          refundPolicy: null,
          photographyPolicy: null,
          visibility: "unlisted",
        }),
      });
      expect(createRes.status).toBe(201);
      const created = await createRes.json();
      expect(created.visibility).toBe("unlisted");
      expect(created.registrationDeadline).toBeNull();
      expect(created.endDate).toBeNull();

      vi.spyOn(ports.authProvider, "verifyToken").mockResolvedValueOnce({
        userId: org.ownerId,
        email: org.email,
      });
      const updateRes = await app.request(`/api/v1/events/${created.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer valid-blank-org-token",
        },
        body: JSON.stringify({
          title: "Updated Blank Fields Private Event",
          registrationDeadline: null,
          registrationEndTime: null,
          endDate: null,
          endTime: null,
          cancellationPolicy: null,
          refundPolicy: null,
          photographyPolicy: null,
          visibility: "private",
        }),
      });
      expect(updateRes.status).toBe(200);
      const updated = await updateRes.json();
      expect(updated.title).toBe("Updated Blank Fields Private Event");
      expect(updated.visibility).toBe("private");

      const anonList = await services.eventService.listEvents({});
      expect(anonList.items.some((e: any) => e.id === created.id)).toBe(false);

      const outsider = { userId: "outsider-user", role: "attendee" as const };
      await expect(services.eventService.getEvent(created.id, outsider)).rejects.toThrow(
        "This private event is only accessible to members of the hosting organisation"
      );

      await ports.memberRepo.create({
        organisationId: org.id,
        userId: "allowed-member",
        name: "Allowed Member",
        email: "allowed@org.com",
        role: "member",
      });

      const member = { userId: "allowed-member", role: "attendee" as const };
      const memberEvent = await services.eventService.getEvent(created.id, member);
      expect(memberEvent.id).toBe(created.id);

      const memberList = await services.eventService.listEvents({}, member);
      expect(memberList.items.some((e: any) => e.id === created.id)).toBe(true);

      const ownerEvent = await services.eventService.getEvent(created.id, orgCaller);
      expect(ownerEvent.id).toBe(created.id);
    });
  });

  describe("event roles, notifications, and delegated access", () => {
    it("assigns roles to org members only, sends notifications with role & org, and enforces admin/manager/viewer permissions through routes", async () => {
      const { app, services, ports } = container;

      const orgOwnerId = "11111111-1111-4111-8111-111111111111";
      const adminUserId = "22222222-2222-4222-8222-222222222222";
      const managerUserId = "33333333-3333-4333-8333-333333333333";
      const volunteerUserId = "77777777-7777-4777-8777-777777777777";
      const viewerUserId = "44444444-4444-4444-8444-444444444444";
      const outsiderUserId = "55555555-5555-4555-8555-555555555555";
      const attendeeUserId = "66666666-6666-4666-8666-666666666666";

      const org = await ports.orgRepo.create({
        ownerId: orgOwnerId,
        name: "Robotics Club",
        email: "robotics@college.edu",
        status: "approved",
        isOtpVerified: true,
      });

      await ports.memberRepo.create({
        organisationId: org.id,
        userId: adminUserId,
        name: "Admin Member",
        email: "admin@college.edu",
        role: "member",
      });
      await ports.memberRepo.create({
        organisationId: org.id,
        userId: managerUserId,
        name: "Manager Member",
        email: "manager@college.edu",
        role: "member",
      });
      await ports.memberRepo.create({
        organisationId: org.id,
        userId: volunteerUserId,
        name: "Volunteer Member",
        email: "volunteer@college.edu",
        role: "member",
      });
      const viewerMember = await ports.memberRepo.create({
        organisationId: org.id,
        userId: viewerUserId,
        name: "Viewer Member",
        email: "viewer@college.edu",
        role: "member",
      });

      const event = await ports.eventRepo.create({
        organisationId: org.id,
        title: "RoboWars Finals",
        slug: "robowars-finals",
        description: "Annual robotics competition",
        startDate: new Date(Date.now() + 86400000),
        status: "published",
        visibility: "private",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      // Host role in event_roles should not appear in management roles or grant management access
      await ports.eventRepo.setHosts(event.id, [outsiderUserId]);

      const reg = await ports.registrationRepo.create({
        eventId: event.id,
        userId: attendeeUserId,
        ticketCode: "CRK-ROBO1",
        status: "pending",
        attended: false,
        isTeam: false,
      });

      const originalVerify = ports.authProvider.verifyToken;
      ports.authProvider.verifyToken = async (token: string) => {
        if (token === "owner-token") return { userId: orgOwnerId, email: "robotics@college.edu" };
        if (token === "admin-token") return { userId: adminUserId, email: "admin@college.edu" };
        if (token === "manager-token") return { userId: managerUserId, email: "manager@college.edu" };
        if (token === "volunteer-token") return { userId: volunteerUserId, email: "volunteer@college.edu" };
        if (token === "viewer-token") return { userId: viewerUserId, email: "viewer@college.edu" };
        if (token === "outsider-token") return { userId: outsiderUserId, email: "outsider@college.edu" };
        return originalVerify.call(ports.authProvider, token);
      };

      // Reject non-org-member role assignment
      const outsiderAssignRes = await app.request(`/api/v1/org/events/${event.id}/roles`, {
        method: "POST",
        headers: { Authorization: "Bearer owner-token", "Content-Type": "application/json" },
        body: JSON.stringify({ userId: outsiderUserId, role: "manager" }),
      });
      expect(outsiderAssignRes.status).toBe(400);

      // Reject assigning admin (only the hosting org is admin) and invalid role string
      const adminRoleRes = await app.request(`/api/v1/org/events/${event.id}/roles`, {
        method: "POST",
        headers: { Authorization: "Bearer owner-token", "Content-Type": "application/json" },
        body: JSON.stringify({ userId: adminUserId, role: "admin" }),
      });
      expect(adminRoleRes.status).toBe(400);

      const invalidRoleRes = await app.request(`/api/v1/org/events/${event.id}/roles`, {
        method: "POST",
        headers: { Authorization: "Bearer owner-token", "Content-Type": "application/json" },
        body: JSON.stringify({ userId: adminUserId, role: "host" }),
      });
      expect(invalidRoleRes.status).toBe(400);

      // Assign manager, volunteer, viewer
      for (const [uid, role] of [
        [managerUserId, "manager"],
        [volunteerUserId, "volunteer"],
        [viewerUserId, "viewer"],
      ] as const) {
        const res = await app.request(`/api/v1/org/events/${event.id}/roles`, {
          method: "POST",
          headers: { Authorization: "Bearer owner-token", "Content-Type": "application/json" },
          body: JSON.stringify({ userId: uid, role }),
        });
        expect(res.status).toBe(201);
      }

      // Re-assigning viewer updates existing row instead of duplicating
      const reassignRes = await app.request(`/api/v1/org/events/${event.id}/roles`, {
        method: "POST",
        headers: { Authorization: "Bearer owner-token", "Content-Type": "application/json" },
        body: JSON.stringify({ userId: viewerUserId, role: "viewer" }),
      });
      expect(reassignRes.status).toBe(201);

      // getEventRoles returns orgAdmin + only manager/volunteer/viewer (not host) and no duplicates
      const rolesListRes = await app.request(`/api/v1/org/events/${event.id}/roles`, {
        headers: { Authorization: "Bearer owner-token" },
      });
      expect(rolesListRes.status).toBe(200);
      const rolesList = await rolesListRes.json();
      expect(rolesList.orgAdmin).toMatchObject({
        id: org.id,
        name: "Robotics Club",
        email: "robotics@college.edu",
        role: "admin",
      });
      expect(rolesList.roles).toHaveLength(3);
      expect(rolesList.roles.some((r: any) => r.role === "host" || r.role === "admin")).toBe(false);

      // Notifications were created with role and organisation name
      const managerNotifs = await services.notificationService.list({
        userId: managerUserId,
        role: "attendee",
      });
      expect(managerNotifs.items.length).toBeGreaterThanOrEqual(1);
      expect(managerNotifs.items[0].message).toContain("Robotics Club");
      expect(managerNotifs.items[0].message).toContain("Manager");
      expect(managerNotifs.items[0].message).toContain("RoboWars Finals");

      // /api/v1/events/managed lists assigned events for member
      const managedRes = await app.request("/api/v1/events/managed", {
        headers: { Authorization: "Bearer manager-token" },
      });
      expect(managedRes.status).toBe(200);
      const managedBody = await managedRes.json();
      expect(managedBody.items).toHaveLength(1);
      expect(managedBody.items[0].id).toBe(event.id);
      expect(managedBody.items[0].role).toBe("manager");
      expect(managedBody.items[0].organisationName).toBe("Robotics Club");

      // Outsider (who is only host, not org member / not management role) cannot access /org/events/:id
      const outsiderGetRes = await app.request(`/api/v1/org/events/${event.id}`, {
        headers: { Authorization: "Bearer outsider-token" },
      });
      expect(outsiderGetRes.status).toBe(403);

      // Viewer permissions: view-only (can view event & registrations, CANNOT approve/reject/cancel, scan/confirm/toggle attendance, edit, or manage roles)
      const viewerGetRes = await app.request(`/api/v1/org/events/${event.id}`, {
        headers: { Authorization: "Bearer viewer-token" },
      });
      expect(viewerGetRes.status).toBe(200);
      const viewerEvent = await viewerGetRes.json();
      expect(viewerEvent.myRole).toBe("viewer");

      const viewerRegsRes = await app.request(`/api/v1/org/events/${event.id}/registrations`, {
        headers: { Authorization: "Bearer viewer-token" },
      });
      expect(viewerRegsRes.status).toBe(200);

      const viewerApproveRes = await app.request(
        `/api/v1/org/events/${event.id}/registrations/${reg.id}/approve`,
        { method: "POST", headers: { Authorization: "Bearer viewer-token" } }
      );
      expect(viewerApproveRes.status).toBe(403);

      const viewerEditRes = await app.request(`/api/v1/events/${event.id}`, {
        method: "PUT",
        headers: { Authorization: "Bearer viewer-token", "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Hacked" }),
      });
      expect(viewerEditRes.status).toBe(403);

      const viewerRolesRes = await app.request(`/api/v1/org/events/${event.id}/roles`, {
        headers: { Authorization: "Bearer viewer-token" },
      });
      expect(viewerRolesRes.status).toBe(403);

      const viewerScanRes = await app.request(`/api/v1/org/events/${event.id}/attendance/scan`, {
        method: "POST",
        headers: { Authorization: "Bearer viewer-token", "Content-Type": "application/json" },
        body: JSON.stringify({ ticketCode: "CRK-ROBO1" }),
      });
      expect(viewerScanRes.status).toBe(403);

      const viewerConfirmRes = await app.request(`/api/v1/org/events/${event.id}/attendance/confirm`, {
        method: "POST",
        headers: { Authorization: "Bearer viewer-token", "Content-Type": "application/json" },
        body: JSON.stringify({ registrationId: reg.id }),
      });
      expect(viewerConfirmRes.status).toBe(403);

      // Volunteer permissions: can view registrations & scan/confirm attendance, CANNOT approve/reject/cancel/edit/roles
      const volunteerRegsRes = await app.request(`/api/v1/org/events/${event.id}/registrations`, {
        headers: { Authorization: "Bearer volunteer-token" },
      });
      expect(volunteerRegsRes.status).toBe(200);

      const volunteerApproveRes = await app.request(
        `/api/v1/org/events/${event.id}/registrations/${reg.id}/approve`,
        { method: "POST", headers: { Authorization: "Bearer volunteer-token" } }
      );
      expect(volunteerApproveRes.status).toBe(403);

      const volunteerCancelRes = await app.request(
        `/api/v1/org/events/${event.id}/registrations/${reg.id}/cancel`,
        { method: "POST", headers: { Authorization: "Bearer volunteer-token" } }
      );
      expect(volunteerCancelRes.status).toBe(403);

      const volunteerScanRes = await app.request(`/api/v1/org/events/${event.id}/attendance/scan`, {
        method: "POST",
        headers: { Authorization: "Bearer volunteer-token", "Content-Type": "application/json" },
        body: JSON.stringify({ ticketCode: "CRK-ROBO1" }),
      });
      expect(volunteerScanRes.status).toBe(200);

      const volunteerConfirmRes = await app.request(`/api/v1/org/events/${event.id}/attendance/confirm`, {
        method: "POST",
        headers: { Authorization: "Bearer volunteer-token", "Content-Type": "application/json" },
        body: JSON.stringify({ registrationId: reg.id }),
      });
      expect(volunteerConfirmRes.status).toBe(200);

      // Manager permissions: can approve registration, CANNOT edit event or manage roles
      const managerApproveRes = await app.request(
        `/api/v1/org/events/${event.id}/registrations/${reg.id}/approve`,
        { method: "POST", headers: { Authorization: "Bearer manager-token" } }
      );
      expect(managerApproveRes.status).toBe(200);

      const managerEditRes = await app.request(`/api/v1/events/${event.id}`, {
        method: "PUT",
        headers: { Authorization: "Bearer manager-token", "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Manager Hack" }),
      });
      expect(managerEditRes.status).toBe(403);

      const managerRolesRes = await app.request(`/api/v1/org/events/${event.id}/roles`, {
        headers: { Authorization: "Bearer manager-token" },
      });
      expect(managerRolesRes.status).toBe(403);

      // Org owner (sole Admin) can edit event and view roles
      const ownerEditRes = await app.request(`/api/v1/events/${event.id}`, {
        method: "PUT",
        headers: { Authorization: "Bearer owner-token", "Content-Type": "application/json" },
        body: JSON.stringify({ title: "RoboWars Grand Finals" }),
      });
      expect(ownerEditRes.status).toBe(200);
      expect((await ownerEditRes.json()).title).toBe("RoboWars Grand Finals");

      // Unassigned member cannot access org members or edit
      const unassignedMemberEditRes = await app.request(`/api/v1/events/${event.id}`, {
        method: "PUT",
        headers: { Authorization: "Bearer admin-token", "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Unauthorized Edit" }),
      });
      expect(unassignedMemberEditRes.status).toBe(403);

      const adminOrgMembersRes = await app.request("/api/v1/org/members", {
        headers: { Authorization: "Bearer admin-token" },
      });
      expect(adminOrgMembersRes.status).toBe(403);

      // Removing a member from the org immediately revokes their event access & removes from /managed
      await ports.memberRepo.delete(viewerMember.id);
      const removedViewerRes = await app.request(`/api/v1/org/events/${event.id}`, {
        headers: { Authorization: "Bearer viewer-token" },
      });
      expect(removedViewerRes.status).toBe(403);

      const removedViewerManagedRes = await app.request("/api/v1/events/managed", {
        headers: { Authorization: "Bearer viewer-token" },
      });
      expect((await removedViewerManagedRes.json()).items).toHaveLength(0);
    });

    it("removes event roles in an organisation when a user unjoins or is removed as a member", async () => {
      const { app, ports } = container;

      const orgOwnerId = "aaaa1111-1111-4111-8111-111111111111";
      const otherOrgOwnerId = "bbbb2222-2222-4222-8222-222222222222";
      const leavingUserId = "cccc3333-3333-4333-8333-333333333333";
      const removedUserId = "dddd4444-4444-4444-8444-444444444444";

      const org = await ports.orgRepo.create({
        ownerId: orgOwnerId,
        name: "Design Guild",
        email: "design@college.edu",
        status: "approved",
        isOtpVerified: true,
      });

      const otherOrg = await ports.orgRepo.create({
        ownerId: otherOrgOwnerId,
        name: "Photo Guild",
        email: "photo@college.edu",
        status: "approved",
        isOtpVerified: true,
      });

      await ports.memberRepo.create({
        organisationId: org.id,
        userId: leavingUserId,
        name: "Leaving Member",
        email: "leaving@college.edu",
        role: "member",
      });
      await ports.memberRepo.create({
        organisationId: otherOrg.id,
        userId: leavingUserId,
        name: "Leaving Member",
        email: "leaving@college.edu",
        role: "member",
      });
      const removedMember = await ports.memberRepo.create({
        organisationId: org.id,
        userId: removedUserId,
        name: "Removed Member",
        email: "removed@college.edu",
        role: "member",
      });

      const orgEvent = await ports.eventRepo.create({
        organisationId: org.id,
        title: "Design Sprint",
        slug: "design-sprint",
        description: "Sprint",
        startDate: new Date(Date.now() + 86400000),
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      const otherEvent = await ports.eventRepo.create({
        organisationId: otherOrg.id,
        title: "Photo Walk",
        slug: "photo-walk",
        description: "Walk",
        startDate: new Date(Date.now() + 86400000),
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      await ports.eventRepo.assignRole(orgEvent.id, leavingUserId, "manager");
      await ports.eventRepo.assignRole(orgEvent.id, removedUserId, "volunteer");
      await ports.eventRepo.assignRole(otherEvent.id, leavingUserId, "viewer");

      const originalVerify = ports.authProvider.verifyToken;
      ports.authProvider.verifyToken = async (token: string) => {
        if (token === "owner-token") return { userId: orgOwnerId, email: "design@college.edu" };
        if (token === "leaving-token") return { userId: leavingUserId, email: "leaving@college.edu" };
        return originalVerify.call(ports.authProvider, token);
      };

      // User unjoins the organisation -> their event role in that org is removed, other org intact
      const leaveRes = await app.request(`/api/v1/communities/${org.id}/join`, {
        method: "DELETE",
        headers: { Authorization: "Bearer leaving-token" },
      });
      expect(leaveRes.status).toBe(200);

      const orgRolesAfterLeave = await ports.eventRepo.findRoles(orgEvent.id);
      expect(orgRolesAfterLeave.some((r) => r.userId === leavingUserId)).toBe(false);
      expect(orgRolesAfterLeave.some((r) => r.userId === removedUserId)).toBe(true);

      const otherRolesAfterLeave = await ports.eventRepo.findRoles(otherEvent.id);
      expect(otherRolesAfterLeave.some((r) => r.userId === leavingUserId)).toBe(true);

      // Owner removes member -> their event role in that org is also removed
      const removeRes = await app.request(`/api/v1/org/members/${removedMember.id}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer owner-token" },
      });
      expect(removeRes.status).toBe(200);

      const orgRolesAfterRemove = await ports.eventRepo.findRoles(orgEvent.id);
      expect(orgRolesAfterRemove).toHaveLength(0);
    });
  });

  describe("organisation about", () => {
    it("gets and updates organisation about fields, validates image key prefixes, and restricts access to approved orgs", async () => {
      const { app, ports } = container;

      const orgOwnerId = "88888888-8888-4888-8888-888888888888";
      const memberId = "99999999-9999-4999-8999-999999999999";

      await ports.orgRepo.create({
        ownerId: orgOwnerId,
        name: "TinkerHub Campus",
        email: "tinkerhub@campus.edu",
        status: "approved",
        isOtpVerified: true,
      });

      const originalVerify = ports.authProvider.verifyToken;
      ports.authProvider.verifyToken = async (token: string) => {
        if (token === "about-org-token") return { userId: orgOwnerId, email: "tinkerhub@campus.edu" };
        if (token === "about-member-token") return { userId: memberId, email: "student@campus.edu" };
        return originalVerify.call(ports.authProvider, token);
      };

      // Non-org user is forbidden
      const forbiddenRes = await app.request("/api/v1/org/about", {
        headers: { Authorization: "Bearer about-member-token" },
      });
      expect(forbiddenRes.status).toBe(403);

      // Org fetches initial about
      const getRes = await app.request("/api/v1/org/about", {
        headers: { Authorization: "Bearer about-org-token" },
      });
      expect(getRes.status).toBe(200);
      const initial = await getRes.json();
      expect(initial.about.name).toBe("TinkerHub Campus");

      // Rejects invalid storage key prefix
      const badKeyRes = await app.request("/api/v1/org/about", {
        method: "PUT",
        headers: { Authorization: "Bearer about-org-token", "Content-Type": "application/json" },
        body: JSON.stringify({ logoKey: "orgs/other-org/logo.png" }),
      });
      expect(badKeyRes.status).toBe(400);

      // Updates all about fields including media keys
      const putRes = await app.request("/api/v1/org/about", {
        method: "PUT",
        headers: { Authorization: "Bearer about-org-token", "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "TinkerHub CET",
          category: "Tech",
          tagline: "Peer-to-peer tech learning community",
          description: "Hands-on workshops, hackathons, and study jams.",
          logoKey: `orgs/${orgOwnerId}/logo.png`,
          bannerKey: `orgs/${orgOwnerId}/banner.jpg`,
          contactEmail: "hello@tinkerhub.org",
          phone: "+91 9876543210",
          website: "https://tinkerhub.org",
          location: "CET Campus, Trivandrum",
          instagramUrl: "https://instagram.com/tinkerhub",
          linkedinUrl: "https://linkedin.com/company/tinkerhub",
          facebookUrl: "https://facebook.com/tinkerhub",
          youtubeUrl: "https://youtube.com/@tinkerhub",
          githubUrl: "https://github.com/tinkerhub",
          mission: "Empower students to learn by building.",
          vision: "A thriving maker culture on every campus.",
        }),
      });
      expect(putRes.status).toBe(200);
      const updated = await putRes.json();
      expect(updated.about.name).toBe("TinkerHub CET");
      expect(updated.about.category).toBe("Tech");
      expect(updated.about.logoUrl).toContain(`orgs/${orgOwnerId}/logo.png`);
      expect(updated.about.bannerUrl).toContain(`orgs/${orgOwnerId}/banner.jpg`);
      expect(updated.about.instagramUrl).toBe("https://instagram.com/tinkerhub");
      expect(updated.about.mission).toBe("Empower students to learn by building.");
    });
  });

  describe("organisation member invites", () => {
    it("looks up user by CKL ID or email, sends invite notification, prevents duplicates/unauthorized accept, and adds member on accept", async () => {
      const { app, ports } = container;

      const orgOwnerId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
      const aliceId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
      const bobId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

      await ports.orgRepo.create({
        ownerId: orgOwnerId,
        name: "IEDC Tech Club",
        email: "iedc@campus.edu",
        status: "approved",
        isOtpVerified: true,
      });

      await ports.profileRepo.create({
        userId: aliceId,
        email: "alice@campus.edu",
        fullName: "Alice Johnson",
        cklId: "CKL-9102",
        college: "CET",
        branch: "CSE",
        isProfileCompleted: true,
      });

      await ports.profileRepo.create({
        userId: bobId,
        email: "bob@campus.edu",
        fullName: "Bob Kumar",
        cklId: "CKL-9103",
        college: "CET",
        branch: "ECE",
        isProfileCompleted: true,
      });

      const originalVerify = ports.authProvider.verifyToken;
      ports.authProvider.verifyToken = async (token: string) => {
        if (token === "invite-org-token") return { userId: orgOwnerId, email: "iedc@campus.edu" };
        if (token === "alice-token") return { userId: aliceId, email: "alice@campus.edu" };
        if (token === "bob-token") return { userId: bobId, email: "bob@campus.edu" };
        return originalVerify.call(ports.authProvider, token);
      };

      // Lookup by CKL ID
      const lookupRes = await app.request("/api/v1/org/members/lookup?identifier=CKL-9102", {
        headers: { Authorization: "Bearer invite-org-token" },
      });
      expect(lookupRes.status).toBe(200);
      const lookupJson = await lookupRes.json();
      expect(lookupJson.found).toBe(true);
      expect(lookupJson.candidate.name).toBe("Alice Johnson");
      expect(lookupJson.candidate.cklId).toBe("CKL-9102");

      // Lookup by Email
      const emailLookupRes = await app.request("/api/v1/org/members/lookup?identifier=bob@campus.edu", {
        headers: { Authorization: "Bearer invite-org-token" },
      });
      expect((await emailLookupRes.json()).candidate.userId).toBe(bobId);

      // Invite Alice by CKL ID
      const inviteRes = await app.request("/api/v1/org/members/invite", {
        method: "POST",
        headers: { Authorization: "Bearer invite-org-token", "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: "CKL-9102", role: "lead", department: "CSE" }),
      });
      expect(inviteRes.status).toBe(201);
      const { invite } = await inviteRes.json();
      expect(invite.userId).toBe(aliceId);
      expect(invite.role).toBe("lead");
      expect(invite.status).toBe("pending");

      // Duplicate pending invite is rejected
      const dupRes = await app.request("/api/v1/org/members/invite", {
        method: "POST",
        headers: { Authorization: "Bearer invite-org-token", "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: "CKL-9102", role: "member" }),
      });
      expect(dupRes.status).toBe(409);

      // Alice sees the org_invite notification in Invites filter
      const notifRes = await app.request("/api/v1/notifications?filter=invites", {
        headers: { Authorization: "Bearer alice-token" },
      });
      expect(notifRes.status).toBe(200);
      const notifList = await notifRes.json();
      expect(notifList.items).toHaveLength(1);
      expect(notifList.items[0].type).toBe("org_invite");
      expect(notifList.items[0].orgId).toBe(orgOwnerId);
      expect(notifList.items[0].orgName).toBe("IEDC Tech Club");
      expect(notifList.items[0].inviteId).toBe(invite.id);

      // Bob cannot accept Alice's invite
      const wrongUserAccept = await app.request(`/api/v1/org/invites/${invite.id}/accept`, {
        method: "POST",
        headers: { Authorization: "Bearer bob-token" },
      });
      expect(wrongUserAccept.status).toBe(403);

      // Alice accepts invite and joins organisation
      const acceptRes = await app.request(`/api/v1/org/invites/${invite.id}/accept`, {
        method: "POST",
        headers: { Authorization: "Bearer alice-token" },
      });
      expect(acceptRes.status).toBe(200);
      const acceptData = await acceptRes.json();
      expect(acceptData.success).toBe(true);
      expect(acceptData.orgId).toBe(orgOwnerId);

      // Alice now appears in org members list
      const membersRes = await app.request("/api/v1/org/members", {
        headers: { Authorization: "Bearer invite-org-token" },
      });
      const membersJson = await membersRes.json();
      expect(membersJson.items).toHaveLength(1);
      expect(membersJson.items[0].userId).toBe(aliceId);
      expect(membersJson.items[0].role).toBe("lead");
      expect(membersJson.items[0].cklId).toBe("CKL-9102");

      // Invite Bob, then Bob rejects
      const inviteBobRes = await app.request("/api/v1/org/members/invite", {
        method: "POST",
        headers: { Authorization: "Bearer invite-org-token", "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: "bob@campus.edu", role: "member" }),
      });
      expect(inviteBobRes.status).toBe(201);
      const bobInvite = (await inviteBobRes.json()).invite;

      const declineRes = await app.request(`/api/v1/org/invites/${bobInvite.id}/decline`, {
        method: "POST",
        headers: { Authorization: "Bearer bob-token" },
      });
      expect(declineRes.status).toBe(200);

      // Bob did not join members list
      const membersAfterDecline = await (
        await app.request("/api/v1/org/members", {
          headers: { Authorization: "Bearer invite-org-token" },
        })
      ).json();
      expect(membersAfterDecline.items).toHaveLength(1);

      // Invite list includes declined (rejected) and excludes accepted (approved)
      const invitesListRes = await app.request("/api/v1/org/members/invites", {
        headers: { Authorization: "Bearer invite-org-token" },
      });
      expect(invitesListRes.status).toBe(200);
      const invitesListJson = await invitesListRes.json();
      expect(invitesListJson.items).toHaveLength(1);
      expect(invitesListJson.items[0].id).toBe(bobInvite.id);
      expect(invitesListJson.items[0].status).toBe("rejected");

      // Re-invite Bob after declining, then Bob accepts -> Bob is removed from declined list
      const reinviteBobRes = await app.request("/api/v1/org/members/invite", {
        method: "POST",
        headers: { Authorization: "Bearer invite-org-token", "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: "bob@campus.edu", role: "co-lead" }),
      });
      expect(reinviteBobRes.status).toBe(201);
      const bobSecondInvite = (await reinviteBobRes.json()).invite;

      const bobAcceptRes = await app.request(`/api/v1/org/invites/${bobSecondInvite.id}/accept`, {
        method: "POST",
        headers: { Authorization: "Bearer bob-token" },
      });
      expect(bobAcceptRes.status).toBe(200);

      const invitesAfterAccept = await (
        await app.request("/api/v1/org/members/invites", {
          headers: { Authorization: "Bearer invite-org-token" },
        })
      ).json();
      expect(invitesAfterAccept.items).toHaveLength(0);

      const membersAfterReinviteAccept = await (
        await app.request("/api/v1/org/members", {
          headers: { Authorization: "Bearer invite-org-token" },
        })
      ).json();
      expect(membersAfterReinviteAccept.items).toHaveLength(2);

      // Removing a member removes them from org and sends an important notification
      const bobMemberRecord = membersAfterReinviteAccept.items.find((m: any) => m.userId === bobId);
      expect(bobMemberRecord).toBeDefined();

      const removeBobRes = await app.request(`/api/v1/org/members/${bobMemberRecord.id}`, {
        method: "DELETE",
        headers: { Authorization: "Bearer invite-org-token" },
      });
      expect(removeBobRes.status).toBe(200);

      const membersAfterRemove = await (
        await app.request("/api/v1/org/members", {
          headers: { Authorization: "Bearer invite-org-token" },
        })
      ).json();
      expect(membersAfterRemove.items).toHaveLength(1);

      const bobNotifications = await (
        await app.request("/api/v1/notifications?filter=all", {
          headers: { Authorization: "Bearer bob-token" },
        })
      ).json();
      const removedNotif = bobNotifications.items.find((n: any) => n.title === "Removed from Organisation");
      expect(removedNotif).toBeDefined();
      expect(removedNotif.message).toContain("IEDC Tech Club");
    });

    it("marks older org_invite notifications for the same organisation as read when a new invite is sent without affecting other organisations", async () => {
      const { app, ports } = container;
      const bobId = "55555555-5555-4555-8555-555555555511";
      const inviteOrgOwnerId = "55555555-5555-4555-8555-555555555512";
      const otherOrgOwnerId = "55555555-5555-4555-8555-555555555513";

      const originalVerify = ports.authProvider.verifyToken;
      ports.authProvider.verifyToken = async (token: string) => {
        if (token === "bob-dupe-token") return { userId: bobId, email: "bob-dupe@example.com" };
        if (token === "invite-org2-token") return { userId: inviteOrgOwnerId, email: "invite-org2@example.com" };
        return originalVerify.call(ports.authProvider, token);
      };

      await ports.profileRepo.create({
        userId: bobId,
        fullName: "Bob Dupe",
        email: "bob-dupe@example.com",
        cklId: "CKL-DUPE01",
      });
      await ports.profileRepo.create({
        userId: inviteOrgOwnerId,
        fullName: "Invite Org Owner",
        email: "invite-org2@example.com",
      });

      const alphaOrg = await ports.orgRepo.create({
        ownerId: inviteOrgOwnerId,
        name: "Alpha Org",
        email: "invite-org2@example.com",
        status: "approved",
        isOtpVerified: true,
      });
      const betaOrg = await ports.orgRepo.create({
        ownerId: otherOrgOwnerId,
        name: "Beta Org",
        email: "other-org@example.com",
        status: "approved",
        isOtpVerified: true,
      });

      // Seed an old unread org_invite for Alpha Org and an unread org_invite for Beta Org
      const oldAlphaNotif = await ports.notificationRepo.create({
        userId: bobId,
        type: "org_invite",
        title: "Invite to join Alpha Org",
        message: "Alpha Org invited you to join as member.",
        isRead: false,
        orgId: alphaOrg.id,
        inviteId: "55555555-5555-4555-8555-555555555599",
        inviteStatus: "pending",
      });
      const betaNotif = await ports.notificationRepo.create({
        userId: bobId,
        type: "org_invite",
        title: "Invite to join Beta Org",
        message: "Beta Org invited you to join as member.",
        isRead: false,
        orgId: betaOrg.id,
        inviteId: "55555555-5555-4555-8555-555555555598",
        inviteStatus: "pending",
      });

      // Alpha Org sends a new invite
      const inviteRes = await app.request("/api/v1/org/members/invite", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer invite-org2-token",
        },
        body: JSON.stringify({ identifier: "CKL-DUPE01", role: "member" }),
      });
      expect(inviteRes.status).toBe(201);

      const listRes = await app.request("/api/v1/notifications?filter=invites", {
        headers: { Authorization: "Bearer bob-dupe-token" },
      });
      expect(listRes.status).toBe(200);
      const listBody = await listRes.json();

      const oldAlphaAfter = listBody.items.find((n: any) => n.id === oldAlphaNotif.id);
      const betaAfter = listBody.items.find((n: any) => n.id === betaNotif.id);
      const newAlphaAfter = listBody.items.find(
        (n: any) => n.orgId === alphaOrg.id && n.id !== oldAlphaNotif.id
      );

      expect(oldAlphaAfter?.isRead).toBe(true);
      expect(newAlphaAfter?.isRead).toBe(false);
      expect(betaAfter?.isRead).toBe(false);
    });
  });

  describe("public communities", () => {
    it("lists approved organisations publicly with search, category, and sort filters", async () => {
      const { app, ports } = container;

      await ports.orgRepo.create({
        ownerId: "66666666-6666-4666-8666-666666666601",
        name: "Robotics Society",
        email: "robotics@campus.edu",
        status: "approved",
        isOtpVerified: true,
        cklVerified: true,
        category: "Tech",
        tagline: "Build autonomous bots",
      });
      await ports.orgRepo.create({
        ownerId: "66666666-6666-4666-8666-666666666602",
        name: "Drama Club",
        email: "drama@campus.edu",
        status: "approved",
        isOtpVerified: true,
        cklVerified: false,
        category: "Cultural",
        tagline: "Stage and theatre arts",
      });
      await ports.orgRepo.create({
        ownerId: "66666666-6666-4666-8666-666666666603",
        name: "Pending Club",
        email: "pending@campus.edu",
        status: "pending",
        isOtpVerified: false,
        category: "Tech",
      });

      const allRes = await app.request("/api/v1/communities?sort=alphabetical");
      expect(allRes.status).toBe(200);
      const allJson = await allRes.json();
      expect(allJson.items.some((c: any) => c.name === "Pending Club")).toBe(false);
      expect(allJson.items.some((c: any) => c.name === "Robotics Society" && c.cklVerified === true)).toBe(true);

      const techRes = await app.request("/api/v1/communities?category=Tech&search=bots");
      expect(techRes.status).toBe(200);
      const techJson = await techRes.json();
      expect(techJson.items).toHaveLength(1);
      expect(techJson.items[0].name).toBe("Robotics Society");

      const verifiedRes = await app.request("/api/v1/communities?verifiedFilter=verified");
      expect(verifiedRes.status).toBe(200);
      const verifiedJson = await verifiedRes.json();
      expect(verifiedJson.items.every((c: any) => c.cklVerified === true)).toBe(true);
      expect(verifiedJson.items.some((c: any) => c.name === "Robotics Society")).toBe(true);
      expect(verifiedJson.items.some((c: any) => c.name === "Drama Club")).toBe(false);

      const independentRes = await app.request("/api/v1/communities?verifiedFilter=independent");
      expect(independentRes.status).toBe(200);
      const independentJson = await independentRes.json();
      expect(independentJson.items.every((c: any) => c.cklVerified === false)).toBe(true);
      expect(independentJson.items.some((c: any) => c.name === "Drama Club")).toBe(true);
      expect(independentJson.items.some((c: any) => c.name === "Robotics Society")).toBe(false);
    });
  });

  describe("community settings, visibility, discovery, join requests, roles & danger zone", () => {
    it("enforces visibility, hiddenFromDiscovery, joining methods, join requests, roles, disabling, and permanent deletion", async () => {
      const { app, ports } = container;
      const orgId = "88888888-8888-4888-8888-888888888801";
      const userAId = "88888888-8888-4888-8888-888888888802";
      const userBId = "88888888-8888-4888-8888-888888888803";

      await ports.orgRepo.create({
        ownerId: orgId,
        name: "AI Builders Club",
        email: "ai@campus.edu",
        status: "approved",
        isOtpVerified: true,
        category: "Tech",
        tagline: "Practical AI builders",
      });

      await ports.eventRepo.create({
        organisationId: orgId,
        title: "AI Demo Day",
        slug: "ai-demo-day",
        description: "Showcase AI projects",
        startDate: new Date(Date.now() + 86400000),
        status: "published",
        visibility: "public",
        isFeatured: false,
        isPaid: false,
        isTeamEvent: false,
      });

      await ports.profileRepo.create({
        userId: userAId,
        email: "alice@campus.edu",
        fullName: "Alice",
        isProfileCompleted: true,
      });
      await ports.profileRepo.create({
        userId: userBId,
        email: "bob@campus.edu",
        fullName: "Bob",
        isProfileCompleted: true,
      });

      const orgToken = "settings-org-token";
      const userAToken = "settings-usera-token";
      const userBToken = "settings-userb-token";
      const originalVerify = ports.authProvider.verifyToken;
      ports.authProvider.verifyToken = async (token: string) => {
        if (token === orgToken) return { userId: orgId, email: "ai@campus.edu" };
        if (token === userAToken) return { userId: userAId, email: "alice@campus.edu" };
        if (token === userBToken) return { userId: userBId, email: "bob@campus.edu" };
        return originalVerify(token);
      };

      try {
        // 1. Non-org user cannot access org settings
        const forbiddenRes = await app.request("/api/v1/org/settings", {
          headers: { Authorization: `Bearer ${userAToken}` },
        });
        expect(forbiddenRes.status).toBe(403);

        // 2. Private community STILL appears in discovery when hiddenFromDiscovery=false,
        //    but hides internal events/announcements from non-members
        const privateUpdateRes = await app.request("/api/v1/org/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${orgToken}` },
          body: JSON.stringify({ visibility: "private", hiddenFromDiscovery: false }),
        });
        expect(privateUpdateRes.status).toBe(200);
        expect((await privateUpdateRes.json()).settings.visibility).toBe("private");

        const discoveryPrivate = await (await app.request("/api/v1/communities")).json();
        const foundPrivate = discoveryPrivate.items.find((c: any) => c.id === orgId);
        expect(foundPrivate).toBeDefined();
        expect(foundPrivate.visibility).toBe("private");

        const nonMemberDetail = await (
          await app.request(`/api/v1/communities/${orgId}`, {
            headers: { Authorization: `Bearer ${userAToken}` },
          })
        ).json();
        expect(nonMemberDetail.community.name).toBe("AI Builders Club");
        expect(nonMemberDetail.community.visibility).toBe("private");
        expect(nonMemberDetail.events).toHaveLength(0);

        // 3. Hidden from Discovery hides community from discovery without changing visibility
        const hideRes = await app.request("/api/v1/org/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${orgToken}` },
          body: JSON.stringify({ hiddenFromDiscovery: true }),
        });
        expect(hideRes.status).toBe(200);
        const hiddenSettings = (await hideRes.json()).settings;
        expect(hiddenSettings.visibility).toBe("private");
        expect(hiddenSettings.hiddenFromDiscovery).toBe(true);

        const discoveryHidden = await (await app.request("/api/v1/communities")).json();
        expect(discoveryHidden.items.some((c: any) => c.id === orgId)).toBe(false);

        // Direct URL still works for hidden community
        const directRes = await app.request(`/api/v1/communities/${orgId}`);
        expect(directRes.status).toBe(200);

        // 4. Create custom role, set as defaultRole, and test Request-to-Join (manual approval)
        const createRoleRes = await app.request("/api/v1/org/roles", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${orgToken}` },
          body: JSON.stringify({
            name: "Contributor",
            description: "Active community contributor",
            color: "#0EA5E9",
            permissions: ["events.view", "announcements.view"],
          }),
        });
        expect(createRoleRes.status).toBe(201);
        const contributorRole = (await createRoleRes.json()).role;

        await app.request("/api/v1/org/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${orgToken}` },
          body: JSON.stringify({
            joiningMethod: "request",
            joinRequestsEnabled: true,
            joinRequestApprovalMode: "manual",
            defaultRole: contributorRole.slug,
          }),
        });

        // User A submits join request -> pending
        const reqJoinRes = await app.request(`/api/v1/communities/${orgId}/join`, {
          method: "POST",
          headers: { Authorization: `Bearer ${userAToken}` },
        });
        expect(reqJoinRes.status).toBe(200);
        const reqJoinJson = await reqJoinRes.json();
        expect(reqJoinJson.joined).toBe(false);
        expect(reqJoinJson.requestStatus).toBe("pending");

        // Duplicate pending request is rejected
        const dupReqRes = await app.request(`/api/v1/communities/${orgId}/join`, {
          method: "POST",
          headers: { Authorization: `Bearer ${userAToken}` },
        });
        expect(dupReqRes.status).toBe(409);

        // Admin lists and approves User A's request -> assigns Contributor role
        const listReqJson = await (
          await app.request("/api/v1/org/join-requests?status=pending", {
            headers: { Authorization: `Bearer ${orgToken}` },
          })
        ).json();
        expect(listReqJson.items).toHaveLength(1);
        const reqId = listReqJson.items[0].id;

        const approveRes = await app.request(`/api/v1/org/join-requests/${reqId}/approve`, {
          method: "POST",
          headers: { Authorization: `Bearer ${orgToken}` },
        });
        expect(approveRes.status).toBe(200);
        expect((await approveRes.json()).request.status).toBe("approved");

        // Approved member can now see internal private events!
        const memberDetail = await (
          await app.request(`/api/v1/communities/${orgId}`, {
            headers: { Authorization: `Bearer ${userAToken}` },
          })
        ).json();
        expect(memberDetail.community.isMember).toBe(true);
        expect(memberDetail.community.membershipRole).toBe(contributorRole.slug);
        expect(memberDetail.events).toHaveLength(1);

        // 5. Cannot delete role assigned to a member
        const deleteAssignedRoleRes = await app.request(`/api/v1/org/roles/${contributorRole.id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${orgToken}` },
        });
        expect(deleteAssignedRoleRes.status).toBe(400);

        // 6. Auto-approve mode grants immediate membership to User B
        await app.request("/api/v1/org/settings", {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${orgToken}` },
          body: JSON.stringify({ joinRequestApprovalMode: "auto" }),
        });
        const autoJoinRes = await app.request(`/api/v1/communities/${orgId}/join`, {
          method: "POST",
          headers: { Authorization: `Bearer ${userBToken}` },
        });
        expect(autoJoinRes.status).toBe(200);
        const autoJoinJson = await autoJoinRes.json();
        expect(autoJoinJson.joined).toBe(true);
        expect(autoJoinJson.requestStatus).toBe("approved");

        // 7. Disable community keeps it discoverable/readable, blocks joining; then reactivate
        const disableRes = await app.request("/api/v1/org/disable", {
          method: "POST",
          headers: { Authorization: `Bearer ${orgToken}` },
        });
        expect(disableRes.status).toBe(200);
        expect((await disableRes.json()).isDisabled).toBe(true);

        const disabledDetailRes = await app.request(`/api/v1/communities/${orgId}`, {
          headers: { Authorization: `Bearer ${userAToken}` },
        });
        expect(disabledDetailRes.status).toBe(200);

        const enableRes = await app.request("/api/v1/org/enable", {
          method: "POST",
          headers: { Authorization: `Bearer ${orgToken}` },
        });
        expect(enableRes.status).toBe(200);
        expect((await enableRes.json()).isDisabled).toBe(false);

        // 7b. Archive community hides it from discovery and blocks all access, then unarchive
        const archiveRes = await app.request("/api/v1/org/archive", {
          method: "POST",
          headers: { Authorization: `Bearer ${orgToken}` },
        });
        expect(archiveRes.status).toBe(200);
        expect((await archiveRes.json()).isArchived).toBe(true);

        const archivedDetailRes = await app.request(`/api/v1/communities/${orgId}`, {
          headers: { Authorization: `Bearer ${userAToken}` },
        });
        expect(archivedDetailRes.status).toBe(403);

        const unarchiveRes = await app.request("/api/v1/org/unarchive", {
          method: "POST",
          headers: { Authorization: `Bearer ${orgToken}` },
        });
        expect(unarchiveRes.status).toBe(200);
        expect((await unarchiveRes.json()).isArchived).toBe(false);

        // 8. Activity logs recorded actions
        const logsJson = await (
          await app.request("/api/v1/org/activity-logs?limit=20", {
            headers: { Authorization: `Bearer ${orgToken}` },
          })
        ).json();
        expect(logsJson.items.some((l: any) => l.action === "join_request.approved")).toBe(true);
        expect(logsJson.items.some((l: any) => l.action === "community.disabled")).toBe(true);
        expect(logsJson.items.some((l: any) => l.action === "community.archived")).toBe(true);

        // 9. Permanent delete requires exact "delete [community name]"
        const badDelete = await app.request("/api/v1/org/community", {
          method: "DELETE",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${orgToken}` },
          body: JSON.stringify({ confirmText: "AI Builders Club" }),
        });
        expect(badDelete.status).toBe(400);

        const okDelete = await app.request("/api/v1/org/community", {
          method: "DELETE",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${orgToken}` },
          body: JSON.stringify({ confirmText: "delete AI Builders Club" }),
        });
        expect(okDelete.status).toBe(200);
        expect(await ports.orgRepo.findById(orgId)).toBeNull();
      } finally {
        ports.authProvider.verifyToken = originalVerify;
      }
    });
  });
});

