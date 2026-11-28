"use client";

import { Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { formatFixed } from "@/lib/logic/training";
import type { PeriodKind } from "@/lib/logic/nutrition";

type ChartBar = { key: string; label: string; kcal: number; color: string };

/** kcal por día (semana, mes) o media mensual (año) con la línea del objetivo. */
export function KcalChart({ bars, goal, kind }: { bars: ChartBar[]; goal: number; kind: PeriodKind }) {
  if (!bars.some((b) => b.kcal)) {
    return (
      <div className="flex h-[150px] items-center justify-center rounded-xl bg-surface-2 text-[15px] text-muted-foreground">
        Sin comidas registradas en este periodo
      </div>
    );
  }
  const max = Math.max(goal * 1.25, ...bars.map((b) => b.kcal));
  const top = Math.ceil(max / 500) * 500;
  const description =
    kind === "year"
      ? "Media de kcal al día por mes frente al objetivo"
      : `Calorías por día frente al objetivo de ${formatFixed(goal)} kcal`;
  return (
    <figure aria-label={description} className="m-0">
      <div className="h-[190px] w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={bars} margin={{ top: 8, right: 4, bottom: 0, left: 4 }}>
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: "var(--line)" }}
              tick={{ fill: "var(--muted-ink)", fontSize: 12 }}
              interval={kind === "month" ? "preserveStartEnd" : 0}
            />
            <YAxis
              orientation="right"
              width={44}
              domain={[0, top]}
              ticks={[0, top / 2, top]}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted-ink)", fontSize: 12 }}
              tickFormatter={(v: number) => formatFixed(v)}
            />
            <Bar dataKey="kcal" radius={[3, 3, 0, 0]} maxBarSize={34} isAnimationActive={false}>
              {bars.map((b) => (
                <Cell key={b.key} fill={b.color} />
              ))}
            </Bar>
            <ReferenceLine y={goal} stroke="var(--ink)" strokeWidth={2} strokeDasharray="6 5" ifOverflow="extendDomain" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {/* Datos del gráfico para lectores de pantalla */}
      <figcaption className="sr-only">
        {description}.{" "}
        {bars
          .filter((b) => b.kcal)
          .map((b) => `${b.label}: ${formatFixed(b.kcal)} kcal`)
          .join("; ")}
      </figcaption>
    </figure>
  );
}
