import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Hoy" };

export default function HoyPage() {
  return (
    <>
      <PageHeader title="Hoy" subtitle="Tu resumen del día." />
      <ComingSoon />
    </>
  );
}
