"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type SheetData = { name: string; rows: (string | number | null)[][] };

type XLSX = typeof import("xlsx");

/** Nombre de hoja válido para Excel (máx. 31 caracteres, sin : \ / ? * [ ]). */
function sheetName(name: string, used: Set<string>): string {
  const base = name.replace(/[:\\/?*[\]]/g, " ").slice(0, 31).trim() || "Hoja";
  let n = base;
  for (let i = 2; used.has(n); i++) n = `${base.slice(0, 28)} ${i}`;
  used.add(n);
  return n;
}

function buildFile(X: XLSX, filename: string, sheets: SheetData[]): File {
  const wb = X.utils.book_new();
  const used = new Set<string>();
  for (const s of sheets) {
    const ws = X.utils.aoa_to_sheet(s.rows.map((r) => r.map((v) => (v == null ? "" : v))));
    const cols = s.rows[0]?.length ?? 0;
    ws["!cols"] = Array.from({ length: cols }, (_, c) => ({
      wch: Math.min(40, Math.max(8, ...s.rows.map((r) => String(r[c] ?? "").length + 2))),
    }));
    X.utils.book_append_sheet(wb, ws, sheetName(s.name, used));
  }
  const data = X.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  return new File([data], `${filename}.xlsx`, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * «Descargar en Excel»: genera el .xlsx en el propio teléfono (SheetJS), sin enviar nada a
 * ningún servidor. En móvil abre la hoja de compartir (guardar en Archivos, enviar…); en
 * ordenador lo descarga.
 */
export function ExcelButton({
  filename,
  sheets,
  className,
  label = "Descargar en Excel",
}: {
  filename: string;
  sheets: SheetData[] | (() => SheetData[]);
  className?: string;
  label?: string;
}) {
  const lib = useRef<XLSX | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  // Se carga antes de tocar: Safari solo abre la hoja de compartir si se llama justo al tocar.
  useEffect(() => {
    let alive = true;
    import("xlsx").then((m) => {
      if (alive) lib.current = m;
    });
    return () => {
      alive = false;
    };
  }, []);

  async function onClick() {
    setError(undefined);
    setBusy(true);
    try {
      const X = lib.current ?? (await import("xlsx"));
      lib.current = X;
      const file = buildFile(X, filename, typeof sheets === "function" ? sheets() : sheets);
      const mobile = window.matchMedia?.("(pointer: coarse)").matches;
      if (mobile && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: file.name });
        } catch (e) {
          if ((e as Error)?.name !== "AbortError") download(file);
        }
      } else {
        download(file);
      }
    } catch {
      setError("No se pudo generar el archivo. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col">
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        className={cn(
          "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-[15px] font-semibold hover:bg-surface-2 disabled:opacity-60",
          className,
        )}
      >
        <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14" />
        </svg>
        {busy ? "Preparando…" : label}
      </button>
      {error ? (
        <p role="alert" className="mt-1 text-sm text-warn">
          {error}
        </p>
      ) : null}
    </div>
  );
}
