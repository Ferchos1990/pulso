import Link from "next/link";
import { addDays, formatKeyLong } from "@/lib/logic/dates";
import {
  balanceTooHigh,
  dailyBars,
  evaluateDay,
  goalTypeOf,
  kcalBand,
  MEALS,
  periodSummary,
  weekRemaining,
  yearBars,
  type DayData,
  type Goals,
  type MealPlan,
  type PeriodRange,
} from "@/lib/logic/nutrition";
import { formatFixed } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { comidaHref, type ComidaParams } from "../href";
import { KcalChart } from "./kcal-chart";
import { mealStatusColor, panelClass, TONE_COLOR } from "./ui";

const VISTAS = [
  ["semana", "Semana"],
  ["mes", "Mes"],
  ["anio", "Año"],
] as const;
const WEEK_LETTERS = "LMXJVSD";

export function SummaryCard({
  params,
  period,
  data,
  goals,
  plan,
  adherenceTarget,
  basePath = "/comida",
  forPro = false,
  prep = null,
}: {
  /** Meal prep de la semana (tanda 7): «Meal prep seguido: X de Y». null si no hay nada planificado. */
  prep?: { followed: number; planned: number } | null;
  /** Ruta de los enlaces (el panel profesional usa la ficha del cliente). */
  basePath?: string;
  /** Vista del profesional: sin el consejo en segunda persona para cerrar la semana. */
  forPro?: boolean;
  params: ComidaParams;
  period: PeriodRange;
  data: Record<string, DayData>;
  goals: Goals;
  plan: MealPlan | null;
  adherenceTarget: number;
}) {
  const { today } = params;
  const s = periodSummary({ from: period.from, to: period.to, today, data, goals, plan });
  const m = s.meals;
  const bars =
    period.kind === "year"
      ? yearBars({ today, data, goals, plan }, Number(period.from.slice(0, 4)))
      : dailyBars(s, period.kind);
  const remaining = !forPro && period.kind === "week" && period.current ? weekRemaining(s, today, goals) : null;
  const band = kcalBand(goals.kcal, goalTypeOf(goals), "day");
  const good = (pct: number | null) => (pct == null ? undefined : pct >= adherenceTarget ? "var(--food)" : "var(--warn)");

  return (
    <section aria-labelledby="resumen-title" className={cn(panelClass, "mt-3")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="resumen-title" className="font-heading text-[22px] font-bold">
          Resumen
        </h2>
        <div className="flex gap-1.5" role="group" aria-label="Periodo del resumen">
          {VISTAS.map(([k, l]) => (
            <Link
              key={k}
              href={comidaHref(params, { vista: k, periodo: 0 }, basePath)}
              scroll={false}
              aria-current={params.vista === k ? "true" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-full border px-3.5 text-[15px] font-semibold",
                params.vista === k ? "border-food bg-food text-on-accent" : "border-line hover:bg-surface-2",
              )}
            >
              {l}
            </Link>
          ))}
        </div>
      </div>

      <div className="my-2 flex items-center justify-between gap-2">
        <Link
          href={comidaHref(params, { periodo: params.periodo - 1 }, basePath)}
          scroll={false}
          aria-label="Periodo anterior"
          className="flex size-11 items-center justify-center rounded-full border border-line text-2xl"
        >
          ‹
        </Link>
        <b className="first-letter:uppercase">{period.label}</b>
        {period.current ? (
          <span aria-hidden className="flex size-11 items-center justify-center text-2xl opacity-30">
            ›
          </span>
        ) : (
          <Link
            href={comidaHref(params, { periodo: params.periodo + 1 }, basePath)}
            scroll={false}
            aria-label="Periodo siguiente"
            className="flex size-11 items-center justify-center rounded-full border border-line text-2xl"
          >
            ›
          </Link>
        )}
      </div>

      {prep && period.kind === "week" ? (
        <p className="mb-2.5 rounded-xl bg-food/10 px-3 py-2 text-[15px]">
          <b>Meal prep seguido:</b>{" "}
          <span className="tabular-nums">
            {prep.followed} de {prep.planned} {prep.planned === 1 ? "comida planificada" : "comidas planificadas"}
          </span>
        </p>
      ) : null}

      <dl className="grid grid-cols-2 gap-2.5">
        <Kpi
          value={m.pct == null ? "–" : `${m.pct} %`}
          label="comidas cumplidas"
          sub={`${m.done} de ${m.total} · objetivo ${adherenceTarget} %`}
          color={good(m.pct)}
        />
        <Kpi
          value={s.dayPct == null ? "–" : `${s.dayPct} %`}
          label="días en objetivo"
          sub={`${s.ok} de ${s.ok + s.no} días`}
          color={good(s.dayPct)}
        />
        <Kpi
          value={s.balanceDays ? `${s.balance > 0 ? "+" : ""}${formatFixed(s.balance)}` : "–"}
          label="balance de kcal"
          sub={
            s.balanceDays
              ? `${s.balance > 0 ? "por encima" : "por debajo"} del objetivo en ${s.balanceDays} día${s.balanceDays === 1 ? "" : "s"}`
              : "Sin días completos"
          }
          color={s.balanceDays ? (balanceTooHigh(s, goals) ? "var(--warn)" : "var(--food)") : undefined}
        />
        <Kpi
          value={s.avg ? formatFixed(s.avg.kcal) : "–"}
          label="kcal de media al día"
          sub={
            s.avg
              ? `P ${formatFixed(s.avg.protein)} · H ${formatFixed(s.avg.carbs)} · G ${formatFixed(s.avg.fat)} g`
              : "Sin registros"
          }
        />
      </dl>

      <div className="mt-3">
        <KcalChart
          bars={bars.map((b) => ({ ...b, color: TONE_COLOR[b.tone] }))}
          goal={goals.kcal}
          kind={period.kind}
          band={band}
        />
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <Legend color="var(--food)">Dentro</Legend>
        <Legend color="var(--warn)">Fuera</Legend>
        <Legend color="var(--muted-ink)">Incompleto</Legend>
        <li className="flex items-center gap-1.5">
          <i aria-hidden className="inline-block w-4 border-t-2 border-dashed border-ink" />
          Objetivo {formatFixed(goals.kcal)} kcal
        </li>
        <li className="flex items-center gap-1.5">
          <i aria-hidden className="inline-block h-2.5 w-4 rounded-sm bg-food/20" />
          Cumple entre {formatFixed(band.min)} y {formatFixed(band.max)}
        </li>
      </ul>

      {period.kind === "week" ? (
        <WeekStrip params={params} from={period.from} data={data} goals={goals} plan={plan} basePath={basePath} />
      ) : null}

      {remaining ? (
        <p className="mt-3 text-[15px]">
          Para cerrar la semana en tu objetivo te quedan <b>{formatFixed(remaining.left)} kcal</b> para{" "}
          {remaining.days === 1 ? "el último día" : `los ${remaining.days} días que faltan`}
          {remaining.todayIncluded ? " (hoy incluido)" : ""}: unas <b>{formatFixed(remaining.perDay)}</b> al día.
          {remaining.warn ? " Vas por encima: compensa poco a poco, sin bajar demasiado de golpe." : ""}
        </p>
      ) : null}
    </section>
  );
}

