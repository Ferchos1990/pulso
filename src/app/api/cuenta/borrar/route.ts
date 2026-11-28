import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { deleteAccountSchema } from "@/lib/validation/auth";

/**
 * Borra la cuenta del usuario que ha iniciado sesión y, en cascada, todos sus datos.
 *
 * Seguridad:
 *  1. Solo peticiones del propio sitio (cabecera Origin) para evitar CSRF.
 *  2. La sesión se verifica contra Supabase Auth (getUser), no solo leyendo la cookie.
 *  3. Hay que enviar { confirm: "BORRAR" }.
 *  4. La clave secreta solo se usa aquí y solo para borrar el id de esa sesión.
 *
 * Las notas privadas y mediciones en consulta de sus profesionales NO se borran: el trigger
 * profiles_archive_pro_records (migración 0008) las conserva bloqueadas y desvinculadas
 * del cliente, porque son del profesional (docs/06).
 */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.nextUrl.host) {
    return NextResponse.json({ error: "Petición no permitida." }, { status: 403 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Tu sesión ha caducado. Vuelve a entrar." }, { status: 401 });
  }

  const body: unknown = await request.json().catch(() => null);
  if (!deleteAccountSchema.safeParse(body).success) {
    return NextResponse.json({ error: "Escribe BORRAR para confirmar." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    // Sin datos personales en el log: solo el código de error.
    console.error("delete_account_failed", error.code ?? error.status);
    return NextResponse.json(
      { error: "No hemos podido borrar la cuenta. Inténtalo de nuevo en unos minutos." },
      { status: 500 },
    );
  }

  // Borra las cookies de sesión de este navegador (el usuario ya no existe).
  await supabase.auth.signOut({ scope: "local" });
  return NextResponse.json({ ok: true });
}
