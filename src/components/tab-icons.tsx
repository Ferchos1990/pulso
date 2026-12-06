import type { TabId } from "./tabs";

// Iconos copiados de Pulso v1 (legacy/pulso-v1.html).
const common = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  "aria-hidden": true,
  className: "size-6",
};

export function TabIcon({ id }: { id: TabId }) {
  switch (id) {
    case "hoy":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 8v4l3 2" />
        </svg>
      );
    case "entrenar":
      return (
        <svg {...common}>
          <path d="M6 7v10M3 9.5v5M18 7v10M21 9.5v5M6 12h12" />
        </svg>
      );
    case "actividad":
      return (
        <svg {...common} strokeLinejoin="round">
          <path d="M4 18c3-1 4-5 7-6s4 3 9-6" />
          <circle cx="4" cy="18" r="1.6" />
          <circle cx="20" cy="6" r="1.6" />
        </svg>
      );
    case "comida":
      return (
        <svg {...common}>
          <path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2 1-3 4-3 8h3" />
        </svg>
      );
    case "cuerpo":
      return (
        <svg {...common}>
          <rect x="4" y="5" width="16" height="14" rx="4" />
          <path d="M9 10a4 4 0 0 1 6 0M12 10l1.5-1.5" />
        </svg>
      );
    case "metas":
      // Diana (nueva, no existía en Pulso v1).
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="12" cy="12" r="0.8" fill="currentColor" />
        </svg>
      );
  }
}
