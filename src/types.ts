export type Role = "solo" | "client" | "coach" | "admin" | "superadmin";
export type Effort = "Facile" | "Bien" | "Difficile";

export interface Exercise {
  id: string;
  name: string;
  sets: number;
  plan?: {kind: "normal" | "warmup" | "failure" | "drop" | "progressive" | "biset" | "triset"; load:string; reps:string}[];
  reps: string;
  load?: string;
  rest: number;
  muscle: string;
  done: number;
  targetRpe?: number | null;
  rpe?: number | null;
  videoId?: string;
  imageUrl?: string;
  imageUrlEnd?: string;
  instructions?: string[];
  sourceUrl?: string;
  method?: string;
  notes?: string;
  blockKey?: string;
  blockType?: "EMOM" | "AMRAP" | "Tabata" | "Intervalles" | "Circuit";
  blockDuration?: number;
  workSeconds?: number;
  blockRest?: number;
  blockRounds?: number;
  performed?: Record<number, { load: string; reps: string }>;
}
export interface Workout {
  id: string;
  title: string;
  subtitle: string;
  duration: number;
  exercises: Exercise[];
  status: "next" | "done" | "planned";
  day: string;
}
export interface Client {
  id: string;
  name: string;
  initials: string;
  color: string;
  goal: string;
  lastActivity: string;
  adherence: number;
  alert?: string;
  trend: string;
}

export function plannedSet(exercise: Exercise, index: number) {
  return exercise.plan?.[index] ?? {kind: "normal" as const, load: exercise.load ?? "", reps: exercise.reps};
}

// Group the same set number across consecutive exercises.
export function setGroup(exercises: Exercise[], start: number, row: number) {
  const kind = plannedSet(exercises[start], row).kind;
  const size = kind === "biset" ? 2 : kind === "triset" ? 3 : 1;
  const members = exercises.slice(start, start + size);
  return members.length === size && members.every(e => e.sets > row)
    ? members : [exercises[start]];
}

export function nextSeries(exercises: Exercise[]) {
  for (let i = 0; i < exercises.length; i++) {
    for (let row = 0; row < exercises[i].sets; row++) {
      const group = setGroup(exercises, i, row);
      const offset = group.findIndex(e => e.done <= row);
      if (offset < 0) continue;
      const exercise = group[offset];
      // Complete earlier sets first if only a later round was grouped.
      const linked = exercise.done === row;
      return {
        index: i + offset,
        kind: linked ? plannedSet(exercises[i], row).kind : plannedSet(exercise, exercise.done).kind,
        next: linked ? group.slice(offset + 1).find(e => e.done <= row) : undefined
      };
    }
  }
}
