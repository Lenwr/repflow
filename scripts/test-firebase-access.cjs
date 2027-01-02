const assert = require("node:assert/strict");
const { initializeApp } = require("firebase/app");
const {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  writeBatch,
  terminate,
} = require("firebase/firestore");
const {
  getStorage,
  connectStorageEmulator,
  ref,
  uploadBytes,
  getMetadata,
  deleteObject,
  listAll,
} = require("firebase/storage");
const projectId = "demo-repflow";
function port(key) {
  const host = process.env[key] || "";
  assert.match(host, /^127\.0\.0\.1:\d+$/);
  return Number(host.split(":")[1]);
}
const firestorePort = port("FIRESTORE_EMULATOR_HOST"),
  storagePort = port("FIREBASE_STORAGE_EMULATOR_HOST");
function client(sub) {
  const app = initializeApp(
    { projectId, storageBucket: projectId + ".appspot.com" },
    sub || "anonymous",
  );
  const db = getFirestore(app),
    storage = getStorage(app);
  const opts = sub ? { mockUserToken: { sub } } : {};
  connectFirestoreEmulator(db, "127.0.0.1", firestorePort, opts);
  connectStorageEmulator(storage, "127.0.0.1", storagePort, opts);
  return { db, storage };
}
const coach = client("coach"),
  member = client("member"),
  friend = client("friend"),
  guest = client();
const path = (c, p) => doc(c.db, p);
const put = (c, p, data) => setDoc(path(c, p), data);
const get = (c, p) => getDoc(path(c, p));
const stamp = serverTimestamp();
let rejected = 0;
async function deny(p) {
  await assert.rejects(p, (e) =>
    [
      "permission-denied",
      "storage/unauthorized",
      "storage/unauthenticated",
    ].includes(e.code),
  );
  rejected++;
}
const file = (c, p) => ref(c.storage, p);
const send = (c, p, type) =>
  uploadBytes(file(c, p), new Uint8Array([1, 2, 3]), { contentType: type });
