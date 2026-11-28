"use client";

import { useSearchParams } from "next/navigation";
import { FormMessage } from "@/components/form/form-message";

const NOTICES: Record<string, { message: string; ok: boolean }> = {
  "enlace-caducado": {
    message: "El enlace ha caducado o ya se ha usado. Entra con tu contraseña o pide uno nuevo.",
    ok: false,
  },
  "cuenta-borrada": { message: "Tu cuenta y todos tus datos se han borrado.", ok: true },
};

export function LoginNotice() {
  const notice = NOTICES[useSearchParams().get("aviso") ?? ""];
  if (!notice) return null;
  return (
    <div className="mb-5">
      <FormMessage message={notice.message} ok={notice.ok} />
    </div>
  );
}
