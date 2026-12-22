import { collection, doc, getDoc, getDocs, query, where, writeBatch, serverTimestamp, updateDoc, type WriteBatch, type DocumentReference } from 'firebase/firestore';
import { firebaseAuth, firestore } from './firebase';
import { normalizeWorkout } from './workoutModel';
import type { Workout } from '../types';

export type TrainingKind = 'program' | 'workout';
export type TrainingItem = { id: string; title: string; kind: TrainingKind; clients: string[]; count: number; description: string; duration: number };
const uid = () => { const value = firebaseAuth.currentUser?.uid; if (!value) throw new Error('Connectez-vous pour continuer.'); return value; };
export const localDate = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) !== value) throw new Error('Choisissez une date valide.');
}
async function checkClient(clientId: string) {
  const link = await getDoc(doc(firestore, 'coach_clients', `${uid()}_${clientId}`));
  if (!link.exists() || link.data().status !== 'active') throw new Error('Ce membre n’est plus rattaché à votre compte.');
}
function addPlan(batch: WriteBatch, clientId: string, workoutId: string, title: string, date: string) {
  validDate(date);
  // A separate occurrence never overwrites an existing session on the same day.
  batch.set(doc(collection(firestore, 'planned_workouts')), { user_id: clientId, coach_id: uid(), workoutId, title, date, month: date.slice(0, 7), phase: 'normal', created_at: serverTimestamp() });
}
export async function createTraining(kind: TrainingKind, title: string, clientId = '', date = '') {
  if (!title.trim()) throw new Error('Saisissez un nom.');
  if (clientId) await checkClient(clientId);
  if (date && !clientId) throw new Error('Choisissez un membre avant de planifier.');
  const owner = uid();
  const ref = doc(collection(firestore, kind === 'program' ? 'programs' : 'workouts'));
  const batch = writeBatch(firestore);
  const base = { owner_id: owner, title: title.trim(), client_ids: clientId ? { [clientId]: true } : {}, created_at: serverTimestamp() };
  if (kind === 'program') {
    batch.set(ref, { ...base, description: '', duration_weeks: 8 });
    if (clientId) batch.set(doc(firestore, 'program_assignments', `${ref.id}_${clientId}`), { program_id: ref.id, client_id: clientId, assigned_by: owner, starts_on: localDate(), active: true, created_at: serverTimestamp() });
  } else {
    batch.set(ref, { ...base, standalone: true, subtitle: 'Séance du coach', duration: 45, estimated_minutes: 45, day: '', status: 'planned', exercises: [], workout_exercises: [], workout_blocks: [] });
    if (date) addPlan(batch, clientId, ref.id, title.trim(), date);
  }
  await batch.commit();
  return ref.id;
}
export async function listTraining(clientId = ''): Promise<TrainingItem[]> {
  const owner = uid();
  const [programs, workouts] = await Promise.all(['programs', 'workouts'].map((name) => getDocs(query(collection(firestore, name), where('owner_id', '==', owner)))));
  const programIds = new Set(programs.docs.map((p) => p.id));
  return [...programs.docs.map((p) => ({ snap: p, kind: 'program' as const })), ...workouts.docs.filter((w) => !w.data().program_id || !programIds.has(w.data().program_id)).map((w) => ({ snap: w, kind: 'workout' as const }))]
    .map(({ snap, kind }) => { const data = snap.data(); return { id: snap.id, kind, title: String(data.title ?? 'Sans titre'), description: String(data.description ?? ''), duration: Number(data.duration_weeks ?? 8), clients: Object.keys(data.client_ids ?? {}).filter((id) => data.client_ids[id] === true), count: kind === 'program' ? workouts.docs.filter((w) => w.data().program_id === snap.id).length : (data.exercises ?? data.workout_exercises ?? []).length }; })
    .filter((item) => !clientId || item.clients.includes(clientId)).sort((a, b) => a.title.localeCompare(b.title));
}
export async function loadTraining(id: string, kind: TrainingKind) {
  const ref = doc(firestore, kind === 'program' ? 'programs' : 'workouts', id);
  const snapshot = await getDoc(ref);
  if (!snapshot.exists() || snapshot.data().owner_id !== uid()) throw new Error('Contenu introuvable.');
  const data = snapshot.data();
  const workouts = kind === 'workout' ? [normalizeWorkout(id, data)] : (await getDocs(query(collection(firestore, 'workouts'), where('owner_id', '==', uid())))).docs.filter((w) => w.data().program_id === id).sort((a, b) => (a.data().position ?? 0) - (b.data().position ?? 0)).map((w) => normalizeWorkout(w.id, w.data()));
  return { title: String(data.title), description: String(data.description ?? ''), duration: Number(data.duration_weeks ?? 8), workouts };
}
export async function saveTrainingInfo(id: string, kind: TrainingKind, title: string, description: string, duration: number) {
  await updateDoc(doc(firestore, kind === 'program' ? 'programs' : 'workouts', id), { title: title.trim(), ...(kind === 'program' ? { description, duration_weeks: duration } : {}), updated_at: serverTimestamp() });
}
export async function saveCoachWorkout(workout: Workout) {
  const exercises = workout.exercises.map((e, position) => ({ ...e, position, done: 0 }));
  await updateDoc(doc(firestore, 'workouts', workout.id), { title: workout.title.trim(), duration: workout.duration, estimated_minutes: workout.duration, exercises, workout_exercises: exercises, updated_at: serverTimestamp() });
}
export async function assignTraining(item: TrainingItem, clientId: string, date = '') {
  await checkClient(clientId);
  const batch = writeBatch(firestore);
  const ref = doc(firestore, item.kind === 'program' ? 'programs' : 'workouts', item.id);
  batch.update(ref, { [`client_ids.${clientId}`]: true });
  if (item.kind === 'program') {
    batch.set(doc(firestore, 'program_assignments', `${item.id}_${clientId}`), { program_id: item.id, client_id: clientId, assigned_by: uid(), starts_on: localDate(), active: true, created_at: serverTimestamp() });
    const workouts = await getDocs(query(collection(firestore, 'workouts'), where('owner_id', '==', uid())));
    workouts.docs.filter((w) => w.data().program_id === item.id).forEach((w) => batch.update(w.ref, { [`client_ids.${clientId}`]: true }));
  } else if (date) addPlan(batch, clientId, item.id, item.title, date);
  await batch.commit();
}
export async function removeTraining(item: TrainingItem, clientId = '') {
  const owner = uid();
  const root = doc(firestore, item.kind === 'program' ? 'programs' : 'workouts', item.id);
  const allWorkouts = item.kind === 'program' ? (await getDocs(query(collection(firestore, 'workouts'), where('owner_id', '==', owner)))).docs.filter((w) => w.data().program_id === item.id).map((w) => w.ref) : [root];
  const writes: ((batch: WriteBatch) => void)[] = [];
  const remove = (ref: DocumentReference) => writes.push((batch) => batch.delete(ref));
  const revoke = (ref: DocumentReference) => writes.push((batch) => batch.update(ref, { [`client_ids.${clientId}`]: false }));
  if (item.kind === 'program') {
    const assignments = await getDocs(query(collection(firestore, 'program_assignments'), where('assigned_by', '==', owner)));
    assignments.docs.filter((a) => a.data().program_id === item.id && (!clientId || a.data().client_id === clientId)).forEach((a) => remove(a.ref));
    clientId ? revoke(root) : remove(root);
  }
  for (const workout of allWorkouts) {
    const plans = await getDocs(query(collection(firestore, 'planned_workouts'), where('workoutId', '==', workout.id)));
    plans.docs.filter((p) => !p.data().completed_at && (!clientId || p.data().user_id === clientId)).forEach((p) => remove(p.ref));
    clientId ? revoke(workout) : remove(workout);
  }
  if (writes.length > 450) throw new Error('Ce contenu contient trop de séances pour être supprimé en une seule opération.');
  const batch = writeBatch(firestore); writes.forEach((write) => write(batch)); await batch.commit();
}
