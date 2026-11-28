"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/pro", label: "Clientes", match: (p: string) => p === "/pro" || p.startsWith("/pro/clientes") },
  { href: "/pro/plantillas", label: "Plantillas", match: (p: string) => p.startsWith("/pro/plantillas") },
  { href: "/pro/invitar", label: "Invitar", match: (p: string) => p.startsWith("/pro/invitar") },
  { href: "/pro/archivo", label: "Archivo", match: (p: string) => p.startsWith("/pro/archivo") },
  { href: "/ajustes/profesional", label: "Ajustes pro", match: () => false },
];

/** Navegación del modo profesional (se desplaza en horizontal en el móvil). */
export function ProNav() {
  const pathname = usePathname();
  if (pathname.startsWith("/pro/seguridad") || pathname.startsWith("/pro/verificar")) return null;
  return (
    <nav aria-label="Modo profesional" className="-mx-4 overflow-x-auto px-4">
      <ul className="flex gap-1.5 py-2">
        {LINKS.map((l) => {
          const active = l.match(pathname);
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-full border px-4 text-[15px] font-semibold whitespace-nowrap",
                  active ? "border-ink bg-ink text-surface" : "border-line hover:bg-surface-2",
                )}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
