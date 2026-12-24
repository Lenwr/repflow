// Run from the repository root with the Firestore emulator on 127.0.0.1:8895.
import { build } from "esbuild";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { initializeApp } = require("firebase/app");
const {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  terminate,
} = require("firebase/firestore");

setTimeout(() => process.exit(2), 30000).unref();
const projectId = "demo-repflow",
  port = 8895;
const url =
  "http://127.0.0.1:" +
  port +
  "/v1/projects/" +
  projectId +
  "/databases/(default)/documents/";
const seed = async (path, values) => {
  const response = await fetch(url + path, {
    method: "PATCH",
    headers: {
      Authorization: "Bearer owner",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      fields: Object.fromEntries(
        Object.entries(values).map(([k, stringValue]) => [k, { stringValue }]),
      ),
    }),
  });
  assert.ok(response.ok, await response.text());
};
const bundle = await build({
  stdin: {
    contents: `export {createTraining,saveCoachWorkout} from './src/lib/coachTraining';
 export {loadFirebaseWorkouts,saveFirebaseWorkout,loadFirebaseProgress} from './src/lib/firestoreWorkouts';
 export {loadClientDetails} from './src/lib/firebaseCoach';`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: "node",
  format: "cjs",
  packages: "external",
  write: false,
  plugins: [
    {
      name: "emulated-firebase",
      setup(b) {
        b.onLoad({ filter: /[\\/]firebase\.ts$/ }, () => ({
          contents:
            "export const firebaseAuth={currentUser:{uid:testUid}},firestore=testDb;",
        }));
      },
    },
  ],
});
const factory = new Function(
  "module",
  "require",
  "testUid",
  "testDb",
  bundle.outputFiles[0].text,
);
const suffix = Date.now();
const ids = ["coach", "student", "other"].map((s) => s + suffix);
const [coach, student, other] = ids.map((uid) => {
  const db = getFirestore(initializeApp({ projectId }, uid));
  connectFirestoreEmulator(db, "127.0.0.1", port, {
    mockUserToken: { sub: uid },
  });
  const mod = { exports: {} };
  factory(mod, require, uid, db);
  return { uid, db, ...mod.exports };
});
try {
  for (const { uid } of [coach, student, other])
    await seed("profiles/" + uid, {
      role: uid === student.uid ? "client" : "coach",
      display_name: uid,
    });
  const link = "coach_clients/" + coach.uid + "_" + student.uid;
  await seed(link, {
    coach_id: coach.uid,
    client_id: student.uid,
    status: "active",
  });
  const title = "Force jambes";
  const id = await coach.createTraining("workout", title, student.uid);
  const w = {
    id,
    title,
    duration: 40,
    exercises: ["Squat", "Fente", "Presse", "Mollets"].map((name, i) => ({
      name,
      id: "ex" + i,
      sets: 3,
      reps: "8",
      rest: 60,
      muscle: "Jambes",
      targetRpe: [7, 9, 6, 8][i],
      done: 0,
    })),
  };
  await coach.saveCoachWorkout(w);
  const [{ workout }] = await student.loadFirebaseWorkouts(student.uid);
  assert.deepEqual(
    workout.exercises.map((e) => e.targetRpe),
    [7, 9, 6, 8],
  );
  workout.exercises.forEach((e, i) =>
    Object.assign(e, { done: [3, 2, 1, 0][i], rpe: [8, 10, null, 5][i] }),
  );
  const log = await student.saveFirebaseWorkout(
    student.uid,
    workout,
    "Bien",
    1800,
  );
  w.exercises[0].targetRpe = 4;
  w.title = "Version suivante";
  await coach.saveCoachWorkout(w);
  const expected = [
    { id: "ex0", name: "Squat", target: 7, actual: 8 },
    { id: "ex1", name: "Fente", target: 9, actual: 10 },
    { id: "ex2", name: "Presse", target: 6, actual: null },
  ];
  const [mine] = await student.loadFirebaseProgress(student.uid);
  const [theirs] = (await coach.loadClientDetails(student.uid)).logs;
  for (const entry of [mine, theirs]) {
    assert.deepEqual(entry.exercise_rpe, expected);
    assert.equal(entry.effort, "Bien");
    assert.equal(entry.set_logs.length, 6);
  }
  console.log("RPE OK. Titles:", mine.workouts.title, theirs.workouts.title);
  const denied = (db) =>
    assert.rejects(
      getDoc(doc(db, "workout_logs", log)),
      (e) => e.code === "permission-denied",
    );
  await denied(other.db);
  await seed(link, {
    coach_id: coach.uid,
    client_id: student.uid,
    status: "inactive",
  });
  await denied(coach.db);
  console.log("Privacy OK");
  assert.equal(mine.workouts.title, title);
  assert.equal(theirs.workouts.title, title);
} finally {
  await Promise.all([coach, student, other].map((u) => terminate(u.db)));
}
