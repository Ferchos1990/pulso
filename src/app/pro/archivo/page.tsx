import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { requireProSession } from "@/lib/auth/pro";
import { formatDate } from "./format";
import { ArchiveDownload, type ArchiveRow } from "./download";
import { ListSkeleton } from "@/components/skeleton";

export const metadata: Metadata = { title: "Archivo" };

// Notas privadas y mediciones en consulta de clientes que han borrado su cuenta (migración 0008).
// Están bloqueadas: solo se pueden consultar, descargar y, al terminar el plazo de conservación, eliminar.
export default function ArchivePage() {
  return (
    <>
      <PageHeader title="Archivo" subtitle="Historia de clientes que han borrado su cuenta en Pulso." />
      <Suspense fallback={<ListSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  await connection();
  const { supabase, userId } = await requireProSession();
  const [notes, measurements] = await Promise.all([
    supabase
      .from("pro_notes")
      .select("id, body, created_at, archived_at, former_client_name")
      .eq("pro_id", userId)
      .not("archived_at", "is", null)
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("pro_archived_measurements")
      .select("id, former_client_name, measured_on, weight_kg, body_fat_pct, waist_cm, chest_cm, hip_cm, arm_cm, thigh_cm, skinfolds, notes, archived_at")
      .eq("pro_id", userId)
      .order("measured_on", { ascending: false })
      .limit(1000),
  ]);

  const rows: ArchiveRow[] = [
    ...(notes.data ?? []).map((n) => ({
      client: n.former_client_name ?? "Cliente",
      type: "Nota privada",
      date: n.created_at.slice(0, 10),
      detail: n.body,
    })),
    ...(measurements.data ?? []).map((m) => ({
      client: m.former_client_name ?? "Cliente",
      type: "Medición en consulta",
      date: m.measured_on,
      detail: [
        m.weight_kg != null ? `Peso ${m.weight_kg} kg` : null,
        m.body_fat_pct != null ? `% graso ${m.body_fat_pct}` : null,
        m.waist_cm != null ? `Cintura ${m.waist_cm} cm` : null,
        m.chest_cm != null ? `Pecho ${m.chest_cm} cm` : null,
        m.hip_cm != null ? `Cadera ${m.hip_cm} cm` : null,
        m.arm_cm != null ? `Brazo ${m.arm_cm} cm` : null,
        m.thigh_cm != null ? `Muslo ${m.thigh_cm} cm` : null,
        m.skinfolds ? `Pliegues ${JSON.stringify(m.skinfolds)}` : null,
        m.notes,
      ]
        .filter(Boolean)
        .join(" · "),
    })),
  ];

  if (!rows.length) {
    return (
      <p className="rounded-[18px] border border-line bg-surface p-4 text-[15px] text-muted-foreground">
        No tienes nada archivado. Si un cliente borra su cuenta, aquí verás tus notas privadas y las mediciones que le
        hiciste en consulta.
      </p>
    );
  }

  const byClient = Map.groupBy(rows, (r) => r.client);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px] text-muted-foreground">
        Están bloqueadas: no se pueden editar ni las ve nadie más. Consérvalas el tiempo que te exija tu normativa
        profesional.
      </p>
      <ArchiveDownload rows={rows} />
      {[...byClient].map(([client, items]) => (
        <section key={client} className="rounded-[18px] border border-line bg-surface p-4">
          <h2 className="mb-2 font-heading text-[22px] font-bold">{client}</h2>
          <ul className="flex flex-col gap-3">
            {items
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((r, i) => (
                <li key={i} className="text-[15px]">
                  <p className="font-semibold">
                    {r.type} · {formatDate(r.date)}
                  </p>
                  <p className="whitespace-pre-wrap text-muted-foreground">{r.detail}</p>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
