import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { GoalsForm, MealPlanEditor } from "@/app/(cliente)/ajustes/nutrition-settings";
import { mealStatusColor, MEAL_STATUS_LABEL, DAY_STATUS } from "@/app/(cliente)/comida/_components/ui";
import { SummaryCard } from "@/app/(cliente)/comida/_components/summary-card";
import { getDayEntries, getFoodCatalog, getNutritionContext, getRangeData, planTargets, type PlanView } from "@/app/(cliente)/comida/data";
import { comidaHref, type ComidaParams } from "@/app/(cliente)/comida/href";
import { addDays, formatKeyLong, isDayKey, madridToday, startOfWeekKey } from "@/lib/logic/dates";
import { MealPrepBoard } from "@/app/(cliente)/comida/meal-prep/_components/meal-prep-board";
import { getBatches, getBatchUsage, getSlots } from "@/lib/meal-prep-server";
import { evaluateDay, GOAL_TYPE_LABEL, goalTypeOf, MEAL_LABEL, MEALS, periodRange, type Goals, type PeriodKind } from "@/lib/logic/nutrition";
import { formatFixed } from "@/lib/logic/training";
import { clearClientMealPlan, saveClientGoals, saveClientMealPlan } from "../../../_lib/actions";
import { logAccess, requireProClient } from "../../../_lib/data";
import { AccessError, NotShared, TabLoading } from "../_components/not-shared";

export const metadata: Metadata = { title: "Nutrición del cliente" };

const KINDS: Record<string, PeriodKind> = { semana: "week", mes: "month", anio: "year" };
const h2 = "mt-6 mb-3 font-heading text-2xl font-bold";
const panel = "rounded-[18px] border border-line bg-surface p-4";

