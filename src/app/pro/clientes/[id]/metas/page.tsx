import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { GoalCard } from "@/app/(cliente)/metas/_components/goal-card";
import { getGoals, getGoalsWithProgress } from "@/lib/goals-server";
import { madridToday } from "@/lib/logic/dates";
import { goalBlock, type Goal } from "@/lib/logic/goals";
import { cn } from "@/lib/utils";
import { logAccess, requireProClient } from "../../../_lib/data";
import { AccessError, NotShared, TabLoading } from "../_components/not-shared";

export const metadata: Metadata = { title: "Metas del cliente" };

const h2 = "mt-6 mb-3 font-heading text-2xl font-bold";

export default function GoalsTab({ params, searchParams }: PageProps<"/pro/clientes/[id]/metas">) {
  return (
    <Suspense fallback={<TabLoading />}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Datos que necesita el progreso de cada meta (además de su bloque). */
function needs(g: Goal): ("body" | "activity")[] {
  if (g.kind === "body") return ["body"];
  if (g.kind === "distance" || (g.kind === "frequency" && g.scope !== "gym")) return ["activity"];
  return [];
}

/**
 * Metas del cliente (tanda 6). El profesional ve las de entrenamiento (frecuencia, distancia,
 * fuerza) si tiene ese permiso y las de nutrición (nutrición y cuerpo) si tiene el de nutrición:
 * lo exige la base de datos (goals_v_select con pro_can). El progreso se calcula solo con los
 * bloques que el cliente comparte, y cada bloque leído queda en su historial de accesos.
 */
async function Content({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  await connection();
  const { supabase, client } = await requireProClient(id);
  const p = client.perms;
  if (!p.share_training && !p.share_nutrition) return <NotShared extra={<p className="mt-2 text-sm text-muted-foreground">Las metas se ven con el permiso de entrenamiento o de nutrición.</p>} />;

  const today = madridToday();
  const thisYear = Number(today.slice(0, 4));
  const asked = Number(typeof sp.anio === "string" ? sp.anio : "");
  const year = Number.isInteger(asked) && asked >= 2020 && asked <= thisYear + 1 ? asked : thisYear;

  // Primero las metas (sin datos de salud) para saber qué bloques hay que leer y registrar.
  const goals = await getGoals(supabase, client.clientId, year);
  const blocks = new Set<"training" | "nutrition" | "body" | "activity">();
  if (p.share_training) blocks.add("training");
  if (p.share_nutrition) blocks.add("nutrition");
  for (const g of goals) for (const n of needs(g)) if ((n === "body" && p.share_body) || (n === "activity" && p.share_activity)) blocks.add(n);
  const logged = await Promise.all([...blocks].map((b) => logAccess(supabase, client.clientId, b)));
  if (logged.some((ok) => !ok)) return <AccessError />;

  const items = await getGoalsWithProgress(supabase, client.clientId, year, today);
  const missing = (g: Goal) =>
    needs(g)
      .filter((n) => (n === "body" ? !p.share_body : !p.share_activity))
      .map((n) => (n === "body" ? "Cuerpo" : "Actividad"));

  const section = (block: "training" | "nutrition", title: string, allowed: boolean) => {
    if (!allowed) return null;
    const list = items.filter((i) => goalBlock(i.goal.kind) === block);
    return (
      <section aria-label={title}>
        <h2 className={h2}>{title}</h2>
        {list.length ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {list.map(({ goal, progress }) => {
              const miss = missing(goal);
              return (
                <GoalCard key={goal.id} goal={goal} progress={progress} thirdPerson>
                  {miss.length ? (
                    <p className="mt-2 rounded-lg bg-surface-2 p-2 text-sm text-muted-foreground">
                      El progreso necesita el bloque {miss.join(" y ")}, que el cliente no te comparte.
                    </p>
                  ) : null}
                </GoalCard>
              );
            })}
          </div>
        ) : (
          <p className="rounded-[18px] border border-line bg-surface p-4 text-muted-foreground">Sin metas de este bloque en {year}.</p>
        )}
      </section>
    );
  };

  return (
    <div className="flex flex-col">
      <nav aria-label="Año" className="flex flex-wrap gap-1.5">
        {[thisYear, thisYear - 1].map((y) => (
          <Link
            key={y}
            href={`/pro/clientes/${client.clientId}/metas${y === thisYear ? "" : `?anio=${y}`}`}
            prefetch={false}
            aria-current={y === year ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full border px-3.5 text-[15px] font-semibold",
              y === year ? "border-ink bg-ink text-surface" : "border-line hover:bg-surface-2",
            )}
          >
            {y}
          </Link>
        ))}
      </nav>
      {section("training", "Entrenamiento", p.share_training)}
      {section("nutrition", "Nutrición y cuerpo", p.share_nutrition)}
      <p className="mt-4 text-sm text-muted-foreground">
        Solo el cliente crea y cambia sus metas. El progreso se calcula con los datos que te comparte.
      </p>
    </div>
  );
}
