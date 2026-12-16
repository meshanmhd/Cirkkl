import { api } from "@/lib/api";
import { OrgAboutPage } from "@/components/dashboard/OrgAboutPage";

export const dynamic = "force-dynamic";

export default async function DashboardAboutPage() {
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
