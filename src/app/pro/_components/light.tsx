import { LIGHT_LABEL, type Light } from "@/lib/logic/pro-dashboard";

const COLOR: Record<Light, string> = {
  green: "var(--food)",
  amber: "var(--caution)",
  red: "var(--warn)",
  none: "var(--muted-ink)",
};

/** Semáforo del cliente: punto de color y texto (el color nunca va solo). */
export function LightBadge({ light }: { light: Light }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: COLOR[light] }}>
      <i aria-hidden className="size-2.5 rounded-full" style={{ background: COLOR[light] }} />
      {LIGHT_LABEL[light]}
    </span>
  );
}
