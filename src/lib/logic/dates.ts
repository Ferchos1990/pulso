import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { es } from "date-fns/locale";

/** Zona horaria de la app (docs/05). */
export const APP_TZ = "Europe/Madrid";

/** Fecha "yyyy-MM-dd" y hora "HH:mm" en hora de Madrid → instante ISO (UTC). null si no es válida. */
export function madridToIso(date: string, time: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const [y, mo, da, h, mi] = [d[1], d[2], d[3], t[1], t[2]].map(Number) as [number, number, number, number, number];
  if (mo < 1 || mo > 12 || da < 1 || da > 31 || h > 23 || mi > 59) return null;
  const z = new TZDate(y, mo - 1, da, h, mi, 0, APP_TZ);
  if (Number.isNaN(z.getTime()) || z.getDate() !== da || z.getMonth() !== mo - 1) return null;
  return new Date(z.getTime()).toISOString();
}

/** Instante → {date: "yyyy-MM-dd", time: "HH:mm"} en hora de Madrid. */
export function isoToMadrid(iso: string | Date): { date: string; time: string } {
  const z = new TZDate(new Date(iso).getTime(), APP_TZ);
  return { date: format(z, "yyyy-MM-dd"), time: format(z, "HH:mm") };
}

/** "Hoy" en Madrid como "yyyy-MM-dd". */
export function madridToday(now: Date = new Date()): string {
  return isoToMadrid(now).date;
}

/** "28 nov" (corta) en hora de Madrid. */
export function formatDayShort(iso: string | Date): string {
  return format(new TZDate(new Date(iso).getTime(), APP_TZ), "d MMM", { locale: es });
}

/** "sábado, 28 de noviembre · 18:30" en hora de Madrid. */
export function formatDayLong(iso: string | Date): string {
  return format(new TZDate(new Date(iso).getTime(), APP_TZ), "EEEE, d 'de' MMMM · HH:mm", { locale: es });
}
