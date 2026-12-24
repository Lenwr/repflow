import { exerciseRatings, readRatings } from "./rpe";
import { plannedSet } from "../types";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { firestore } from "./firebase";
import type { Workout } from "../types";
import { normalizeWorkout } from './workoutModel';

export type WorkoutListItem = {
  ownerId?: string;
  programId: string;
  createdAt: string;
  workout: Workout;
};
export type PlannedWorkout = { id: string; date: string; workoutId: string; title: string; phase?: "normal" | "deload"; completed_at?: unknown };

export async function loadPlannedWorkouts(userId: string, month: string) {
  const result = await getDocs(query(collection(firestore, "planned_workouts"), where("user_id", "==", userId), where("month", "==", month)));
  return result.docs.map((item) => ({ id: item.id, ...item.data() } as PlannedWorkout));
}

export async function planWorkout(userId: string, workout: Workout, date: string, phase: "normal" | "deload" = "normal") {
  const month = date.slice(0, 7);
  await setDoc(doc(firestore, "planned_workouts", `${userId}_${date}`), { user_id: userId, workoutId: workout.id, title: workout.title, date, month, phase, created_at: serverTimestamp() });
}

export async function planWorkoutForClient(clientId: string, workout: Workout, date: string, phase: "normal" | "deload" = "normal") {
  const month = date.slice(0, 7);
  await setDoc(doc(firestore, "planned_workouts", `${clientId}_${date}`), { user_id: clientId, workoutId: workout.id, title: workout.title, date, month, phase, created_at: serverTimestamp() });
}

export async function unplanWorkout(id: string) {
  await deleteDoc(doc(firestore, "planned_workouts", id));
}

export async function markPlannedWorkoutCompleted(userId: string, workoutId: string, date: string) {
  const result = await getDocs(query(collection(firestore, "planned_workouts"), where("user_id", "==", userId)));
  const candidates = result.docs.filter((item) => item.data().workoutId === workoutId && !item.data().completed_at);
  const planned = candidates.find((item) => item.data().date === date)
    ?? candidates.filter((item) => item.data().date <= date).sort((a, b) => String(b.data().date).localeCompare(String(a.data().date)))[0];
  if (planned) await updateDoc(planned.ref, { completed_at: serverTimestamp() });
}

type FirestoreWorkout = Workout & {
  owner_id: string;
  client_ids?: string[];
  position?: number;
};

export async function loadNextFirebaseWorkout(userId: string): Promise<Workout | null> {
  const [owned, assigned] = await Promise.all([
    getDocs(query(collection(firestore, "workouts"), where("owner_id", "==", userId))),
    getDocs(query(collection(firestore, "workouts"), where(`client_ids.${userId}`, "==", true))),
  ]);
  const row = owned.docs[0] ?? assigned.docs[0];
  return row ? normalizeWorkout(row.id, row.data()) : null;
}

export async function loadLatestWorkoutPerformance(userId: string, workoutId: string) {
  const logs = await getDocs(query(
    collection(firestore, "workout_logs"),
    where("user_id", "==", userId),
    where("workout_id", "==", workoutId),
  ));
  const latest = logs.docs
    .sort((a, b) => String(b.data().completed_at ?? b.data().created_at ?? "").localeCompare(String(a.data().completed_at ?? a.data().created_at ?? "")))[0];
  if (!latest) return {};
  const sets = await getDocs(query(
    collection(firestore, "set_logs"),
    where("user_id", "==", userId),
    where("workout_log_id", "==", latest.id),
  ));
  const performance: Record<string, Record<number, { load: string; reps: string }>> = {};
  sets.docs.forEach((item) => {
    const data = item.data();
    const exerciseId = String(data.workout_exercise_id ?? "");
    if (!exerciseId) return;
    performance[exerciseId] ??= {};
    performance[exerciseId][Math.max(0, Number(data.set_number ?? 1) - 1)] = {
      load: data.load == null ? "" : String(data.load),
      reps: data.reps == null ? "" : String(data.reps),
    };
  });
  return performance;
}

