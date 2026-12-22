import type { Exercise, Workout } from '../types';

// Accept both imported sessions and the older coach editor format.
export function normalizeWorkout(id: string, data: Record<string, any>): Workout {
  const blocks = data.workout_blocks ?? [];
  return { ...data, id, title: data.title ?? 'Séance', subtitle: data.subtitle ?? 'Séance du coach', duration: data.duration ?? data.estimated_minutes ?? 45, day: data.day ?? '', status: data.status ?? 'planned',
    exercises: (data.exercises ?? data.workout_exercises ?? []).map((line: Record<string, any>, index: number): Exercise => {
      const block = blocks.find((b: Record<string, any>) => b.id === line.block_id);
      return { ...line, id: line.id ?? `${id}-${index}`, name: line.name ?? line.exercises?.name ?? 'Exercice', sets: Number(line.sets ?? 3), reps: String(line.reps ?? '10'), rest: Number(line.rest ?? line.rest_seconds ?? 90), muscle: line.muscle ?? '', done: 0,
        ...(block ? { blockKey: block.block_key ?? block.id, blockType: block.block_type, blockDuration: block.duration_seconds ?? 0, workSeconds: block.work_seconds ?? 0, blockRest: block.rest_seconds ?? 0, blockRounds: block.rounds ?? 1 } : {}) };
    }) };
}
