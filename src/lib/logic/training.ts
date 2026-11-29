/**
 * Lógica de entrenamiento portada de legacy/pulso-v1.html (ver docs/05, sección Entrenamiento).
 * Funciones puras: reciben datos y devuelven resultados, sin base de datos ni navegador.
 */

/** Serie registrada (kg 0 = peso corporal; rpe opcional). */
export type LoggedSet = { kg: number; reps: number; rpe?: number | null };

// ─────────────────────────────────────────────
// Utilidades numéricas y de formato
// ─────────────────────────────────────────────

/** Convierte texto a número aceptando coma decimal ("82,5"). Vacío o inválido → 0 (como `num` en v1). */
export function parseDecimal(value: unknown): number {
  const n = Number.parseFloat(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

/** Duración en segundos como "m:ss" o "h:mm:ss" (como `dur` en v1). */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const x = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`;
}

/** Número con formato es-ES y `decimals` decimales fijos (como `fmt` en v1). */
export function formatFixed(value: number, decimals = 0): string {
  const rounded = Math.round(value * 10 ** decimals) / 10 ** decimals;
  return rounded.toLocaleString("es-ES", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Kilos: sin decimales si es entero, con uno si no ("82,5"). */
export function formatKg(kg: number): string {
  return formatFixed(kg, kg % 1 ? 1 : 0);
}

/** Serie como "80×8 @8" (detalle del entreno). */
export function formatSet(set: LoggedSet): string {
  const rpe = set.rpe ? ` @${formatFixed(set.rpe, set.rpe % 1 ? 1 : 0)}` : "";
  return `${formatKg(set.kg)}×${formatFixed(set.reps)}${rpe}`;
}

// ─────────────────────────────────────────────
// Descansos
// ─────────────────────────────────────────────

/** Opciones de descanso en segundos (docs/05). */
export const REST_OPTIONS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300] as const;

/** Etiqueta del descanso: "Sin descanso", "45 s", "1:30 min". */
export function restLabel(seconds: number): string {
  if (!seconds) return "Sin descanso";
  return seconds < 60 ? `${seconds} s` : `${formatDuration(seconds)} min`;
}

/** Opciones para un selector: las estándar más el valor actual si no está entre ellas. */
export function restOptionsFor(current: number): number[] {
  const v = Math.round(current);
  const base: number[] = [...REST_OPTIONS];
  return base.includes(v) ? base : [...base, v].sort((a, b) => a - b);
}

/** Qué pasa al marcar una serie de un ejercicio. */
export type AfterSet =
  | { kind: "rest"; seconds: number }
  | { kind: "superset"; next: string }
  | { kind: "no-rest" };

/**
 * Descanso automático al marcar una serie: arranca el temporizador con el descanso del ejercicio.
 * Si es "sin descanso" y forma superserie con el siguiente, avisa de pasar a él.
 */
export function afterSetAction(
  exercises: { name: string; restSeconds: number; superset?: string | null }[],
  index: number,
): AfterSet {
  const ex = exercises[index];
  if (!ex) return { kind: "no-rest" };
  if (ex.restSeconds > 0) return { kind: "rest", seconds: ex.restSeconds };
  const next = exercises[index + 1];
  if (next && ex.superset && next.superset === ex.superset) return { kind: "superset", next: next.name };
  return { kind: "no-rest" };
}

/** Mensaje para el usuario según `afterSetAction` (null si arranca el temporizador). */
export function afterSetMessage(action: AfterSet): string | null {
  if (action.kind === "superset") return `Superserie: sin descanso, pasa a ${action.next}`;
  if (action.kind === "no-rest") return "Este ejercicio está sin descanso";
  return null;
}

// ─────────────────────────────────────────────
// Series y rangos
// ─────────────────────────────────────────────

/** Rango objetivo "8-12" → {lo: 8, hi: 12}. Texto libre ("1 ronda") → null. */
export function parseRepRange(target: string | null | undefined): { lo: number; hi: number } | null {
  const m = /(\d+)\s*-\s*(\d+)/.exec(target ?? "");
  return m ? { lo: Number(m[1]), hi: Number(m[2]) } : null;
}

/** Mínimo del objetivo como texto ("8-12" → "8", "10" → "10", "" → ""), como en v1. */
export function targetMinimum(target: string | null | undefined): string {
  return (target ?? "").split("-")[0]?.trim() ?? "";
}

/**
 * Al marcar una serie como hecha: si kg o reps están vacíos se rellenan con la serie anterior
 * (o, para las reps, con el mínimo del rango objetivo).
 */
export function fillSetOnCheck(
  current: { kg: string; reps: string },
  previous: { kg?: number | string | null; reps?: number | string | null } | undefined,
  target: string | null | undefined,
): { kg: string; reps: string } {
  const prevKg = previous?.kg;
  const prevReps = previous?.reps;
  const kg = current.kg === "" && prevKg != null && prevKg !== "" ? String(prevKg) : current.kg;
  const reps =
    current.reps === ""
      ? String((prevReps != null && prevReps !== "" && prevReps !== 0 ? prevReps : "") || targetMinimum(target))
      : current.reps;
  return { kg, reps };
}

// ─────────────────────────────────────────────
// Métricas
// ─────────────────────────────────────────────

/** Volumen = Σ kg × reps. */
export function volume(sets: LoggedSet[]): number {
  return sets.reduce((sum, s) => sum + s.kg * s.reps, 0);
}

/** 1RM estimado (Epley) = kg × (1 + reps / 30). */
export function estimatedOneRepMax(kg: number, reps: number): number {
  return kg * (1 + reps / 30);
}

/** Mejor marca de una sesión: 1RM estimado máximo, kg máximo y reps máximas. */
export function sessionBest(sets: LoggedSet[]): { e1rm: number; kg: number; reps: number } {
  if (!sets.length) return { e1rm: 0, kg: 0, reps: 0 };
  return {
    e1rm: Math.max(...sets.map((s) => estimatedOneRepMax(s.kg, s.reps))),
    kg: Math.max(...sets.map((s) => s.kg)),
    reps: Math.max(...sets.map((s) => s.reps)),
  };
}

/**
 * Serie de fuerza para el gráfico de un ejercicio (sesiones en orden cronológico).
 * Si todas las series son con peso corporal (kg = 0) se grafican las repeticiones máximas.
 */
export function strengthSeries(sessions: LoggedSet[][]): {
  bodyweight: boolean;
  values: number[];
  topKg: (number | null)[];
} {
  const rows = sessions.filter((s) => s.length).map(sessionBest);
  const bodyweight = rows.length > 0 && rows.every((r) => r.kg === 0);
  return {
    bodyweight,
    values: rows.map((r) => (bodyweight ? r.reps : Math.round(r.e1rm * 10) / 10)),
    topKg: rows.map((r) => (bodyweight ? null : r.kg)),
  };
}

// ─────────────────────────────────────────────
// Progresión sugerida por RPE (`suggest` en v1)
// ─────────────────────────────────────────────

export type Suggestion = {
  kind: "no-rpe" | "lower" | "repeat" | "increase" | "top" | "add-reps" | "deload";
  message: string;
};

/**
 * Sugerencia para la próxima sesión a partir de las series de la última vez y el rango objetivo.
 * Devuelve null si no hay series previas o el objetivo no es un rango "lo-hi".
 *
 * Semana de descarga (tanda 4): nunca propone subir. Si la última vez hubo fallo real se sigue
 * diciendo que baje; en otro caso, mantener o bajar la carga y dejar repeticiones en reserva.
 */
export function suggestProgression(
  lastSets: LoggedSet[],
  target: string | null | undefined,
  opts: { deload?: boolean } = {},
): Suggestion | null {
  const range = parseRepRange(target);
  if (!lastSets.length || !range) return null;
  const { lo, hi } = range;
  const kg = Math.max(...lastSets.map((s) => s.kg));
  const kgText = kg ? `${formatKg(kg)} kg` : "la misma carga";
  if (opts.deload) {
    const rpes = lastSets.map((s) => s.rpe ?? 0).filter((x) => x > 0);
    const avg = rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : 0;
    if (avg >= 9.5 && lastSets.some((s) => s.reps < lo)) {
      return { kind: "lower", message: "Semana de descarga: baja la carga, la última vez hubo fallo real." };
    }
    return {
      kind: "deload",
      message: `Semana de descarga: no subas peso. Mantén o baja ${kg ? `de ${formatKg(kg)} kg` : "la carga"} y deja 2–3 repeticiones en reserva.`,
    };
  }
  const rpes = lastSets.map((s) => s.rpe ?? 0).filter((x) => x > 0);
  if (!rpes.length) {
    return {
      kind: "no-rpe",
      message: `Última vez: ${kgText}. Anota el RPE para recibir la sugerencia de progresión.`,
    };
  }
  const avg = rpes.reduce((a, b) => a + b, 0) / rpes.length;
  const missed = lastSets.filter((s) => s.reps < lo).length;
  const top = lastSets.every((s) => s.reps >= hi);
  if (avg >= 9.5 && missed) return { kind: "lower", message: "Baja un poco la carga: la última vez hubo fallo real." };
  if (avg > 8 || missed > 1) return { kind: "repeat", message: `Repite ${kgText} hasta consolidarla.` };
  if (avg < 7) {
    return { kind: "increase", message: `Sube la carga: la última vez te sobró (RPE medio ${formatFixed(avg, 1)}).` };
  }
  if (top) return { kind: "top", message: "Llegaste al tope del rango: sube peso." };
  return { kind: "add-reps", message: `Mantén ${kgText} y suma repeticiones hasta llegar a ${hi}.` };
}

/**
 * Series de la última sesión en la que aparece cada ejercicio.
 * `workouts` debe venir ordenado del más reciente al más antiguo.
 */
export function lastSetsByExercise<S extends LoggedSet & { exerciseId: string | null }>(
  workouts: { sets: S[] }[],
): Map<string, S[]> {
  const out = new Map<string, S[]>();
  for (const w of workouts) {
    const seenHere = new Map<string, S[]>();
    for (const s of w.sets) {
      if (!s.exerciseId || out.has(s.exerciseId)) continue;
      const list = seenHere.get(s.exerciseId) ?? [];
      list.push(s);
      seenHere.set(s.exerciseId, list);
    }
    for (const [id, sets] of seenHere) out.set(id, sets);
  }
  return out;
}
