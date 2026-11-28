import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CommentsThread } from "@/components/comments-thread";
import { deleteComment, sendComment } from "../../../_lib/actions";
import { requireProClient } from "../../../_lib/data";
import { TabLoading } from "../_components/not-shared";

export const metadata: Metadata = { title: "Comentarios" };

export default function CommentsTab({ params }: PageProps<"/pro/clientes/[id]/comentarios">) {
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
  // RLS: solo la conversación de este profesional con el cliente.
  const { data } = await supabase
    .from("comments")
    .select("id, body, author_id, created_at")
    .eq("client_id", client.clientId)
    .eq("pro_id", userId)
    .order("created_at")
    .limit(500);
  return (
    <>
      <p className="mb-3 text-[15px] text-muted-foreground">
        El cliente ve estos comentarios en su app. Sus otros profesionales no.
      </p>
      <CommentsThread
        items={(data ?? []).map((c) => ({
          id: c.id,
          body: c.body,
          createdAt: c.created_at,
          author: c.author_id === client.clientId ? client.name : "Profesional",
          mine: c.author_id === userId,
        }))}
        send={sendComment.bind(null, client.clientId)}
        remove={deleteComment.bind(null, client.clientId)}
        canWrite
        emptyText="Aún no hay comentarios. Escribe el primero: por ejemplo, cómo ves su semana."
        placeholder="Visible para el cliente"
      />
    </>
  );
}
