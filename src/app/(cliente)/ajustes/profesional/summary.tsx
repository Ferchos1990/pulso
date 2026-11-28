import Link from "next/link";
import { getProProfile } from "@/lib/auth/pro";
import { requireUser } from "@/lib/auth/session";
import { proKindLabel } from "@/lib/logic/linking";

const primary =
  "inline-flex h-12 w-full items-center justify-center rounded-xl bg-ink px-4 text-base font-semibold text-surface hover:bg-ink/90";
const ghost =
  "inline-flex h-12 w-full items-center justify-center rounded-xl border border-line px-4 text-base font-semibold hover:bg-surface-2";

/** Ajustes › Modo profesional: activar o ir al panel. */
export async function ProModeSummary() {
  const { supabase, userId } = await requireUser();
  const profile = await getProProfile(supabase, userId);

  if (!profile) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[15px] text-muted-foreground">
          ¿Eres entrenador/a o dietista-nutricionista? Activa el modo profesional para invitar a tus clientes y hacerles
          seguimiento. Tus propios datos siguen siendo solo tuyos.
        </p>
        <Link href="/ajustes/profesional" className={primary}>
          Activar modo profesional
        </Link>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[15px]">
        Activo como <strong>{proKindLabel(profile.kind)}</strong>
        {profile.business_name ? ` · ${profile.business_name}` : ""}.
      </p>
      <Link href="/pro" className={primary}>
        Ir al modo profesional
      </Link>
      <Link href="/ajustes/profesional" className={ghost}>
        Editar datos profesionales
      </Link>
    </div>
  );
}
