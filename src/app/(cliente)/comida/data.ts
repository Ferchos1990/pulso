import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "@/lib/logic/dates";
import { DEFAULT_GOAL_TYPE, isFoodCategory, isGoalType, type FoodCategory } from "@/lib/logic/nutrition";
import type { DayData, EntryMeal, Goals, Mark, Meal, MealPlan, MealPlanTarget } from "@/lib/logic/nutrition";
import { getBaseFoods, type BaseFoodRow } from "@/lib/catalog";
import { parseOptions, type PlanOption } from "@/lib/logic/meal-options";
import type { Database } from "@/lib/supabase/types";

type DB = SupabaseClient<Database>;

export type PlanView = {
  id: string;
  name: string;
  /** Nombre del profesional que lo creó (null si es propio). */
  assignedBy: string | null;
  meals: Partial<Record<Meal, MealPlanTarget & { items: string[]; note: string; options: PlanOption[] }>>;
};

export type NutritionContext = {
  goals: Goals;
  plan: PlanView | null;
  freePerWeek: number;
  adherenceTarget: number;
};

const DEFAULT_GOALS: Goals = { kcal: 2000, protein: 120, carbs: 200, fat: 70, goalType: DEFAULT_GOAL_TYPE };

/** Objetivos diarios, plan por comidas activo y ajustes de adherencia del usuario. */
export async function getNutritionContext(supabase: DB, userId: string): Promise<NutritionContext> {
  const [{ data: g }, { data: s }, { data: p }] = await Promise.all([
    supabase.from("nutrition_goals").select("kcal, protein, carbs, fat, goal_type").eq("user_id", userId).maybeSingle(),
    supabase
      .from("user_settings")
      .select("free_meals_per_week, adherence_target_pct")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("meal_plans")
      .select("id, name, created_by, meal_plan_items(meal, kcal, protein, carbs, fat, protein_min, items, note, options)")
      .eq("client_id", userId)
      .eq("active", true)
      .maybeSingle(),
  ]);

  let plan: PlanView | null = null;
  if (p) {
    let assignedBy: string | null = null;
    if (p.created_by !== userId) {
      // RLS (profiles_select): solo se ven los perfiles con vínculo activo.
      const { data: pro } = await supabase.from("profiles").select("display_name").eq("id", p.created_by).maybeSingle();
      assignedBy = pro?.display_name ?? "tu profesional";
    }
    plan = {
      id: p.id,
      name: p.name,
      assignedBy,
      meals: Object.fromEntries(
        p.meal_plan_items.map((i) => [
          i.meal,
          {
            kcal: i.kcal,
            protein: i.protein,
            carbs: i.carbs,
            fat: i.fat,
            proteinMin: i.protein_min,
            items: i.items ?? [],
            note: i.note ?? "",
            options: parseOptions(i.options),
          },
        ]),
      ),
    };
  }

  return {
    goals: g
      ? {
          kcal: g.kcal,
          protein: g.protein,
          carbs: g.carbs,
          fat: g.fat,
          goalType: isGoalType(g.goal_type) ? g.goal_type : DEFAULT_GOAL_TYPE,
        }
      : DEFAULT_GOALS,
    plan,
    freePerWeek: s?.free_meals_per_week ?? 2,
    adherenceTarget: s?.adherence_target_pct ?? 80,
  };
}

/** Plan en el formato de la lógica (solo objetivos). */
export function planTargets(plan: PlanView | null): MealPlan | null {
  if (!plan) return null;
  return Object.fromEntries(
    Object.entries(plan.meals).map(([m, v]) => [
      m,
      { kcal: v.kcal, protein: v.protein, carbs: v.carbs, fat: v.fat, proteinMin: v.proteinMin },
    ]),
  );
}

export type EntryView = {
  id: string;
  meal: EntryMeal;
  name: string;
  foodId: string | null;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** true mientras se guarda (cambio optimista en el navegador). */
  pending?: boolean;
};

