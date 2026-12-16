import ServerNavbar from "@/components/layout/ServerNavbar";
import Footer from "@/components/layout/Footer";
import CommunityClient from "@/components/community/CommunityClient";

export default function CommunityPage() {
  return (
    <>
      <ServerNavbar />
      <CommunityClient />
      <Footer />
    </>
  );
}
