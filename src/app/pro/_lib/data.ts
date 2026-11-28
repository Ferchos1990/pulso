import "server-only";
import { navigation } from "next/cache";
import { notFound } from "next/navigation";
import { getNutritionContext, getRangeData, planTargets } from "@/app/(cliente)/comida/data";
import { requireProSession } from "@/lib/auth/pro";
import { addDays } from "@/lib/logic/dates";
import { pickPermissions, type Permissions } from "@/lib/logic/linking";
import { periodRange, periodSummary } from "@/lib/logic/nutrition";
import { dayOf } from "@/lib/logic/periods";
import { clientStatus, type ClientStatus, type Shares, type WeightPoint } from "@/lib/logic/pro-dashboard";
import type { createClient } from "@/lib/supabase/server";
import { clientIdSchema } from "@/lib/validation/pro";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type AccessScope = "training" | "nutrition" | "body" | "activity";

export type ProClient = {
  linkId: string;
  clientId: string;
  name: string;
  since: string;
  perms: Permissions;
};

const LINK_SELECT =
  "id, client_id, created_at, share_training, share_nutrition, share_body, share_activity, can_assign_training, can_assign_nutrition";

type LinkRow = {
  id: string;
  client_id: string;
  created_at: string;
} & Partial<Record<keyof Permissions, boolean>>;

