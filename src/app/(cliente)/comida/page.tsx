import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Comida" };

export default function ComidaPage() {
  return (
    <>
      <PageHeader title="Comida" subtitle="Tus comidas y tu plan." color="var(--food)" />
      <ComingSoon />
    </>
  );
}
