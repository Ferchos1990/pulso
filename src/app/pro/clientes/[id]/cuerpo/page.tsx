import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { BodyScreen } from "@/app/(cliente)/cuerpo/_components/body-screen";
import { getBodyEntries } from "@/app/(cliente)/cuerpo/data";
import { madridToday } from "@/lib/logic/dates";
import { deleteClientBodyEntry, saveClientBodyEntry } from "../../../_lib/actions";
import { logAccess, requireProClient } from "../../../_lib/data";
import { AccessError, NotShared, TabLoading } from "../_components/not-shared";

export const metadata: Metadata = { title: "Cuerpo del cliente" };

export default function BodyTab({ params }: PageProps<"/pro/clientes/[id]/cuerpo">) {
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
  if (!client.perms.share_body) return <NotShared />;
  if (!(await logAccess(supabase, client.clientId, "body"))) return <AccessError />;
  const entries = await getBodyEntries(supabase, client.clientId);
  return (
    <BodyScreen
      entries={entries}
      // Los avisos de seguimiento son del cliente: en el panel no se muestran ni se leen.
      checkin={{ weight: "off", measures: "off" }}
      today={madridToday()}
      openForm={null}
      pro={{
        userId,
        actions: {
          save: saveClientBodyEntry.bind(null, client.clientId),
          remove: deleteClientBodyEntry.bind(null, client.clientId),
        },
      }}
    />
  );
}
