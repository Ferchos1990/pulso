import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { formatDayShort } from "@/lib/logic/dates";
import { permissionsSummary, proKindLabel } from "@/lib/logic/linking";
import { InviteCodeForm } from "./code-form";
import { getMyProfessionals } from "./data";

/** Ajustes › Mis profesionales: vínculos, código de invitación y registros de privacidad. */
export async function MyProfessionals() {
  const { supabase } = await requireUser();
  const pros = await getMyProfessionals(supabase);
  const active = pros.filter((p) => p.active);
  const ended = pros.filter((p) => !p.active);

  return (
    <div className="flex flex-col gap-4">
      {active.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {active.map((p) => (
            <li key={p.linkId}>
              <Link
                href={`/ajustes/profesionales/${p.linkId}`}
                className="flex min-h-16 items-center gap-3 px-3.5 py-3 hover:bg-surface-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{p.name}</div>
                  <div className="text-sm text-muted-foreground">
                    {[proKindLabel(p.kind), p.businessName].filter(Boolean).join(" · ")}
                  </div>
                  <div className="mt-0.5 text-sm">{permissionsSummary(p.permissions)}</div>
                </div>
                <span className="sr-only">Ver y cambiar permisos</span>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[15px] text-muted-foreground">
          No tienes ningún profesional vinculado. Si trabajas con un entrenador/a o dietista-nutricionista que usa
          Pulso, pídele un código.
        </p>
      )}

      <InviteCodeForm />

      {ended.length ? (
        <details className="rounded-xl border border-line px-3.5 py-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-semibold">
            Vínculos terminados ({ended.length})
          </summary>
          <ul className="flex flex-col gap-1 pb-2 text-[15px]">
            {ended.map((p) => (
              <li key={p.linkId}>
                {p.name}
                <span className="text-muted-foreground">
                  {p.revokedAt ? ` · terminado el ${formatDayShort(p.revokedAt)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <div className="flex flex-col gap-2">
        <PrivacyLink href="/ajustes/accesos">Accesos a mis datos</PrivacyLink>
        <PrivacyLink href="/ajustes/consentimiento">Historial de consentimiento</PrivacyLink>
      </div>
    </div>
  );
}

function PrivacyLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="flex h-12 items-center justify-between rounded-xl border border-line px-3.5 text-base font-semibold hover:bg-surface-2"
    >
      {children}
      <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
    </Link>
  );
}
