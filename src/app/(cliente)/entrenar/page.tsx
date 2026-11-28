import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Entrenar" };

export default function EntrenarPage() {
  return (
    <>
      <PageHeader title="Entrenar" subtitle="Rutinas y sesiones de gimnasio." color="var(--gym)" />
      <ComingSoon />
    </>
  );
}