function Kpi({ value, label, sub, color }: { value: string; label: string; sub: string; color?: string }) {
  return (
    <div className="flex flex-col rounded-xl bg-surface-2 p-3">
      <dt className="order-2 text-sm font-semibold">{label}</dt>
      <dd className="order-1 text-[28px] leading-tight font-bold tabular-nums" style={color ? { color } : undefined}>
        {value}
      </dd>
      <dd className="order-3 text-[13px] text-muted-foreground">{sub}</dd>
    </div>
  );
}

function Legend({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      <i aria-hidden className="inline-block size-2.5 rounded-sm" style={{ background: color }} />
      {children}
    </li>
  );
}

/** Tira de la semana: un botón por día con un punto por toma (desayuno · comida · cena). */
function WeekStrip({
  params,
  from,
  data,
  goals,
  plan,
  basePath,
}: {
  basePath: string;
  params: ComidaParams;
  from: string;
  data: Record<string, DayData>;
  goals: Goals;
  plan: MealPlan | null;
}) {
  return (
    <div className="mt-3">
      <ul className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: 7 }, (_, i) => {
          const k = addDays(from, i);
          const ev = evaluateDay(data[k] ?? { entries: [], marks: {} }, goals, plan);
          const content = (
            <>
              <span className="text-sm font-semibold">{WEEK_LETTERS[i]}</span>
              <span className="flex gap-1">
                {MEALS.map((meal) => {
                  const st = ev.meals[meal].status;
                  return (
                    <i
                      key={meal}
                      aria-hidden
                      className={cn("size-2 rounded-full", st ? "" : "border border-line")}
                      style={st ? { background: mealStatusColor(st) } : undefined}
                    />
                  );
                })}
              </span>
            </>
          );
          const cls = cn(
            "flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border",
            k === params.dia ? "border-food bg-food/10" : "border-line",
          );
          return (
            <li key={k}>
              {k > params.today ? (
                <span className={cn(cls, "opacity-40")} aria-label={`${formatKeyLong(k)} (aún no ha llegado)`}>
                  {content}
                </span>
              ) : (
                <Link
                  href={comidaHref(params, { dia: k }, basePath)}
                  scroll={false}
                  aria-label={formatKeyLong(k)}
                  aria-current={k === params.dia ? "date" : undefined}
                  className={cn(cls, "hover:bg-surface-2")}
                >
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 text-[13px] text-muted-foreground">
        Puntos: desayuno · comida · cena (verde cumplida, rojo no cumplida)
      </p>
    </div>
  );
}