/** Lo anotado en un día, en orden de registro. */
export async function getDayEntries(supabase: DB, userId: string, day: string): Promise<EntryView[]> {
  const { data } = await supabase
    .from("food_entries")
    .select("id, meal, name, food_id, grams, kcal, protein, carbs, fat")
    .eq("user_id", userId)
    .eq("day", day)
    .order("created_at");
  return (data ?? []).map((e) => ({
    id: e.id,
    meal: e.meal as EntryMeal,
    name: e.name,
    foodId: e.food_id,
    grams: Number(e.grams),
    kcal: Number(e.kcal),
    protein: Number(e.protein),
    carbs: Number(e.carbs),
    fat: Number(e.fat),
  }));
}

const PAGE = 1000; // límite de filas por consulta de la API de Supabase

/** Registros y marcas de [from, to) agrupados por día (para resúmenes). */
export async function getRangeData(
  supabase: DB,
  userId: string,
  from: string,
  to: string,
): Promise<Record<string, DayData>> {
  const last = addDays(to, -1);
  const out: Record<string, DayData> = {};
  const dayOf = (k: string) => (out[k] ??= { entries: [], marks: {} });

  for (let offset = 0; ; offset += PAGE) {
    const { data } = await supabase
      .from("food_entries")
      .select("day, meal, kcal, protein, carbs, fat")
      .eq("user_id", userId)
      .gte("day", from)
      .lte("day", last)
      .order("day")
      .order("id")
      .range(offset, offset + PAGE - 1);
    for (const e of data ?? []) {
      dayOf(e.day).entries.push({
        meal: e.meal as EntryMeal,
        kcal: Number(e.kcal),
        protein: Number(e.protein),
        carbs: Number(e.carbs),
        fat: Number(e.fat),
      });
    }
    if (!data || data.length < PAGE) break;
  }

  for (let offset = 0; ; offset += PAGE) {
    const { data } = await supabase
      .from("meal_marks")
      .select("day, meal, status")
      .eq("user_id", userId)
      .gte("day", from)
      .lte("day", last)
      .order("day")
      .order("meal")
      .range(offset, offset + PAGE - 1);
    for (const m of data ?? []) dayOf(m.day).marks[m.meal as Meal] = m.status as Mark;
    if (!data || data.length < PAGE) break;
  }
  return out;
}

export type FoodView = {
  id: string;
  name: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  portion: number | null;
  category: FoodCategory;
  mine: boolean;
  /** Veces que se ha usado en registros (solo alimentos propios, para «actualizar también»). */
  uses?: number;
};

/** Alimentos base y propios, y los usados recientemente (últimos 30 días, máx. 8). */
export async function getFoodCatalog(
  supabase: DB,
  userId: string,
  today: string,
): Promise<{ foods: FoodView[]; recentIds: string[] }> {
  // Base: caché compartida del servidor (lib/catalog). Propios: con la sesión del usuario.
  const [base, { data: own }, { data: recent }] = await Promise.all([
    getBaseFoods(supabase),
    supabase.from("foods").select("id, name, kcal, protein, carbs, fat, portion_g, category").eq("owner_id", userId).order("name"),
    supabase
      .from("food_entries")
      .select("food_id")
      .eq("user_id", userId)
      .not("food_id", "is", null)
      .gte("day", addDays(today, -30))
      .order("day", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(300),
  ]);

  const recentIds: string[] = [];
  for (const r of recent ?? []) {
    if (r.food_id && !recentIds.includes(r.food_id)) recentIds.push(r.food_id);
    if (recentIds.length >= 8) break;
  }

  const toView = (f: BaseFoodRow, mine: boolean): FoodView => ({
    id: f.id,
    name: f.name,
    kcal: Number(f.kcal),
    protein: Number(f.protein),
    carbs: Number(f.carbs),
    fat: Number(f.fat),
    portion: f.portion_g == null ? null : Number(f.portion_g),
    category: isFoodCategory(f.category) ? f.category : "other",
    mine,
  });
  const list: FoodView[] = [...(own ?? []).map((f) => toView(f, true)), ...base.map((f) => toView(f, false))];
  // Propios primero, como en v1.
  list.sort((a, b) => Number(b.mine) - Number(a.mine) || a.name.localeCompare(b.name, "es"));
  return { foods: list, recentIds };
}
