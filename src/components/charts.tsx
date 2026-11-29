"use client";

import {
  Bar,
  BarChart as RBarChart,
  CartesianGrid,
  Line,
  LineChart as RLineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { linearTrend } from "@/lib/logic/stats";
import { formatFixed } from "@/lib/logic/training";

/*
 * Gráficos comunes de toda la app (Cuerpo, Informes de cada sección y consolidado):
 * eje a la derecha con valores redondos, rejilla discreta, valor al tocar un punto o barra,
 * línea de tendencia opcional, sin animaciones y datos en texto para lectores de pantalla.
 * Para comparar dos medidas con unidades distintas se usan dos gráficos sincronizados
 * (`syncId`) en lugar de dos ejes en el mismo gráfico, que se leen mal.
 */

export type Series = {
  name: string;
  color: string;
  values: (number | null)[];
  unit?: string;
  decimals?: number;
  /** Línea sin puntos (p. ej. una media móvil sobre los registros). */
  line?: boolean;
};

type Common = {
  labels: string[];
  series: Series[];
  /** Descripción para lectores de pantalla. */
  label: string;
  decimals?: number;
  height?: number;
  empty?: string;
  unit?: string;
  /** Gráficos con el mismo `syncId` muestran a la vez el valor del punto tocado. */
  syncId?: string;
  /** Etiquetas largas para el valor al tocar (p. ej. "Semana del 24 nov"). */
  titles?: string[];
};

/** Escala con valores redondos (1, 2, 2,5, 5 × 10ⁿ) y `count` intervalos aproximados. */
export function niceScale(min: number, max: number, count = 4): { min: number; max: number; ticks: number[] } {
  if (!(max > min)) {
    const pad = Math.abs(max) * 0.05 || 1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  const step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v / step) * step);
  return { min: lo, max: hi, ticks };
}

function axisFmt(v: number, step: number): string {
  if (Math.abs(v) >= 10000) return `${formatFixed(v / 1000, 0)}k`;
  if (Math.abs(v) >= 1000) return `${formatFixed(v / 1000, step >= 1000 ? 0 : 1)}k`;
  const dec = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
  return formatFixed(v, dec);
}

const axisTick = { fill: "var(--muted-ink)", fontSize: 13 };

function Empty({ text, height }: { text: string; height: number }) {
  return (
    <div className="flex items-center justify-center rounded-xl bg-surface-2 px-4 text-center text-[15px] text-muted-foreground" style={{ height }}>
      {text}
    </div>
  );
}

function Legend({ series, goalLabel, trend }: { series: Series[]; goalLabel?: string; trend?: boolean }) {
  if (series.length < 2 && !goalLabel && !trend) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground" aria-hidden>
      {series.length > 1 || trend
        ? series.map((s) => (
            <span key={s.name} className="inline-flex items-center gap-1.5">
              <i className="size-2.5 rounded-full" style={{ background: s.color }} />
              {s.name}
            </span>
          ))
        : null}
      {trend ? (
        <span className="inline-flex items-center gap-1.5">
          <i className="w-4 border-t-2 border-dotted" style={{ borderColor: series[0]?.color }} />
          Tendencia
        </span>
      ) : null}
      {goalLabel ? (
        <span className="inline-flex items-center gap-1.5">
          <i className="w-4 border-t-2 border-dashed border-muted-foreground" />
          {goalLabel}
        </span>
      ) : null}
    </div>
  );
}

const fmtValue = (v: number, s: Series, decimals: number, unit?: string) => {
  const u = s.unit ?? unit;
  return `${formatFixed(v, s.decimals ?? decimals)}${u ? ` ${u}` : ""}`;
};

function Caption({ labels, series, label, decimals = 0, unit }: Common) {
  const parts = labels
    .map((l, i) => {
      const vs = series
        .map((s) => (s.values[i] == null ? null : `${series.length > 1 ? `${s.name} ` : ""}${fmtValue(s.values[i]!, s, decimals, unit)}`))
        .filter(Boolean);
      return vs.length ? `${l}: ${vs.join(", ")}` : null;
    })
    .filter(Boolean);
  return <figcaption className="sr-only">{`${label}. ${parts.join("; ")}`}</figcaption>;
}

