import { notFound } from "next/navigation";
import OrganisationPublicClient from "@/components/community/OrganisationPublicClient";
import { api } from "@/lib/api";

export default async function OrganisationPublicPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let data;
  try {
    data = await api.communities.get(id);
  } catch {
    notFound();
  }

  return (
    <main className="min-h-screen bg-[#F7F7F8]">
      <OrganisationPublicClient
        initialCommunity={data.community}
        initialEvents={data.events}
        initialAnnouncements={data.announcements || []}
        initialCoreMembers={data.coreMembers || []}
      />
    </main>
  );
}
