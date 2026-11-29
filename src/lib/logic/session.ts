/**
 * Sesión de entreno en curso (borrador). Funciones puras para construirla y convertirla
 * en el entreno que se guarda. El almacenamiento (localStorage) vive en la interfaz.
 */
import { madridToIso } from "./dates";
import { fillSetOnCheck, parseDecimal, suggestProgression, type LoggedSet } from "./training";

export type DraftSet = {
  kg: string;
  reps: string;
  rpe: string;
  done: boolean;
  /** Referencia "Anterior" (misma serie de la última sesión). */
  prev: LoggedSet | null;
};

export type DraftExercise = {
  /** Clave estable para React (no se guarda en la base de datos). */
  key: string;
  exerciseId: string | null;
  name: string;
  target: string;
  restSeconds: number;
  superset: string | null;
  note: string | null;
  alternative: string | null;
  tip: string | null;
  sets: DraftSet[];
};

export type DraftPast = { date: string; time: string; minutes: string };

export type WorkoutDraft = {
  v: 1;
  /** Identificador de esta sesión (para no pisar un borrador más nuevo). */
  sid: string;
  name: string;
  routineId: string | null;
  /** Momento de inicio (ms) de una sesión en directo. */
  startedAt: number;
  /** Si existe, se está editando ese entreno guardado. */
  editId?: string;
  /** Entreno pasado o edición: fecha, hora y duración manuales, sin temporizador. */
  past?: DraftPast;
  exercises: DraftExercise[];
  /**
   * Ejercicios cuya referencia «Anterior» aún no ha llegado del servidor. La sesión empieza al
   * momento y la referencia se rellena en segundo plano (applyLastSets).
   */
  pendingLast?: string[];
  /** Semana de descarga: la sugerencia de progresión no propone subir peso (tanda 4). */
  deload?: boolean;
  /** Identificador del entreno generado en el teléfono (evita duplicados al sincronizar). */
  ref?: string;
};

/** Elemento de rutina (o ejercicio suelto) con el que se arranca un ejercicio de la sesión. */
export type SessionItem = {
  exerciseId: string;
  name: string;
  sets: number;
  reps: string;
  restSeconds: number;
  superset?: string | null;
  note?: string | null;
  alternative?: string | null;
};

