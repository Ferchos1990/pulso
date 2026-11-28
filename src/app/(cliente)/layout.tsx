import { Suspense } from "react";
import { TabBar, TabBarView } from "@/components/tab-bar";

export default function ClienteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <main className="mx-auto max-w-160 px-4 pt-[calc(12px+env(safe-area-inset-top))] pb-[calc(112px+env(safe-area-inset-bottom))]">
        {children}
      </main>
      {/* Suspense: con Cache Components, usePathname puede suspender en rutas dinámicas. */}
      <Suspense fallback={<TabBarView pathname={null} />}>
        <TabBar />
      </Suspense>
    </>
  );
}
