"use client";

import { signOut } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { disableGoalPush } from "../metas/actions";

/**
 * Cerrar sesión. Antes, este dispositivo deja de recibir las notificaciones de esta cuenta
 * (por si otra persona entra después en el mismo teléfono).
 */
export function SignOutForm() {
  return (
    <form
      action={async () => {
        try {
          const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration("/") : undefined;
          const sub = await reg?.pushManager?.getSubscription();
          if (sub) {
            const endpoint = sub.endpoint;
            await sub.unsubscribe();
            await disableGoalPush(endpoint);
          }
        } catch {
          // Si falla, se cierra la sesión igualmente.
        }
        await signOut();
      }}
    >
      <Button type="submit" variant="outline" className="h-12 w-full rounded-xl text-base font-semibold">
        Cerrar sesión
      </Button>
    </form>
  );
}
