import { cn } from "@/lib/utils";

/** Mensaje general del formulario (error o confirmación), anunciado a lectores de pantalla. */
export function FormMessage({ message, ok }: { message?: string; ok?: boolean }) {
  return (
    <div aria-live="polite" role={ok ? "status" : "alert"}>
      {message ? (
        <p
          className={cn(
            "rounded-xl border px-3.5 py-3 text-[15px]",
            ok ? "border-food/40 bg-food/10 text-ink" : "border-warn/40 bg-warn/10 text-warn",
          )}
        >
          {message}
        </p>
      ) : null}
    </div>
  );
}
