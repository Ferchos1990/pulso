import "server-only";
import webpush from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

/**
 * Notificaciones push web (tanda 6). Se envían desde el servidor con la sesión del propio usuario
 * (RLS: solo lee sus suscripciones), nunca con la clave secreta de Supabase.
 *
 * Privacidad: el texto que aparece en la pantalla de bloqueo es genérico, sin valores de salud
 * (ni peso, ni medidas, ni kcal). El contenido va cifrado de extremo a extremo hasta el
 * dispositivo (estándar Web Push); el servicio de Apple o Google solo lo reenvía.
 */

type DB = SupabaseClient<Database>;

export type PushMessage = { title: string; body: string; url: string; tag?: string };

/** Clave pública VAPID (también la usa el navegador para suscribirse). */
export function vapidPublicKey(): string | null {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null;
}

function configured(): boolean {
  const pub = vapidPublicKey();
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const subject = process.env.VAPID_SUBJECT || (prod ? `https://${prod}` : "https://pulso.app");
  webpush.setVapidDetails(subject, pub, priv);
  return true;
}

export function pushConfigured(): boolean {
  return !!vapidPublicKey() && !!process.env.VAPID_PRIVATE_KEY;
}

/**
 * Envía el aviso a todos los dispositivos suscritos del usuario. Las suscripciones caducadas
 * (404/410) se borran. Nunca lanza: un fallo de envío no debe estropear el guardado.
 */
export async function sendPushToUser(supabase: DB, userId: string, msg: PushMessage): Promise<number> {
  try {
    if (!configured()) return 0;
    const { data } = await supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", userId);
    let sent = 0;
    await Promise.all(
      (data ?? []).map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify(msg),
            { TTL: 60 * 60 * 24, urgency: "normal" },
          );
          sent++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await supabase.from("push_subscriptions").delete().eq("id", s.id);
        }
      }),
    );
    return sent;
  } catch {
    return 0;
  }
}
