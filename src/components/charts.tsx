"use client";

import {
  Bar,
  BarChart as RBarChart,
  CartesianGrid,
  Line,
  LineChart as RLineChart,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import { formatFixed } from "@/lib/logic/training";

/*
 * Gráficos comunes (Cuerpo e Informes), con el estilo de los de Pulso v1:
 * eje a la derecha, tres líneas de guía, sin animaciones y datos en texto para lectores de pantalla.
 */

export type Series = { name: string; color: string; values: (number | null)[] };

type Common = {
  labels: string[];
  series: Series[];
  /** Descripción para lectores de pantalla. */
  label: string;
  decimals?: number;
  height?: number;
  empty?: string;
  unit?: string;
};

function niceMax(v: number): number {
  if (!(v > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

function axisFmt(v: number, dec: number): string {
  if (Math.abs(v) >= 10000) return `${formatFixed(v / 1000, 0)}k`;
  if (Math.abs(v) >= 1000) return `${formatFixed(v / 1000, 1)}k`;
  return formatFixed(v, dec);
}

const axisTick = { fill: "var(--muted-ink)", fontSize: 12 };

function Empty({ text, height }: { text: string; height: number }) {
  return (
    <div className="flex items-center justify-center rounded-xl bg-surface-2 px-4 text-center text-[15px] text-muted-foreground" style={{ height }}>
      {text}
    </div>
  );
}

function Legend({ series, goalLabel }: { series: Series[]; goalLabel?: string }) {
  if (series.length < 2 && !goalLabel) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground" aria-hidden>
      {series.map((s) => (
        <span key={s.name} className="inline-flex items-center gap-1.5">
          <i className="size-2.5 rounded-full" style={{ background: s.color }} />
          {s.name}
        </span>
      ))}
      {goalLabel ? (
        <span className="inline-flex items-center gap-1.5">
          <i className="w-4 border-t-2 border-dashed border-muted-foreground" />
          {goalLabel}
        </span>
      ) : null}
    </div>
  );
}

function Caption({ labels, series, label, decimals = 0, unit }: Common) {
  const parts = labels
    .map((l, i) => {
      const vs = series
        .map((s) => (s.values[i] == null ? null : `${series.length > 1 ? `${s.name} ` : ""}${formatFixed(s.values[i]!, decimals)}${unit ? ` ${unit}` : ""}`))
        .filter(Boolean);
      return vs.length ? `${l}: ${vs.join(", ")}` : null;
    })
    .filter(Boolean);
  return <figcaption className="sr-only">{`${label}. ${parts.join("; ")}`}</figcaption>;
}

function xInterval(n: number): number {
  return Math.max(0, Math.ceil(n / 7) - 1);
}

/** Barras (apiladas si hay varias series). */
export function BarChart(props: Common) {
  const { labels, series, decimals = 0, height = 190, empty = "Sin datos en este periodo" } = props;
  const totals = labels.map((_, i) => series.reduce((s, se) => s + (se.values[i] ?? 0), 0));
  if (!totals.some((v) => v > 0)) return <Empty text={empty} height={height} />;
  const top = niceMax(Math.max(...totals) * 1.05);
  const data = labels.map((l, i) => Object.fromEntries([["label", l], ...series.map((s, j) => [`s${j}`, s.values[i] ?? 0])]));
  return (
    <figure className="m-0">
      <div style={{ height }} className="w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <RBarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} interval={xInterval(labels.length)} />
            <YAxis
              orientation="right"
              width={44}
              domain={[0, top]}
              ticks={[0, top / 2, top]}
              tickLine={false}
              axisLine={false}
              tick={axisTick}
              tickFormatter={(v: number) => axisFmt(v, decimals)}
            />
            {series.map((s, j) => (
              <Bar
                key={s.name}
                dataKey={`s${j}`}
                stackId="a"
                fill={s.color}
                maxBarSize={34}
                radius={j === series.length - 1 ? [3, 3, 0, 0] : 0}
                isAnimationActive={false}
              />
            ))}
          </RBarChart>
        </ResponsiveContainer>
      </div>
      <Legend series={series} />
      <Caption {...props} />
    </figure>
  );
}

/** Líneas con puntos; `goal` dibuja la línea discontinua del objetivo. */
export function LineChart(
  props: Common & { goal?: number | null; goalLabel?: string; zero?: boolean; connect?: boolean },
) {
  const { labels, series, decimals = 0, height = 190, empty = "Sin datos todavía", goal, goalLabel, zero, connect } = props;
  const vals = series.flatMap((s) => s.values.filter((v): v is number => v != null));
  if (!vals.length) return <Empty text={empty} height={height} />;
  if (goal != null) vals.push(goal);
  let mn = Math.min(...vals);
  let mx = Math.max(...vals);
  const span = mx - mn || Math.max(1, Math.abs(mx) * 0.05);
  mn = zero ? 0 : mn - span * 0.2;
  mx = mx + span * 0.2;
  const ticks = [0.1, 0.5, 0.9].map((f) => mn + (mx - mn) * f);
  const data = labels.map((l, i) => Object.fromEntries([["label", l], ...series.map((s, j) => [`s${j}`, s.values[i]])]));
  const dense = labels.length > 30;
  return (
    <figure className="m-0">
      <div style={{ height }} className="w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <RLineChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 12 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisTick} interval={xInterval(labels.length)} />
            <YAxis
              orientation="right"
              width={48}
              domain={[mn, mx]}
              ticks={ticks}
              tickLine={false}
              axisLine={false}
              tick={axisTick}
              tickFormatter={(v: number) => axisFmt(v, decimals)}
            />
            {goal != null ? (
              <ReferenceLine y={goal} stroke="var(--muted-ink)" strokeWidth={2} strokeDasharray="6 5" />
            ) : null}
            {series.map((s, j) => (
              <Line
                key={s.name}
                dataKey={`s${j}`}
                type="linear"
                stroke={s.color}
                strokeWidth={3}
                dot={{ r: dense ? 2.5 : 4, fill: s.color, stroke: s.color }}
                activeDot={false}
                connectNulls={connect}
                isAnimationActive={false}
              />
            ))}
          </RLineChart>
        </ResponsiveContainer>
      </div>
      <Legend series={series} goalLabel={goalLabel} />
      <Caption {...props} />
    </figure>
  );
}
