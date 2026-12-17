export default async function EventManageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#F7F7F8]">
      {children}
    </div>
  );
}