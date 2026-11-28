import { z } from "zod";

export { firstError } from "./training";

const uuid = z.uuid("Identificador no válido.");

export const commentSchema = z.object({
  body: z
    .string({ error: "Escribe el comentario." })
    .trim()
    .min(1, "Escribe el comentario.")
    .max(2000, "El comentario puede tener hasta 2000 caracteres."),
});

export const noteSchema = z.object({
  id: uuid.nullable(),
  body: z
    .string({ error: "Escribe la nota." })
    .trim()
    .min(1, "Escribe la nota.")
    .max(4000, "La nota puede tener hasta 4000 caracteres."),
});

export const assignSchema = z.object({
  templateId: uuid,
  clientIds: z.array(uuid).min(1, "Elige al menos un cliente.").max(200, "Demasiados clientes a la vez."),
});

export const clientIdSchema = uuid;
