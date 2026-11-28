import { LEGAL_VERSION } from "@/lib/legal";

export function DocMeta({ extra }: { extra?: string }) {
  return (
    <p className="text-muted-foreground">
      Versión {LEGAL_VERSION}
      {extra ? ` · ${extra}` : ""}
    </p>
  );
}
