import { ChevronLeft } from "lucide-react";
import Link from "next/link";

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-[15px] font-semibold text-gym"
    >
      <ChevronLeft className="size-5" aria-hidden />
      {children}
    </Link>
  );
}
