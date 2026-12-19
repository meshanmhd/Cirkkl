import { api } from "@/lib/api";
import { OrgAboutPage } from "@/components/dashboard/OrgAboutPage";
import { NoDashboardAccess } from "@/components/dashboard/NoDashboardAccess";

export const dynamic = "force-dynamic";

export default async function DashboardAboutPage() {
  try {
    const ctx = await api.org.getContext();
    if (!ctx.isOwner && !ctx.permissions.includes("community.edit_about")) {
      return <NoDashboardAccess />;
    }
  } catch {
    // Fallback if context fails
  }

  let about = {
    id: "",
    name: "Organisation",
    email: "",
    logoUrl: null,
    bannerUrl: null,
    tagline: null,
    description: null,
    category: "Tech",
    contactEmail: null,
    phone: null,
    website: null,
    location: null,
    instagramUrl: null,
    linkedinUrl: null,
    facebookUrl: null,
    youtubeUrl: null,
    githubUrl: null,
    mission: null,
    vision: null,
  };

  try {
    const res = await api.org.getAbout();
    about = res.about as any;
  } catch (err) {
    console.error("Failed to load organisation about:", err);
  }

  return <OrgAboutPage initialAbout={about} />;
}
