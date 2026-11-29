import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { WeeklySummaryCard } from "@/components/weekly-summary-card";
import { madridToday } from "@/lib/logic/dates";
import { getWeeklyReport, type WeeklyShares } from "@/lib/weekly-report";
import { logAccess, requireProClient, sharesOf, type AccessScope } from "../../../_lib/data";
import { NotShared, TabLoading } from "../_components/not-shared";

export const metadata: Metadata = { title: "Resumen semanal del cliente" };

export default function SummaryTab({ params }: PageProps<"/pro/clientes/[id]/resumen">) {
  return (
    <Suspense fallback={<TabLoading />}>
      <Content params={params} />
    </Suspense>
  );
}

/**
 * Mismo resumen semanal que ve el cliente en Hoy, solo con los bloques que comparte. Antes de leer
 * cada bloque se registra el acceso (log_access); si no se puede registrar, ese bloque no se usa.
 */
async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await connection();
  const { supabase, client } = await requireProClient(id);
  const s = sharesOf(client.perms);
  const scopes: AccessScope[] = ["training", "nutrition", "body", "activity"];
  const granted = await Promise.all(scopes.map(async (k) => s[k] && (await logAccess(supabase, client.clientId, k))));
  const shares: WeeklyShares = { training: granted[0]!, nutrition: granted[1]!, body: granted[2]!, activity: granted[3]! };
  if (!Object.values(shares).some(Boolean)) return <NotShared />;
  const today = madridToday();
  const report = await getWeeklyReport(supabase, client.clientId, today, shares);
  const missing = scopes.filter((_, i) => !granted[i]);
  return (
    <div className="flex flex-col gap-3">
      <WeeklySummaryCard report={report} today={today} voice="client" />
      {missing.length ? (
        <p className="text-[15px] text-muted-foreground">
          No se incluye {missing.map((k) => LABEL[k]).join(", ")}: el cliente no te lo comparte.
        </p>
      ) : null}
    </div>
  );
}

const LABEL: Record<AccessScope, string> = {
  training: "entrenamiento",
  nutrition: "nutrición",
  body: "cuerpo",
  activity: "actividad",
};
