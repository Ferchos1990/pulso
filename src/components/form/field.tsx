import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type FieldProps = ComponentProps<"input"> & {
  name: string;
  label: string;
  error?: string;
  hint?: string;
};

/** Campo de formulario accesible: etiqueta, ayuda y error enlazados al input. */
export function Field({ name, label, error, hint, className, id, ...props }: FieldProps) {
  const inputId = id ?? `field-${name}`;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-[15px] font-semibold">
        {label}
      </label>
      <input
        id={inputId}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
        className={cn(
          "h-12 rounded-xl border border-line bg-surface px-3.5 text-base text-ink outline-none",
          "focus-visible:border-ink focus-visible:ring-3 focus-visible:ring-ink/20",
          "aria-invalid:border-warn aria-invalid:ring-warn/20",
          className,
        )}
        {...props}
      />
      {hint ? (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-warn">
          {error}
        </p>
      ) : null}
    </div>
  );
}
