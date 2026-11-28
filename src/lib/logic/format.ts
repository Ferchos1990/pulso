const numberFormat = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });

/** Formatea un número con el formato español (coma decimal, punto de miles). */
export function formatNumber(value: number): string {
  return numberFormat.format(value);
}
