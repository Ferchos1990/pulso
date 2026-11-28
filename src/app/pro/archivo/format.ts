/** "2026-11-28" → "28/11/2026" (es-ES) sin depender de la zona horaria. */
export function formatDate(isoDay: string): string {
  const [y, m, d] = isoDay.split("-");
  return d && m && y ? `${d}/${m}/${y}` : isoDay;
}
