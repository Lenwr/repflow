import type { SharedSession } from "./feed";
import {
  addDoc,
  onSnapshot,
  runTransaction,
  writeBatch,
  increment,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type QuerySnapshot,
} from "firebase/firestore";
import { deleteObject, getDownloadURL, ref, uploadBytes, uploadBytesResumable } from "firebase/storage";
import { firebaseStorage, firestore } from "./firebase";

export type PublicProfile = {
  id: string;
  user_id: string;
  display_name: string;
  bio: string;
  sport: string;
  level: string;
  goal: string;
  avatar_url: string;
  enabled: boolean;
};
export type SocialPost = {
  id: string;
  author_id: string;
  author_name: string;
  author_avatar: string;
  kind: "training" | "record" | "nutrition" | "note";
  text: string;
  sport?: string;
  image_url?: string;
  flow?: "classic" | "exercise" | "session" | "nutrition";
  created_at?: { toDate?: () => Date };
  like_count: number;
  session?: SharedSession;
};
const docs = <T,>(snapshot: QuerySnapshot<DocumentData>) =>
  snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
export async function loadPublicProfile(userId: string) {
  const snap = await getDoc(doc(firestore, "public_profiles", userId));
  return snap.exists()
    ? ({ id: snap.id, ...snap.data() } as PublicProfile)
    : null;
}
export async function savePublicProfile(
  userId: string,
  input: Omit<PublicProfile, "id" | "user_id">,
) {
  const displayName = input.display_name.trim().replace(/ +/g, " ");
  const key = displayName.toLowerCase();
  if (!key || key.length > 60 || /[\x00-\x1f/]|^\.{1,2}$|^__.*__$/.test(key)) {
    throw new Error("Choisis un pseudo de 1 à 60 caractères, sans barre oblique.");
  }
  const profileRef = doc(firestore, "public_profiles", userId);
  const handle = (name: string) => doc(firestore, "public_handles", name);
  await runTransaction(firestore, async (tx) => {
    const current = (await tx.get(profileRef)).data();
    const previous = current?.enabled
      ? current.display_name.trim().replace(/ +/g, " ").toLowerCase()
      : null;
    if (input.enabled) {
      const claim = await tx.get(handle(key));
      if (claim.exists() && claim.data().user_id !== userId) {
        throw new Error("Ce pseudo est déjà utilisé. Choisis-en un autre.");
      }
      if (!claim.exists()) tx.set(handle(key), { user_id: userId });
    }
    if (previous && (!input.enabled || previous !== key)) {
      tx.delete(handle(previous));
    }
    tx.set(profileRef, {
      ...input, display_name: displayName, user_id: userId, updated_at: serverTimestamp(),
    }, { merge: true });
  });
}
export function subscribeToFeed(
  uid: string,
  handlers: {
    posts: (posts: SocialPost[]) => void;
    profiles: (profiles: PublicProfile[]) => void;
    likes: (likes: Map<string, string>) => void;
    following: (following: Map<string, string>) => void;
    error: (error: Error) => void;
  },
) {
  // Query public authors explicitly so a later rules rollout can deny broad reads.
  const feeds = new Map<string, { posts: SocialPost[]; stop: () => void }>();
  const publish = () => handlers.posts([...feeds.values()].flatMap(feed => feed.posts));
  function watchAuthors(profiles: PublicProfile[]) {
    const ids = profiles.map(p => p.id).sort();
    const groups = new Map<string, string[]>();
    for (let i = 0; i < ids.length; i += 10) {
      const group = ids.slice(i, i + 10);
      groups.set(JSON.stringify(group), group);
    }
    for (const [key, feed] of feeds) {
      if (!groups.has(key)) {
        feed.stop();
        feeds.delete(key);
      }
    }
    for (const [key, group] of groups) {
      if (feeds.has(key)) continue;
      const feed = { posts: [] as SocialPost[], stop: () => {} };
      feeds.set(key, feed);
      feed.stop = onSnapshot(
        query(collection(firestore, "social_posts"), where("author_id", "in", group)),
        snap => { feed.posts = docs<SocialPost>(snap); publish(); },
        error => { feeds.delete(key); publish(); handlers.error(error); },
      );
    }
    publish();
  }
  const stops = [
    onSnapshot(query(collection(firestore, "public_profiles"), where("enabled", "==", true)),
      snap => {
        const profiles = docs<PublicProfile>(snap);
        handlers.profiles(profiles);
        watchAuthors(profiles);
      }, error => { watchAuthors([]); handlers.error(error); }),
    onSnapshot(query(collection(firestore, "social_likes"), where("user_id", "==", uid)),
      snap => handlers.likes(new Map(snap.docs.map(d => [String(d.data().post_id), d.id]))), handlers.error),
    onSnapshot(query(collection(firestore, "social_follows"), where("follower_id", "==", uid)),
      snap => handlers.following(new Map(snap.docs.map(d => [String(d.data().following_id), d.id]))), handlers.error),
  ];
  return () => {
    stops.forEach(stop => stop());
    feeds.forEach(feed => feed.stop());
    feeds.clear();
  };
}

