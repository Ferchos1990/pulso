import Link from "next/link";
import { LEGAL_DOCS } from "@/lib/legal";

export default function LegalLayout({ children }: LayoutProps<"/legal">) {
  return (
    <main className="mx-auto max-w-160 px-4 pt-[calc(16px+env(safe-area-inset-top))] pb-[calc(48px+env(safe-area-inset-bottom))]">
      <Link href="/ajustes#legal" className="inline-flex min-h-11 items-center text-[15px] font-semibold underline underline-offset-4">
        Volver a Pulso
      </Link>
      <p
        role="note"
        className="mt-3 rounded-xl border border-caution bg-surface p-3 text-[15px] font-semibold"
      >
        Borrador pendiente de revisión. Este texto todavía no es definitivo.
      </p>
      <div className="mt-4 flex flex-col gap-5 text-[15px] leading-relaxed [&_h1]:font-heading [&_h1]:text-[36px] [&_h1]:leading-tight [&_h1]:font-bold [&_h2]:mb-1 [&_h2]:font-heading [&_h2]:text-[22px] [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_p+p]:mt-2 [&_ul]:mt-2 [&_a]:font-semibold [&_a]:underline [&_table]:w-full [&_td]:border [&_td]:border-line [&_td]:p-2 [&_td]:align-top [&_th]:border [&_th]:border-line [&_th]:p-2 [&_th]:text-left">
        {children}
      </div>
      <nav aria-label="Textos legales" className="mt-10 border-t border-line pt-4">
        <ul className="flex flex-col">
          {LEGAL_DOCS.map((d) => (
            <li key={d.href}>
              <Link href={d.href} className="inline-flex min-h-11 items-center text-[15px] underline underline-offset-4">
                {d.title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
