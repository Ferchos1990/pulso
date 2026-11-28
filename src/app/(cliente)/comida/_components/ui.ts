import type { BarTone, DayStatus, MealStatus } from "@/lib/logic/nutrition";

/** Clases compartidas de la sección Comida (color comida verde). */
export const inputClass =
  "h-12 w-full min-w-0 rounded-xl border border-line bg-surface px-3 text-base text-ink outline-none focus-visible:border-food focus-visible:ring-3 focus-visible:ring-food/25 aria-invalid:border-warn";

export const labelClass = "flex min-w-0 flex-col gap-1.5 text-[15px] font-semibold";

export const primaryBtn =
  "inline-flex h-12 items-center justify-center rounded-xl bg-food px-4 text-base font-semibold text-on-accent hover:bg-food/90 disabled:opacity-60";

export const ghostBtn =
  "inline-flex h-12 items-center justify-center rounded-xl border border-line px-4 text-base font-semibold hover:bg-surface-2 disabled:opacity-60";

export const dangerBtn =
  "inline-flex h-12 items-center justify-center rounded-xl bg-warn px-4 text-base font-semibold text-on-accent hover:bg-warn/90 disabled:opacity-60";

export const panelClass = "rounded-[18px] border border-line bg-surface p-4";

export const chipClass =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-line px-3.5 text-[15px] font-semibold hover:bg-surface-2 disabled:opacity-40";

/** Color CSS de cada estado de toma. */
export function mealStatusColor(s: MealStatus | null): string {
  if (s === "ok" || s === "fast" || s === "comp") return "var(--food)";
  if (s === "no") return "var(--warn)";
  if (s === "free") return "var(--body)";
  return "var(--muted-ink)";
}

export const MEAL_STATUS_LABEL: Record<MealStatus, string> = {
  ok: "✓ Cumple",
  comp: "✓ Compensada",
  fast: "✓ Ayuno",
  no: "✗ No cumple",
  free: "Comida libre",
};

export const DAY_STATUS: Record<DayStatus, { label: string; color: string }> = {
  ok: { label: "✓ Día dentro del objetivo", color: "var(--food)" },
  no: { label: "✗ Día fuera del objetivo", color: "var(--warn)" },
  free: { label: "Día con comida libre", color: "var(--body)" },
  open: { label: "Día en curso", color: "var(--muted-ink)" },
};

export const TONE_COLOR: Record<BarTone, string> = {
  ok: "var(--food)",
  no: "var(--warn)",
  free: "var(--body)",
  none: "var(--muted-ink)",
};
