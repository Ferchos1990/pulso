import { NextResponse, type NextRequest } from "next/server";
import { GOAL_SELECT, toGoal } from "@/lib/goals-server";
import { celebrationText } from "@/lib/logic/goals";
import { createClient } from "@/lib/supabase/server";
import { celebrationIdsSchema } from "@/lib/validation/goals";

/**
 * Celebraciones pendientes de metas cumplidas (tanda 6). Es un route handler (y no una server
 * action) para que comprobarlas al cambiar de pantalla no retrase la navegación.
 * Usa la sesión del usuario: RLS solo devuelve sus propias celebraciones.
 */

export type Celebration = { id: string; text: string; year: boolean };

async function session() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  return userId ? { supabase, userId } : null;
}

const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET() {
  const s = await session();
  if (!s) return NextResponse.json({ items: [] }, { headers: NO_STORE });
  const { data } = await s.supabase
    .from("goal_events")
    .select(`id, period_key, goals(${GOAL_SELECT})`)
    .eq("user_id", s.userId)
    .is("seen_at", null)
    .order("achieved_at")
    .limit(10);
  const items: Celebration[] = (data ?? [])
    .filter((e) => e.goals)
    .map((e) => ({ id: e.id, text: celebrationText(toGoal(e.goals!), e.period_key), year: e.period_key.startsWith("Y:") }));
  return NextResponse.json({ items }, { headers: NO_STORE });
}

/** Marca las celebraciones como vistas: { ids: [...] }. */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.nextUrl.host) {
    return NextResponse.json({ error: "Petición no permitida." }, { status: 403 });
  }
  const s = await session();
  if (!s) return NextResponse.json({ error: "Sin sesión." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { ids?: unknown } | null;
  const ids = celebrationIdsSchema.safeParse(body?.ids);
  if (!ids.success) return NextResponse.json({ error: "Datos no válidos." }, { status: 400 });
  await s.supabase.from("goal_events").update({ seen_at: new Date().toISOString() }).eq("user_id", s.userId).in("id", ids.data);
  return NextResponse.json({ ok: true });
}
