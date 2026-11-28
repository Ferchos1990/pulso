import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Cuerpo" };

export default function CuerpoPage() {
  return (
    <>
      <PageHeader title="Cuerpo" subtitle="Peso, medidas y pliegues." color="var(--body)" />
      <ComingSoon />
    </>
  );
}
