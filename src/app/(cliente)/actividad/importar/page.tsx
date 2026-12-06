import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { TrackImporter } from "../_components/track-importer";

export const metadata: Metadata = { title: "Importar recorrido" };

/** Importar recorridos GPX o TCX (tanda 5). El archivo se lee en el dispositivo. */
export default function ImportarPage() {
  return (
    <>
      <Link
        href="/actividad"
        className="-ml-1 inline-flex min-h-11 items-center px-1 font-semibold text-move underline-offset-4 hover:underline"
      >
        ‹ Actividad
      </Link>
      <PageHeader title="Importar recorrido" subtitle="Desde un archivo GPX o TCX." color="var(--move)" />
      <TrackImporter />
    </>
  );
}
