import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Actividad" };

export default function ActividadPage() {
  return (
    <>
      <PageHeader title="Actividad" subtitle="Caminar, correr, bici y más." color="var(--move)" />
      <ComingSoon />
    </>
  );
}
