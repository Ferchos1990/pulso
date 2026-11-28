import Link from "next/link";
import { getMyProfessionals } from "@/app/(cliente)/ajustes/profesionales/data";
import { addDays, formatDayShort, madridToIso } from "@/lib/logic/dates";
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const DAYS = 14;

/** Últimos comentarios de tus profesionales (14 días). No aparece si no hay ninguno. */
export async function ProComments({ supabase, userId, today }: { supabase: Supabase; userId: string; today: string }) {
  const since = madridToIso(addDays(today, -DAYS), "00:00")!;
  const { data } = await supabase
    .from("comments")
    .select("id, body, pro_id, created_at")
    .eq("client_id", userId)
    .neq("author_id", userId)
    .not("pro_id", "is", null)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(3);
  if (!data?.length) return null;
  const pros = new Map((await getMyProfessionals(supabase)).map((p) => [p.proId, p]));

  return (
    <section aria-labelledby="pro-comments" className="mb-3 rounded-[18px] border border-line bg-surface p-4">
      <h2 id="pro-comments" className="font-heading text-[22px] font-bold">
        Comentarios de tus profesionales
      </h2>
      <ul className="mt-2 flex flex-col divide-y divide-line">
        {data.map((c) => {
          const pro = c.pro_id ? pros.get(c.pro_id) : undefined;
          const body = (
            <>
              <span className="text-sm font-semibold">
                {pro?.name ?? "Tu profesional"} <span className="font-normal text-muted-foreground">· {formatDayShort(c.created_at)}</span>
              </span>
              <span className="line-clamp-3 text-[15px] break-words whitespace-pre-wrap">{c.body}</span>
            </>
          );
          return (
            <li key={c.id}>
              {pro ? (
                <Link
                  href={`/ajustes/profesionales/${pro.linkId}#comentarios-seccion`}
                  className="flex min-h-14 flex-col justify-center py-2 hover:bg-surface-2"
                >
                  {body}
                </Link>
              ) : (
                <div className="flex min-h-14 flex-col justify-center py-2">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
