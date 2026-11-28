"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { LineChart } from "@/components/charts";
import { FormMessage } from "@/components/form/form-message";
import {
  ALL_MEASURES,
  CHECKIN_LABEL,
  checkinReminder,
  followTable,
  MEASURES,
  measureInfo,
  measureSeries,
  measureTrend,
  measureValue,
  periodAverages,
  SKINFOLD_MEASURES,
  weightSummary,
  type BodyEntry,
  type CheckinFreq,
  type MeasureKey,
} from "@/lib/logic/body";
import { formatKeyShort } from "@/lib/logic/dates";
import { lastPeriods } from "@/lib/logic/periods";
import { formatFixed } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { setCheckin } from "../actions";
import { BodyFormSheet, type BodyActions, type BodyFormMode } from "./body-form";
import { CheckinBanner } from "./checkin-banner";
import { chipClass, ghostBtn, h2Class, panelClass, primaryBtn } from "./ui";

type ChartMode = "reg" | "week" | "month";

const signed = (v: number, dec = 1) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${formatFixed(Math.abs(v), dec)}`;

export function BodyScreen({
  entries,
  checkin,
  today,
  openForm,
  pro,
}: {
  entries: BodyEntry[];
  checkin: { weight: CheckinFreq; measures: CheckinFreq };
  today: string;
  openForm: BodyFormMode | null;
  /**
   * Panel profesional: sin avisos ni frecuencia; registra mediciones en consulta y solo puede
   * editar las que registró él (la base de datos también lo exige).
   */
  pro?: { userId: string; actions: BodyActions };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [form, setForm] = useState<{ mode: BodyFormMode; entry: BodyEntry | null } | null>(() =>
    openForm ? { mode: openForm, entry: null } : null,
  );
  // Abrir el formulario desde Hoy (/cuerpo?registrar=peso), también si la pantalla ya estaba montada.
  const [seenOpen, setSeenOpen] = useState(openForm);
  if (openForm !== seenOpen) {
    setSeenOpen(openForm);
    if (openForm) setForm({ mode: openForm, entry: null });
  }
  const [measure, setMeasure] = useState<MeasureKey>("weight");
  const [mode, setMode] = useState<ChartMode>("reg");

  // Limpiar la URL para que al recargar no se vuelva a abrir.
  useEffect(() => {
    if (openForm) router.replace(pathname, { scroll: false });
  }, [openForm, pathname, router]);

  const reminder = pro ? null : checkinReminder(entries, checkin.weight, checkin.measures, today);
  const ws = weightSummary(entries, today);
  const info = measureInfo(measure) ?? MEASURES[0]!;

  const chart = useMemo(() => {
    if (mode === "reg") {
      const s = measureSeries(entries, measure);
      return { labels: s.map((x) => formatKeyShort(x.date)), values: s.map((x) => x.value) };
    }
    const ps = lastPeriods(mode, 12, today);
    return { labels: ps.map((p) => p.label), values: periodAverages(entries, ps, measure) };
  }, [entries, measure, mode, today]);

  const follow = useMemo(() => (mode === "reg" ? [] : followTable(entries, lastPeriods(mode, 12, today))), [entries, mode, today]);
  const recent = useMemo(() => [...entries].reverse().slice(0, 60), [entries]);

  return (
    <div className="flex flex-col">
      {reminder ? (
        <div className="mb-3">
          <CheckinBanner reminder={reminder} onOpen={() => setForm({ mode: reminder.mode, entry: null })} />
        </div>
      ) : null}

      <section aria-label="Último peso" className={panelClass}>
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="font-heading text-5xl leading-none font-bold text-body tabular-nums">
              {ws.last ? formatFixed(ws.last.weight, 1) : "–"}
            </div>
            <div className="text-[15px] text-muted-foreground">kg{ws.last ? ` · ${formatKeyShort(ws.last.date)}` : ""}</div>
          </div>
          <dl className="text-right text-[15px]">
            {(
              [
                ["7 días", ws.change7],
                ["30 días", ws.change30],
              ] as const
            ).map(([l, c]) => (
              <div key={l} className="flex items-baseline justify-end gap-2">
                <dt className="text-muted-foreground">{l}</dt>
                <dd className="text-xl font-semibold tabular-nums">{c == null ? "–" : `${signed(c)} kg`}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {pro ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" className={primaryBtn} onClick={() => setForm({ mode: "all", entry: null })}>
            Registrar medición en consulta
          </button>
          <button type="button" className={ghostBtn} onClick={() => setForm({ mode: "weight", entry: null })}>
            Solo peso
          </button>
        </div>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" className={primaryBtn} onClick={() => setForm({ mode: "weight", entry: null })}>
              Registrar peso
            </button>
            <button type="button" className={ghostBtn} onClick={() => setForm({ mode: "measures", entry: null })}>
              Registrar medidas
            </button>
          </div>
          <button
            type="button"
            className="mt-1 min-h-11 self-start font-semibold text-body underline-offset-4 hover:underline"
            onClick={() => setForm({ mode: "all", entry: null })}
          >
            Formulario completo (peso, % graso, perímetros y pliegues)
          </button>
        </>
      )}

      <h2 id="evolucion" className={cn(h2Class, "scroll-mt-4")}>Evolución</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Medida">
        {MEASURES.map((m) => (
          <button key={m.key} type="button" aria-pressed={measure === m.key} className={chipClass} onClick={() => setMeasure(m.key)}>
            {m.label}
          </button>
        ))}
      </div>
      <p className="mt-3 mb-2 text-sm text-muted-foreground">Pliegues</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Pliegue">
        {SKINFOLD_MEASURES.map((m) => (
          <button key={m.key} type="button" aria-pressed={measure === m.key} className={chipClass} onClick={() => setMeasure(m.key)}>
            {m.label}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Agrupar">
        {(
          [
            ["reg", "Cada registro"],
            ["week", "Por semanas"],
            ["month", "Por meses"],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={mode === k} className={chipClass} onClick={() => setMode(k)}>
            {l}
          </button>
        ))}
      </div>
      <section className={cn(panelClass, "mt-3")} aria-label={`Evolución de ${info.label}`}>
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <b className="text-lg">{info.label}</b>
          <span className="text-sm text-muted-foreground">
            {info.unit}
            {mode === "reg" ? "" : ` · media ${mode === "week" ? "semanal" : "mensual"}`}
          </span>
        </div>
        <LineChart
          labels={chart.labels}
          series={[{ name: info.label, color: "var(--body)", values: chart.values }]}
          label={`${info.label} (${info.unit})`}
          unit={info.unit}
          decimals={1}
          empty={mode === "reg" ? "Con el primer registro aparecerá la gráfica" : "Aún no hay registros en estos periodos"}
        />
      </section>

      {mode !== "reg" ? (
        <>
          <h2 className={h2Class}>Seguimiento {mode === "week" ? "semanal" : "mensual"}</h2>
          <p className="-mt-2 mb-3 text-sm text-muted-foreground">Medias de cada {mode === "week" ? "semana" : "mes"}.</p>
          {follow.length ? (
            <div className="overflow-x-auto rounded-[18px] border border-line bg-surface">
              <table className="w-full min-w-[480px] text-left text-[15px]">
                <caption className="sr-only">Medias de peso y medidas por {mode === "week" ? "semana" : "mes"}</caption>
                <thead className="text-sm text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-3 py-2 font-semibold">
                      Periodo
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">
                      Peso
                    </th>
                    {MEASURES.slice(1)
                      .filter((m) => follow.some((r) => r.values[m.key] != null))
                      .map((m) => (
                        <th key={m.key} scope="col" className="px-3 py-2 text-right font-semibold">
                          {m.label} ({m.unit})
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {follow.map((r) => (
                    <tr key={r.period.from}>
                      <th scope="row" className="px-3 py-2.5 font-semibold capitalize">
                        {r.period.title}
                      </th>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        {r.values.weight != null ? `${formatFixed(r.values.weight, 1)} kg` : "–"}
                        {r.weightChange != null ? (
                          <span className="block text-sm" style={{ color: r.weightChange <= 0 ? "var(--food)" : "var(--warn)" }}>
                            {signed(r.weightChange)} kg
                          </span>
                        ) : null}
                      </td>
                      {MEASURES.slice(1)
                        .filter((m) => follow.some((x) => x.values[m.key] != null))
                        .map((m) => (
                          <td key={m.key} className="px-3 py-2.5 text-right tabular-nums">
                            {r.values[m.key] != null ? formatFixed(r.values[m.key]!, 1) : "–"}
                          </td>
                        ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className={cn(panelClass, "text-muted-foreground")}>Aún no hay registros en estos periodos.</p>
          )}
        </>
      ) : null}

      {pro ? null : (
        <>
          <h2 className={h2Class}>Frecuencia de seguimiento</h2>
          <CheckinChooser checkin={checkin} />
        </>
      )}

      <MiniCharts entries={entries} title={pro ? "Medidas" : "Tus medidas"} />

      <SkinfoldList entries={entries} onPick={(k) => setMeasure(k)} title={pro ? "Pliegues" : "Tus pliegues"} />

      <h2 className={h2Class}>Registros</h2>
      {recent.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface">
          {recent.map((e) => {
            const summary = (
              <>
                <span className="font-semibold">
                  {formatKeyShort(e.date)}
                  {e.byPro ? (
                    <span className="ml-2 text-sm font-normal text-body">
                      · {pro && e.createdBy === pro.userId ? "en consulta (tú)" : "en consulta"}
                    </span>
                  ) : null}
                </span>
                <span className="text-sm text-muted-foreground">
                  {ALL_MEASURES.filter((m) => m.key === "sum" || !SKINFOLD_MEASURES.includes(m))
                    .map((m) => {
                      const val = measureValue(e, m.key);
                      return val == null ? null : `${m.label} ${formatFixed(val, 1)} ${m.unit}`;
                    })
                    .filter(Boolean)
                    .join(" · ") || "Solo pliegues"}
                </span>
              </>
            );
            const editable = !pro || e.createdBy === pro.userId;
            return (
              <li key={e.id}>
                {editable ? (
                  <button
                    type="button"
                    className="flex min-h-14 w-full flex-col px-4 py-2.5 text-left hover:bg-surface-2"
                    onClick={() => setForm({ mode: "all", entry: e })}
                  >
                    {summary}
                  </button>
                ) : (
                  <div className="flex min-h-14 w-full flex-col px-4 py-2.5">{summary}</div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={cn(panelClass, "text-muted-foreground")}>
          {pro ? "Aún no hay registros de peso ni medidas." : "Registra tu peso para ver la evolución."}
        </p>
      )}

      <BodyFormSheet
        open={form !== null}
        mode={form?.mode ?? "weight"}
        entry={form?.entry ?? null}
        onClose={() => setForm(null)}
        onMode={(m) => setForm((f) => (f ? { ...f, mode: m } : f))}
        actions={pro?.actions}
      />
    </div>
  );
}

function CheckinChooser({ checkin }: { checkin: { weight: CheckinFreq; measures: CheckinFreq } }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [local, setLocal] = useState(checkin);

  function choose(which: "weight" | "measures", freq: CheckinFreq) {
    const prev = local;
    setLocal((l) => ({ ...l, [which]: freq }));
    setError(undefined);
    startTransition(async () => {
      const r = await setCheckin({ which, freq });
      if (!r.ok) {
        setLocal(prev);
        setError(r.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {(
        [
          ["weight", "Peso"],
          ["measures", "Medidas"],
        ] as const
      ).map(([w, l]) => (
        <div key={w} className="flex flex-wrap items-center gap-2" role="group" aria-label={`Aviso de ${l.toLowerCase()}`}>
          <b className="w-20 shrink-0">{l}</b>
          {(["weekly", "monthly", "off"] as const).map((f) => (
            <button key={f} type="button" aria-pressed={local[w] === f} className={chipClass} disabled={pending} onClick={() => choose(w, f)}>
              {CHECKIN_LABEL[f]}
            </button>
          ))}
        </div>
      ))}
      <p className="text-sm text-muted-foreground">Te aparecerá un aviso en Hoy y aquí cuando toque cada registro.</p>
      <FormMessage message={error} />
    </div>
  );
}

function MiniCharts({ entries, title }: { entries: BodyEntry[]; title: string }) {
  const minis = MEASURES.slice(1)
    .map((m) => ({ m, trend: measureTrend(entries, m.key), series: measureSeries(entries, m.key) }))
    .filter((x) => x.trend);
  if (!minis.length) return null;
  return (
    <>
      <h2 className={h2Class}>{title}</h2>
      <p className="-mt-2 mb-3 text-sm text-muted-foreground">Cada punto es un registro; la línea muestra si sube o baja.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {minis.map(({ m, trend, series }) => (
          <section key={m.key} className={panelClass} aria-label={m.label}>
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2">
              <b>{m.label}</b>
              <span className="text-xl font-semibold tabular-nums">
                {formatFixed(trend!.last.value, 1)} {m.unit}
              </span>
            </div>
            {trend!.count > 1 ? (
              <p className="mb-1 text-sm text-muted-foreground">
                {trend!.change > 0 ? "▲" : trend!.change < 0 ? "▼" : "="} {signed(trend!.change)} {m.unit} desde {formatKeyShort(trend!.first.date)}
              </p>
            ) : (
              <p className="mb-1 text-sm text-muted-foreground">Primera medida</p>
            )}
            <LineChart
              labels={series.map((x) => formatKeyShort(x.date))}
              series={[{ name: m.label, color: "var(--body)", values: series.map((x) => x.value) }]}
              label={`${m.label} (${m.unit})`}
              unit={m.unit}
              decimals={1}
              height={130}
            />
          </section>
        ))}
      </div>
    </>
  );
}

function SkinfoldList({ entries, onPick, title }: { entries: BodyEntry[]; onPick: (k: MeasureKey) => void; title: string }) {
  const rows = SKINFOLD_MEASURES.map((m) => ({ m, t: measureTrend(entries, m.key) })).filter((x) => x.t);
  if (!rows.length) return null;
  return (
    <>
      <h2 className={h2Class}>{title}</h2>
      <p className="-mt-2 mb-3 text-sm text-muted-foreground">Último valor y cambio desde el primero. Toca uno para ver su gráfica en Evolución.</p>
      <ul className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface">
        {rows.map(({ m, t }) => (
          <li key={m.key}>
            <button
              type="button"
              className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-2"
              onClick={() => {
                onPick(m.key);
                document.getElementById("evolucion")?.scrollIntoView({ behavior: "smooth" });
              }}
            >
              <span className="flex grow flex-col">
                <span className="font-semibold">{m.label}</span>
                <span className="text-sm text-muted-foreground">
                  {t!.count > 1
                    ? `${t!.change > 0 ? "▲" : t!.change < 0 ? "▼" : "="} ${signed(t!.change)} mm desde ${formatKeyShort(t!.first.date)}`
                    : "Primera medida"}
                </span>
              </span>
              <span className="text-xl font-semibold tabular-nums">
                {formatFixed(t!.last.value, 1)} <span className="text-sm text-muted-foreground">mm</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
