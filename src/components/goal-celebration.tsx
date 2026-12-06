"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/sheet";
import type { Celebration } from "@/app/api/metas/celebraciones/route";

const CONFETTI = ["🎉", "✨", "💪", "🏅", "🎊", "⭐"];

/**
 * Celebración dentro de la app al cumplir una meta (tanda 6). Comprueba si hay metas recién
 * cumplidas al abrir la app, al cambiar de pantalla y al volver a ella; cada una se celebra una
 * sola vez (al cerrar se marca como vista).
 */
export function GoalCelebration() {
  const pathname = usePathname();
  const [items, setItems] = useState<Celebration[]>([]);
  const busy = useRef(false);

  useEffect(() => {
    const check = async () => {
      if (busy.current || document.visibilityState !== "visible") return;
      busy.current = true;
      try {
        const r = await fetch("/api/metas/celebraciones", { cache: "no-store" });
        if (r.ok) {
          const { items: list } = (await r.json()) as { items: Celebration[] };
          if (list.length) setItems((cur) => (cur.length ? cur : list));
        }
      } catch {
        // Sin conexión: ya se celebrará la próxima vez.
      } finally {
        busy.current = false;
      }
    };
    void check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [pathname]);

  function close() {
    const ids = items.map((i) => i.id);
    setItems([]);
    if (ids.length) {
      void fetch("/api/metas/celebraciones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      }).catch(() => {});
    }
  }

  const open = items.length > 0;
  const year = items.some((i) => i.year);
  return (
    <Sheet open={open} onClose={close} title={year ? "¡Meta cumplida!" : items.length > 1 ? "¡Metas cumplidas!" : "¡Periodo cumplido!"}>
      {open ? (
        <div className="flex flex-col gap-4">
          <div aria-hidden className="pulso-confetti relative h-24 overflow-hidden rounded-2xl bg-surface-2">
            {Array.from({ length: 14 }, (_, i) => (
              <span
                key={i}
                className="absolute top-0 text-2xl"
                style={{ left: `${(i * 7 + 3) % 96}%`, animationDelay: `${(i % 7) * 0.12}s` }}
              >
                {CONFETTI[i % CONFETTI.length]}
              </span>
            ))}
            <span className="absolute inset-0 grid place-items-center text-5xl">🏆</span>
          </div>
          <ul className="flex flex-col gap-2" aria-live="polite">
            {items.map((i) => (
              <li key={i.id} className="rounded-xl border border-food/30 bg-food/10 p-3 font-semibold">
                {i.text}
              </li>
            ))}
          </ul>
          <button type="button" onClick={close} className="inline-flex min-h-12 items-center justify-center rounded-full bg-ink px-5 font-semibold text-surface">
            ¡Genial!
          </button>
          <Link href="/metas" onClick={close} className="inline-flex min-h-11 items-center justify-center font-semibold text-food underline-offset-4 hover:underline">
            Ver mis metas
          </Link>
        </div>
      ) : null}
    </Sheet>
  );
}