export async function createSocialPost(
  userId: string,
  profile: PublicProfile,
  kind: SocialPost["kind"],
  text: string,
  image?: File | null,
  session?: SharedSession,
  flow?: SocialPost["flow"],
  onProgress?: (percent: number) => void,
) {
  const postRef = doc(collection(firestore, "social_posts"));
  let imageUrl = "";
  const clip = ref(firebaseStorage, `social_posts/${userId}/${postRef.id}/flow.mp4`);
  if (flow) {
    if (!image || image.type !== "video/mp4") throw Error("Vidéo MP4 requise");
    const upload = uploadBytesResumable(clip, image, { contentType: "video/mp4" });
    const unsubscribe = upload.on("state_changed", snapshot => {
      onProgress?.(Math.floor(100 * snapshot.bytesTransferred / snapshot.totalBytes));
    }, () => {});
    try {
      await upload;
    } finally {
      unsubscribe();
    }
  } else if (image) {
    const safeName = image.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const imageRef = ref(
      firebaseStorage,
      `social_posts/${userId}/${postRef.id}/${crypto.randomUUID()}-${safeName}`,
    );
    await uploadBytes(imageRef, image, { contentType: image.type });
    imageUrl = await getDownloadURL(imageRef);
  }
  await setDoc(postRef, {
    author_id: userId,
    author_name: profile.display_name,
    author_avatar: profile.avatar_url || "",
    sport: profile.sport || "Musculation",
    image_url: imageUrl,
    ...(flow ? { flow } : {}),
    kind,
    text: text.trim() || (flow ? session?.title || "Flow" : ""),
    like_count: 0,
    ...(session ? { session } : {}),
    created_at: serverTimestamp(),
  }).catch(async error => {
    if (flow) await deleteObject(clip).catch(() => undefined);
    throw error;
  });
}
export async function editSocialPost(postId: string, text: string) {
  await updateDoc(doc(firestore, "social_posts", postId), { text });
}
export async function deleteSocialPost(postId: string) {
  await deleteDoc(doc(firestore, "social_posts", postId));
}
export async function followUser(userId: string, targetId: string) {
  const id = `${userId}_${targetId}`;
  await setDoc(doc(firestore, "social_follows", id), {
    follower_id: userId,
    following_id: targetId,
    created_at: serverTimestamp(),
  });
  return id;
}
export async function unfollowUser(id: string) {
  await deleteDoc(doc(firestore, "social_follows", id));
}
export async function likePost(userId: string, postId: string) {
  const id = `${userId}_${postId}`;
  const batch = writeBatch(firestore);
  batch.update(doc(firestore, "social_posts", postId), {
    like_count: increment(1),
  });
  batch.set(doc(firestore, "social_likes", id), {
    counted: true,
    user_id: userId,
    post_id: postId,
    created_at: serverTimestamp(),
  });
  await batch.commit();
  return id;
}
export async function unlikePost(id: string) {
  return runTransaction(firestore, async (tx) => {
    const ref = doc(firestore, "social_likes", id);
    const like = await tx.get(ref);
    if (!like.exists()) return false;
    tx.delete(ref);
    if (like.data().counted)
      tx.update(doc(firestore, "social_posts", like.data().post_id), {
        like_count: increment(-1),
      });
    return !!like.data().counted;
  });
}
export async function loadBlocks(userId: string) {
  const snap = await getDocs(
    query(
      collection(firestore, "social_blocks"),
      where("blocker_id", "==", userId),
    ),
  );
  return new Map(snap.docs.map((d) => [String(d.data().blocked_id), d.id]));
}
export async function blockUser(userId: string, targetId: string) {
  const id = `${userId}_${targetId}`;
  await setDoc(doc(firestore, "social_blocks", id), {
    blocker_id: userId,
    blocked_id: targetId,
    created_at: serverTimestamp(),
  });
  return id;
}
export async function reportPost(
  userId: string,
  post: SocialPost,
  reason: string,
) {
  await addDoc(collection(firestore, "content_reports"), {
    reporter_id: userId,
    content_type: "post",
    content_id: post.id,
    content_author_id: post.author_id,
    reason,
    status: "open",
    created_at: serverTimestamp(),
  });
}
export type ChallengeParticipant = {
  id: string;
  challenge_id: string;
  user_id: string;
  display_name: string;
  progress: number;
  target: number;
  joined_at?: unknown;
  updated_at?: unknown;
};
export type WeeklyScore = {
  id: string;
  user_id: string;
  display_name: string;
  avatar_url: string;
  sport: string;
  week_id: string;
  points: number;
  workouts: number;
  minutes: number;
  sets: number;
  completed_challenges: number;
  level: "Bronze" | "Argent" | "Or" | "Platine";
  enabled: boolean;
  updated_at?: unknown;
};
export async function saveWeeklyScore(
  userId: string,
  score: Omit<WeeklyScore, "id" | "user_id" | "updated_at">,
) {
  const id = `${score.week_id}_${userId}`;
  if (!score.enabled) {
    const ref = doc(firestore, "weekly_scores", id);
    await runTransaction(firestore, async tx => {
      if ((await tx.get(ref)).exists()) tx.delete(ref);
    });
    return;
  }
  await setDoc(
    doc(firestore, "weekly_scores", id),
    { ...score, user_id: userId, updated_at: serverTimestamp() },
    { merge: true },
  );
}
export async function loadWeeklyScores(weekId: string) {
  const snapshot = await getDocs(
    query(
      collection(firestore, "weekly_scores"),
      where("week_id", "==", weekId),
      where("enabled", "==", true),
    ),
  );
  return docs<WeeklyScore>(snapshot)
    .filter((score) => score.enabled)
    .sort((a, b) => b.points - a.points || b.workouts - a.workouts);
}
export async function loadMyChallengeParticipations(userId: string) {
  return docs<ChallengeParticipant>(
    await getDocs(
      query(
        collection(firestore, "challenge_participants"),
        where("user_id", "==", userId),
      ),
    ),
  );
}
export async function loadChallengeParticipants(challengeId: string) {
  return docs<ChallengeParticipant>(
    await getDocs(
      query(
        collection(firestore, "challenge_participants"),
        where("challenge_id", "==", challengeId),
      ),
    ),
  );
}
export async function joinChallenge(
  userId: string,
  displayName: string,
  challengeId: string,
  target: number,
) {
  const id = `${challengeId}_${userId}`;
  await setDoc(doc(firestore, "challenge_participants", id), {
    challenge_id: challengeId,
    user_id: userId,
    display_name: displayName,
    progress: 0,
    target,
    joined_at: serverTimestamp(),
    updated_at: serverTimestamp(),
  });
  return id;
}
export async function updateChallengeProgress(
  participantId: string,
  progress: number,
) {
  await updateDoc(doc(firestore, "challenge_participants", participantId), {
    progress,
    updated_at: serverTimestamp(),
  });
}
export async function leaveChallenge(participantId: string) {
  await deleteDoc(doc(firestore, "challenge_participants", participantId));
}
