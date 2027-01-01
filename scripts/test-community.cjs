const assert = require("node:assert/strict");
const { initializeApp } = require("firebase/app");
const {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  serverTimestamp,
  terminate,
} = require("firebase/firestore");
const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!/^127\.0\.0\.1:\d+$/.test(host))
  throw Error("Local Firestore emulator required");
const projectId = "demo-repflow";
const clients = ["alice", "bob"].map((sub) => {
  const db = getFirestore(initializeApp({ projectId }, sub));
  connectFirestoreEmulator(db, "127.0.0.1", Number(host.split(":")[1]), {
    mockUserToken: { sub },
  });
  return db;
});
const [alice, bob] = clients;
async function seed(path, fields) {
  const res = await fetch(
    "http://" +
      host +
      "/v1/projects/" +
      projectId +
      "/databases/(default)/documents/" +
      path,
    {
      method: "PATCH",
      headers: {
        Authorization: "Bearer owner",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ fields }),
    },
  );
  assert.ok(res.ok, await res.text());
}
const denied = (p) => assert.rejects(p, (e) => e.code === "permission-denied");
async function run() {
  await seed("public_profiles/alice", { enabled: { booleanValue: true } });
  const story = doc(alice, "social_stories/alice"),
    other = doc(bob, "social_stories/alice");
  const presence = doc(alice, "chat_presence/alice"),
    status = doc(bob, "chat_presence/alice");
  await setDoc(story, { at: serverTimestamp(), text: "Training", photo: "" });
  assert.equal((await getDoc(other)).data().text, "Training");
  await denied(deleteDoc(other));
  await setDoc(presence, { at: serverTimestamp() });
  await denied(getDoc(status));
  await seed("chat_requests/alice_bob", {
    status: { stringValue: "accepted" },
    participants: {
      arrayValue: {
        values: [{ stringValue: "alice" }, { stringValue: "bob" }],
      },
    },
  });
  assert.ok((await getDoc(status)).exists());
  await seed("social_blocks/alice_bob", {
    blocker_id: { stringValue: "alice" },
  });
  await denied(getDoc(status));
  await denied(getDoc(other));
  await seed("public_profiles/bob", { enabled: { booleanValue: true } });
  await seed("social_stories/bob", {
    at: { timestampValue: "2001-01-01T00:00:00Z" },
  });
  const res = await fetch(
    "http://" +
      host +
      "/v1/projects/" +
      projectId +
      "/databases/(default)/documents/social_blocks/alice_bob",
    { method: "DELETE", headers: { Authorization: "Bearer owner" } },
  );
  assert.ok(res.ok);
  await denied(getDoc(doc(alice, "social_stories/bob")));
  await deleteDoc(story);
  console.log("OK stories, expiration, privacy, presence, blocking");
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => Promise.all(clients.map(terminate)));
