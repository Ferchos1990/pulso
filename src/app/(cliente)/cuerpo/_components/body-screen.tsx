"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { LineChart } from "@/components/charts";
import { FormMessage } from "@/components/form/form-message";
import {
  alignedSeries,
  CHECKIN_LABEL,
  checkinReminder,
  followTable,
  MEASURES,
  measureInfo,
  measureSeries,
  measureTrend,
  periodAverages,
  SKINFOLD_MEASURES,
  lastMeasure,
  movingAverageSeries,
  weightTrend,
  type BodyEntry,
  type CheckinFreq,
  type MeasureKey,
} from "@/lib/logic/body";
import { formatKeyLong, formatKeyShort } from "@/lib/logic/dates";
import { entriesSince, lastProDate, periodsSince, sinceDate } from "@/lib/logic/body-since";
import { formatFixed } from "@/lib/logic/training";
import { cn } from "@/lib/utils";
import { setCheckin } from "../actions";
import { BodyFormSheet, type BodyActions, type BodyFormMode } from "./body-form";
import { BodyTable } from "./body-table";
import { CheckinBanner } from "./checkin-banner";
import { SinceBar, useSinceChoice } from "./since-bar";
import { chipClass, ghostBtn, h2Class, inputClass, labelClass, panelClass, primaryBtn } from "./ui";

type ChartMode = "reg" | "week" | "month";

/** Qué parte de Cuerpo se muestra: el registro (/cuerpo), los informes (/cuerpo/informes) o todo (panel pro). */
export type BodyView = "registro" | "informes" | "all";

