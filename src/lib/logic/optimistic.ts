// Cambios optimistas del registro de comidas: lo que el usuario ve al instante mientras el
// servidor guarda. Si el guardado falla, React descarta estos cambios y vuelve a lo guardado.
import type { EntryMeal, Mark, Meal } from "./nutrition";

export type OptEntry = {
  id: string;
  meal: EntryMeal;
  name: string;
  foodId: string | null;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** true mientras se guarda (entrada aún sin id definitivo). */
  pending?: boolean;
};

export type DayState<E extends OptEntry = OptEntry> = { entries: E[]; marks: Partial<Record<Meal, Mark>> };

export type DayChange<E extends OptEntry = OptEntry> =
  | { t: "add"; entry: E }
  | { t: "addMany"; entries: E[] }
  | { t: "update"; entry: E }
  | { t: "remove"; id: string }
  | { t: "mark"; meal: Meal; mark: Mark | null };

export function applyDayChange<E extends OptEntry>(state: DayState<E>, change: DayChange<E>): DayState<E> {
  switch (change.t) {
    case "add":
      return { ...state, entries: [...state.entries, { ...change.entry, pending: true }] };
    case "addMany":
      return { ...state, entries: [...state.entries, ...change.entries.map((e) => ({ ...e, pending: true }))] };
    case "update":
      return {
        ...state,
        entries: state.entries.map((e) => (e.id === change.entry.id ? { ...change.entry, pending: true } : e)),
      };
    case "remove":
      return { ...state, entries: state.entries.filter((e) => e.id !== change.id) };
    case "mark": {
      const marks = { ...state.marks };
      if (change.mark) marks[change.meal] = change.mark;
      else delete marks[change.meal];
      return { ...state, marks };
    }
  }
}

/** Id temporal para una entrada que aún se está guardando. */
export function tempId(): string {
  return `tmp-${Math.random().toString(36).slice(2, 10)}`;
}
