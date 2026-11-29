import { hasSupabase, sweepTestUsers } from "./helpers/users";

/** Al terminar (aunque fallen tests): borra todos los usuarios de prueba de esta ejecución. */
export default async function globalTeardown() {
  if (!hasSupabase) return;
  const n = await sweepTestUsers({ thisRun: true });
  if (n > 0) console.log(`Limpieza final: ${n} usuarios de prueba que quedaban borrados`);
}
