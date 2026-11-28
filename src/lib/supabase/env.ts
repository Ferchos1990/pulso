// Solo variables PÚBLICAS (NEXT_PUBLIC_*). La clave secreta nunca se usa aquí.
// NEXT_PUBLIC_SUPABASE_ANON_KEY contiene la clave "publishable" (sb_publishable_...):
// mantenemos el nombre antiguo de la variable porque ya está así en Vercel y en .env.local.
export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      "Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local",
    );
  }
  return { url, anonKey };
}

export function hasSupabaseEnv() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}