async function run() {
  await put(coach, "profiles/coach", { role: "coach" });
  await put(member, "profiles/member", { role: "solo", setup_status: "new" });
  await put(friend, "profiles/friend", { role: "solo" });
  await deny(get(guest, "profiles/member"));
  await deny(get(friend, "profiles/member"));
  await deny(updateDoc(path(member, "profiles/member"), { role: "admin" }));
  await put(member, "nutrition_entries/lunch", {
    user_id: "member",
    date: "2027-01-01",
    name: "Lunch",
  });
  await deny(get(coach, "nutrition_entries/lunch"));
  const token = "push_tokens/" + "a".repeat(64);
  await put(member, token, {
    user_id: "member",
    platform: "ios",
    token: "test",
    updated_at: stamp,
  });
  await deny(get(member, token));
  await deleteDoc(path(member, token));
  const invite = "coach_invites/invite",
    link = "coach_clients/coach_member";
  const pair = {
    coach_id: "coach",
    client_id: "member",
    invite_id: "invite",
    status: "active",
    created_at: stamp,
  };
  await put(coach, invite, {
    coach_id: "coach",
    used: false,
    created_at: stamp,
  });
  await deny(put(member, link, pair));
  const batch = writeBatch(member.db);
  batch.set(path(member, link), pair);
  batch.update(path(member, invite), {
    used: true,
    used_by: "member",
    used_at: stamp,
  });
  batch.set(
    path(member, "profiles/member"),
    { role: "client" },
    { merge: true },
  );
  await batch.commit();
  await get(coach, "profiles/member");
  await put(coach, "coach_client_notes/note", {
    coach_id: "coach",
    client_id: "member",
    content: "Note",
  });
  await deleteDoc(path(coach, "coach_client_notes/note"));
  const live = {
    member_id: "member",
    coach_id: "coach",
    status: "in_progress",
  };
  await put(member, "active_workouts/member", live);
  await put(member, "video_requests/member", { ...live, status: "requested" });
  await put(coach, "video_calls/call", { ...live, status: "ringing" });
  await deny(get(friend, "video_calls/call"));
  await send(member, "message_attachments/member/coach/audio.m4a", "audio/mp4");
  await send(
    coach,
    "message_attachments/coach/member/audio.webm",
    "audio/webm",
  );
  await updateDoc(path(coach, link), { status: "ended", ended_at: stamp });
  await deny(get(coach, "profiles/member"));
  await deny(put(member, "active_workouts/member", live));
  await deny(
    send(member, "message_attachments/member/coach/new.m4a", "audio/mp4"),
  );
  console.log("OK accounts, private data, coaching, calls and attachments");
  const share = "workout_shares/share";
  await put(member, share, {
    active: true,
    owner_id: "member",
    created_at: stamp,
  });
  await get(friend, share);
  await updateDoc(path(member, share), { active: false });
  await deny(get(friend, share));
  await put(member, "weekly_scores/week_member", {
    user_id: "member",
    week_id: "week",
    points: 50,
    enabled: true,
  });
  await put(member, "challenge_participants/run_member", {
    user_id: "member",
    challenge_id: "run",
    target: 10,
    progress: 0,
  });
  await updateDoc(path(member, "challenge_participants/run_member"), {
    progress: 2,
    updated_at: stamp,
  });
  for (const sub of ["member", "friend"]) {
    const b = writeBatch(sub === "member" ? member.db : friend.db);
    const c = sub === "member" ? member : friend;
    b.set(path(c, "public_handles/" + sub), { user_id: sub });
    b.set(path(c, "public_profiles/" + sub), {
      user_id: sub,
      enabled: true,
      display_name: sub,
    });
    await b.commit();
  }
  const chat = "chat_requests/member_friend",
    audio = "chat_media/member_friend/member/friend/voice.m4a";
  await put(member, chat, {
    participants: ["member", "friend"],
    status: "pending",
    created_at: stamp,
  });
  await deny(send(member, audio, "audio/mp4"));
  await updateDoc(path(friend, chat), { status: "accepted" });
  await send(member, audio, "audio/mp4");
  await put(member, "messages/voice", {
    sender_id: "member",
    recipient_id: "friend",
    participant_ids: ["member", "friend"],
    body: "",
    attachment: { name: "voice.m4a", url: audio, type: "audio", size: 3 },
    created_at: stamp,
  });
  await get(friend, "messages/voice");
  await deny(get(coach, "messages/voice"));
  await getMetadata(file(friend, audio));
  await deny(getMetadata(file(coach, audio)));
  await deny(send(member, audio, "audio/mp4"));
  await put(friend, "social_blocks/friend_member", {
    blocker_id: "friend",
    blocked_id: "member",
  });
  await deny(send(member, audio + "2", "audio/mp4"));
  const avatar = "profile_avatars/member/photo.jpg";
  await send(member, avatar, "image/jpeg");
  await deny(send(member, avatar, "text/plain"));
  await deny(send(friend, avatar, "image/png"));
  await deny(listAll(file(friend, "profile_avatars/member")));
  await deny(getMetadata(file(guest, avatar)));
  await deleteObject(file(member, avatar));
  const photo = "recipe_images/member/recipe/image.jpeg";
  await send(member, photo, "image/jpeg");
  await getMetadata(file(member, photo));
  await put(member, "community_recipes/recipe", {
    author_id: "member",
    visibility: "private",
  });
  await deny(getMetadata(file(friend, photo)));
  await updateDoc(path(member, "community_recipes/recipe"), {
    visibility: "public",
  });
  await getMetadata(file(friend, photo));
  const image = "social_posts/member/post/photo.jpeg";
  // Run the app's uploader with emulator-bound services and a multi-chunk file.
  const ts = require("typescript");
  const source = require("node:fs").readFileSync("src/lib/social.ts", "utf8");
  const api = {};
  const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 });
  Function("require", "exports", compiled)(name => name === "./firebase"
    ? { firestore: member.db, firebaseStorage: member.storage } : require(name), api);
  const progress = [];
  await api.createSocialPost("member", { display_name: "member" }, "note", "",
    new File([new Uint8Array(600000)], "demo.mp4", { type: "video/mp4" }),
    undefined, "classic", value => progress.push(value));
  assert.equal(progress.at(-1), 100);
  const { getDocs, collection } = require("firebase/firestore");
  const videos = await getDocs(collection(friend.db, "social_posts"));
  const published = videos.docs.find(row => row.get("flow") === "classic");
  assert.equal(published.get("text"), "Flow");
  await getMetadata(file(friend, "social_posts/member/" + published.id + "/flow.mp4"));
  console.log("OK captionless Flow upload, progress and publication");
  const clip = "social_posts/member/post/flow.mp4";
  await deny(send(friend, clip, "video/mp4"));
  await deny(send(member, clip, "image/jpeg"));
  await send(member, clip, "video/mp4");
  await deny(send(member, clip, "video/mp4"));
  await deny(getMetadata(file(coach, clip)));
  await send(member, image, "image/jpeg");
  await getMetadata(file(member, image));
  await put(member, "social_posts/post", {
    author_id: "member",
    kind: "note",
    text: "Photo",
    like_count: 0,
    created_at: stamp,
  });
  await getMetadata(file(coach, image));
  await getMetadata(file(coach, clip));
  await deny(getMetadata(file(guest, clip)));
  await deleteDoc(path(member, "social_posts/post"));
  await deny(getMetadata(file(coach, image)));
  await deny(getMetadata(file(coach, clip)));
  console.log(
    "OK shares, ranking, requests, messages, audio, blocking, files.",
    rejected,
    "denials verified",
  );
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() =>
    Promise.all([coach, member, friend, guest].map((c) => terminate(c.db))),
  );
