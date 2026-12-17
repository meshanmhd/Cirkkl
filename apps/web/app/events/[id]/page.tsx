import { notFound, redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/server";
import Link from "next/link";
import { ArrowLeft, Calendar, Clock, MapPin, Ticket, User, Users, Globe, ExternalLink, Info, ShieldCheck, Banknote, Camera, Lock } from "lucide-react";
import { Metadata } from "next";
import ServerNavbar from "@/components/layout/ServerNavbar";
import Footer from "@/components/layout/Footer";
import { SlideButton } from "@/components/ui/SlideButton";
import { StickyRegisterBar } from "@/components/ui/StickyRegisterBar";
import CursorGrid from "@/components/CursorGrid";
import EventActionsMenu from "@/components/events/EventActionsMenu";
import { format, parse } from "date-fns";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { api, ApiError } from "@/lib/api";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  try {
    const res = await api.events.get(id);
    return { title: `${res.title} | Campus Events` };
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      return { title: "Private Event | Cirkkl" };
    }
    return { title: "Event Not Found" };
  }
}

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthContext();
  if (auth.role === "organisation" || auth.org) {
    redirect("/dashboard/events");
  }

  const { id } = await params;
  let apiEvent;
  try {
    const res = await api.events.get(id);
    apiEvent = res;
  } catch (err) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      const needsAuth = err.status === 401;
      return (
        <>
          <ServerNavbar />
          <main className="min-h-screen bg-[#F7F7F8] pt-32 pb-24 px-6 flex items-center justify-center">
            <div className="max-w-md w-full bg-white rounded-[20px] border border-[#E5E5EA] p-8 text-center">
              <div className="w-12 h-12 rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] flex items-center justify-center mx-auto mb-5">
                <Lock size={20} className="text-[#111111]" strokeWidth={1.5} />
              </div>
              <p className="text-xs font-semibold uppercase tracking-widest mb-2" style={{ color: "#cfe467" }}>
                Private Event
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-[#111111] mb-3">
                {needsAuth ? "Sign in to view this event" : "Members-only event"}
              </h1>
              <p className="text-sm leading-relaxed text-[#6E6E73] mb-7">
                {needsAuth
                  ? "This private event is only visible to members of the hosting organisation. Log in with your member account to continue."
                  : "This private event is restricted to members of the hosting organisation."}
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                {needsAuth && (
                  <Link
                    href={`/login?redirectTo=${encodeURIComponent(`/events/${id}`)}`}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-lg text-sm font-semibold text-[#111111] transition-all duration-200 hover:opacity-90 hover:scale-[1.02] active:scale-[0.98]"
                    style={{ background: "#cfe467", boxShadow: "0 4px 20px rgba(207,228,103,0.35)" }}
                  >
                    Log in
                  </Link>
                )}
                <Link
                  href="/events"
                  className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-3.5 rounded-lg text-sm font-semibold bg-[#F5F5F7] text-[#111111] hover:bg-[#E5E5EA] transition-colors"
                >
                  Browse Public Events
                </Link>
              </div>
            </div>
          </main>
          <Footer />
        </>
      );
    }
    notFound();
  }

  let userRegistration = null;
  try {
    const regRes = await api.registrations.getMine(id);
    userRegistration = regRes.registration;
  } catch {
    userRegistration = null;
  }

  const isFull = apiEvent.isFull;

  const eventHosts = (apiEvent.hosts || []).map((host) => ({
    id: host.id,
    name: host.name,
    avatar_url: host.avatarUrl || null,
  }));

  const event = {
    ...apiEvent,
    end_date: apiEvent.endDate,
    end_time: apiEvent.endTime,
    location_type: apiEvent.locationType,
    location_link: apiEvent.locationLink,
    meeting_link: apiEvent.meetingLink,
    registration_deadline: apiEvent.registrationDeadline,
    registration_end_time: apiEvent.registrationEndTime,
    cancellation_policy: apiEvent.cancellationPolicy,
    refund_policy: apiEvent.refundPolicy,
    photography_policy: apiEvent.photographyPolicy,
    is_team_event: apiEvent.isTeamEvent,
    team_min_size: apiEvent.teamMinSize,
    team_max_size: apiEvent.teamMaxSize,
    custom_fields: apiEvent.customFields,
    ticket_types: apiEvent.ticketTypes,
  };

  let formattedDate = event.date;
  let formattedEndDate = event.end_date;
  let formattedTime = event.time;
  let formattedEndTime = event.end_time;
  let formattedRegDate = event.registration_deadline;
  let formattedRegTime = event.registration_end_time;

  try {
    if (event.date) {
      formattedDate = format(new Date(event.date + "T00:00:00"), "dd/MM/yy");
    }
    if (event.end_date) {
      formattedEndDate = format(new Date(event.end_date + "T00:00:00"), "dd/MM/yy");
    }
    if (event.registration_deadline) {
      formattedRegDate = format(new Date(event.registration_deadline + "T00:00:00"), "dd/MM/yy");
    }
    if (event.time) {
      const parsed = parse(event.time.substring(0, 5), "HH:mm", new Date());
      formattedTime = format(parsed, "hh:mm a").toLowerCase();
    }
    if (event.end_time) {
      const parsed = parse(event.end_time.substring(0, 5), "HH:mm", new Date());
      formattedEndTime = format(parsed, "hh:mm a").toLowerCase();
    }
    if (event.registration_end_time) {
      const parsed = parse(event.registration_end_time.substring(0, 5), "HH:mm", new Date());
      formattedRegTime = format(parsed, "hh:mm a").toLowerCase();
    }
  } catch (e) {
    console.error("Date parsing error", e);
  }

  const now = new Date();
  let eventStart = null;
  let eventEnd = null;
  if (event.date) {
    eventStart = new Date(`${event.date}T${event.time ? event.time : '00:00:00'}`);
  }
  if (event.end_date) {
    eventEnd = new Date(`${event.end_date}T${event.end_time ? event.end_time : '23:59:59'}`);
  } else if (event.date) {
    eventEnd = new Date(`${event.date}T23:59:59`);
  }

  let eventStatus = 'upcoming';
  if (eventStart && eventEnd) {
    if (now < eventStart) eventStatus = 'upcoming';
    else if (now >= eventStart && now <= eventEnd) eventStatus = 'live';
    else eventStatus = 'ended';
  }

  const isEnded = eventStatus === 'ended';

  return (
    <div className="min-h-screen bg-white pb-20 font-sans relative text-[#111111] selection:bg-[#cfe467] selection:text-black">

      {/* Banner */}
      <div className="relative z-10 w-full px-4 pt-4 sm:pt-8 max-w-7xl mx-auto">
        <div className="w-full h-[35vh] md:h-[45vh] rounded-[20px] overflow-hidden border border-[#E5E5EA] relative bg-[#F5F5F7]">
          {(event.image || event.organizerBannerUrl) ? (
            <img
              src={event.image || event.organizerBannerUrl || ""}
              alt={event.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className="w-full h-full"
              style={{ background: "linear-gradient(135deg, #111111 0%, #2b3315 65%, #cfe467 100%)" }}
            />
          )}
          <div className="absolute top-4 right-4 z-20">
            <EventActionsMenu
              eventId={event.id}
              title={event.title}
              date={event.date}
              time={event.time}
              endDate={event.end_date}
              endTime={event.end_time}
              location={event.venue || event.location}
              description={event.description}
            />
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="relative z-10 w-full mt-6">
        <div className="w-full min-h-screen">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col lg:flex-row gap-8 lg:gap-12 items-start">

              {/* Left Details */}
              <div className="flex-1 pb-12">
                <div className="mb-8">
                  <div className="flex flex-wrap items-center gap-2.5 mb-5">
                    {eventStatus === 'upcoming' && (
                      <span className="h-7 inline-flex items-center px-3 rounded-lg border border-[#E5E5EA] bg-white text-[12px] font-medium text-[#6E6E73]">
                        Upcoming
                      </span>
                    )}
                    {eventStatus === 'live' && (
                      <span className="h-7 inline-flex items-center gap-1.5 px-3 rounded-lg border border-red-200 bg-red-50 text-[12px] font-medium text-red-600">
                        <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                        Live
                      </span>
                    )}
                    {eventStatus === 'ended' && (
                      <span className="h-7 inline-flex items-center px-3 rounded-lg border border-[#E5E5EA] bg-[#F5F5F7] text-[12px] font-medium text-[#6E6E73]">
                        Event Ended
                      </span>
                    )}
                    {event.category && (
                      <span className="h-7 inline-flex items-center px-3 rounded-lg border border-[#E5E5EA] bg-white text-[12px] font-medium text-[#6E6E73]">
                        {event.category}
                      </span>
                    )}
                    {event.visibility === 'private' && (
                      <span className="h-7 inline-flex items-center gap-1.5 px-3 rounded-lg border border-[#E5E5EA] bg-[#F5F5F7] text-[12px] font-medium text-[#111111]" title="Private Event">
                        <Lock size={12} />
                        Private
                      </span>
                    )}
                  </div>
                  <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold text-[#111111] mb-4 leading-tight tracking-tight">
                    {event.title}
                  </h1>
                  {event.tagline && (
                    <p className="text-xl md:text-2xl text-[#6E6E73] font-medium leading-relaxed">
                      {event.tagline}
                    </p>
                  )}
                </div>

                <div className="prose prose-lg max-w-none text-[#333333] mb-8 whitespace-pre-wrap leading-relaxed">
                  {event.description}
                </div>

                {event.tags && event.tags.length > 0 && (
                  <div className="flex flex-wrap gap-x-3 gap-y-1.5 mb-10">
                    {event.tags.map((tag: string, i: number) => (
                      <span key={i} className="text-[13px] font-medium text-[#6E6E73]">
                        #{tag.replace(/^#/, "")}
                      </span>
                    ))}
                  </div>
                )}

                {/* Speakers Section */}
                {event.speakers && event.speakers.length > 0 && (
                  <>
                    <div className="h-px w-full bg-gradient-to-r from-transparent via-[#E5E5EA] to-transparent my-8" />
                    <div className="mb-10">
                      <h3 className="text-2xl font-semibold text-[#111111] mb-4 tracking-tight">
                        {event.speakers.length > 1 ? "Speakers" : "Speaker"}
                      </h3>
                      <div className="flex flex-wrap gap-6 items-center">
                        {event.speakers.map((speaker: any) => (
                          <div key={speaker.id} className="flex items-center gap-4 p-2 pr-6 rounded-full bg-white border border-[#E5E5EA]">
                            {speaker.imageUrl ? (
                              <img src={speaker.imageUrl} alt={speaker.name} className="w-12 h-12 rounded-full object-cover shrink-0 ring-2 ring-white bg-white" />
                            ) : (
                              <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center shrink-0 border border-[#E5E5EA]/50">
                                <User className="text-[#6E6E73]" size={20} />
                              </div>
                            )}
                            <div className="flex flex-col">
                              <span className="font-bold text-[15px] text-[#111111]">{speaker.name}</span>
                              {speaker.subtext && <span className="text-[13px] font-medium text-[#6E6E73]">{speaker.subtext}</span>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                <div className="h-px w-full bg-gradient-to-r from-transparent via-[#E5E5EA] to-transparent my-8" />

                {/* Organizer & Hosts Section */}
                <div className="mb-10 flex flex-col gap-6">
                  <div>
                    <h3 className="text-2xl font-semibold text-[#111111] mb-4 tracking-tight">Organized by</h3>
                    <div className="flex flex-wrap gap-10 items-center">

                      {/* Organizer */}
                      {event.organisationId ? (
                        <Link
                          href={`/organisations/${event.organisationId}`}
                          className="group flex items-center gap-4 p-2 pr-6 rounded-full bg-white border border-[#E5E5EA] hover:border-[#C7C7CC] hover:bg-[#FAFAFB] transition-colors"
                        >
                          {event.organizerLogoUrl ? (
                            <img
                              src={event.organizerLogoUrl}
                              alt={event.organizer || "Event Organizer"}
                              className="w-12 h-12 rounded-full object-cover shrink-0 border border-[#E5E5EA] bg-white"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-full bg-[#FAFAFB] flex items-center justify-center shrink-0 border border-[#E5E5EA]">
                              <Users className="text-[#6E6E73]" size={20} />
                            </div>
                          )}
                          <div className="flex flex-col">
                            <span className="font-bold text-[15px] text-[#111111] group-hover:underline">
                              {event.organizer || "Campus Event Team"}
                            </span>
                            <span className="text-[13px] font-medium text-[#6E6E73]">Event Organizer</span>
                          </div>
                        </Link>
                      ) : (
                        <div className="flex items-center gap-4 p-2 pr-6 rounded-full bg-white border border-[#E5E5EA]">
                          {event.organizerLogoUrl ? (
                            <img
                              src={event.organizerLogoUrl}
                              alt={event.organizer || "Event Organizer"}
                              className="w-12 h-12 rounded-full object-cover shrink-0 border border-[#E5E5EA] bg-white"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-full bg-[#FAFAFB] flex items-center justify-center shrink-0 border border-[#E5E5EA]">
                              <Users className="text-[#6E6E73]" size={20} />
                            </div>
                          )}
                          <div className="flex flex-col">
                            <span className="font-bold text-[15px] text-[#111111]">
                              {event.organizer || "Campus Event Team"}
                            </span>
                            <span className="text-[13px] font-medium text-[#6E6E73]">Event Organizer</span>
                          </div>
                        </div>
                      )}

                      {/* Hosts */}
                      {eventHosts.map((host: any) => (
                        <div key={host.id} className="flex items-center gap-4 p-2 pr-6 rounded-full bg-white border border-[#E5E5EA]">
                          <img
                            src={host.avatar_url || `https://api.dicebear.com/7.x/notionists/svg?seed=${host.id}`}
                            alt={host.name}
                            className="w-12 h-12 rounded-full object-cover shrink-0 ring-2 ring-white bg-white"
                          />
                          <div className="flex flex-col">
                            <span className="font-bold text-[15px] text-[#111111]">{host.name}</span>
                            <span className="text-[13px] font-medium text-[#6E6E73]">Event Host</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {((event.cancellation_policy && event.cancellation_policy.trim() !== "") ||
                  (event.refund_policy && event.refund_policy.trim() !== "") ||
                  (event.photography_policy && event.photography_policy.trim() !== "")) && (
                    <>
                      <div className="h-px w-full bg-gradient-to-r from-transparent via-[#E5E5EA] to-transparent my-8" />
                      <div className="mb-8">
                        <h3 className="text-2xl font-semibold text-[#111111] mb-6 tracking-tight">Policies & Guidelines</h3>
                        {(() => {
                          const defaultPolicy = (event.cancellation_policy && event.cancellation_policy.trim() !== "") ? "cancellation" :
                            (event.refund_policy && event.refund_policy.trim() !== "") ? "refund" :
                              (event.photography_policy && event.photography_policy.trim() !== "") ? "photography" : undefined;
                          return (
                            <Accordion defaultValue={defaultPolicy ? [defaultPolicy] : undefined} className="w-full space-y-4">
                              {event.cancellation_policy && event.cancellation_policy.trim() !== "" && (
                                <AccordionItem value="cancellation" className="border border-[#E5E5EA] bg-white rounded-2xl px-5 overflow-hidden">
                                  <AccordionTrigger className="hover:no-underline py-5 text-[#111111]">
                                    <div className="flex items-center gap-3">
                                      <ShieldCheck size={20} className="text-[#111111]" />
                                      <h4 className="font-semibold text-[15px] tracking-tight">Cancellation Policy</h4>
                                    </div>
                                  </AccordionTrigger>
                                  <AccordionContent className="text-sm text-[#6E6E73] whitespace-pre-wrap pb-5">
                                    {event.cancellation_policy}
                                  </AccordionContent>
                                </AccordionItem>
                              )}
                              {event.refund_policy && event.refund_policy.trim() !== "" && (
                                <AccordionItem value="refund" className="border border-[#E5E5EA] bg-white rounded-2xl px-5 overflow-hidden">
                                  <AccordionTrigger className="hover:no-underline py-5 text-[#111111]">
                                    <div className="flex items-center gap-3">
                                      <Banknote size={20} className="text-[#111111]" />
                                      <h4 className="font-semibold text-[15px] tracking-tight">Refund Policy</h4>
                                    </div>
                                  </AccordionTrigger>
                                  <AccordionContent className="text-sm text-[#6E6E73] whitespace-pre-wrap pb-5">
                                    {event.refund_policy}
                                  </AccordionContent>
                                </AccordionItem>
                              )}
                              {event.photography_policy && event.photography_policy.trim() !== "" && (
                                <AccordionItem value="photography" className="border border-[#E5E5EA] bg-white rounded-2xl px-5 overflow-hidden">
                                  <AccordionTrigger className="hover:no-underline py-5 text-[#111111]">
                                    <div className="flex items-center gap-3">
                                      <Camera size={20} className="text-[#111111]" />
                                      <h4 className="font-semibold text-[15px] tracking-tight">Photography Policy</h4>
                                    </div>
                                  </AccordionTrigger>
                                  <AccordionContent className="text-sm text-[#6E6E73] whitespace-pre-wrap pb-5">
                                    {event.photography_policy}
                                  </AccordionContent>
                                </AccordionItem>
                              )}
                            </Accordion>
                          );
                        })()}
                      </div>
                    </>
                  )}

              </div>

              {/* Right Card */}
              <div id="register-card" className="w-full lg:w-[400px] shrink-0">
                <div className="bg-white rounded-[20px] p-6 lg:p-8 border border-[#E5E5EA] flex flex-col gap-6 relative overflow-hidden">

                  <div className="relative z-10">
                    <div className="flex flex-col gap-6">

                      {/* Date & Time */}
                      {(!formattedEndDate || formattedEndDate === formattedDate) ? (
                        <div className="flex items-center gap-4 min-h-[56px]">
                          <div className="flex flex-col items-center shrink-0">
                            <span className="text-[13px] font-bold text-[#6E6E73] uppercase leading-none">
                              {event.date ? format(new Date(event.date + "T00:00:00"), "MMM") : format(new Date(), "MMM")}
                            </span>
                            <span className="text-[44px] font-black text-[#111111] leading-none tracking-tighter mt-1">
                              {event.date ? format(new Date(event.date + "T00:00:00"), "dd") : format(new Date(), "dd")}
                            </span>
                          </div>
                          <div className="flex flex-col justify-center mt-1">
                            <span className="text-[17px] font-bold text-[#111111] leading-none">
                              {event.date ? format(new Date(event.date + "T00:00:00"), "EEEE, yyyy") : formattedDate}
                            </span>
                            {(formattedTime || formattedEndTime) && (
                              <span className="text-[14px] font-medium text-[#6E6E73] mt-1.5">
                                {formattedTime} {formattedEndTime ? `to ${formattedEndTime}` : ''}
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-6 py-1">
                          {/* Starts */}
                          <div className="flex gap-5 relative">
                            {/* Timeline line */}
                            <div className="absolute left-[9px] top-[24px] bottom-[-32px] w-[2px] bg-[#E5E5EA]" />
                            <div className="relative mt-1">
                              <div className="w-5 h-5 rounded-full border-[3px] border-[#111111] bg-white z-10" />
                            </div>
                            <div className="flex flex-col">
                              <span className="text-[13px] font-medium text-[#6E6E73] mb-1">Starts</span>
                              <span className="text-[16px] font-bold text-[#111111]">
                                {event.date ? format(new Date(event.date + "T00:00:00"), "EEE, dd MMM yyyy") : formattedDate}
                              </span>
                              <span className="text-[15px] font-medium text-[#6E6E73] mt-0.5">
                                {formattedTime || "TBD"}
                              </span>
                            </div>
                          </div>

                          {/* Ends */}
                          <div className="flex gap-5 relative">
                            <div className="relative mt-1">
                              <div className="w-5 h-5 rounded-full bg-[#111111] border-[3px] border-[#111111] z-10" />
                            </div>
                            <div className="flex flex-col">
                              <span className="text-[13px] font-medium text-[#6E6E73] mb-1">Ends</span>
                              <span className="text-[16px] font-bold text-[#111111]">
                                {event.end_date ? format(new Date(event.end_date + "T00:00:00"), "EEE, dd MMM yyyy") : formattedEndDate}
                              </span>
                              <span className="text-[15px] font-medium text-[#6E6E73] mt-0.5">
                                {formattedEndTime || "TBD"}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Location */}
                      <div className="flex flex-col justify-center">
                        <span className="text-[13px] font-medium text-[#6E6E73] mb-1">Location</span>
                        <span className="text-[15px] font-semibold text-[#111111]">
                          {event.location_type === 'online' ? (event.platform || "Online Event") : (event.venue || event.location)}
                        </span>
                        {event.city && <span className="text-[14px] text-[#333333] mt-0.5">{event.city}</span>}
                        {event.location_link && (
                          <a href={event.location_link} target="_blank" rel="noreferrer" className="px-3 py-1.5 border border-[#E5E5EA] rounded-lg text-[#111111] font-semibold mt-3 hover:bg-[#F9F9FB] inline-flex items-center gap-1.5 w-fit text-[13px] transition-colors">
                            View Map <ExternalLink size={14} />
                          </a>
                        )}
                        {event.meeting_link && event.location_type !== 'physical' && (
                          <a href={event.meeting_link} target="_blank" rel="noreferrer" className="px-3 py-1.5 border border-[#E5E5EA] rounded-lg text-[#111111] font-semibold mt-3 hover:bg-[#F9F9FB] inline-flex items-center gap-1.5 w-fit text-[13px] transition-colors">
                            Meeting Link <ExternalLink size={14} />
                          </a>
                        )}
                      </div>

                      {/* Capacity */}
                      {event.seats !== null && (
                        <div className="flex flex-col justify-center">
                          <span className="text-[13px] font-medium text-[#6E6E73] mb-1">Capacity</span>
                          <span className="text-[15px] font-semibold text-[#111111]">
                            {event.seatsAvailable !== null ? event.seatsAvailable : event.seats} / {event.seats} seats available
                          </span>
                        </div>
                      )}

                      {/* Tickets Summary */}
                      <div className="flex flex-col justify-center w-full">
                        <span className="text-[13px] font-medium text-[#6E6E73] mb-1">Registration Type</span>
                        <span className="text-[15px] font-semibold text-[#111111]">
                          {event.price === 'paid' ? 'Paid' : 'Free'}{event.is_team_event ? ' | Team Event' : ' | Individual'}{event.visibility === 'private' ? ' | Private' : ''}
                        </span>
                      </div>

                    </div>
                  </div>

                  {(!isEnded || userRegistration?.attended || userRegistration?.status === 'attended') && (
                    <div className="relative z-10">
                      <SlideButton
                        event={event}
                        isFull={isFull}
                        userRegistration={userRegistration}
                      />
                      {event.registration_deadline && (
                        <p className="text-center text-xs text-[#6E6E73] mt-2 font-medium">
                          Registration closes on {formattedRegDate} {formattedRegTime ? `at ${formattedRegTime}` : ''}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

            </div>
          </div>
        </div>
      </div>

      <StickyRegisterBar
        event={event}
        isFull={isFull}
        userRegistration={userRegistration}
        formattedDate={formattedDate || ""}
        formattedTime={formattedTime || ""}
        isEnded={isEnded}
      />
    </div>
  );
}