/** Valor al tocar: periodo y el valor de cada serie con su unidad. */
function Tip({
  active,
  index,
  labels,
  titles,
  series,
  decimals,
  unit,
}: {
  active?: boolean;
  index: number | null;
  labels: string[];
  titles?: string[];
  series: Series[];
  decimals: number;
  unit?: string;
}) {
  if (!active || index == null || index < 0) return null;
  const rows = series.filter((s) => s.values[index] != null);
  if (!rows.length) return null;
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-sm shadow-md">
      <div className="mb-0.5 font-semibold text-ink">{titles?.[index] ?? labels[index]}</div>
      {rows.map((s) => (
        <div key={s.name} className="flex items-center gap-2 text-ink">
          <i className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
          {series.length > 1 ? <span className="text-muted-foreground">{s.name}</span> : null}
          <b className="ml-auto tabular-nums">{fmtValue(s.values[index]!, s, decimals, unit)}</b>
        </div>
      ))}
    </div>
  );
}

function tipIndex(labelValue: unknown, data: { label: string; i: number }[], payload: unknown): number | null {
  const p = (payload as { payload?: { i?: number } }[] | undefined)?.[0]?.payload;
  if (p && typeof p.i === "number") return p.i;
  const hit = data.find((d) => d.label === labelValue);
  return hit ? hit.i : null;
}

function xInterval(n: number): number | "preserveStartEnd" {
  return n > 8 ? "preserveStartEnd" : 0;
}

const MARGIN = { top: 10, right: 0, bottom: 0, left: 4 };

/** Barras (apiladas por defecto si hay varias series; `grouped` las pone una al lado de otra). */
export function BarChart(props: Common & { grouped?: boolean; goal?: number | null; goalLabel?: string }) {
  const { labels, series, decimals = 0, height = 200, empty = "Sin datos en este periodo", grouped, unit, syncId, titles, goal, goalLabel } = props;
  const stacked = !grouped && series.length > 1;
  const hasData = series.some((s) => s.values.some((v) => v != null && v !== 0));
  if (!hasData) return <Empty text={empty} height={height} />;
  let lo = 0;
  let hi = 0;
  labels.forEach((_, i) => {
    if (stacked) {
      const pos = series.reduce((a, s) => a + Math.max(0, s.values[i] ?? 0), 0);
      const neg = series.reduce((a, s) => a + Math.min(0, s.values[i] ?? 0), 0);
      hi = Math.max(hi, pos);
      lo = Math.min(lo, neg);
    } else {
      for (const s of series) {
        hi = Math.max(hi, s.values[i] ?? 0);
        lo = Math.min(lo, s.values[i] ?? 0);
      }
    }
  });
  if (goal != null) hi = Math.max(hi, goal);
  const scale = niceScale(lo, hi);
  const step = scale.ticks[1]! - scale.ticks[0]!;
  const data = labels.map((l, i) => Object.fromEntries([["label", l], ["i", i], ...series.map((s, j) => [`s${j}`, s.values[i] ?? 0])]));
  return (
    <figure className="m-0">
      <div style={{ height }} className="w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <RBarChart data={data} margin={MARGIN} syncId={syncId} barGap={2}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} interval={xInterval(labels.length)} minTickGap={8} />
            <YAxis
              orientation="right"
              width={46}
              domain={[scale.min, scale.max]}
              ticks={scale.ticks}
              tickLine={false}
              axisLine={false}
              tick={axisTick}
              tickFormatter={(v: number) => axisFmt(v, step)}
            />
            {lo < 0 ? <ReferenceLine y={0} stroke="var(--muted-ink)" /> : null}
            {goal != null ? <ReferenceLine y={goal} stroke="var(--muted-ink)" strokeWidth={2} strokeDasharray="6 5" /> : null}
            <Tooltip
              cursor={{ fill: "var(--surface2)", opacity: 0.6 }}
              isAnimationActive={false}
              content={({ active, label, payload }) => (
                <Tip active={active} index={tipIndex(label, data as never, payload)} labels={labels} titles={titles} series={series} decimals={decimals} unit={unit} />
              )}
            />
            {series.map((s, j) => (
              <Bar
                key={s.name}
                dataKey={`s${j}`}
                stackId={stacked ? "a" : undefined}
                fill={s.color}
                stroke={stacked ? "var(--surface)" : undefined}
                strokeWidth={stacked ? 1 : 0}
                maxBarSize={grouped ? 18 : 34}
                radius={stacked ? (j === series.length - 1 ? [4, 4, 0, 0] : 0) : [4, 4, 0, 0]}
                isAnimationActive={false}
              />
            ))}
          </RBarChart>
        </ResponsiveContainer>
      </div>
      <Legend series={series} goalLabel={goalLabel} />
      <Caption {...props} />
    </figure>
  );
}

