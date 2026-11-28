"use client";

import { Button } from "@/components/ui/button";

export type ArchiveRow = { client: string; type: string; date: string; detail: string };

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

/** Descarga el archivo como CSV (se genera en el navegador; no se guarda en ningún sitio). */
export function ArchiveDownload({ rows }: { rows: ArchiveRow[] }) {
  function download() {
    const lines = [
      ["Cliente", "Tipo", "Fecha", "Detalle"].map(csvCell).join(";"),
      ...rows.map((r) => [r.client, r.type, r.date, r.detail].map(csvCell).join(";")),
    ];
    const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pulso-archivo.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <Button type="button" variant="outline" className="h-12 self-start rounded-xl text-base font-semibold" onClick={download}>
      Descargar (CSV)
    </Button>
  );
}
