import { z } from "zod";
import { PERMISSION_KEYS, PRO_KINDS, isInviteCode, normalizeInviteCode, type PermissionKey } from "@/lib/logic/linking";

const optionalText = (max: number, msg: string) =>
  z
    .string()
    .trim()
    .max(max, msg)
    .transform((v) => (v === "" ? null : v));

const proFields = {
  kind: z.enum(PRO_KINDS, { error: "Elige a qué te dedicas." }),
  licenseNumber: optionalText(40, "El nº de colegiado no puede tener más de 40 caracteres."),
  qualifications: z
    .string({ error: "Escribe tu cualificación." })
    .trim()
    .min(3, "Escribe tu cualificación (titulación, certificaciones…).")
    .max(500, "La cualificación no puede tener más de 500 caracteres."),
  businessName: optionalText(120, "El nombre comercial no puede tener más de 120 caracteres."),
};

/** Alta como profesional: las dos casillas de docs/06 son obligatorias (llegan como "on"). */
export const activateProSchema = z.object({
  ...proFields,
  declareQualification: z.literal("on", {
    error: "Debes declarar que tienes la cualificación necesaria y eres responsable de tus pautas.",
  }),
  acceptDpa: z.literal("on", { error: "Debes aceptar el contrato de encargo para continuar." }),
});

/** Edición de los datos profesionales (el contrato ya está aceptado). */
export const updateProSchema = z.object(proFields);

export const inviteNoteSchema = optionalText(80, "La nota no puede tener más de 80 caracteres.");

export const inviteCodeSchema = z
  .string({ error: "Escribe el código." })
  .transform(normalizeInviteCode)
  .refine((c) => c.length > 0, "Escribe el código que te ha dado tu profesional.")
  .refine(isInviteCode, "El código tiene 8 caracteres (letras y números). Revísalo.");

export const uuidSchema = z.uuid("Identificador no válido.");

export const permissionsSchema = z
  .object(Object.fromEntries(PERMISSION_KEYS.map((k) => [k, z.boolean()])) as Record<PermissionKey, z.ZodBoolean>)
  .strict();

export const mfaCodeSchema = z
  .string()
  .transform((v) => v.replace(/\s/g, ""))
  .refine((v) => /^\d{6}$/.test(v), "El código tiene 6 números.");
