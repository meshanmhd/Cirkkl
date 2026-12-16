import { Operation } from "./common";
import {
  signupOperation,
  loginOperation,
  logoutOperation,
  verifyOrgOtpOperation,
  meOperation,
  resendOrgOtpOperation,
} from "./auth";
import { getOrgOtpOperation } from "./admin";
import {
  listEventsOperation,
  getEventOperation,
  getForOrgOperation,
  createEventOperation,
  updateEventOperation,
  deleteEventOperation,
  updateEventStatusOperation,
  listOrgEventsOperation,
  listManagedEventsOperation,
} from "./events";
import {
  registerForEventOperation,
  acceptTeamInviteOperation,
  declineTeamInviteOperation,
  myTicketsOperation,
  getMineRegistrationOperation,
  lookupTeammateOperation,
} from "./registrations";
import { createPaymentOperation } from "./payments";
import {
  getOrgEventRegistrationsOperation,
  approveRegistrationOperation,
  rejectRegistrationOperation,
  cancelRegistrationOperation,
  toggleAttendanceOperation,
  getEventRolesOperation,
  createEventRoleOperation,
  deleteEventRoleOperation,
  listMembersOperation,
  updateMemberRoleOperation,
  scanAttendanceOperation,
  confirmAttendanceOperation,
  getOrgAboutOperation,
  updateOrgAboutOperation,
} from "./org";
import {
  listNotificationsOperation,
  markNotificationReadOperation,
  markAllNotificationsReadOperation,
  deleteNotificationOperation,
  unreadNotificationsCountOperation,
  streamNotificationsOperation,
} from "./notifications";
import {
  getProfileOperation,
  updateProfileOperation,
  updateAvatarOperation,
  searchCollegesOperation,
} from "./profile";
import { requestUploadOperation } from "./uploads";

export const operations = [
  signupOperation,
  loginOperation,
  logoutOperation,
  verifyOrgOtpOperation,
  resendOrgOtpOperation,
  meOperation,
  listEventsOperation,
  getEventOperation,
  getForOrgOperation,
  createEventOperation,
  updateEventOperation,
  deleteEventOperation,
  updateEventStatusOperation,
  listOrgEventsOperation,
  listManagedEventsOperation,
  registerForEventOperation,
  acceptTeamInviteOperation,
  declineTeamInviteOperation,
  myTicketsOperation,
  getMineRegistrationOperation,
  lookupTeammateOperation,
  createPaymentOperation,
  getOrgEventRegistrationsOperation,
  approveRegistrationOperation,
  rejectRegistrationOperation,
  cancelRegistrationOperation,
  toggleAttendanceOperation,
  getEventRolesOperation,
  createEventRoleOperation,
  deleteEventRoleOperation,
  listMembersOperation,
  updateMemberRoleOperation,
  scanAttendanceOperation,
  confirmAttendanceOperation,
  getOrgAboutOperation,
  updateOrgAboutOperation,
  listNotificationsOperation,
  markNotificationReadOperation,
  markAllNotificationsReadOperation,
  deleteNotificationOperation,
  unreadNotificationsCountOperation,
  streamNotificationsOperation,
  getProfileOperation,
  updateProfileOperation,
  updateAvatarOperation,
  searchCollegesOperation,
  requestUploadOperation,
  getOrgOtpOperation,
] as const;

export const operationsMap: Record<string, Operation> = Object.fromEntries(
  operations.map((op) => [op.name, op])
);