let keySeq = 0;
export function newKey(): string {
  keySeq += 1;
  return `${Date.now().toString(36)}-${keySeq}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Ejercicio de la sesión con sus series vacías, la referencia "Anterior" y la sugerencia. */
export function buildSessionExercise(item: SessionItem, lastSets: LoggedSet[], deload = false): DraftExercise {
  const count = Math.max(1, item.sets || 3);
  const tip = suggestProgression(lastSets, item.reps, { deload });
  return {
    key: newKey(),
    exerciseId: item.exerciseId,
    name: item.name,
    target: item.reps ?? "",
    restSeconds: item.restSeconds,
    superset: item.superset ?? null,
    note: item.note ?? null,
    alternative: item.alternative ?? null,
    tip: tip?.message ?? null,
    sets: Array.from({ length: count }, (_, n) => ({
      kg: "",
      reps: "",
      rpe: "",
      done: false,
      prev: lastSets[n] ?? null,
    })),
  };
}

export function buildDraft(opts: {
  name: string;
  routineId: string | null;
  items: SessionItem[];
  lastSets: Record<string, LoggedSet[]>;
  past?: DraftPast;
  now?: number;
  deload?: boolean;
}): WorkoutDraft {
  const draft: WorkoutDraft = {
    v: 1,
    sid: newKey(),
    name: opts.name,
    routineId: opts.routineId,
    startedAt: opts.now ?? Date.now(),
    past: opts.past,
    exercises: opts.items.map((it) => buildSessionExercise(it, opts.lastSets[it.exerciseId] ?? [], !!opts.deload)),
  };
  if (opts.deload) draft.deload = true;
  return draft;
}

/** Marca o desmarca una serie. Al marcarla rellena kg y reps vacíos (docs/05). */
export function toggleSet(ex: DraftExercise, setIndex: number): DraftExercise {
  const sets = ex.sets.map((s, i) => {
    if (i !== setIndex) return s;
    if (s.done) return { ...s, done: false };
    const filled = fillSetOnCheck({ kg: s.kg, reps: s.reps }, s.prev ?? undefined, ex.target);
    return { ...s, ...filled, done: true };
  });
  return { ...ex, sets };
}

/** Añade una serie que toma como referencia la última. */
export function addSet(ex: DraftExercise): DraftExercise {
  const last = ex.sets[ex.sets.length - 1];
  const kg = last ? parseDecimal(last.kg) || last.prev?.kg || 0 : 0;
  const reps = last ? parseDecimal(last.reps) || last.prev?.reps || 0 : 0;
  const prev = last && (kg || reps) ? { kg, reps, rpe: null } : null;
  return { ...ex, sets: [...ex.sets, { kg: "", reps: "", rpe: "", done: false, prev }] };
}

export type WorkoutPayload = {
  editId?: string;
  /** Referencia del teléfono (solo entrenos nuevos): el servidor no guarda dos con la misma. */
  clientRef?: string;
  routineId: string | null;
  name: string;
  startedAt: string;
  durationSeconds: number;
  exercises: { exerciseId: string | null; name: string; sets: { kg: number; reps: number; rpe: number | null }[] }[];
};

export type PayloadResult =
  | { ok: true; payload: WorkoutPayload }
  | { ok: false; reason: "empty" | "date" | "future" | "duration" | "rpe"; message: string };

/** Convierte el borrador en el entreno a guardar: solo las series marcadas. */
export function draftToPayload(draft: WorkoutDraft, now: number = Date.now()): PayloadResult {
  const exercises = draft.exercises
    .map((e) => ({
      exerciseId: e.exerciseId,
      name: e.name,
      sets: e.sets
        .filter((s) => s.done)
        .map((s) => {
          const rpe = parseDecimal(s.rpe);
          return { kg: parseDecimal(s.kg), reps: Math.round(parseDecimal(s.reps)), rpe: rpe ? rpe : null };
        }),
    }))
    .filter((e) => e.sets.length);

  if (!exercises.length) {
    return { ok: false, reason: "empty", message: "No has marcado ninguna serie." };
  }
  if (exercises.some((e) => e.sets.some((s) => s.rpe != null && (s.rpe < 1 || s.rpe > 10)))) {
    return { ok: false, reason: "rpe", message: "El RPE va de 1 a 10." };
  }

  let startedAt: string;
  let durationSeconds: number;
  if (draft.past) {
    const iso = madridToIso(draft.past.date, draft.past.time || "12:00");
    if (!iso) return { ok: false, reason: "date", message: "Revisa la fecha del entreno." };
    if (new Date(iso).getTime() > now + 60_000) {
      return { ok: false, reason: "future", message: "La fecha no puede ser futura." };
    }
    startedAt = iso;
    durationSeconds = Math.round(parseDecimal(draft.past.minutes) * 60);
    if (!durationSeconds) return { ok: false, reason: "duration", message: "Indica la duración en minutos." };
  } else {
    startedAt = new Date(draft.startedAt).toISOString();
    durationSeconds = Math.max(0, Math.round((now - draft.startedAt) / 1000));
  }

  return {
    ok: true,
    payload: {
      ...(draft.editId ? { editId: draft.editId } : draft.ref ? { clientRef: draft.ref } : {}),
      routineId: draft.routineId,
      name: draft.name,
      startedAt,
      durationSeconds,
      exercises,
    },
  };
}

/** Mueve un elemento una posición arriba (-1) o abajo (1). Devuelve la misma lista si no puede. */
export function moveItem<T>(list: T[], index: number, dir: -1 | 1): T[] {
  const j = index + dir;
  const a = list[index];
  const b = list[j];
  if (a === undefined || b === undefined) return list;
  const next = [...list];
  next[index] = b;
  next[j] = a;
  return next;
}

/** Comprobación mínima de que lo leído de localStorage es un borrador válido. */
/**
 * Rellena «Anterior» y el consejo de progresión cuando llegan del servidor, sin pisar nada:
 * solo series sin referencia y ejercicios sin consejo. `onlyKeys` limita a ciertos ejercicios
 * (los recién añadidos). Quita de `pendingLast` los ejercicios ya consultados.
 */
export function applyLastSets(
  draft: WorkoutDraft,
  last: Record<string, LoggedSet[]>,
  checkedIds: string[],
  onlyKeys?: string[],
): WorkoutDraft {
  const checked = new Set(checkedIds);
  const exercises = draft.exercises.map((ex) => {
    if (onlyKeys && !onlyKeys.includes(ex.key)) return ex;
    const sets = ex.exerciseId ? last[ex.exerciseId] : undefined;
    if (!sets?.length) return ex;
    return {
      ...ex,
      tip: ex.tip ?? suggestProgression(sets, ex.target, { deload: !!draft.deload })?.message ?? null,
      sets: ex.sets.map((s, n) => (s.prev ? s : { ...s, prev: sets[n] ?? null })),
    };
  });
  const pending = (draft.pendingLast ?? []).filter((id) => !checked.has(id));
  const next: WorkoutDraft = { ...draft, exercises };
  if (pending.length) next.pendingLast = pending;
  else delete next.pendingLast;
  return next;
}

export function isWorkoutDraft(value: unknown): value is WorkoutDraft {
  if (!value || typeof value !== "object") return false;
  const d = value as Partial<WorkoutDraft>;
  return d.v === 1 && typeof d.sid === "string" && typeof d.name === "string" && typeof d.startedAt === "number" && Array.isArray(d.exercises);
}