/**
 * Líneas con puntos. `goal` dibuja la línea discontinua del objetivo y `trend` la recta de
 * tendencia (mínimos cuadrados) de la primera serie.
 */
export function LineChart(
  props: Common & { goal?: number | null; goalLabel?: string; zero?: boolean; connect?: boolean; trend?: boolean },
) {
  const { labels, series, decimals = 0, height = 200, empty = "Sin datos todavía", goal, goalLabel, zero, connect, trend, unit, syncId, titles } = props;
  const vals = series.flatMap((s) => s.values.filter((v): v is number => v != null));
  if (!vals.length) return <Empty text={empty} height={height} />;
  const trendValues = trend && series[0] ? linearTrend(series[0].values) : null;
  if (goal != null) vals.push(goal);
  const mn = Math.min(...vals);
  const mx = Math.max(...vals);
  const span = mx - mn || Math.max(1, Math.abs(mx) * 0.05);
  const scale = niceScale(zero ? 0 : mn - span * 0.1, mx + span * 0.1);
  const step = scale.ticks[1]! - scale.ticks[0]!;
  const data = labels.map((l, i) =>
    Object.fromEntries([["label", l], ["i", i], ...series.map((s, j) => [`s${j}`, s.values[i]]), ["trend", trendValues?.[i] ?? null]]),
  );
  const dense = labels.length > 30;
  return (
    <figure className="m-0">
      <div style={{ height }} className="w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <RLineChart data={data} margin={MARGIN} syncId={syncId}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} interval={xInterval(labels.length)} minTickGap={8} />
            <YAxis
              orientation="right"
              width={46}
              domain={[scale.min, scale.max]}
              ticks={scale.ticks}
              tickLine={false}
              axisLine={false}
              tick={axisTick}
              tickFormatter={(v: number) => axisFmt(v, step)}
            />
            {goal != null ? <ReferenceLine y={goal} stroke="var(--muted-ink)" strokeWidth={2} strokeDasharray="6 5" /> : null}
            <Tooltip
              cursor={{ stroke: "var(--muted-ink)", strokeWidth: 1 }}
              isAnimationActive={false}
              content={({ active, label, payload }) => (
                <Tip active={active} index={tipIndex(label, data as never, payload)} labels={labels} titles={titles} series={series} decimals={decimals} unit={unit} />
              )}
            />
            {trendValues ? (
              <Line
                dataKey="trend"
                type="linear"
                stroke={series[0]!.color}
                strokeOpacity={0.7}
                strokeWidth={2}
                strokeDasharray="2 4"
                dot={false}
                activeDot={false}
                connectNulls
                isAnimationActive={false}
              />
            ) : null}
            {series.map((s, j) => (
              <Line
                key={s.name}
                dataKey={`s${j}`}
                type={s.line ? "monotone" : "linear"}
                stroke={s.color}
                strokeWidth={s.line ? 3 : 2.5}
                dot={s.line ? false : { r: dense ? 2.5 : 4, fill: s.color, stroke: "var(--surface)", strokeWidth: 1.5 }}
                activeDot={{ r: s.line ? 5 : 7, fill: s.color, stroke: "var(--surface)", strokeWidth: 2 }}
                connectNulls={connect || s.line}
                isAnimationActive={false}
              />
            ))}
          </RLineChart>
        </ResponsiveContainer>
      </div>
      <Legend series={series} goalLabel={goalLabel} trend={!!trendValues} />
      <Caption {...props} />
    </figure>
  );
}

/** Tarjeta común para un gráfico: título, subtítulo y explicación opcional. */
export function ChartCard({ title, sub, note, children }: { title: string; sub?: string; note?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="rounded-[18px] border border-line bg-surface p-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2">
        <b className="text-lg">{title}</b>
        {sub ? <span className="text-sm text-muted-foreground">{sub}</span> : null}
      </div>
      {note ? <p className="-mt-1 mb-2 text-sm text-muted-foreground">{note}</p> : null}
      {children}
    </section>
  );
}