async function withNames(supabase: Supabase, rows: LinkRow[]): Promise<ProClient[]> {
  if (!rows.length) return [];
  // RLS (profiles_select): solo se ven los perfiles con vínculo activo.
  const { data } = await supabase
    .from("profiles")
    .select("id, display_name")
    .in(
      "id",
      rows.map((r) => r.client_id),
    );
  const names = new Map((data ?? []).map((p) => [p.id, p.display_name]));
  return rows
    .map((r) => ({
      linkId: r.id,
      clientId: r.client_id,
      name: names.get(r.client_id) ?? "Cliente",
      since: r.created_at,
      perms: pickPermissions(r),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/** Clientes con vínculo activo del profesional. */
export async function getProClients(supabase: Supabase, proId: string): Promise<ProClient[]> {
  const { data } = await supabase.from("client_links").select(LINK_SELECT).eq("pro_id", proId).eq("status", "active");
  return withNames(supabase, (data ?? []) as LinkRow[]);
}

/**
 * Sesión profesional (aal2) + vínculo activo con ese cliente. Si no lo hay, 404:
 * no se revela si la persona existe. Los permisos de cada bloque los vuelve a exigir la base de datos.
 */
export async function requireProClient(rawClientId: string) {
  if (!clientIdSchema.safeParse(rawClientId).success) notFound();
  const session = await requireProSession();
  const { data } = await session.supabase
    .from("client_links")
    .select(LINK_SELECT)
    .eq("pro_id", session.userId)
    .eq("client_id", rawClientId)
    .eq("status", "active")
    .maybeSingle();
  if (!data) notFound();
  const [client] = await withNames(session.supabase, [data as LinkRow]);
  return { ...session, client: client! };
}

/**
 * Registra en access_logs que el profesional abre un bloque (docs/04). Espera a la navegación
 * real: los prefetch de enlaces no cuentan como acceso. Devuelve false si no se pudo registrar;
 * en ese caso no se muestran los datos (el cliente siempre debe poder ver quién accedió).
 */
export async function logAccess(supabase: Supabase, clientId: string, scope: AccessScope): Promise<boolean> {
  await navigation();
  const { error } = await supabase.rpc("log_access", { p_client: clientId, p_scope: scope });
  return !error;
}

export function sharesOf(p: Permissions): Shares {
  return { training: p.share_training, nutrition: p.share_nutrition, body: p.share_body, activity: p.share_activity };
}

export type ClientOverview = ProClient & {
  status: ClientStatus;
  adherenceTarget: number;
  adherence: { current: number | null; last: number | null; before: number | null } | null;
  workouts: { current: number; last: number } | null;
  lastRecord: string | null;
};

const maxDay = (...days: (string | null | undefined)[]) =>
  days.reduce<string | null>((m, d) => (d && (!m || d > m) ? d : m), null);

/**
 * Señales del semáforo de un cliente con lo que comparte. Antes de leer cada bloque se registra
 * el acceso; si no se puede registrar, ese bloque se trata como no disponible.
 */
export async function getClientOverview(supabase: Supabase, client: ProClient, today: string): Promise<ClientOverview> {
  const s = sharesOf(client.perms);
  const id = client.clientId;
  const allowed = async (scope: AccessScope) => s[scope] && (await logAccess(supabase, id, scope));
  const [nut, train, body, act] = await Promise.all([
    allowed("nutrition"),
    allowed("training"),
    allowed("body"),
    allowed("activity"),
  ]);

  const weeks = [0, -1, -2].map((o) => periodRange("week", o, today));
  const tomorrow = addDays(today, 1);

  const nutrition = nut
    ? (async () => {
        const [ctx, data, lastEntry, lastMark] = await Promise.all([
          getNutritionContext(supabase, id),
          getRangeData(supabase, id, weeks[2]!.from, tomorrow),
          supabase.from("food_entries").select("day").eq("user_id", id).order("day", { ascending: false }).limit(1).maybeSingle(),
          supabase.from("meal_marks").select("day").eq("user_id", id).order("day", { ascending: false }).limit(1).maybeSingle(),
        ]);
        const plan = planTargets(ctx.plan);
        const pct = (w: (typeof weeks)[number]) =>
          periodSummary({ from: w.from, to: w.to, today, data, goals: ctx.goals, plan, freePerWeek: ctx.freePerWeek }).meals.pct;
        return {
          target: ctx.adherenceTarget,
          adherence: { current: pct(weeks[0]!), last: pct(weeks[1]!), before: pct(weeks[2]!) },
          last: maxDay(lastEntry.data?.day, lastMark.data?.day),
        };
      })()
    : null;

  const training = train
    ? (async () => {
        const { data } = await supabase
          .from("workouts")
          .select("started_at")
          .eq("user_id", id)
          .order("started_at", { ascending: false })
          .limit(60);
        const days = (data ?? []).map((w) => dayOf(w.started_at));
        const inWeek = (w: (typeof weeks)[number]) => days.filter((d) => d >= w.from && d < w.to).length;
        return { counts: { current: inWeek(weeks[0]!), last: inWeek(weeks[1]!) }, last: days[0] ?? null };
      })()
    : null;

  const bodyData = body
    ? (async () => {
        const { data } = await supabase
          .from("body_measurements")
          .select("measured_on, weight_kg")
          .eq("user_id", id)
          .order("measured_on", { ascending: false })
          .limit(120);
        const rows = data ?? [];
        const weights: WeightPoint[] = rows
          .filter((r) => r.weight_kg != null && Number(r.weight_kg) > 0)
          .map((r) => ({ date: r.measured_on, weight: Number(r.weight_kg) }));
        return { weights, last: rows[0]?.measured_on ?? null };
      })()
    : null;

  const activity = act
    ? (async () => {
        const { data } = await supabase
          .from("activities")
          .select("started_at")
          .eq("user_id", id)
          .order("started_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        return data ? dayOf(data.started_at) : null;
      })()
    : null;

  const [n, t, b, a] = await Promise.all([nutrition, training, bodyData, activity]);
  const adherenceTarget = n?.target ?? 80;
  const lastRecord = maxDay(n?.last, t?.last, b?.last, a);
  const status = clientStatus({
    today,
    shares: { nutrition: nut, training: train, body, activity: act },
    adherenceTarget,
    adherence: n?.adherence ?? null,
    workouts: t?.counts ?? null,
    lastRecord: lastRecord && lastRecord <= today ? lastRecord : lastRecord ? today : null,
    weights: b?.weights ?? null,
  });

  return {
    ...client,
    status,
    adherenceTarget,
    adherence: n?.adherence ?? null,
    workouts: t?.counts ?? null,
    lastRecord,
  };
}
