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

// ─────────────────────────────────────────────
// Días de calendario como texto "yyyy-MM-dd" (sin hora ni zona)
// ─────────────────────────────────────────────

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** true si es un día válido "yyyy-MM-dd". */
export function isDayKey(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = DAY_KEY.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
  return d.getUTCFullYear() === +m[1]! && d.getUTCMonth() === +m[2]! - 1 && d.getUTCDate() === +m[3]!;
}

function keyToUtc(key: string): Date {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

function utcToKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Suma (o resta) días a un día "yyyy-MM-dd". */
export function addDays(key: string, days: number): string {
  const d = keyToUtc(key);
  d.setUTCDate(d.getUTCDate() + days);
  return utcToKey(d);
}

/** Día de la semana con lunes = 0 … domingo = 6. */
export function weekdayIndex(key: string): number {
  return (keyToUtc(key).getUTCDay() + 6) % 7;
}

/** Lunes de la semana del día (la semana empieza en lunes). */
export function startOfWeekKey(key: string): string {
  return addDays(key, -weekdayIndex(key));
}

/** Primer día del mes desplazado `offsetMonths` meses. */
export function startOfMonthKey(key: string, offsetMonths = 0): string {
  const d = keyToUtc(key);
  return utcToKey(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offsetMonths, 1)));
}

/** Días desde `from` (incluido) hasta `to` (excluido). */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let k = from; k < to; k = addDays(k, 1)) out.push(k);
  return out;
}

/** Día de calendario como fecha a mediodía UTC (para formatear sin saltos de zona). */
function keyToNoon(key: string): Date {
  const d = keyToUtc(key);
  d.setUTCHours(12);
  return d;
}

/** "28 nov" para un día "yyyy-MM-dd". */
export function formatKeyShort(key: string): string {
  return format(new TZDate(keyToNoon(key).getTime(), APP_TZ), "d MMM", { locale: es });
}

/** "sábado, 28 de noviembre" para un día "yyyy-MM-dd". */
export function formatKeyLong(key: string): string {
  return format(new TZDate(keyToNoon(key).getTime(), APP_TZ), "EEEE, d 'de' MMMM", { locale: es });
}

/** "noviembre de 2026" para un día "yyyy-MM-dd". */
export function formatKeyMonth(key: string): string {
  return format(new TZDate(keyToNoon(key).getTime(), APP_TZ), "MMMM 'de' yyyy", { locale: es });
}
