// Textos legales (borradores de docs/06, pendientes de revisión jurídica).
// Si cambian las condiciones o la política de privacidad, sube LEGAL_VERSION:
// queda registrada en profiles.terms_version de cada usuario que se registra.
export const LEGAL_VERSION = "borrador-2026-11";

export const LEGAL_DOCS = [
  { href: "/legal/privacidad", title: "Política de privacidad" },
  { href: "/legal/condiciones", title: "Condiciones de uso" },
  { href: "/legal/profesionales", title: "Contrato de encargo para profesionales" },
  { href: "/legal/cookies", title: "Política de cookies" },
] as const;

/** Aviso permanente de bienestar (docs/06 · Textos base). */
export const WELLNESS_NOTICE =
  "Pulso es una herramienta de bienestar y seguimiento deportivo. No sustituye el consejo médico. Consulta con un profesional sanitario antes de empezar un plan de entrenamiento o alimentación, especialmente si tienes alguna patología.";

/** Datos del titular pendientes de definir (docs/06 · Antes del primer usuario real). */
export const OWNER = {
  name: "[Titular de Pulso pendiente de definir]",
  taxId: "[NIF]",
  address: "[Domicilio]",
  email: "[email de contacto de privacidad]",
};
