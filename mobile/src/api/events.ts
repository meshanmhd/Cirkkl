import { apiFetch } from "./client";
import {
  EventDetail,
  GetMineRegistrationOutput,
  ListEventsInput,
  ListEventsOutput,
  ListManagedEventsOutput,
  MyTicketsOutput,
  RegisterForEventInput,
  RegisterForEventOutput,
} from "@/src/types";

export async function getEvents(params: ListEventsInput = {}): Promise<ListEventsOutput> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.category) query.set("category", params.category);
  if (params.timeFilter) query.set("timeFilter", params.timeFilter);
  if (params.cursor) query.set("cursor", params.cursor);
  if (params.limit != null) query.set("limit", String(params.limit));

  const qs = query.toString();
  return apiFetch<ListEventsOutput>(qs ? `/events?${qs}` : "/events", {
    method: "GET",
  });
}

export async function getEvent(idOrSlug: string): Promise<EventDetail> {
  return apiFetch<EventDetail>(`/events/${encodeURIComponent(idOrSlug)}`, {
    method: "GET",
  });
}

export async function joinEvent(
  eventId: string,
  input: Omit<RegisterForEventInput, "eventId"> = {}
): Promise<RegisterForEventOutput> {
  return apiFetch<RegisterForEventOutput>(`/events/${encodeURIComponent(eventId)}/registrations`, {
    method: "POST",
    body: JSON.stringify({
      fieldValues: input.fieldValues ?? {},
      transactionId: input.transactionId ?? null,
      ticketTierId: input.ticketTierId ?? null,
      paymentProofKey: input.paymentProofKey ?? null,
      isTeamEvent: input.isTeamEvent ?? false,
      teamName: input.teamName,
      teamMates: input.teamMates ?? [],
    }),
  });
}

export async function getMyRegistration(eventId: string): Promise<GetMineRegistrationOutput> {
  return apiFetch<GetMineRegistrationOutput>(
    `/events/${encodeURIComponent(eventId)}/my-registration`,
    { method: "GET" }
  );
}

export async function getMyTickets(): Promise<MyTicketsOutput> {
  return apiFetch<MyTicketsOutput>("/registrations/my-tickets", {
    method: "GET",
  });
}

export async function getManagedEvents(): Promise<ListManagedEventsOutput> {
  return apiFetch<ListManagedEventsOutput>("/events/managed", {
    method: "GET",
  });
}
