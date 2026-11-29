/**
 * Utilidades estadísticas sencillas para gráficos e informes (funciones puras).
 */

/**
 * Recta de tendencia por mínimos cuadrados sobre los puntos con valor (x = posición).
 * Devuelve el valor de la recta en cada posición, o null si hay menos de 2 puntos.
 */
export function linearTrend(values: readonly (number | null | undefined)[]): (number | null)[] | null {
  const pts: [number, number][] = [];
  values.forEach((v, i) => {
    if (typeof v === "number" && Number.isFinite(v)) pts.push([i, v]);
  });
  if (pts.length < 2) return null;
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p[0], 0) / n;
  const my = pts.reduce((s, p) => s + p[1], 0) / n;
  let num = 0;
  let den = 0;
  for (const [x, y] of pts) {
    num += (x - mx) * (y - my);
    den += (x - mx) ** 2;
  }
  const slope = den ? num / den : 0;
  const first = pts[0]![0];
  const last = pts[n - 1]![0];
  return values.map((_, i) => (i < first || i > last ? null : my + slope * (i - mx)));
}

/** Media de los valores numéricos (null si no hay ninguno). */
export function mean(values: readonly (number | null | undefined)[]): number | null {
  const v = values.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/** Redondeo a `decimals` decimales. */
export function round(value: number, decimals = 1): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}
