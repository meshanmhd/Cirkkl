"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DotQRCode } from "@/components/ui/DotQRCode";

interface DigitalPassDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fullName: string;
  avatarUrl?: string | null;
  userId?: string;
  qrCode?: string | null;
  loading?: boolean;
}

function getInitials(name?: string | null): string {
  if (!name) return "U";
  return (
    name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .substring(0, 2) || "U"
  );
}

export function DigitalPassDialog({
  open,
  onOpenChange,
  fullName,
  avatarUrl,
  userId,
  qrCode,
  loading = false,
}: DigitalPassDialogProps) {
  const resolvedAvatar =
    avatarUrl ||
    (userId ? `https://api.dicebear.com/7.x/notionists/svg?seed=${userId}` : undefined);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-[360px] rounded-[28px] p-0 bg-white border border-[#E5E5EA] overflow-hidden font-sans [&>button]:z-20 [&>button]:right-5 [&>button]:top-5 [&>button]:cursor-pointer [&>button]:text-[#6E6E73] hover:[&>button]:text-[#111111]"
        style={{
          maskImage:
            "radial-gradient(circle at left 168px, transparent 14px, black 15px, black 100%), radial-gradient(circle at right 168px, transparent 14px, black 15px, black 100%)",
          maskSize: "51% 100%",
          maskPosition: "left, right",
          maskRepeat: "no-repeat",
          WebkitMaskImage:
            "radial-gradient(circle at left 168px, transparent 14px, black 15px, black 100%), radial-gradient(circle at right 168px, transparent 14px, black 15px, black 100%)",
          WebkitMaskSize: "51% 100%",
          WebkitMaskPosition: "left, right",
          WebkitMaskRepeat: "no-repeat",
        }}
      >
        <div className="relative flex flex-col items-center bg-gradient-to-b from-[#F7F7F8] via-white to-white">
          <div className="absolute top-[-12%] right-[-12%] w-52 h-52 bg-[#cfe467]/20 rounded-full blur-3xl pointer-events-none" />

          {/* Top Ticket Stub: Identity */}
          <div className="relative z-10 w-full px-6 pt-6 pb-5 flex flex-col items-center h-[168px] justify-center">
            <DialogHeader className="w-full mb-3">
              <DialogTitle className="text-center text-[11px] font-semibold text-[#6E6E73] uppercase tracking-[0.16em]">
                Digital Pass
              </DialogTitle>
            </DialogHeader>
            <Avatar className="h-14 w-14 border-2 border-white shadow-sm ring-1 ring-[#E5E5EA] mb-2.5">
              <AvatarImage src={resolvedAvatar} alt={fullName} />
              <AvatarFallback className="bg-[#cfe467] text-[#111111] font-semibold text-base">
                {getInitials(fullName)}
              </AvatarFallback>
            </Avatar>
            <h3 className="text-[17px] font-bold text-[#111111] tracking-tight text-center truncate max-w-full leading-tight">
              {fullName}
            </h3>
          </div>

          {/* Perforated Tear Line */}
          <div className="w-full px-5 relative z-10">
            <div className="w-full border-t-[1.5px] border-dashed border-[#E5E5EA]" />
          </div>

          {/* Bottom Ticket Body: QR Code & Pass ID */}
          <div className="relative z-10 w-full px-6 pt-6 pb-7 flex flex-col items-center">
            {qrCode ? (
              <>
                <div className="bg-white p-4 rounded-[22px] border border-[#E5E5EA] shadow-[0_1px_3px_rgba(0,0,0,0.04)] w-full max-w-[208px] aspect-square flex items-center justify-center">
                  <DotQRCode value={qrCode.toUpperCase()} size={172} />
                </div>
                <div className="mt-4 bg-[#F7F7F8] rounded-xl px-5 py-2 border border-[#E5E5EA]">
                  <p className="text-[15px] font-semibold text-[#111111] tracking-[0.08em]">
                    {qrCode.toUpperCase()}
                  </p>
                </div>
              </>
            ) : loading ? (
              <div className="w-[208px] h-[208px] bg-[#F5F5F7] rounded-[22px] flex items-center justify-center border border-[#E5E5EA] animate-pulse">
                <p className="text-[13px] text-[#6E6E73] font-medium px-4 text-center">
                  Loading QR pass…
                </p>
              </div>
            ) : (
              <div className="w-[208px] h-[208px] bg-[#F5F5F7] rounded-[22px] flex items-center justify-center border-2 border-dashed border-[#E5E5EA]">
                <p className="text-[13px] text-[#6E6E73] font-medium px-4 text-center">
                  No QR code found for this profile.
                </p>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
