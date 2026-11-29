/**
 * Vida de la caché privada de las pantallas (`"use cache: private"`).
 * - stale 300 s: el navegador reutiliza la pantalla 5 min sin preguntar al servidor y Next.js
 *   la incluye en la precarga de las pestañas (exige ≥ 5 min).
 * - Lo privado nunca se guarda en el servidor entre peticiones: solo en la memoria del navegador
 *   del propio usuario, y se borra al recargar la página.
 * - Cualquier server action que guarde datos llama a revalidatePath y la invalida al momento.
 */
export const PRIVATE_SCREEN = { stale: 300, revalidate: 300, expire: 3600 } as const;
