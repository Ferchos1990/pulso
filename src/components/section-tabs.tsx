import Link from "next/link";

const makeTabs = (base: string, first: string) => [
  { href: base, label: first },
  { href: `${base}/informes`, label: "Informes" },
];

/** Pestañas internas de cada sección: el registro y sus informes. */
export const SECTION_TABS = {
  entrenar: makeTabs("/entrenar", "Entrenar"),
  actividad: makeTabs("/actividad", "Actividad"),
  comida: makeTabs("/comida", "Comida"),
  cuerpo: makeTabs("/cuerpo", "Registro"),
};

/**
 * Pestañas internas de una sección (p. ej. «Registro · Informes»), con el color de la sección.
 */
export function SectionTabs({
  tabs,
  current,
  color,
}: {
  tabs: { href: string; label: string }[];
  current: string;
  /** Color de la sección, p. ej. "var(--gym)". */
  color: string;
}) {
  return (
    <nav aria-label="Apartados de la sección" className="-mt-2 mb-5 grid grid-flow-col gap-1 rounded-full border border-line bg-surface p-1">
      {tabs.map((t) => {
        const on = t.href === current;
        return (
          <Link
            key={t.href}
            href={t.href}
            scroll={false}
            aria-current={on ? "page" : undefined}
            className="flex min-h-11 items-center justify-center rounded-full px-4 text-[15px] font-semibold hover:bg-surface-2 aria-[current=page]:text-on-accent"
            style={on ? { background: color } : undefined}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Selector Semanal / Mensual de los informes (por `?vista=`). */
export function PeriodToggle({ base, vista }: { base: string; vista: string }) {
  return (
    <nav aria-label="Vista" className="flex gap-2">
      {Object.entries({ semanal: "Semanal", mensual: "Mensual" }).map(([k, l]) => (
        <Link
          key={k}
          href={`${base}?vista=${k}`}
          scroll={false}
          aria-current={vista === k ? "page" : undefined}
          className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-[15px] font-semibold hover:bg-surface-2 aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-surface"
        >
          {l}
        </Link>
      ))}
    </nav>
  );
}
