import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { ProNav } from "./_components/pro-nav";

/** Modo profesional: sin pestañas del cliente; cada página comprueba alta y MFA (src/lib/auth/pro.ts). */
export default function ProLayout({ children }: LayoutProps<"/pro">) {
  return (
    <div className="mx-auto max-w-300 px-4 pt-[calc(12px+env(safe-area-inset-top))] pb-[calc(40px+env(safe-area-inset-bottom))]">
      <header className="flex min-h-12 items-center justify-between gap-3 border-b border-line pb-2">
        <Link href="/pro" className="font-heading text-[22px] font-bold">
          Pulso <span className="text-gym">Pro</span>
        </Link>
        <Link
          href="/hoy"
          className="-mr-2 inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-[15px] font-semibold text-muted-foreground"
        >
          <ChevronLeft className="size-5" aria-hidden />
          Mi Pulso
        </Link>
      </header>
      <Suspense fallback={<div className="h-15" aria-hidden />}>
        <ProNav />
      </Suspense>
      <main className="pt-2">{children}</main>
    </div>
  );
}
