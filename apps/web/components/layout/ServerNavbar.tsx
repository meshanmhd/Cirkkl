import { getAuthContext } from "@/lib/auth/server";
import { api } from "@/lib/api";
import Navbar from "./Navbar";

export default async function ServerNavbar() {
  const { user, role } = await getAuthContext();
  let qrCode = null;
  let profileAvatarUrl: string | null = null;

  if (user && role !== "organisation") {
    try {
      const { profile } = await api.profile.get();
      if (profile?.cklId) {
        qrCode = profile.cklId;
      }
      if (profile?.avatarUrl) {
        profileAvatarUrl = profile.avatarUrl;
      }
    } catch (err) {
      console.error("[ServerNavbar] Failed to load profile QR:", err);
    }
    if (!qrCode && typeof user.qrCode === "string" && user.qrCode.trim()) {
      qrCode = user.qrCode.trim();
    }
  }

  const serializedUser = user
    ? JSON.parse(
        JSON.stringify({
          ...user,
          ...(profileAvatarUrl
            ? {
                avatar_url: profileAvatarUrl,
                user_metadata: {
                  ...user.user_metadata,
                  avatar_url: profileAvatarUrl,
                },
              }
            : {}),
        })
      )
    : null;

  return <Navbar initialUser={serializedUser} initialRole={role || "user"} initialQrCode={qrCode} />;
}
