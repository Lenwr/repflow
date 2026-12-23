import { plannedSet, type Exercise, type Workout } from "../types";
import type { SocialPost } from "./social";

export type FeedMode = "Pour toi" | "Abonnements" | "Populaires";
export type SharedSession = {
  title: string;
  seconds: number;
  exercises: {
    name: string;
    muscle: string;
    rest: number;
    videoId?: string;
    plan: NonNullable<Exercise["plan"]>;
  }[];
};

export function sessionForFeed(
  workout: Workout,
  seconds: number,
): SharedSession {
  return {
    title: workout.title.trim(),
    seconds: Math.max(0, Math.floor(seconds)),
    exercises: workout.exercises
      .filter((e) => e.done > 0)
      .map((e) => ({
        name: e.name,
        muscle: e.muscle,
        rest: e.rest,
        ...(e.videoId ? { videoId: e.videoId } : {}),
        plan: Array.from({ length: Math.min(e.done, e.sets) }, (_, j) => {
          const target = plannedSet(e, j);
          const actual = e.performed?.[j];
          return {
            kind: target.kind,
            load: actual?.load.trim() || target.load,
            reps: actual?.reps.trim() || target.reps,
          };
        }),
      })),
  };
}

// Public posts can be written by clients other than this app.
export function validSession(s?: SharedSession): s is SharedSession {
  const text = (x: unknown) => typeof x === "string" && x.length <= 250;
  return (
    !!s &&
    text(s.title) &&
    !!s.title.trim() &&
    Number.isSafeInteger(s.seconds) &&
    s.seconds >= 0 &&
    Array.isArray(s.exercises) &&
    s.exercises.length > 0 &&
    s.exercises.length <= 100 &&
    s.exercises.every(
      (e) =>
        e &&
        text(e.name) &&
        text(e.muscle) &&
        (!e.videoId || text(e.videoId)) &&
        Number.isFinite(e.rest) &&
        e.rest >= 0 &&
        Array.isArray(e.plan) &&
        e.plan.length > 0 &&
        e.plan.length <= 100 &&
        e.plan.every(
          (p) =>
            p &&
            text(p.load) &&
            text(p.reps) &&
            ["normal", "warmup", "failure", "drop", "progressive", "biset", "triset"].includes(p.kind),
        ),
    )
  );
}

export function copyExercises(session: SharedSession): Exercise[] {
  return session.exercises.map((e) => ({
    id: crypto.randomUUID(),
    name: e.name,
    muscle: e.muscle,
    rest: e.rest,
    done: 0,
    sets: e.plan.length,
    load: e.plan[0].load,
    reps: e.plan[0].reps,
    plan: e.plan.map(({ load, reps, kind }) => ({ load, reps, kind })),
    ...(e.videoId ? { videoId: e.videoId } : {}),
  }));
}

export function orderFeed(
  posts: SocialPost[],
  mode: FeedMode,
  following: Map<string, string>,
  sport?: string,
  uid?: string,
) {
  const date = (p: SocialPost) => p.created_at?.toDate?.().getTime() || 0;
  const score = (p: SocialPost) =>
    mode === "Populaires"
      ? Number(p.like_count) || 0
      : mode === "Pour toi"
        ? (following.has(p.author_id) ? 12 : 0) +
          (sport && p.sport === sport ? 6 : 0) +
          (p.author_id === uid ? 18 : 0)
        : 0;
  return posts
    .filter((p) => mode !== "Abonnements" || following.has(p.author_id))
    .sort((a, b) => {
      const recent = date(b) - date(a);
      return mode === "Populaires"
        ? score(b) - score(a) || recent
        : recent + (score(b) - score(a)) * 3600000;
    });
}
