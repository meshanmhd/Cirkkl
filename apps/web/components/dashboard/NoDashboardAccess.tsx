"use client";

import Image from "next/image";
import Link from "next/link";

export function NoDashboardAccess({
  title = "No access to this page",
  description = "Your current role doesn't have permission to view this section.",
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="min-h-[65vh] flex flex-col items-center justify-center px-4 text-center">
      <Image
        src="/noNotification.png"
        alt="No access"
        width={160}
        height={160}
        className="opacity-85 mb-2"
      />
      <p className="text-[15px] font-semibold text-[#111111]">{title}</p>
      <p className="text-[13px] text-[#6E6E73] mt-1 max-w-xs">{description}</p>
      <Link
        href="/dashboard"
        className="mt-5 px-4 py-2 rounded-[10px] border border-[#E5E5EA] bg-white text-[13px] font-medium text-[#111111] hover:bg-[#F5F5F7] transition-colors"
      >
        Back to Dashboard
      </Link>
    </div>
  );
}
