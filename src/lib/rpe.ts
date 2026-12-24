import type { Exercise } from "../types";

export type ExerciseRating = {
  id: string;
  name: string;
  target: number | null;
  actual: number | null;
};

export function validRpe(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 10
    ? value
    : null;
}

export function exerciseRatings(exercises: Exercise[]): ExerciseRating[] {
  return exercises
    .filter((e) => e.done > 0)
    .map((e) => ({
      id: e.id,
      name: e.name,
      target: validRpe(e.targetRpe),
      actual: validRpe(e.rpe),
    }))
    .filter((row) => row.target !== null || row.actual !== null);
}

export function readRatings(value: unknown): ExerciseRating[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (row) => typeof row?.name === "string" && typeof row.id === "string",
    )
    .map((row) => ({
      id: row.id,
      name: row.name,
      target: validRpe(row.target),
      actual: validRpe(row.actual),
    }))
    .filter((row) => row.target !== null || row.actual !== null);
}
