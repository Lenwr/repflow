// Run with a local Firestore emulator loaded with firestore.rules.
import {
  getStorage,
  connectStorageEmulator,
  ref,
  uploadBytes,
  getBytes,
} from "firebase/storage";
import assert from "node:assert/strict";
import { initializeApp } from "firebase/app";
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  serverTimestamp,
  writeBatch,
  terminate,
  setLogLevel,
} from "firebase/firestore";
const projectId = "demo-repflow";
const port = Number(process.env.CHAT_TEST_PORT || 8898);
const users = ["alice", "bob", "charlie"].map((k) => k + Date.now());
const [a, b, c] = users;
const db = users.map((sub) => {
  const f = getFirestore(initializeApp({ projectId }, sub));
  connectFirestoreEmulator(f, "127.0.0.1", port, { mockUserToken: { sub } });
  return f;
});
const [A, B, C] = db;
const media =
  port === 8080
    ? db.map((f) => {
        const storage = getStorage(f.app, "gs://demo-repflow.appspot.com");
        connectStorageEmulator(storage, "127.0.0.1", 9199, {
          mockUserToken: { sub: f.app.name },
        });
        storage.maxUploadRetryTime = 3000;
        return storage;
      })
    : [];
const asset = "chat_media/" + a + "_" + b + "/" + a + "/" + b + "/sample";
const upload = (name, type) =>
  uploadBytes(ref(media[0], asset + name), new Uint8Array([0, 1, 2]), {
    contentType: type,
  });
const noFile = (p) =>
  assert.rejects(p, (e) => e.code === "storage/unauthorized");

setLogLevel("silent");
const denied = (p) => assert.rejects(p, (e) => e.code === "permission-denied");
const path = "chat_requests/" + a + "_" + b;
const row = {
  participants: [a, b],
  created_at: serverTimestamp(),
  status: "pending",
};
const send = (d, x, y, key = x) =>
  setDoc(doc(d, "messages", key), {
    sender_id: x,
    recipient_id: y,
    participant_ids: [x, y],
    body: "Salut !",
    created_at: serverTimestamp(),
  });
try {
  for (const [i, user_id] of users.entries()) {
    const batch = writeBatch(db[i]);
    batch.set(doc(db[i], "public_handles", user_id), { user_id });
    batch.set(doc(db[i], "public_profiles", user_id), {
      user_id,
      display_name: user_id,
      enabled: true,
    });
    await batch.commit();
  }
  await denied(
    setDoc(doc(A, "social_follows", b + "_" + a), {
      follower_id: b,
      following_id: a,
    }),
  );
  await denied(
    setDoc(doc(A, "social_follows", "fake"), {
      follower_id: a,
      following_id: b,
    }),
  );
  await setDoc(doc(A, "social_follows", a + "_" + b), {
    follower_id: a,
    following_id: b,
  });
  await denied(send(A, a, b));
  await denied(setDoc(doc(A, path), { ...row, status: "accepted" }));
  await setDoc(doc(A, path), row);
  await denied(send(A, a, b));
  await denied(updateDoc(doc(A, path), { status: "accepted" }));
  await denied(getDoc(doc(C, path)));
  if (media.length) await noFile(upload("pending", "audio/mp4"));
  await updateDoc(doc(B, path), { status: "accepted" });
  await send(A, a, b);
  if (media.length) {
    for (const type of [
      "audio/mp4",
      "video/mp4",
      "image/jpeg",
      "application/pdf",
    ])
      await upload(type.split("/")[0], type);
    await noFile(upload("file", "text/html"));
    await noFile(getBytes(ref(media[2], asset + "audio")));
    assert.equal(
      (await getBytes(ref(media[1], asset + "audio"))).byteLength,
      3,
    );
    console.log("OK: storage");
  }
  await send(B, b, a);
  await denied(getDoc(doc(C, "messages", a)));
  await denied(
    updateDoc(doc(A, "messages", a), { read_at: serverTimestamp() }),
  );
  await updateDoc(doc(B, "messages", a), { read_at: serverTimestamp() });
  await updateDoc(doc(A, "messages", a), { senderReaction: "🔥" });
  await denied(updateDoc(doc(B, "messages", a), { senderReaction: "👍" }));
  await setDoc(doc(A, "chat_typing", a + "_" + b), {
    participants: [a, b],
    at: serverTimestamp(),
  });
  await denied(getDoc(doc(C, "chat_typing", a + "_" + b)));
  await setDoc(doc(B, "social_blocks", b + "_" + a), {
    blocker_id: b,
    blocked_id: a,
  });
  if (media.length) await noFile(upload("blocked", "image/png"));
  await denied(send(A, a, b, a + "blocked"));
  await denied(send(B, b, a, b + "blocked"));
  const reject = "chat_requests/" + c + "_" + b;
  await setDoc(doc(C, reject), { ...row, participants: [c, b] });
  await updateDoc(doc(B, reject), { status: "declined" });
  await denied(send(C, c, b));
  await denied(setDoc(doc(C, reject), { ...row, participants: [c, b] }));
  const link = await fetch(
    "http://127.0.0.1:" +
      port +
      "/v1/projects/" +
      projectId +
      "/databases/(default)/documents/coach_clients/" +
      a +
      "_" +
      c,
    {
      method: "PATCH",
      headers: {
        Authorization: "Bearer owner",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fields: {
          coach_id: { stringValue: a },
          client_id: { stringValue: c },
          status: { stringValue: "active" },
        },
      }),
    },
  );
  assert.ok(link.ok);
  await send(A, a, c, a + "coach");
  await send(C, c, a);
  console.log(
    "OK: consent, privacy, receipts, reactions, typing, blocking, rejection, coach",
  );
} finally {
  await Promise.all(db.map((d) => terminate(d)));
}
