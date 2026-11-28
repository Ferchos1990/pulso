import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Botón principal de formulario: 48 px de alto y texto alternativo mientras envía. */
export function SubmitButton({
  pending,
  pendingText = "Un momento…",
  children,
  className,
  ...props
}: ComponentProps<typeof Button> & { pending: boolean; pendingText?: string }) {
  return (
    <Button
      type="submit"
      disabled={pending}
      aria-disabled={pending}
      className={cn("h-12 w-full rounded-xl text-base font-semibold", className)}
      {...props}
    >
      {pending ? pendingText : children}
    </Button>
  );
}
