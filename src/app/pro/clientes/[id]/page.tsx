import { redirect } from "next/navigation";
import { Suspense } from "react";

/** La ficha abre en el resumen semanal. */
export default function ClientPage({ params }: PageProps<"/pro/clientes/[id]">) {
  return (
    <Suspense fallback={null}>
      <Go params={params} />
    </Suspense>
  );
}

async function Go({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/pro/clientes/${encodeURIComponent(id)}/resumen`);
  return null;
}
