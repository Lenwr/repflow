"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.remindPlannedWorkouts = exports.notifyNewFollow = void 0;
const firestore_1 = require("firebase-admin/firestore");
const messaging_1 = require("firebase-admin/messaging");
const firestore_2 = require("firebase-functions/v2/firestore");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const region = "europe-west1";
const timeZone = "Europe/Paris";
async function send(uid, kind, tag) {
    if (!uid || typeof uid !== "string" || uid.includes("/"))
        return;
    const db = (0, firestore_1.getFirestore)();
    const prefs = (await db.collection("profiles").doc(uid).get()).data()?.notification_preferences ?? {};
    if (prefs[kind] === false)
        return;
    const devices = await db.collection("push_tokens").where("user_id", "==", uid).get();
    const channelId = prefs.sound === false
        ? prefs.vibration === false ? "repflow_silent" : "repflow_vibrate"
        : prefs.vibration === false ? "repflow_sound" : "repflow_alerts";
    const tokens = devices.docs.filter(d => d.get("platform") === "android" && typeof d.get("token") === "string" && d.get("token"));
    for (const device of tokens) {
        try {
            await (0, messaging_1.getMessaging)().send({
                token: device.get("token"),
                notification: {
                    title: kind === "follows" ? "Nouvel abonné" : "Rappel de séance",
                    body: kind === "follows" ? "Quelqu’un te suit sur Repflow." : "Tu as une séance prévue aujourd’hui.",
                },
                android: { priority: "high", ttl: 4 * 3600000, notification: { channelId, tag } },
                data: { kind },
            });
        }
        catch (error) {
            if (error.code === "messaging/registration-token-not-registered") {
                await device.ref.delete({ lastUpdateTime: device.updateTime }).catch(() => undefined);
            }
            else
                console.error("Notification non envoyée", kind, error.code);
        }
    }
}
exports.notifyNewFollow = (0, firestore_2.onDocumentCreated)({ region, document: "social_follows/{id}" }, async (event) => {
    const follow = event.data?.data();
    if (!follow)
        return;
    const { follower_id: from, following_id: to } = follow;
    if (!from || !to || from === to || typeof to !== "string" || to.includes("/"))
        return;
    const blocks = (0, firestore_1.getFirestore)().collection("social_blocks");
    const [current, a, b] = await Promise.all([
        event.data.ref.get(), blocks.doc(from + "_" + to).get(), blocks.doc(to + "_" + from).get(),
    ]);
    if (current.exists && !a.exists && !b.exists)
        await send(to, "follows", "follow-" + from);
});
exports.remindPlannedWorkouts = (0, scheduler_1.onSchedule)({ region, schedule: "0 9 * * *", timeZone, timeoutSeconds: 540 }, async (event) => {
    const date = new Intl.DateTimeFormat("sv-SE", { timeZone }).format(new Date(event.scheduleTime));
    const plans = await (0, firestore_1.getFirestore)().collection("planned_workouts").where("date", "==", date).get();
    const users = [...new Set(plans.docs.filter(d => !d.get("completed_at")).map(d => d.get("user_id")))];
    for (let i = 0; i < users.length; i += 20) {
        await Promise.all(users.slice(i, i + 20).map(uid => send(uid, "workouts", "workout-" + date)));
    }
});
