"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.unlistProfile = exports.hidePrivateScore = exports.protectRecipePhoto = exports.cleanupPublication = exports.finishCoaching = exports.clientNames = exports.remindPlannedWorkouts = exports.notifyNewFollow = exports.deleteAccount = exports.parseWorkout = exports.exerciseFile = void 0;
const app_1 = require("firebase-admin/app");
const auth_1 = require("firebase-admin/auth");
const storage_1 = require("firebase-admin/storage");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
(0, app_1.initializeApp)();
// Same signed-in access as Storage /movekit/{file}, through a separate endpoint.
exports.exerciseFile = (0, https_1.onRequest)({ region: "europe-west1", cors: true, maxInstances: 8, concurrency: 8 }, async (req, res) => {
    const file = req.query.file;
    if (req.method !== "GET" || typeof file !== "string" ||
        !/^(catalog\.json|[a-z0-9-]+\.(webp|mp4))$/.test(file)) {
        res.sendStatus(400);
        return;
    }
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    if (!token || !(await (0, auth_1.getAuth)().verifyIdToken(token).catch(() => null))) {
        res.sendStatus(401);
        return;
    }
    res.set("Cache-Control", "private, no-store");
    try {
        const [bytes] = await (0, storage_1.getStorage)().bucket().file("movekit/" + file).download();
        res.type(file.endsWith(".json") ? "application/json" : file.endsWith(".mp4") ? "video/mp4" : "image/webp");
        res.send(bytes);
    }
    catch {
        res.sendStatus(503);
    }
});
const openAiApiKey = (0, params_1.defineSecret)("OPENAI_API_KEY");
const schema = {
    type: "object",
    additionalProperties: false,
    required: ["title", "objective", "exercises", "warnings"],
    properties: {
        title: { type: "string" },
        objective: { type: ["string", "null"] },
        exercises: {
            type: "array",
            items: {
                type: "object",
                additionalProperties: false,
                required: ["name", "sets", "reps", "load", "rest", "method", "notes", "blockKey", "blockType", "blockDuration", "workSeconds", "blockRest", "blockRounds"],
                properties: {
                    name: { type: "string" }, sets: { type: "integer", minimum: 1, maximum: 100 },
                    reps: { type: "string" }, load: { type: ["string", "null"] },
                    rest: { type: "integer", minimum: 0, maximum: 3600 }, method: { type: ["string", "null"] },
                    notes: { type: ["string", "null"] }, blockKey: { type: ["string", "null"] },
                    blockType: { type: ["string", "null"], enum: ["EMOM", "AMRAP", "Tabata", "Intervalles", "Circuit", null] },
                    blockDuration: { type: ["integer", "null"], minimum: 1 }, workSeconds: { type: ["integer", "null"], minimum: 1 },
                    blockRest: { type: ["integer", "null"], minimum: 0 }, blockRounds: { type: ["integer", "null"], minimum: 1 }
                }
            }
        },
        warnings: { type: "array", items: { type: "string" } }
    }
};
exports.parseWorkout = (0, https_1.onCall)({ region: "europe-west1", secrets: [openAiApiKey], timeoutSeconds: 120 }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Connexion requise.");
    const source = typeof request.data?.text === "string" ? request.data.text.trim() : "";
    if (!source)
        throw new https_1.HttpsError("invalid-argument", "Texte manquant.");
    if (source.length > 40_000)
        throw new https_1.HttpsError("invalid-argument", "Document trop long.");
    const examples = Array.isArray(request.data?.examples)
        ? request.data.examples.slice(0, 3).map((example) => ({
            sourceText: String(example?.sourceText ?? "").slice(0, 3000), before: example?.before ?? null, after: example?.after ?? null
        }))
        : [];
    const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { Authorization: `Bearer ${openAiApiKey.value()}`, "Content-Type": "application/json" },
        body: JSON.stringify({
            model: "gpt-5.4", store: false,
            input: [
                { role: "system", content: [{ type: "input_text", text: `Tu structures des programmes de musculation en français. Ne crée aucune information absente. Ignore les en-têtes, noms, dates et objectifs comme exercices. Reconnais les circuits, supersets, EMOM, AMRAP et Tabata. Conserve l'échauffement avec method="Échauffement". Place les durées de récupération dans rest en secondes, jamais dans les répétitions. Conserve les consignes dans notes. Les exercices d'un bloc partagent blockKey. Pour « 3 × 115 kg », utilise sets=1, reps="3", load="115 kg". Pour « 4 × 8 » sans kg, utilise sets=4 et reps="8". Signale les ambiguïtés dans warnings.` }] },
                { role: "user", content: [{ type: "input_text", text: `${examples.length ? `Exemples corrigés privés de cet utilisateur (ne copie aucun exercice absent du nouveau document) :\n${JSON.stringify(examples)}\n\n` : ""}Nouveau document :\n${source}` }] }
            ],
            text: { format: { type: "json_schema", name: "workout_import", strict: true, schema } }
        })
    });
    if (!response.ok) {
        console.error("OpenAI", response.status, (await response.text()).slice(0, 500));
        throw new https_1.HttpsError("internal", "Échec de l’analyse IA.");
    }
    const json = await response.json();
    const output = json.output?.flatMap((item) => item.content ?? []).find((item) => item.type === "output_text")?.text;
    if (!output)
        throw new https_1.HttpsError("internal", "Réponse structurée vide.");
    return JSON.parse(output);
});
exports.deleteAccount = (0, https_1.onCall)({ region: "europe-west1", timeoutSeconds: 540 }, async (request) => {
    if (!request.auth)
        throw new https_1.HttpsError("unauthenticated", "Connexion requise.");
    const uid = request.auth.uid;
    if (!/^[A-Za-z0-9_-]+$/.test(uid))
        throw new https_1.HttpsError("invalid-argument", "Identifiant invalide.");
    const db = (0, firestore_1.getFirestore)();
    const bucket = (0, storage_1.getStorage)().bucket();
    // Repeat bounded queries so an interrupted request can be retried.
    async function purge(query) {
        for (;;) {
            const page = await query.limit(250).get();
            if (page.empty)
                return;
            const batch = db.batch();
            for (const doc of page.docs)
                batch.delete(doc.ref);
            await batch.commit();
        }
    }
    await purge(db.collectionGroup("comments").where("author_id", "==", uid));
    for (const folder of ["message_attachments", "recipe_images", "social_posts", "profile_avatars", "custom_exercise_videos"]) {
        await bucket.deleteFiles({ prefix: folder + "/" + uid + "/" });
    }
    const chats = db.collection("chat_requests").where("participants", "array-contains", uid);
    for (const chat of (await chats.get()).docs) {
        await bucket.deleteFiles({ prefix: "chat_media/" + chat.id + "/" + uid + "/" });
    }
    for (const [name, field] of [
        ["social_posts", "author_id"], ["community_recipes", "author_id"],
        ["video_calls", "coach_id"], ["video_calls", "member_id"]
    ]) {
        const query = db.collection(name).where(field, "==", uid);
        for (;;) {
            const page = await query.limit(50).get();
            if (page.empty)
                break;
            for (const item of page.docs) {
                if (name === "social_posts")
                    await purge(db.collection("social_likes").where("post_id", "==", item.id));
                if (name === "community_recipes")
                    await purge(db.collection("recipe_favorites").where("recipe_id", "==", item.id));
                await db.recursiveDelete(item.ref);
            }
        }
    }
    for (const name of ["programs", "workouts", "workout_exercises", "planned_workouts"]) {
        const key = new firestore_1.FieldPath("client_ids", uid);
        for (const granted of [true, false]) {
            for (;;) {
                const page = await db.collection(name).where(key, "==", granted).limit(250).get();
                if (page.empty)
                    break;
                const batch = db.batch();
                for (const item of page.docs)
                    batch.update(item.ref, key, firestore_1.FieldValue.delete());
                await batch.commit();
            }
        }
        const shared = db.collection(name).where("client_ids", "array-contains", uid);
        for (;;) {
            const page = await shared.limit(250).get();
            if (page.empty)
                break;
            const batch = db.batch();
            for (const doc of page.docs)
                batch.update(doc.ref, { client_ids: firestore_1.FieldValue.arrayRemove(uid) });
            await batch.commit();
        }
    }
    const owned = {
        user_id: ["push_tokens", "workout_logs", "set_logs", "nutrition_entries", "nutrition_favorites",
            "recipe_favorites", "public_handles", "social_likes", "import_corrections", "planned_workouts",
            "challenge_participants", "weekly_scores"],
        owner_id: ["programs", "workouts", "workout_exercises", "workout_shares", "planned_workouts"],
        coach_id: ["coach_clients", "coach_invites", "coach_client_notes", "planned_workouts", "active_workouts", "video_requests"],
        client_id: ["coach_clients", "program_assignments", "coach_client_notes", "planned_workouts"],
        member_id: ["active_workouts", "video_requests"],
        used_by: ["coach_invites"], assigned_by: ["program_assignments"], created_by: ["exercises"],
        reporter_id: ["content_reports"], follower_id: ["social_follows"], following_id: ["social_follows"],
        blocker_id: ["social_blocks"], blocked_id: ["social_blocks"]
    };
    for (const [field, names] of Object.entries(owned)) {
        for (const name of names)
            await purge(db.collection(name).where(field, "==", uid));
    }
    await purge(db.collection("messages").where("participant_ids", "array-contains", uid));
    await purge(db.collection("chat_typing").where("participants", "array-contains", uid));
    await purge(chats);
    for (const name of ["nutrition_goals", "public_profiles", "social_stories", "chat_presence", "profiles"]) {
        await db.collection(name).doc(uid).delete();
    }
    await (0, auth_1.getAuth)().deleteUser(uid);
    return { deleted: true };
});
var notifications_1 = require("./notifications");
Object.defineProperty(exports, "notifyNewFollow", { enumerable: true, get: function () { return notifications_1.notifyNewFollow; } });
Object.defineProperty(exports, "remindPlannedWorkouts", { enumerable: true, get: function () { return notifications_1.remindPlannedWorkouts; } });
var privacy_1 = require("./privacy");
Object.defineProperty(exports, "clientNames", { enumerable: true, get: function () { return privacy_1.clientNames; } });
Object.defineProperty(exports, "finishCoaching", { enumerable: true, get: function () { return privacy_1.finishCoaching; } });
Object.defineProperty(exports, "cleanupPublication", { enumerable: true, get: function () { return privacy_1.cleanupPublication; } });
Object.defineProperty(exports, "protectRecipePhoto", { enumerable: true, get: function () { return privacy_1.protectRecipePhoto; } });
var privacy_2 = require("./privacy");
Object.defineProperty(exports, "hidePrivateScore", { enumerable: true, get: function () { return privacy_2.hidePrivateScore; } });
Object.defineProperty(exports, "unlistProfile", { enumerable: true, get: function () { return privacy_2.unlistProfile; } });
