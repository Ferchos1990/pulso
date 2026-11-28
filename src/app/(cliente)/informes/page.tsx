import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Informes" };

export default function InformesPage() {
  return (
    <>
      <PageHeader title="Informes" subtitle="Tu progreso por semana, mes y año." />
      <ComingSoon />
    </>
  );
}
