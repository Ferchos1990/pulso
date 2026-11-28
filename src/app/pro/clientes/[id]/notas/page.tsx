import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { deleteNote, saveNote } from "../../../_lib/actions";
import { requireProClient } from "../../../_lib/data";
import { NotesList } from "../_components/notes";
import { TabLoading } from "../_components/not-shared";

export const metadata: Metadata = { title: "Notas privadas" };

export default function NotesTab({ params }: PageProps<"/pro/clientes/[id]/notas">) {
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
  const { data } = await supabase
    .from("pro_notes")
    .select("id, body, created_at, updated_at")
    .eq("pro_id", userId)
    .eq("client_id", client.clientId)
    .order("created_at", { ascending: false })
    .limit(500);
  return (
    <>
      <p className="mb-3 text-[15px] text-muted-foreground">
        Solo las ves tú: ni el cliente ni sus otros profesionales tienen acceso. Las conservas aunque termine el vínculo.
      </p>
      <NotesList
        notes={(data ?? []).map((n) => ({ id: n.id, body: n.body, createdAt: n.created_at, updatedAt: n.updated_at }))}
        save={saveNote.bind(null, client.clientId)}
        remove={deleteNote.bind(null, client.clientId)}
      />
    </>
  );
}
