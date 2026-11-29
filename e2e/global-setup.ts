import { hasSupabase, sweepTestUsers } from "./helpers/users";

/** Al empezar: borra usuarios de prueba que dejaran ejecuciones cortadas hace más de 2 horas. */
export default async function globalSetup() {
  if (!hasSupabase) return;
  const n = await sweepTestUsers({ olderThanMs: 2 * 60 * 60 * 1000 });
  if (n > 0) console.log(`Limpieza inicial: ${n} usuarios de prueba antiguos borrados`);
}