const signed = (v: number, dec = 1) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${formatFixed(Math.abs(v), dec)}`;

export function BodyScreen({
  entries,
  checkin,
  today,
  openForm,
  pro,
  view = "all",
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
  view?: BodyView;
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

  // Limpiar la URL para que al recargar no se vuelva a abrir.
  useEffect(() => {
    if (openForm) router.replace(pathname, { scroll: false });
  }, [openForm, pathname, router]);

  const reminder = pro || view === "informes" ? null : checkinReminder(entries, checkin.weight, checkin.measures, today);
  const showRegistro = view !== "informes";
  const showInformes = view !== "registro";
  const canEdit = (e: BodyEntry) => !pro || e.createdBy === pro.userId;

  // «Desde» (tanda 5): fecha de corte de gráficos, tabla, variaciones y Excel. La cabecera
  // (peso, media de 7 días, cintura y pliegues) sigue usando todo el histórico.
  const [since, setSince] = useSinceChoice(pro ? "pulso:pro-cuerpo-desde" : "pulso:cuerpo-desde");
  const from = sinceDate(since, entries, today);
  const shown = useMemo(() => entriesSince(entries, from), [entries, from]);
  const sinceBar = entries.length ? (
    <SinceBar choice={since} onChange={setSince} from={from} proDate={lastProDate(entries)} entries={shown} today={today} />
  ) : null;

  const table = (
    <>
      <h2 className={h2Class}>Histórico</h2>
      {view === "registro" ? <div className="-mt-3 mb-3">{sinceBar}</div> : null}
      {shown.length ? (
        <BodyTable
          entries={shown}
          onEdit={(e) => setForm({ mode: "all", entry: e })}
          canEdit={canEdit}
          filename={`pulso-cuerpo-${from ? `desde-${from}-` : ""}${today}`}
        />
      ) : (
        <p className={cn(panelClass, "text-muted-foreground")}>
          {entries.length
            ? "No hay registros desde esa fecha. Elige otra fecha o «Todo»."
            : pro
              ? "Aún no hay registros de peso ni medidas."
              : "Registra tu peso para ver la evolución."}
        </p>
      )}
    </>
  );

  return (
    <div className="flex flex-col">
      {reminder ? (
        <div className="mb-3">
          <CheckinBanner reminder={reminder} onOpen={() => setForm({ mode: reminder.mode, entry: null })} />
        </div>
      ) : null}

      {showRegistro ? (
        <>
          <BodyHeadline entries={entries} />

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

          {view === "registro" ? table : null}

          {pro ? null : (
            <>
              <h2 className={h2Class}>Frecuencia de seguimiento</h2>
              <CheckinChooser checkin={checkin} />
            </>
          )}
        </>
      ) : null}

      {showInformes ? (
        <>
          {sinceBar}
          <Evolution entries={shown} allEntries={entries} from={from} today={today} />
          <MiniCharts entries={shown} title={pro ? "Medidas" : "Tus medidas"} limit={from ? 400 : 40} />
          <SkinfoldList entries={shown} title={pro ? "Pliegues" : "Tus pliegues"} />
          {table}
        </>
      ) : null}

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

/** Evolución de una medida, con tendencia, valor al tocar y comparación con otra medida. */
function Evolution({
  entries,
  allEntries,
  from,
  today,
}: {
  /** Registros desde la fecha de corte. */
  entries: BodyEntry[];
  /** Todos (la media de 7 días del primer día del rango usa también los días anteriores). */
  allEntries: BodyEntry[];
  from: string | null;
  today: string;
}) {
  const [measure, setMeasure] = useState<MeasureKey>("weight");
  const [compare, setCompare] = useState<MeasureKey | "">("");
  const [mode, setMode] = useState<ChartMode>("reg");
  const info = measureInfo(measure) ?? MEASURES[0]!;
  const info2 = compare ? measureInfo(compare) : undefined;
  const keys = useMemo(() => (compare && compare !== measure ? [measure, compare] : [measure]), [measure, compare]);

  const chart = useMemo(() => {
    if (mode === "reg") {
      // Sin fecha de corte, los 40 últimos registros (como antes); con fecha, todos los del rango.
      const s = alignedSeries(entries, keys, from ? 400 : 40);
      // Peso: media de 7 días en cada fecha, encima de los registros diarios.
      const average = measure === "weight" ? movingAverageSeries(allEntries, s.dates) : null;
      return { labels: s.dates.map(formatKeyShort), titles: s.dates.map(formatKeyLong), values: s.values, average };
    }
    const ps = periodsSince(mode, from, today);
    return { labels: ps.map((p) => p.label), titles: ps.map((p) => p.title), values: keys.map((k) => periodAverages(entries, ps, k)), average: null };
  }, [entries, allEntries, from, keys, mode, today, measure]);

  const follow = useMemo(
    () => (mode === "reg" ? [] : followTable(entries, periodsSince(mode, from, today), from ? 120 : 8)),
    [entries, from, mode, today],
  );
  const empty = mode === "reg" ? "Con el primer registro aparecerá la gráfica" : "Aún no hay registros en estos periodos";
  const sync = keys.length > 1 ? "body-compare" : undefined;

  return (
    <>
      <h2 id="evolucion" className={cn(h2Class, "scroll-mt-4")}>Evolución</h2>
      <div className="grid grid-cols-2 gap-2">
        <label className={labelClass}>
          Medida
          <select className={inputClass} value={measure} onChange={(e) => setMeasure(e.target.value as MeasureKey)}>
            <MeasureOptions />
          </select>
        </label>
        <label className={labelClass}>
          Comparar con
          <select className={inputClass} value={compare} onChange={(e) => setCompare(e.target.value as MeasureKey | "")}>
            <option value="">Nada</option>
            <MeasureOptions exclude={measure} />
          </select>
        </label>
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
          titles={chart.titles}
          series={[
            { name: chart.average ? "Peso del día" : info.label, color: "var(--body)", values: chart.values[0]! },
            ...(chart.average ? [{ name: "Media de 7 días", color: "var(--ink)", values: chart.average, line: true }] : []),
          ]}
          label={`${info.label} (${info.unit})`}
          unit={info.unit}
          decimals={1}
          connect
          trend={!chart.average}
          syncId={sync}
          empty={empty}
        />
        {info2 && keys.length > 1 ? (
          <div className="mt-4 border-t border-line pt-3">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <b className="text-lg">{info2.label}</b>
              <span className="text-sm text-muted-foreground">{info2.unit}</span>
            </div>
            <LineChart
              labels={chart.labels}
              titles={chart.titles}
              series={[{ name: info2.label, color: "var(--gym)", values: chart.values[1]! }]}
              label={`${info2.label} (${info2.unit})`}
              unit={info2.unit}
              decimals={1}
              connect
              trend
              syncId={sync}
              empty={`Aún no hay registros de ${info2.label.toLowerCase()}`}
            />
            <p className="mt-2 text-sm text-muted-foreground">Toca un punto y verás el valor de las dos medidas en esa fecha.</p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            {chart.average
              ? "Los puntos son tu peso de cada día; la línea, la media de los últimos 7 días, que suaviza los cambios de un día a otro (agua, sal, digestión). Toca un punto para ver los dos valores."
              : "Toca un punto para ver su valor. La línea de puntos marca la tendencia."}
          </p>
        )}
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
    </>
  );
}

function MeasureOptions({ exclude }: { exclude?: MeasureKey }) {
  return (
    <>
      <optgroup label="Medidas">
        {MEASURES.filter((m) => m.key !== exclude).map((m) => (
          <option key={m.key} value={m.key}>
            {m.label}
          </option>
        ))}
      </optgroup>
      <optgroup label="Pliegues">
        {SKINFOLD_MEASURES.filter((m) => m.key !== exclude).map((m) => (
          <option key={m.key} value={m.key}>
            {m.label}
          </option>
        ))}
      </optgroup>
    </>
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

function MiniCharts({ entries, title, limit }: { entries: BodyEntry[]; title: string; limit: number }) {
  const minis = MEASURES.slice(1)
    .map((m) => ({ m, trend: measureTrend(entries, m.key), series: measureSeries(entries, m.key, limit) }))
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
              titles={series.map((x) => formatKeyLong(x.date))}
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

function SkinfoldList({ entries, title }: { entries: BodyEntry[]; title: string }) {
  const rows = SKINFOLD_MEASURES.map((m) => ({ m, t: measureTrend(entries, m.key) })).filter((x) => x.t);
  if (!rows.length) return null;
  return (
    <>
      <h2 className={h2Class}>{title}</h2>
      <p className="-mt-2 mb-3 text-sm text-muted-foreground">Último valor y cambio desde el primero del periodo elegido en «Desde». Para ver la gráfica de un pliegue, elígelo en «Medida», arriba.</p>
      <ul className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-surface">
        {rows.map(({ m, t }) => (
          <li key={m.key}>
            <div className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5">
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
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Cabecera: peso (con la media de 7 días y su variación), cintura y sumatorio de pliegues. */
function BodyHeadline({ entries }: { entries: BodyEntry[] }) {
  const wt = weightTrend(entries);
  const waist = lastMeasure(entries, "waist");
  const folds = lastMeasure(entries, "sum");
  const tile = (label: string, m: ReturnType<typeof lastMeasure>, unit: string) => (
    <div className="flex min-w-0 flex-col rounded-[14px] bg-surface-2 px-3 py-2">
      <span className="text-sm text-muted-foreground">{label}</span>
      <b className="font-heading text-2xl leading-tight tabular-nums">
        {m ? formatFixed(m.value, 1) : "–"} <span className="text-base font-semibold text-muted-foreground">{unit}</span>
      </b>
      <span className="text-sm text-muted-foreground tabular-nums">
        {m ? (m.change != null ? `${signed(m.change)} ${unit} · ${formatKeyShort(m.date)}` : formatKeyShort(m.date)) : "Sin registros"}
      </span>
    </div>
  );
  return (
    <section aria-label="Peso y medidas principales" className={panelClass}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="font-heading text-5xl leading-none font-bold text-body tabular-nums">{wt.last ? formatFixed(wt.last.weight, 1) : "–"}</div>
          <div className="text-[15px] text-muted-foreground">kg{wt.last ? ` · ${formatKeyShort(wt.last.date)}` : ""}</div>
          {wt.last ? (
            <div className="mt-1 text-[15px]">
              Media 7 días: <b className="tabular-nums">{formatFixed(wt.last.average, 1)} kg</b>
            </div>
          ) : null}
        </div>
        <dl className="text-right text-[15px]">
          {(
            [
              ["7 días", wt.change7],
              ["30 días", wt.change30],
            ] as const
          ).map(([l, c]) => (
            <div key={l} className="flex items-baseline justify-end gap-2">
              <dt className="text-muted-foreground">{l}</dt>
              <dd className="text-xl font-semibold tabular-nums">{c == null ? "–" : `${signed(c)} kg`}</dd>
            </div>
          ))}
          <div className="text-sm text-muted-foreground">sobre la media de 7 días</div>
        </dl>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {tile("Cintura", waist, "cm")}
        {tile("Suma de pliegues", folds, "mm")}
      </div>
    </section>
  );
}
