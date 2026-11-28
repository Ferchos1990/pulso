import type { FieldErrors } from "@/lib/validation/auth";

/** Estado que devuelven las server actions de formularios (useActionState). */
export type FormState = {
  /** Errores por campo. */
  errors?: FieldErrors;
  /** Mensaje general (error o confirmación). */
  message?: string;
  /** true si la acción ha ido bien (el mensaje es de confirmación). */
  ok?: boolean;
  /** Valores no sensibles para no vaciar el formulario tras un error (nunca contraseñas). */
  values?: Record<string, string>;
};

export const initialFormState: FormState = {};