export async function loadFirebaseWorkouts(userId: string) {
  const [owned, assigned] = await Promise.all([
    getDocs(query(collection(firestore, "workouts"), where("owner_id", "==", userId))),
    getDocs(query(collection(firestore, "workouts"), where(`client_ids.${userId}`, "==", true))),
  ]);
  const docs = [...owned.docs, ...assigned.docs.filter((item) => !owned.docs.some((ownedItem) => ownedItem.id === item.id))];
  return docs
    .map((snapshot) => {
      const data = snapshot.data() as FirestoreWorkout & { program_id?: string; created_at?: { toDate?: () => Date } };
      const createdAt = data.created_at?.toDate?.()?.toISOString() ?? new Date().toISOString();
      return {
        ownerId: data.owner_id,
        programId: data.program_id ?? snapshot.id,
        createdAt,
        workout: normalizeWorkout(snapshot.id, data),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createPersonalWorkout(userId: string, title: string, exercises: Workout["exercises"]) {
  const data = {
    owner_id: userId,
    client_ids: {},
    title: title.trim(),
    subtitle: "Séance personnelle",
    duration: Math.max(15, Math.ceil(exercises.reduce((sum, exercise) => sum + exercise.sets * (45 + exercise.rest), 0) / 60 / 5) * 5),
    estimated_minutes: Math.max(15, Math.ceil(exercises.reduce((sum, exercise) => sum + exercise.sets * (45 + exercise.rest), 0) / 60 / 5) * 5),
    day: "",
    status: "planned",
    standalone: true,
    exercises,
    workout_exercises: exercises,
    created_at: serverTimestamp(),
  };
  const ref = await addDoc(collection(firestore, "workouts"), data);
  return {
    ownerId: userId,
    programId: ref.id,
    createdAt: new Date().toISOString(),
    workout: normalizeWorkout(ref.id, data),
  };
}

export async function deleteFirebaseWorkout(programId: string, workoutId: string) {
  const batch = writeBatch(firestore);
  batch.delete(doc(firestore, "workouts", workoutId));
  if (programId !== workoutId) batch.delete(doc(firestore, "programs", programId));
  await batch.commit();
}

export async function updateFirebaseWorkoutTitle(workoutId: string, title: string) {
  await updateDoc(doc(firestore, "workouts", workoutId), { title: title.trim() });
}

export async function updateFirebaseWorkout(
  workoutId: string,
  title: string,
  exercises: unknown[],
) {
  await updateDoc(doc(firestore, "workouts", workoutId), {
    title: title.trim(),
    exercises,
    workout_exercises: exercises,
    updated_at: serverTimestamp(),
  });
}

export async function loadFirebaseProgress(userId: string) {
  const [logsSnapshot, setsSnapshot, workoutsSnapshot] = await Promise.all([
    getDocs(query(collection(firestore, "workout_logs"), where("user_id", "==", userId))),
    getDocs(query(collection(firestore, "set_logs"), where("user_id", "==", userId))),
    getDocs(query(collection(firestore, "workouts"), where("owner_id", "==", userId))),
  ]);
  const titles = new Map(workoutsSnapshot.docs.map((item) => [item.id, item.data().title ?? "Séance"]));
  const setsByLog = new Map<string, { load: number | null; reps: number | null }[]>();
  setsSnapshot.docs.forEach((item) => {
    const data = item.data();
    const current = setsByLog.get(data.workout_log_id) ?? [];
    current.push({ load: data.load ?? null, reps: data.reps ?? null });
    setsByLog.set(data.workout_log_id, current);
  });
  return logsSnapshot.docs
    .map((item) => {
      const data = item.data();
      return {
        id: item.id,
        completed_at: data.completed_at ?? null,
        duration_seconds: data.duration_seconds ?? 0,
        effort: data.effort ?? null,
        exercise_rpe: readRatings(data.exercise_rpe),
        workouts: { title: typeof data.workout_title === "string" ? data.workout_title : titles.get(data.workout_id) ?? "Séance" },
        set_logs: setsByLog.get(item.id) ?? [],
      };
    })
    .sort((a, b) => String(b.completed_at ?? "").localeCompare(String(a.completed_at ?? "")));
}

export async function loadExerciseProgress(userId: string) {
  const [logs, sets, workouts] = await Promise.all([
    getDocs(query(collection(firestore, "workout_logs"), where("user_id", "==", userId))),
    getDocs(query(collection(firestore, "set_logs"), where("user_id", "==", userId))),
    getDocs(query(collection(firestore, "workouts"), where("owner_id", "==", userId))),
  ]);
  const names = new Map<string, string>();
  workouts.docs.forEach((item) => (item.data().exercises ?? []).forEach((exercise: { id?: string; name?: string }) => { if (exercise.id && exercise.name) names.set(exercise.id, exercise.name); }));
  const logsById = new Map(logs.docs.map((item) => [item.id, item.data()]));
  const grouped = new Map<string, { name: string; bestLoad: number; bestReps: number; volume: number; sessions: Set<string>; lastDate: string }>();
  sets.docs.forEach((item) => {
    const data = item.data(); const log = logsById.get(data.workout_log_id); const name = names.get(data.workout_exercise_id) ?? "Exercice";
    const current = grouped.get(name) ?? { name, bestLoad: 0, bestReps: 0, volume: 0, sessions: new Set<string>(), lastDate: "" };
    const load = Number(data.load) || 0; const reps = Number(data.reps) || 0; const date = String(log?.completed_at ?? "");
    current.bestLoad = Math.max(current.bestLoad, load); current.bestReps = Math.max(current.bestReps, reps); current.volume += load * reps; current.sessions.add(data.workout_log_id); current.lastDate = date > current.lastDate ? date : current.lastDate; grouped.set(name, current);
  });
  return [...grouped.values()].map((item) => ({ ...item, sessions: item.sessions.size })).sort((a, b) => b.volume - a.volume);
}

export async function saveFirebaseWorkout(
  userId: string,
  workout: Workout,
  effort: string | null,
  durationSeconds = 0,
) {
  const completedAt = new Date().toISOString();
  const batch = writeBatch(firestore);
  const log = doc(collection(firestore, "workout_logs"));
  batch.set(log, {
    user_id: userId,
    workout_id: workout.id,
    workout_title: workout.title,
    status: "completed",
    effort,
    exercise_rpe: exerciseRatings(workout.exercises),
    started_at: completedAt,
    completed_at: completedAt,
    duration_seconds: durationSeconds,
    created_at: serverTimestamp(),
  });
  workout.exercises.forEach((exercise) => {
    Array.from({ length: exercise.done }, (_, index) => {
      const setLog = doc(collection(firestore, "set_logs"));
      batch.set(setLog, {
      user_id: userId,
      workout_log_id: log.id,
      workout_exercise_id: exercise.id,
      set_number: index + 1,
      reps: Number.parseInt(exercise.performed?.[index]?.reps ?? plannedSet(exercise,index).reps, 10) || null,
      load: Number.parseFloat(exercise.performed?.[index]?.load ?? plannedSet(exercise,index).load) || null,
      completed: true,
      created_at: serverTimestamp(),
      });
    });
  });
  await batch.commit();
  return log.id;
}

export async function createWorkoutShare(userId: string, workout: Workout) {
  const token = crypto.randomUUID().replace(/-/g, "");
  const cleanWorkout = JSON.parse(JSON.stringify({ ...workout, exercises: workout.exercises.map(({ rpe, ...exercise }) => exercise), done: undefined }));
  await setDoc(doc(firestore, "workout_shares", token), {
    owner_id: userId,
    workout: cleanWorkout,
    active: true,
    created_at: serverTimestamp(),
    expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  });
  return token;
}

export async function loadWorkoutShare(token: string) {
  const snapshot = await getDoc(doc(firestore, "workout_shares", token));
  if (!snapshot.exists()) throw new Error("Ce partage n’existe pas ou a été retiré.");
  const data = snapshot.data() as { active?: boolean; expires_at?: string; workout?: Workout };
  if (!data.active || !data.workout) throw new Error("Ce partage n’est plus disponible.");
  if (data.expires_at && new Date(data.expires_at) < new Date()) throw new Error("Ce lien de partage a expiré.");
  return data.workout;
}

export async function acceptWorkoutShare(userId: string, token: string) {
  const shared = await loadWorkoutShare(token);
  const createdAt = serverTimestamp();
  const batch = writeBatch(firestore);
  const program = doc(collection(firestore, "programs"));
  batch.set(program, {
    owner_id: userId,
    title: shared.subtitle || `Séance partagée — ${shared.title}`,
    description: "Séance reçue par partage",
    duration_weeks: 1,
    client_ids: {},
    source_share_id: token,
    created_at: createdAt,
  });
  const workoutData = JSON.parse(JSON.stringify({
    ...shared,
    id: undefined,
    owner_id: userId,
    program_id: program.id,
    client_ids: {},
    status: "planned",
    exercises: shared.exercises.map((exercise) => ({ ...exercise, id: crypto.randomUUID(), done: 0, performed: undefined })),
  }));
  const saved = doc(collection(firestore, "workouts"));
  batch.set(saved, { ...workoutData, created_at: createdAt });
  await batch.commit();
  return { ...shared, ...workoutData, id: saved.id } as Workout;
}
