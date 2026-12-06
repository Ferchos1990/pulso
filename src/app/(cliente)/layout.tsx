import { connection } from "next/server";
import { Suspense } from "react";
import { GoalCelebration } from "@/components/goal-celebration";
import { OfflineWorkoutCache } from "@/components/offline-cache";
import { PendingSync } from "@/components/pending-sync";
import { TabBar, TabBarView } from "@/components/tab-bar";
import { getSessionUser } from "@/lib/auth/session";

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
      <Suspense fallback={null}>
        <SyncLoader />
      </Suspense>
    </>
  );
}

/** Entrenos pendientes de subir, copia de Entrenar sin conexión (tanda 4) y celebración de metas (tanda 6). */
async function SyncLoader() {
  // Lee la sesión en cada petición (sin esto, Next intenta prerenderizarlo y avisa de Date.now()).
  await connection();
  const session = await getSessionUser();
  if (!session) return null;
  return (
    <>
      <PendingSync userId={session.userId} />
      <OfflineWorkoutCache />
      <GoalCelebration />
    </>
  );
}
