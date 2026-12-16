import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/server";
import { ProfilePage } from "@/components/ProfilePage";
import { api } from "@/lib/api";

export const metadata = {
  title: "My Profile — Cirkkl",
  description: "View and edit your Cirkkl profile.",
};

export default async function ProfileRoute() {
  const auth = await getAuthContext();
  if (auth.role === "organisation" || auth.org) {
    redirect("/dashboard/events");
  }

  let profileData;
  try {
    const res = await api.profile.get();
    profileData = res.profile;
  } catch {
    redirect("/login?redirectTo=/profile");
  }

  return (
    <div className="min-h-screen bg-[#F7F7F8]">
      <ProfilePage
        profile={{
          ...profileData,
          id: profileData.id,
          email: profileData.email,
          qr_id: profileData.cklId ?? null,
          full_name: profileData.fullName ?? null,
          college_name: profileData.college ?? null,
          department: profileData.branch ?? null,
          semester: profileData.academicYear ?? null,
          phone: profileData.phoneNumber ?? null,
          date_of_birth: profileData.dateOfBirth ?? null,
          country: profileData.country ?? null,
          state: profileData.state ?? null,
          city: profileData.city ?? null,
          pincode: profileData.pincode ?? null,
          admission_year: profileData.admissionYear ?? null,
          graduation_year: profileData.graduationYear ?? null,
          alternate_email: profileData.alternateEmail ?? null,
          whatsapp: profileData.whatsapp ?? null,
          avatar_url: profileData.avatarUrl ?? null,
          banner_url: profileData.bannerUrl ?? null,
          linkedin: profileData.linkedinUrl ?? null,
          github: profileData.githubUrl ?? null,
          is_profile_completed: profileData.isProfileCompleted ?? false,
        }}
      />
    </div>
  );
}
