"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.unlistProfile = exports.hidePrivateScore = exports.protectRecipePhoto = exports.cleanupPublication = exports.finishCoaching = exports.clientNames = void 0;
exports.mediaPath = mediaPath;
const firestore_1 = require("firebase-admin/firestore");
const storage_1 = require("firebase-admin/storage");
const https_1 = require("firebase-functions/v2/https");
const firestore_2 = require("firebase-functions/v2/firestore");
const node_crypto_1 = require("node:crypto");
const region = "europe-west1";
const validId = (id) => typeof id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
// Only the name is required for the coach's roster and training pages.
exports.clientNames = (0, https_1.onCall)({ region }, async ({ auth, data }) => {
    if (!auth)
        throw new https_1.HttpsError("unauthenticated", "Connexion requise.");
    const ids = data?.ids;
    if (!Array.isArray(ids) ||
        !ids.length ||
        ids.length > 100 ||
        !ids.every(validId)) {
        throw new https_1.HttpsError("invalid-argument", "Liste de membres invalide.");
    }
    const db = (0, firestore_1.getFirestore)();
    return db.runTransaction(async (tx) => {
        const coach = await tx.get(db.doc("profiles/" + auth.uid));
        if (coach.get("role") !== "coach")
            throw new https_1.HttpsError("permission-denied", "Accès réservé au coach.");
        const links = await tx.getAll(...ids.map((id) => db.doc("coach_clients/" + auth.uid + "_" + id)));
        const allowed = links.filter((link, i) => link.get("coach_id") === auth.uid &&
            link.get("client_id") === ids[i] &&
            link.get("status") === "active");
        if (!allowed.length)
            return [];
        const clients = await tx.getAll(...allowed.map((link) => db.doc("profiles/" + link.get("client_id"))), { fieldMask: ["role", "display_name"] });
        return clients
            .filter((p) => p.get("role") === "client" &&
            typeof p.get("display_name") === "string")
            .map((p) => ({ id: p.id, name: p.get("display_name") }));
    });
});
exports.finishCoaching = (0, firestore_2.onDocumentWritten)({ region, document: "coach_clients/{linkId}", retry: false }, async (event) => {
    const before = event.data?.before;
    if (!before ||
        before.get("status") !== "active" ||
        event.data?.after.get("status") === "active")
        return;
    const coach = before.get("coach_id"), client = before.get("client_id");
    if (!validId(coach) ||
        !validId(client) ||
        before.id !== coach + "_" + client)
        return;
    const db = (0, firestore_1.getFirestore)();
    const field = new firestore_1.FieldPath("client_ids", client);
    const changes = [];
    for (const name of ["programs", "workouts", "workout_exercises"]) {
        const rows = await db
            .collection(name)
            .where("owner_id", "==", coach)
            .get();
        for (const row of rows.docs)
            if (row.get(field) === true)
                changes.push(row);
    }
    const assignments = await db
        .collection("program_assignments")
        .where("assigned_by", "==", coach)
        .get();
    for (const row of assignments.docs)
        if (row.get("client_id") === client)
            changes.push(row);
    for (const name of ["active_workouts", "video_requests"]) {
        const row = await db.doc(name + "/" + client).get();
        if (row.get("coach_id") === coach)
            changes.push(row);
    }
    for (let i = 0; i < changes.length; i += 200) {
        const items = changes.slice(i, i + 200);
        await db.runTransaction(async (tx) => {
            const current = await tx.get(before.ref);
            if (current.get("status") === "active")
                return;
            const rows = await tx.getAll(...items.map((item) => item.ref));
            for (const row of rows) {
                if (!row.exists)
                    continue;
                if (row.get("owner_id") === coach && row.get(field) === true)
                    tx.update(row.ref, field, firestore_1.FieldValue.delete());
                else if (row.ref.parent.id === "program_assignments" &&
                    row.get("assigned_by") === coach &&
                    row.get("client_id") === client)
                    tx.delete(row.ref);
                else if (["active_workouts", "video_requests"].includes(row.ref.parent.id) &&
                    row.get("coach_id") === coach)
                    tx.delete(row.ref);
            }
        });
    }
});
// Only touch files under the author's own folder for this document.
function mediaPath(url, bucket, prefix) {
    if (typeof url !== "string")
        return;
    try {
        const parsed = new URL(url);
        const root = "/v0/b/" + bucket + "/o/";
        if (parsed.origin !== "https://firebasestorage.googleapis.com" ||
            !parsed.pathname.startsWith(root))
            return;
        const path = decodeURIComponent(parsed.pathname.slice(root.length));
        if (!path.startsWith(prefix) ||
            !/^[-a-zA-Z0-9_.]+$/.test(path.slice(prefix.length)))
            return;
        return path;
    }
    catch {
        return;
    }
}
exports.cleanupPublication = (0, firestore_2.onDocumentDeleted)({ region, document: "social_posts/{postId}", retry: false }, async (event) => {
    const row = event.data;
    if (!row || !validId(row.get("author_id")) || !validId(row.id))
        return;
    const db = (0, firestore_1.getFirestore)();
    if ((await row.ref.get()).exists)
        return;
    const bucket = (0, storage_1.getStorage)().bucket();
    const path = mediaPath(row.get("image_url"), bucket.name, "social_posts/" + row.get("author_id") + "/" + row.id + "/");
    if (path)
        await bucket.file(path).delete({ ignoreNotFound: true });
    if (row.get("flow")) {
        await bucket.file(`social_posts/${row.get("author_id")}/${row.id}/flow.mp4`)
            .delete({ ignoreNotFound: true });
    }
    for (const query of [
        row.ref.collection("comments"),
        db.collection("social_likes").where("post_id", "==", row.id),
    ]) {
        for (;;) {
            const removed = await db.runTransaction(async (tx) => {
                if ((await tx.get(row.ref)).exists)
                    return 0;
                const batch = await tx.get(query.limit(200));
                for (const item of batch.docs)
                    tx.delete(item.ref);
                return batch.size;
            });
            if (removed < 200)
                break;
        }
    }
});
exports.protectRecipePhoto = (0, firestore_2.onDocumentWritten)({ region, document: "community_recipes/{recipeId}", retry: false }, async (event) => {
    const before = event.data?.before, after = event.data?.after;
    if (!before?.exists ||
        !validId(before.id) ||
        !validId(before.get("author_id")))
        return;
    const old = before.get("image_url");
    const hidden = before.get("visibility") === "public" &&
        after?.get("visibility") === "private";
    if (!hidden && old === after?.get("image_url"))
        return;
    const bucket = (0, storage_1.getStorage)().bucket();
    const prefix = "recipe_images/" + before.get("author_id") + "/" + before.id + "/";
    const path = mediaPath(old, bucket.name, prefix);
    if (!path)
        return;
    const file = bucket.file(path);
    const current = await before.ref.get();
    if (mediaPath(current.get("image_url"), bucket.name, prefix) !== path) {
        await file.delete({ ignoreNotFound: true });
        return;
    }
    if (!hidden ||
        current.get("image_url") !== old ||
        current.get("visibility") !== "private")
        return;
    const url = new URL(old);
    const replacement = bucket.file(prefix + (0, node_crypto_1.randomUUID)() + "-private");
    const token = (0, node_crypto_1.randomUUID)();
    url.pathname = "/v0/b/" + bucket.name + "/o/" + encodeURIComponent(replacement.name);
    url.searchParams.set("token", token);
    try {
        const [meta] = await file.getMetadata();
        const [bytes] = await file.download();
        await replacement.save(bytes, {
            resumable: false,
            metadata: {
                contentType: meta.contentType,
                cacheControl: "private, no-store",
                metadata: { firebaseStorageDownloadTokens: token },
            },
        });
    }
    catch (e) {
        if (e.code === 404)
            return;
        throw e;
    }
    const replaced = await (0, firestore_1.getFirestore)().runTransaction(async (tx) => {
        const latest = await tx.get(before.ref);
        if (latest.get("image_url") !== old || latest.get("visibility") !== "private")
            return false;
        tx.update(before.ref, { image_url: url.toString() });
        return true;
    });
    await (replaced ? file : replacement).delete({ ignoreNotFound: true });
});
/** Older apps still write a score for disabled profiles. Do not retain it in the public board. */
exports.hidePrivateScore = (0, firestore_2.onDocumentWritten)({ region, document: "weekly_scores/{scoreId}", retry: false }, async (event) => {
    const row = event.data?.after;
    if (!row?.exists || !validId(row.get("user_id")))
        return;
    const db = (0, firestore_1.getFirestore)();
    await db.runTransaction(async (tx) => {
        const current = await tx.get(row.ref);
        if (!current.exists || !current.updateTime?.isEqual(row.updateTime))
            return;
        const profile = await tx.get(db.doc("public_profiles/" + row.get("user_id")));
        if (current.get("enabled") !== true || profile.get("enabled") !== true)
            tx.delete(row.ref);
    });
});
exports.unlistProfile = (0, firestore_2.onDocumentWritten)({ region, document: "public_profiles/{uid}", retry: false }, async (event) => {
    const before = event.data?.before;
    if (before?.get("enabled") !== true || event.data?.after.get("enabled") === true)
        return;
    const db = (0, firestore_1.getFirestore)();
    const scores = db.collection("weekly_scores").where("user_id", "==", before.id);
    for (;;) {
        const count = await db.runTransaction(async (tx) => {
            const profile = await tx.get(before.ref);
            if (profile.get("enabled") === true)
                return 0;
            const batch = await tx.get(scores.limit(200));
            for (const score of batch.docs)
                tx.delete(score.ref);
            return batch.size;
        });
        if (count < 200)
            break;
    }
});
