"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { TabIcon } from "./tab-icons";
import { TABS } from "./tabs";

/** Barra inferior de pestañas del cliente (estilo Pulso v1). */
export function TabBar() {
  return <TabBarView pathname={usePathname()} />;
}

export function TabBarView({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Secciones"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid max-w-160 grid-cols-6">
        {TABS.map((tab) => {
          const active =
            pathname === tab.href || (pathname?.startsWith(`${tab.href}/`) ?? false);
          return (
            <li key={tab.id}>
              <Link
                href={tab.href}
                prefetch
                aria-current={active ? "page" : undefined}
                style={{ "--c": tab.color } as CSSProperties}
                className={cn(
                  "relative flex min-h-14 flex-col items-center justify-center gap-0.5 pt-2 pb-1.5 text-[10.5px] tracking-tight font-semibold text-muted-foreground transition-colors",
                  "before:absolute before:inset-x-[30%] before:top-0 before:h-[3px] before:rounded-b-[3px] before:bg-(--c) before:opacity-0",
                  active && "text-foreground before:opacity-100",
                )}
              >
                <TabIcon id={tab.id} />
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
