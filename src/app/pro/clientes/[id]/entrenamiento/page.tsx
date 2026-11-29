import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getWorkoutsLite } from "@/app/(cliente)/hoy/data";
import { StrengthCard } from "@/app/(cliente)/entrenar/informes/strength-card";
import { getStrength } from "@/app/(cliente)/entrenar/informes/data";
import { BarChart } from "@/components/charts";
import { formatDayLong, madridToday } from "@/lib/logic/dates";
import { lastPeriods } from "@/lib/logic/periods";
import { periodActivityStats } from "@/lib/logic/reports";
import { formatDuration, formatFixed, formatSet, restLabel } from "@/lib/logic/training";
import { logAccess, requireProClient } from "../../../_lib/data";
import { getClientRoutines, getTemplates, type ProRoutine } from "../../../_lib/routines";
import { AssignTemplateButton } from "../_components/assign-template";
import { AccessError, NotShared, TabLoading } from "../_components/not-shared";

export const metadata: Metadata = { title: "Entrenamiento del cliente" };

const h2 = "mt-6 mb-3 font-heading text-2xl font-bold";
const panel = "rounded-[18px] border border-line bg-surface p-4";

export default function TrainingTab({ params }: PageProps<"/pro/clientes/[id]/entrenamiento">) {
  return (
    <Suspense fallback={<TabLoading />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await connection();
  const { supabase, userId, client } = await requireProClient(id);
  const { share_training: shares, can_assign_training: canAssign } = client.perms;
  if (!shares && !canAssign) return <NotShared />;

  return (
    <div className="flex flex-col">
      <Routines supabase={supabase} clientId={client.clientId} proId={userId} canAssign={canAssign} shares={shares} />
      {shares ? (
        <Suspense fallback={<TabLoading />}>
          <History clientId={client.clientId} />
        </Suspense>
      ) : (
        <>
          <h2 className={h2}>Entrenos y progreso</h2>
          <NotShared />
        </>
      )}
    </div>
  );
}

type Supabase = Awaited<ReturnType<typeof requireProClient>>["supabase"];

async function Routines(props: { supabase: Supabase; clientId: string; proId: string; canAssign: boolean; shares: boolean }) {
    const { supabase } = props;
    const [routines, templates] = await Promise.all([
      getClientRoutines(supabase, props.proId, props.clientId),
      props.canAssign ? getTemplates(supabase, props.proId) : Promise.resolve([] as ProRoutine[]),
    ]);
    const mine = routines.filter((r) => r.mine);
    const own = routines.filter((r) => !r.mine && r.ownerId === props.clientId);
    const base = `/pro/clientes/${props.clientId}/rutinas`;
    return (
      <>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="mb-3 font-heading text-2xl font-bold">Rutinas que le has asignado</h2>
          {props.canAssign ? (
            <div className="flex flex-wrap gap-2">
              <AssignTemplateButton clientId={props.clientId} templates={templates.map((t) => ({ id: t.id, name: t.name }))} />
              <Link
                href={`${base}/nueva`}
                className="inline-flex h-11 items-center rounded-xl bg-gym px-4 font-semibold text-on-accent hover:bg-gym/90"
              >
                Nueva rutina
              </Link>
            </div>
          ) : null}
        </div>
        {!props.canAssign ? (
          <p className="mb-3 text-[15px] text-muted-foreground">
            El cliente no te permite asignarle rutinas: puedes verlas, pero no crearlas ni cambiarlas.
          </p>
        ) : null}
        {mine.length ? (
          <ul className="grid gap-2 md:grid-cols-2">
            {mine.map((r) => (
              <li key={r.id}>
                <RoutineCard r={r} href={props.canAssign ? `${base}/${r.id}` : null} />
              </li>
            ))}
          </ul>
        ) : (
          <p className={`${panel} text-muted-foreground`}>Aún no le has asignado ninguna rutina.</p>
        )}
        {props.shares && own.length ? (
          <>
            <h2 className={h2}>Rutinas propias del cliente</h2>
            <ul className="grid gap-2 md:grid-cols-2">
              {own.map((r) => (
                <li key={r.id}>
                  <RoutineCard r={r} href={null} />
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </>
    );
}

function RoutineCard({ r, href }: { r: ProRoutine; href: string | null }) {
  const body = (
    <>
      <b className="text-lg">{r.name}</b>
      <span className="block text-sm text-muted-foreground">
        {r.items.length} {r.items.length === 1 ? "ejercicio" : "ejercicios"}
        {r.items.length ? ` · ${r.items.slice(0, 3).map((i) => i.name).join(", ")}${r.items.length > 3 ? "…" : ""}` : ""}
      </span>
      {href ? <span className="mt-1 block text-sm font-semibold text-gym">Editar</span> : null}
    </>
  );
  return href ? (
    <Link href={href} className={`${panel} block hover:bg-surface-2`}>
      {body}
    </Link>
  ) : (
    <details className={panel}>
      <summary className="cursor-pointer list-none">{body}</summary>
      <ol className="mt-2 flex flex-col gap-1 text-[15px]">
        {r.items.map((it, i) => (
          <li key={`${it.exerciseId}-${i}`}>
            {i + 1}. {it.name}{" "}
            <span className="text-sm text-muted-foreground">
              {it.sets} × {it.reps || "–"} · {restLabel(it.restSeconds)}
            </span>
          </li>
        ))}
      </ol>
    </details>
  );
}

async function History({ clientId }: { clientId: string }) {
  const { supabase } = await requireProClient(clientId);
  if (!(await logAccess(supabase, clientId, "training"))) return <AccessError />;
  const today = madridToday();
  const periods = lastPeriods("week", 12, today);
  const [lite, strength, { data: recent }] = await Promise.all([
    getWorkoutsLite(supabase, clientId, periods[0]!.from, periods[periods.length - 1]!.to),
    getStrength(supabase, clientId),
    supabase
      .from("workouts")
      .select("id, name, started_at, duration_seconds, workout_sets(exercise_name, ex_position, set_index, kg, reps, rpe)")
      .eq("user_id", clientId)
      .order("started_at", { ascending: false })
      .limit(15),
  ]);
  const st = periodActivityStats(periods, lite, []);
  const labels = periods.map((p) => p.label);

  return (
    <>
      <h2 className={h2}>Progreso</h2>
      <div className="grid gap-3 lg:grid-cols-2">
        <section aria-label="Entrenos por semana" className={panel}>
          <b className="text-lg">Entrenos por semana</b>
          <BarChart
            labels={labels}
            label="Entrenos de gimnasio por semana"
            empty="Aún no hay entrenos registrados"
            series={[{ name: "Entrenos", color: "var(--gym)", values: st.map((x) => x.gym) }]}
          />
        </section>
        <section aria-label="Volumen por semana" className={panel}>
          <b className="text-lg">Volumen</b> <span className="text-sm text-muted-foreground">kg movidos</span>
          <BarChart
            labels={labels}
            label="Volumen de gimnasio en kg"
            unit="kg"
            empty="Aún no hay entrenos registrados"
            series={[{ name: "kg", color: "var(--gym)", values: st.map((x) => x.volume) }]}
          />
        </section>
      </div>
      <div className="mt-3">
        <StrengthCard exercises={strength} />
      </div>

      <h2 className={h2}>Últimos entrenos</h2>
      {recent?.length ? (
        <ul className="flex flex-col gap-2">
          {recent.map((w) => {
            const groups = new Map<number, { name: string; sets: string[] }>();
            for (const s of [...w.workout_sets].sort((a, b) => a.ex_position - b.ex_position || a.set_index - b.set_index)) {
              const g = groups.get(s.ex_position) ?? { name: s.exercise_name, sets: [] };
              g.sets.push(formatSet({ kg: Number(s.kg), reps: s.reps, rpe: s.rpe == null ? null : Number(s.rpe) }));
              groups.set(s.ex_position, g);
            }
            const volume = w.workout_sets.reduce((sum, s) => sum + Number(s.kg) * s.reps, 0);
            return (
              <li key={w.id}>
                <details className={panel}>
                  <summary className="flex min-h-11 cursor-pointer list-none flex-col justify-center">
                    <b>{w.name}</b>
                    <span className="text-sm text-muted-foreground">
                      {formatDayLong(w.started_at)} · {formatDuration(w.duration_seconds)} · {groups.size}{" "}
                      {groups.size === 1 ? "ejercicio" : "ejercicios"} · {formatFixed(volume)} kg
                    </span>
                  </summary>
                  <ul className="mt-2 flex flex-col gap-1.5 text-[15px]">
                    {[...groups.entries()].map(([pos, g]) => (
                      <li key={pos}>
                        <b>{g.name}</b>
                        <span className="block text-sm text-muted-foreground tabular-nums">{g.sets.join(" · ")}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={`${panel} text-muted-foreground`}>Aún no ha registrado entrenos.</p>
      )}
    </>
  );
}
