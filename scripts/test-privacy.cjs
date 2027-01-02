const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const lib = createRequire(require.resolve("../functions/package.json"));
for (const name of [
  "FIRESTORE_EMULATOR_HOST",
  "FIREBASE_STORAGE_EMULATOR_HOST",
  "FIREBASE_AUTH_EMULATOR_HOST",
])
  assert.match(process.env[name] || "", /^127\.0\.0\.1:\d+$/);
const projectId = "demo-repflow";
process.env.GCLOUD_PROJECT = projectId;
process.env.FIREBASE_CONFIG = JSON.stringify({
  projectId,
  storageBucket: projectId + ".appspot.com",
});
const {
  deleteAccount,
  hidePrivateScore,
  unlistProfile,
  clientNames,
  finishCoaching,
  cleanupPublication,
  protectRecipePhoto,
} = lib("./lib/index");
const db = lib("firebase-admin/firestore").getFirestore();
const bucket = lib("firebase-admin/storage").getStorage().bucket();
const auth = lib("firebase-admin/auth").getAuth();
const { deleteApp, getApp } = lib("firebase-admin/app");
assert.equal(getApp().options.projectId, projectId);
const url = (path) =>
  "https://firebasestorage.googleapis.com/v0/b/" +
  bucket.name +
  "/o/" +
  encodeURIComponent(path) +
  "?alt=media&token=old";
async function main() {
  const profile = db.doc("public_profiles/player");
  const score = db.doc("weekly_scores/week_player");
  await profile.set({ enabled: true });
  const publicProfile = await profile.get();
  await score.set({ enabled: true, user_id: "player" });
  const posted = { data: { after: await score.get() } };
  await hidePrivateScore.run(posted);
  assert.ok((await score.get()).exists);
  await profile.update({ enabled: false });
  const disabled = { data: { before: publicProfile, after: await profile.get() } };
  await unlistProfile.run(disabled);
  assert.equal((await score.get()).exists, false);
  await score.set({ enabled: true, user_id: "player" });
  await hidePrivateScore.run(posted);
  assert.ok((await score.get()).exists);
  await hidePrivateScore.run({ data: { after: await score.get() } });
  assert.equal((await score.get()).exists, false);
  await auth.createUser({ uid: "pilot", email: "pilot@example.test" });
  const link = db.doc("coach_clients/trainer_pilot");
  const workout = db.doc("workouts/demo");
  await db.doc("profiles/trainer").set({ role: "coach" });
  await db
    .doc("profiles/pilot")
    .set({
      role: "client",
      display_name: "Test",
      email: "private@example.test",
    });
  await link.set({ client_id: "pilot", coach_id: "trainer", status: "active" });
  await workout.set({
    owner_id: "trainer",
    client_ids: { pilot: true, second: true },
  });
  const request = {
    auth: { uid: "trainer" },
    data: { ids: ["pilot", "second"] },
  };
  assert.deepEqual(await clientNames.run(request), [
    { id: "pilot", name: "Test" },
  ]);
  await assert.rejects(
    clientNames.run({ data: { ids: ["pilot"] } }),
    (e) => e.code === "unauthenticated",
  );
  const before = await link.get();
  await link.update({ status: "ended" });
  const ended = { data: { before, after: await link.get() } };
  await finishCoaching.run(ended);
  assert.deepEqual(await clientNames.run(request), []);
  assert.deepEqual((await workout.get()).get("client_ids"), { second: true });
  await link.update({ status: "active" });
  await workout.update({ "client_ids.pilot": true });
  await finishCoaching.run(ended);
  assert.equal((await workout.get()).get("client_ids.pilot"), true);
  const post = db.doc("social_posts/trial");
  const flow = db.doc("social_posts/testflow");
  const clip = bucket.file("social_posts/pilot/testflow/flow.mp4");
  await clip.save("demo");
  await flow.set({ author_id: "pilot", flow: "classic" });
  const removedFlow = { data: await flow.get() };
  await flow.delete();
  await cleanupPublication.run(removedFlow);
  assert.equal((await clip.exists())[0], false);
  const picture = bucket.file("social_posts/pilot/trial/test.jpeg");
  await picture.save("image");
  await post.set({ author_id: "pilot", image_url: url(picture.name) });
  await post.collection("comments").doc("1").set({ author_id: "second" });
  await db
    .doc("social_likes/second_trial")
    .set({ post_id: "trial", user_id: "second" });
  const deleted = { data: await post.get() };
  await post.delete();
  await cleanupPublication.run(deleted);
  await cleanupPublication.run(deleted);
  assert.equal((await picture.exists())[0], false);
  assert.equal((await db.doc("social_likes/second_trial").get()).exists, false);
  assert.equal((await post.collection("comments").get()).size, 0);
  const recipe = db.doc("community_recipes/trial");
  const image = bucket.file("recipe_images/pilot/trial/test.jpeg");
  await image.save("image", {
    metadata: { metadata: { firebaseStorageDownloadTokens: "old" } },
  });
  await recipe.set({
    author_id: "pilot",
    visibility: "public",
    image_url: url(image.name),
  });
  const original = await recipe.get();
  await recipe.update({ visibility: "private" });
  const hidden = { data: { before: original, after: await recipe.get() } };
  await protectRecipePhoto.run(hidden);
  await protectRecipePhoto.run(hidden);
  const token = new URL((await recipe.get()).get("image_url")).searchParams.get(
    "token",
  );
  assert.notEqual(token, "old");
  assert.equal((await image.exists())[0], false);
  const updated = new URL((await recipe.get()).get("image_url"));
  const privateImage = bucket.file(decodeURIComponent(updated.pathname.split("/o/")[1]));
  assert.equal((await privateImage.download())[0].toString(),"image");
  assert.equal(
    (await privateImage.getMetadata())[0].metadata.firebaseStorageDownloadTokens,
    token,
  );
  console.log(
    "OK names, revocation, reactivation, media cleanup and token rotation",
  );
  await db.doc("social_stories/pilot").set({ text: "test" });
  await db.doc("chat_presence/pilot").set({ at: new Date() });
  await db.doc("social_stories/second").set({ text: "keep" });
  await db.doc("programs/old").set({ client_ids: ["pilot", "second"] });
  await assert.rejects(
    deleteAccount.run({}),
    (e) => e.code === "unauthenticated",
  );
  await deleteAccount.run({ auth: { uid: "pilot" } });
  for (const name of ["profiles", "social_stories", "chat_presence"])
    assert.equal((await db.doc(name + "/pilot").get()).exists, false);
  assert.equal(
    (await db.doc("social_stories/second").get()).get("text"),
    "keep",
  );
  assert.deepEqual((await workout.get()).get("client_ids"), { second: true });
  assert.deepEqual((await db.doc("programs/old").get()).get("client_ids"), [
    "second",
  ]);
  await assert.rejects(
    auth.getUser("pilot"),
    (e) => e.code === "auth/user-not-found",
  );
  console.log("OK simulated account deletion");
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => deleteApp(getApp()));
