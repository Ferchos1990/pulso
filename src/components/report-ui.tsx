import { deltaLabel } from "@/lib/logic/reports";
import { formatFixed } from "@/lib/logic/training";

/** Piezas comunes de los informes (de cada sección y consolidado). */
export const reportH2 = "mt-8 mb-3 font-heading text-2xl font-bold";

export type Kpi = { v: number; p: number; l: string; d?: number; unit?: string };

/** Cifras del periodo actual con la diferencia frente al anterior. */
export function KpiGrid({ kpis, week }: { kpis: Kpi[]; week: boolean }) {
  return (
    <dl className="grid grid-cols-2 gap-2">
      {kpis.map((k) => {
        const d = deltaLabel(k.v, k.p, k.d ?? 0);
        return (
          <div key={k.l} className="flex flex-col-reverse rounded-[18px] border border-line bg-surface p-3">
            <dt className="text-sm text-muted-foreground">
              {k.l}
              <span className="block text-sm font-semibold text-ink">
                {d.text} vs {week ? "semana pasada" : "mes pasado"}
              </span>
            </dt>
            <dd className="font-heading text-4xl font-bold tabular-nums">
              {formatFixed(k.v, k.d ?? 0)}
              {k.unit ? <span className="ml-1 text-lg font-semibold text-muted-foreground">{k.unit}</span> : null}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** Lista con barra horizontal (para repartos: grupos musculares, deportes…). */
export function BarList({ rows, color, unit }: { rows: { label: string; value: number; detail?: string }[]; color: string; unit?: string }) {
  const max = Math.max(...rows.map((r) => r.value), 0) || 1;
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.label} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-2 text-[15px]">
            <span className="font-semibold">{r.label}</span>
            <span className="text-muted-foreground tabular-nums">
              {r.detail ?? `${formatFixed(r.value, 1)}${unit ? ` ${unit}` : ""}`}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
            <div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
