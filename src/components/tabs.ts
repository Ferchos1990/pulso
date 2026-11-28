export type TabId = "hoy" | "entrenar" | "actividad" | "comida" | "cuerpo" | "informes";

export type Tab = {
  id: TabId;
  href: `/${TabId}`;
  label: string;
  /** Color de la sección (variable CSS de Pulso v1). */
  color: string;
};

export const TABS: readonly Tab[] = [
  { id: "hoy", href: "/hoy", label: "Hoy", color: "var(--ink)" },
  { id: "entrenar", href: "/entrenar", label: "Entrenar", color: "var(--gym)" },
  { id: "actividad", href: "/actividad", label: "Actividad", color: "var(--move)" },
  { id: "comida", href: "/comida", label: "Comida", color: "var(--food)" },
  { id: "cuerpo", href: "/cuerpo", label: "Cuerpo", color: "var(--body)" },
  { id: "informes", href: "/informes", label: "Informes", color: "var(--ink)" },
];
