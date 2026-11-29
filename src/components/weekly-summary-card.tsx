import { BarChart, LineChart } from "@/components/charts";
import { formatKeyShort, addDays, weekdayIndex } from "@/lib/logic/dates";
import { weeklySummary, type Voice } from "@/lib/logic/weekly-summary";
import type { WeeklyReport } from "@/lib/weekly-report";

/**
 * Tarjeta «Tu semana pasada» (tanda 4): frases sencillas de la semana anterior y dos relaciones
 * con mini gráfico: peso (media de 7 días) frente a cumplimiento del plan por semana, y calorías
 * consumidas frente a gastadas con ejercicio. Se usa en Hoy y en la ficha del profesional.
 */
export function WeeklySummaryCard({ report, today, voice = "you" }: { report: WeeklyReport; today: string; voice?: Voice }) {
  const { rows, shares } = report;
  const last = rows[rows.length - 1];
  if (!last) return null;
  const s = weeklySummary(rows, { adherenceTarget: report.adherenceTarget, kcalGoal: report.kcalGoal, voice });
  const isMonday = weekdayIndex(today) === 0;
  const labels = rows.map((r) => r.label);
  const titles = rows.map((r) => r.title);
  const you = voice === "you";
  const hasWeight = rows.some((r) => r.weight != null);
  const hasAdh = rows.some((r) => r.adherence != null);
  const hasKcal = rows.some((r) => r.kcalIn != null || (r.kcalOut ?? 0) > 0);

  return (
    <section
      aria-labelledby="semana-pasada"
      className="rounded-[18px] border border-line bg-surface p-4"
      style={isMonday ? { borderColor: "var(--ink)" } : undefined}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h2 id="semana-pasada" className="font-heading text-2xl font-bold">
          {you ? "Tu semana pasada" : "Su semana pasada"}
        </h2>
        <span className="text-sm text-muted-foreground">
          {isMonday ? <b className="mr-1.5 rounded-full bg-ink px-2 py-0.5 text-xs text-surface">Nuevo</b> : null}
          {formatKeyShort(last.from)} – {formatKeyShort(addDays(last.from, 6))}
        </span>
      </div>

      {s.sentences.length ? (
        <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[16px] leading-snug">
          {s.sentences.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-[15px] text-muted-foreground">
          {you
            ? "La semana pasada no registraste nada. Anota entrenos, comidas o tu peso y el lunes verás aquí tu resumen."
            : "No hay registros de la semana pasada en los bloques que te comparte."}
        </p>
      )}

      {(shares.body || shares.nutrition) && (hasWeight || hasAdh) ? (
        <div className="mt-4 border-t border-line pt-3">
          <b className="text-[15px]">Peso y cumplimiento del plan</b>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {s.weightVsAdherence ??
              (shares.body && shares.nutrition
                ? `Cuando haya varias semanas con peso y comidas marcadas, aquí verás si ${you ? "tu" : "su"} peso cambia distinto según el cumplimiento.`
                : "Solo se muestra lo que se comparte.")}
          </p>
          {shares.body ? (
            <LineChart
              labels={labels}
              titles={titles}
              label="Peso, media de 7 días por semana"
              unit="kg"
              decimals={1}
              height={110}
              connect
              syncId="semana-peso"
              series={[{ name: "Peso (media 7 días)", color: "var(--body)", values: rows.map((r) => r.weight) }]}
              empty="Sin pesos en estas semanas"
            />
          ) : null}
          {shares.nutrition ? (
            <BarChart
              labels={labels}
              titles={titles}
              label="Cumplimiento del plan por semana"
              unit="%"
              height={90}
              syncId="semana-peso"
              goal={report.adherenceTarget}
              series={[{ name: "Cumplimiento", color: "var(--food)", values: rows.map((r) => r.adherence) }]}
              empty="Sin comidas marcadas en estas semanas"
            />
          ) : null}
        </div>
      ) : null}

      {(shares.nutrition || shares.training || shares.activity) && hasKcal ? (
        <div className="mt-4 border-t border-line pt-3">
          <b className="text-[15px]">Calorías consumidas y gastadas</b>
          {s.kcalInOut ? <p className="mt-0.5 text-sm text-muted-foreground">{s.kcalInOut}</p> : null}
          <BarChart
            labels={labels}
            titles={titles}
            label="Kcal consumidas y gastadas con ejercicio, media diaria por semana"
            unit="kcal"
            height={120}
            grouped
            series={[
              ...(shares.nutrition ? [{ name: "Consumidas", color: "var(--food)", values: rows.map((r) => (r.kcalIn == null ? null : Math.round(r.kcalIn))) }] : []),
              ...(shares.training || shares.activity ? [{ name: "Gastadas con ejercicio", color: "var(--move)", values: rows.map((r) => r.kcalOut) }] : []),
            ]}
            empty="Sin datos en estas semanas"
          />
        </div>
      ) : null}

      <p className="mt-3 text-sm text-muted-foreground">Son relaciones en {you ? "tus" : "sus"} datos, no una prueba de causa y efecto.</p>
    </section>
  );
}
