/** Parámetros de la URL de Comida: día mostrado y periodo del resumen. */
export type ComidaParams = { dia: string; vista: string; periodo: number; today: string };

/** Enlace a /comida conservando lo que no cambia (omite los valores por defecto). */
export function comidaHref(
  base: ComidaParams,
  change: Partial<Omit<ComidaParams, "today">>,
  path = "/comida",
): string {
  const p = { ...base, ...change };
  const q = new URLSearchParams();
  if (p.dia !== base.today) q.set("dia", p.dia);
  if (p.vista !== "semana") q.set("vista", p.vista);
  if (p.periodo) q.set("periodo", String(p.periodo));
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}