export default function NutritionTab({ params, searchParams }: PageProps<"/pro/clientes/[id]/nutricion">) {
  return (
    <Suspense fallback={<TabLoading />}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  await connection();
  const { supabase, client, userId: proId } = await requireProClient(id);
  const { share_nutrition: shares, can_assign_nutrition: canAssign } = client.perms;
  if (!shares && !canAssign) return <NotShared />;
  if (shares && !(await logAccess(supabase, client.clientId, "nutrition"))) return <AccessError />;

  const clientId = client.clientId;
  const basePath = `/pro/clientes/${clientId}/nutricion`;
  const today = madridToday();
  const rawDay = typeof sp.dia === "string" ? sp.dia : "";
  const day = isDayKey(rawDay) && rawDay <= today ? rawDay : today;
  const vista = typeof sp.vista === "string" && sp.vista in KINDS ? sp.vista : "semana";
  const off = Math.max(-520, Math.min(0, Math.trunc(Number(sp.periodo)) || 0));
  const params2: ComidaParams = { dia: day, vista, periodo: off, today };
  const period = periodRange(KINDS[vista]!, off, today);

  // Objetivos y plan: los puede leer con nutrición o con permiso de asignar (RLS).
  const rawWeek = typeof sp.semana === "string" ? sp.semana : "";
  const monday = startOfWeekKey(isDayKey(rawWeek) ? rawWeek : today);
  const [ctx, catalog, prepSlots, batches, usage] = await Promise.all([
    getNutritionContext(supabase, clientId),
    // Catálogo para las opciones del plan: alimentos base y los propios del cliente (RLS: is_linked).
    canAssign ? getFoodCatalog(supabase, clientId, today) : Promise.resolve({ foods: [], recentIds: [] }),
    // Meal prep (tanda 7): lo ve con nutrición o asignar; si solo asigna, sin las respuestas (RLS).
    getSlots(supabase, clientId, monday, addDays(monday, 7)),
    getBatches(supabase, clientId, proId),
    getBatchUsage(supabase, clientId),
  ]);

  return (
    <div className="flex flex-col">
      {shares ? (
        <Suspense fallback={<TabLoading />}>
          <Tracking
            supabase={supabase}
            clientId={clientId}
            basePath={basePath}
            params={params2}
            period={period}
            ctx={ctx}
          />
        </Suspense>
      ) : (
        <>
          <h2 className="mb-3 font-heading text-2xl font-bold">Comidas y cumplimiento</h2>
          <NotShared />
        </>
      )}

      <h2 className={h2} id="objetivos">
        Objetivos diarios
      </h2>
      {canAssign ? (
        <div className={panel}>
          <GoalsForm goals={ctx.goals} saveAction={saveClientGoals.bind(null, clientId)} />
        </div>
      ) : (
        <ReadOnlyGoals goals={ctx.goals} />
      )}

      <h2 className={h2} id="plan">
        Plan por comidas
      </h2>
      {canAssign ? (
        <div className={panel}>
          <MealPlanEditor
            key={ctx.plan?.id ?? "sin-plan"}
            goals={ctx.goals}
            plan={ctx.plan}
            forPro
            foods={catalog.foods}
            saveAction={saveClientMealPlan.bind(null, clientId)}
            clearAction={clearClientMealPlan.bind(null, clientId)}
          />
        </div>
      ) : (
        <ReadOnlyPlan plan={ctx.plan} />
      )}
      {!canAssign ? (
        <p className="mt-3 text-[15px] text-muted-foreground">
          El cliente no te permite fijar sus objetivos ni su plan por comidas: solo puedes verlos.
        </p>
      ) : null}

      <h2 className={h2} id="meal-prep">
        Meal prep de la semana
      </h2>
      <p className="-mt-1 mb-3 text-[15px] text-muted-foreground">
        {canAssign
          ? "Lo que planifiques aparece al cliente marcado como «Propuesto». No puedes cambiar las tomas que ya ha marcado."
          : "Solo puedes verlo: proponer el meal prep requiere el permiso de asignar nutrición."}
        {!shares ? " Sin el permiso de ver nutrición no verás si lo ha seguido." : ""}
      </p>
      <MealPrepBoard
        clientId={clientId}
        monday={monday}
        today={today}
        slots={prepSlots}
        batches={batches}
        usage={usage}
        goals={ctx.goals}
        foods={catalog.foods}
        basePath={basePath}
        editable={canAssign}
        forPro
      />
    </div>
  );
}

type Supabase = Awaited<ReturnType<typeof requireProClient>>["supabase"];

async function Tracking({
  supabase,
  clientId,
  basePath,
  params,
  period,
  ctx,
}: {
  supabase: Supabase;
  clientId: string;
  basePath: string;
  params: ComidaParams;
  period: ReturnType<typeof periodRange>;
  ctx: Awaited<ReturnType<typeof getNutritionContext>>;
}) {
  const day = params.dia;
  const [entries, dayData, rangeData] = await Promise.all([
    getDayEntries(supabase, clientId, day),
    getRangeData(supabase, clientId, day, addDays(day, 1)),
    getRangeData(supabase, clientId, period.from, period.to),
  ]);
  const plan = planTargets(ctx.plan);
  const ev = evaluateDay(dayData[day] ?? { entries: [], marks: {} }, ctx.goals, plan);
  const st = ev.status ? DAY_STATUS[ev.status] : null;
  const isToday = day === params.today;

  return (
    <>
      <SummaryCard
        params={params}
        period={period}
        data={rangeData}
        goals={ctx.goals}
        plan={plan}
        adherenceTarget={ctx.adherenceTarget}
        basePath={basePath}
        forPro
      />

      <section aria-labelledby="dia-title" className={`${panel} mt-3`}>
        <div className="flex items-center justify-between gap-2">
          <Link
            href={comidaHref(params, { dia: addDays(day, -1) }, basePath)}
            scroll={false}
            prefetch={false}
            aria-label="Día anterior"
            className="flex size-11 items-center justify-center rounded-full border border-line text-2xl"
          >
            ‹
          </Link>
          <h2 id="dia-title" className="text-center font-heading text-[22px] font-bold first-letter:uppercase">
            {isToday ? "Hoy" : formatKeyLong(day)}
          </h2>
          {isToday ? (
            <span aria-hidden className="flex size-11 items-center justify-center text-2xl opacity-30">
              ›
            </span>
          ) : (
            <Link
              href={comidaHref(params, { dia: addDays(day, 1) }, basePath)}
              scroll={false}
              prefetch={false}
              aria-label="Día siguiente"
              className="flex size-11 items-center justify-center rounded-full border border-line text-2xl"
            >
              ›
            </Link>
          )}
        </div>
        <p className="mt-2 text-[15px]">
          <b className="tabular-nums">{formatFixed(ev.totals.kcal)}</b> de {formatFixed(ctx.goals.kcal)} kcal · P{" "}
          {formatFixed(ev.totals.protein)} · H {formatFixed(ev.totals.carbs)} · G {formatFixed(ev.totals.fat)} g
        </p>
        {st ? (
          <p className="text-[15px]" style={{ color: st.color }}>
            <b>{st.label}</b>
            {ev.status !== "open" && ev.why ? <span className="text-sm text-muted-foreground"> · {ev.why}</span> : null}
          </p>
        ) : null}
        <ul className="mt-3 flex flex-col gap-3">
          {MEALS.map((m) => {
            const me = ev.meals[m];
            const list = entries.filter((e) => e.meal === m);
            return (
              <li key={m} className="rounded-xl bg-surface-2 p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <b>{MEAL_LABEL[m]}</b>
                  <span className="text-sm font-semibold" style={{ color: mealStatusColor(me.status) }}>
                    {me.status ? MEAL_STATUS_LABEL[me.status] : "Sin registrar"}
                  </span>
                </div>
                {list.length ? (
                  <ul className="mt-1 text-[15px]">
                    {list.map((e) => (
                      <li key={e.id} className="flex justify-between gap-2">
                        <span className="min-w-0 break-words">
                          {e.name}
                          {e.grams ? <span className="text-muted-foreground"> · {formatFixed(e.grams)} g</span> : null}
                        </span>
                        <span className="shrink-0 tabular-nums">{formatFixed(e.kcal)} kcal</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
        {entries.some((e) => e.meal === "snack") ? (
          <p className="mt-2 text-sm text-muted-foreground">También hay registros antiguos de merienda.</p>
        ) : null}
      </section>
    </>
  );
}

function ReadOnlyGoals({ goals }: { goals: Goals }) {
  return (
    <dl className={`${panel} grid grid-cols-2 gap-2 sm:grid-cols-5`}>
      {(
        [
          ["Tipo", GOAL_TYPE_LABEL[goalTypeOf(goals)]],
          ["Calorías", `${formatFixed(goals.kcal)} kcal`],
          ["Proteína", `${formatFixed(goals.protein)} g`],
          ["Hidratos", `${formatFixed(goals.carbs)} g`],
          ["Grasa", `${formatFixed(goals.fat)} g`],
        ] as const
      ).map(([l, v]) => (
        <div key={l}>
          <dt className="text-sm text-muted-foreground">{l}</dt>
          <dd className="text-xl font-semibold tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function ReadOnlyPlan({ plan }: { plan: PlanView | null }) {
  if (!plan) {
    return (
      <p className={`${panel} text-muted-foreground`}>
        No tiene plan por comidas: se reparte su objetivo diario 20/40/40.
      </p>
    );
  }
  return (
    <div className={panel}>
      <b>{plan.name}</b>
      {plan.assignedBy ? <span className="text-sm text-muted-foreground"> · de {plan.assignedBy}</span> : null}
      <ul className="mt-2 grid gap-2 md:grid-cols-3">
        {MEALS.map((m) => {
          const t = plan.meals[m];
          return (
            <li key={m} className="rounded-xl bg-surface-2 p-3 text-[15px]">
              <b>{MEAL_LABEL[m]}</b>
              {t ? (
                <>
                  <div className="tabular-nums">
                    {formatFixed(t.kcal)} kcal · P {formatFixed(t.protein)} (mín. {formatFixed(t.proteinMin)}) g
                  </div>
                  {t.items.length ? <div className="text-sm text-muted-foreground">{t.items.join(" · ")}</div> : null}
                  {t.options.map((o, i) => (
                    <div key={i} className="text-sm text-muted-foreground">
                      <b>{o.name || `Opción ${i + 1}`}:</b> {o.foods.map((f) => `${f.name} ${Math.round(f.grams)} g`).join(", ")}
                    </div>
                  ))}
                  {t.note ? <div className="text-sm">{t.note}</div> : null}
                </>
              ) : (
                <div className="text-muted-foreground">Sin objetivo</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
