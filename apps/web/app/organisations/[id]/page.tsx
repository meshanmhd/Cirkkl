import { Building2 } from "lucide-react";
import ServerNavbar from "@/components/layout/ServerNavbar";
import Footer from "@/components/layout/Footer";
import { BackButton } from "@/components/ui/back-button";

export default async function OrganisationPublicPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await params;

  return (
    <>
      <ServerNavbar />
      <main className="min-h-screen bg-[#F7F7F8] pt-28 pb-20 px-6 flex items-center justify-center">
        <div className="max-w-md w-full bg-white rounded-[20px] border border-[#E5E5EA] p-8 text-center flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-[12px] bg-[#F5F5F7] flex items-center justify-center">
            <Building2 size={20} className="text-[#6E6E73]" strokeWidth={1.6} />
          </div>
          <h1 className="text-xl font-bold text-[#111111] tracking-tight">
            Organisation Page Coming Soon
          </h1>
          <p className="text-sm text-[#6E6E73] leading-relaxed">
            The public organisation profile view is on the way. You can go back to respond to your invite anytime.
          </p>
          <div className="pt-2">
            <BackButton />
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
