import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import type { Database } from "@/lib/supabase/types";

/*
 * Catálogo BASE de alimentos y ejercicios (iguales para todos, sin datos personales).
 * Se consulta una vez y se guarda en la caché del servidor un día para todos los usuarios,
 * en vez de pedirlo a Supabase en cada pantalla. Los propios de cada usuario se piden aparte
 * con su sesión. Para renovarlo antes (tras una migración que añada alimentos): redeploy en Vercel.
 */

type DB = SupabaseClient<Database>;

export type BaseFoodRow = {
  id: string;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  portion_g: number | null;
  category: string;
};
export type BaseExerciseRow = { id: string; name: string; muscle_group: string };

const FOOD_COLS = "id, name, kcal, protein, carbs, fat, portion_g, category";
const EXERCISE_COLS = "id, name, muscle_group";

async function cachedBaseFoods(): Promise<BaseFoodRow[]> {
  "use cache";
  cacheLife("days");
  cacheTag("base-foods");
  const { data } = await createPublicClient().from("foods").select(FOOD_COLS).is("owner_id", null).order("name");
  return (data ?? []) as BaseFoodRow[];
}

async function cachedBaseExercises(): Promise<BaseExerciseRow[]> {
  "use cache";
  cacheLife("days");
  cacheTag("base-exercises");
  const { data } = await createPublicClient().from("exercises").select(EXERCISE_COLS).is("owner_id", null).order("name");
  return (data ?? []) as BaseExerciseRow[];
}

/**
 * Alimentos base. Si la caché pública viene vacía (migración 0009 aún sin aplicar), se piden
 * con la sesión del usuario como antes, para que el buscador nunca se quede sin alimentos.
 */
export async function getBaseFoods(supabase: DB): Promise<BaseFoodRow[]> {
  const cached = await cachedBaseFoods();
  if (cached.length) return cached;
  const { data } = await supabase.from("foods").select(FOOD_COLS).is("owner_id", null).order("name");
  return (data ?? []) as BaseFoodRow[];
}

export async function getBaseExercises(supabase: DB): Promise<BaseExerciseRow[]> {
  const cached = await cachedBaseExercises();
  if (cached.length) return cached;
  const { data } = await supabase.from("exercises").select(EXERCISE_COLS).is("owner_id", null).order("name");
  return (data ?? []) as BaseExerciseRow[];
}
