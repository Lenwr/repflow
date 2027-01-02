import { Stories, Portrait } from "./SocialExtras";
import { ArrowLeft, Grid3X3, Send, UserRound } from "lucide-react";
import { MobileBack } from "./MobileBack";
import { ExerciseSave, FlowPicker, FlowPlayer, FlowPreview, flowNames, isFlow, type FlowType } from "./Flow";
import { Play, ChevronUp, ChevronDown } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { PostActions } from "./PostActions";
import { useInbox } from "./Messaging";
import { collection as socialCollection, onSnapshot as listenSocial, query as socialQuery, where as socialWhere } from "firebase/firestore";
import { firestore as socialDb } from "./lib/firebase";
import {
  orderFeed,
  validSession,
  type SharedSession,
  type FeedMode,
} from "./lib/feed";
import { SessionPost, Discussion } from "./FeedWidgets";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  Award,
  Bookmark,
  CalendarDays,
  Crown,
  Dumbbell,
  Heart,
  ImagePlus,
  Medal,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  Trophy,
  TimerReset,
  TrendingUp,
  Utensils,
  UserPlus,
  UsersRound,
  X,
} from "lucide-react";
import { firebaseAuth } from "./lib/firebase";
import {
  blockUser,
  createSocialPost,
  deleteSocialPost,
  editSocialPost,
  followUser,
  likePost,
  loadBlocks,
  subscribeToFeed,
  loadPublicProfile,
  loadWeeklyScores,
  joinChallenge,
  leaveChallenge,
  loadChallengeParticipants,
  loadMyChallengeParticipations,
  reportPost,
  savePublicProfile,
  saveWeeklyScore,
  unfollowUser,
  unlikePost,
  updateChallengeProgress,
  type ChallengeParticipant,
  type PublicProfile,
  type SocialPost,
  type WeeklyScore,
} from "./lib/social";
import { loadFirebaseProgress } from "./lib/firestoreWorkouts";
import { confirmAction, notify, reportError } from "./lib/feedback";
import "./community.css";

const kindLabels = {
  training: "Entraînement",
  record: "Record",
  nutrition: "Nutrition",
  note: "Discussion",
};
const sportOptions = [
  "Musculation",
  "Calisthénie",
  "CrossFit",
  "Fitness",
  "Running",
  "Cyclisme",
  "Football",
  "Basketball",
  "Boxe",
  "Arts martiaux",
  "Natation",
  "Yoga",
  "Haltérophilie",
  "Powerlifting",
  "Hyrox",
  "Autre",
];
const kindIcons = {
  training: Dumbbell,
  record: TrendingUp,
  nutrition: Utensils,
  note: MessageCircle,
};
const postDate = (post: SocialPost) => {
  const date = post.created_at?.toDate?.();
  if (!date) return "À l’instant";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};
const localDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const scoreLevel = (points: number): WeeklyScore["level"] =>
  points >= 1800
    ? "Platine"
    : points >= 1000
      ? "Or"
      : points >= 500
        ? "Argent"
        : "Bronze";
const challenges = [
  {
    id: "week-3",
    title: "3 séances cette semaine",
    description: "Réalisez trois séances entre lundi et dimanche.",
    target: 3,
    unit: "séances",
    icon: CalendarDays,
  },
  {
    id: "month-12",
    title: "12 séances ce mois-ci",
    description: "Construisez une régularité durable sur le mois.",
    target: 12,
    unit: "séances",
    icon: Trophy,
  },
  {
    id: "sets-100",
    title: "100 séries ce mois-ci",
    description: "Cumulez cent séries validées, à votre rythme.",
    target: 100,
    unit: "séries",
    icon: Medal,
  },
  {
    id: "minutes-300",
    title: "300 minutes actives",
    description: "Cumulez cinq heures d’entraînement ce mois-ci.",
    target: 300,
    unit: "minutes",
    icon: TimerReset,
  },
] as const;
function PostCaption({ author, text }: { author: string; text: string }) {
  const paragraph = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [long, setLong] = useState(false);
  useEffect(() => {
    const node = paragraph.current;
    if (!node || expanded) return;
    const measure = () => setLong(node.scrollHeight > node.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [author, text, expanded]);
  return (
    <div className="social-post-content">
      <p ref={paragraph} className={expanded ? "" : "preview"}><b>{author}</b>{" "}{text}</p>
      {long && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? "moins" : "plus"}
      </button>}
    </div>
  );
}

export function Community({
  draft,
  clearDraft,
  messages,
}: {
  draft?: SharedSession;
  clearDraft: () => void;
  messages: () => void;
}) {
  const inbox = useInbox();
  const [athlete, showAthlete] = useState("");
  const [detail, showDetail] = useState("");
  const [compose, setCompose] = useState(Boolean(draft));
  const [audience,setAudience] = useState("Tous");
  const [fans,setFans] = useState(new Set<string>());
  useEffect(()=>{
    if(!inbox.userId)return;
    return listenSocial(socialQuery(socialCollection(socialDb,"social_follows"),socialWhere("following_id","==",inbox.userId)),snap=>setFans(new Set(snap.docs.map(d=>String(d.data().follower_id)))),reportError)
  },[inbox.userId]);
  const [mode, setMode] = useState<FeedMode>("Pour toi");
  const [pendingLikes, setPendingLikes] = useState(new Set<string>());
  const [loading, setLoading] = useState(!!firebaseAuth.currentUser);
  const [failed, setFailed] = useState(false);
  const user = firebaseAuth.currentUser;
  const [tab, setTab] = useState<"feed" | "discover" | "challenges">("feed");
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [following, setFollowing] = useState<Map<string, string>>(new Map());
  const [likes, setLikes] = useState<Map<string, string>>(new Map());
  const [savedPosts, setSavedPosts] = useState<Set<string>>(
    () =>
      new Set(JSON.parse(localStorage.getItem("repflow:saved-posts") || "[]")),
  );
  const [blocks, setBlocks] = useState<Map<string, string>>(new Map());
  const [participations, setParticipations] = useState<ChallengeParticipant[]>(
    [],
  );
  const [leaderboards, setLeaderboards] = useState<
    Record<string, ChallengeParticipant[]>
  >({});
  const [weeklyScores, setWeeklyScores] = useState<WeeklyScore[]>([]);
  const [myWeeklyScore, setMyWeeklyScore] = useState<WeeklyScore | null>(null);
  const [query, setQuery] = useState("");
  const [sportFilter, setSportFilter] = useState("Tous");
  const [postText, setPostText] = useState(draft ? "Séance terminée !" : "");
  const [postImage, setPostImage] = useState<File | null>(null);
  const [postImagePreview, setPostImagePreview] = useState("");
  const [flowType, setFlowType] = useState<FlowType>("classic");
  const [linked, link] = useState<SharedSession>();
  const [videoError, setVideoError] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploadPercent, setUploadPercent] = useState(0);
  const video = postImage?.type === "video/mp4";
  const attached = draft || (video ? linked : undefined);
  const needsLink = video && (flowType === "session" || flowType === "exercise");
  const [kind, setKind] = useState<SocialPost["kind"]>("training");
  const [busy, setBusy] = useState(false);
  const missingLink = needsLink && !validSession(attached);
  const canPublish = !busy && (video ? !videoError && !missingLink : !!postText.trim());
  const [editingProfile, setEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    display_name: user?.displayName || "",
    bio: "",
    sport: "Musculation",
    level: "Intermédiaire",
    goal: "Progression",
    avatar_url: user?.photoURL || "",
    enabled: true,
  });
  useEffect(() => {
    if (!user) return;
    return subscribeToFeed(user.uid, {
      posts: setPosts,
      profiles: setProfiles,
      likes: setLikes,
      following: setFollowing,
      error: reportError,
    });
  }, [user?.uid]);
  const refresh = async () => {
    if (!user) return;
    const [
      me,
      nextBlocks,
      joined,
      workoutLogs,
      ...boards
    ] = await Promise.all([
      loadPublicProfile(user.uid),
      loadBlocks(user.uid),
      loadMyChallengeParticipations(user.uid),
      loadFirebaseProgress(user.uid),
      ...challenges.map((challenge) => loadChallengeParticipants(challenge.id)),
    ]);
    setProfile(me);
    setBlocks(nextBlocks);
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const weekly = workoutLogs.filter(
      (log) =>
        log.completed_at && new Date(String(log.completed_at)) >= weekStart,
    );
    const monthly = workoutLogs.filter(
      (log) =>
        log.completed_at && new Date(String(log.completed_at)) >= monthStart,
    );
    const progressById: Record<string, number> = {
      "week-3": weekly.length,
      "month-12": monthly.length,
      "sets-100": monthly.reduce(
        (sum, log) => sum + (log.set_logs?.length ?? 0),
        0,
      ),
      "minutes-300": Math.round(
        monthly.reduce((sum, log) => sum + (log.duration_seconds || 0), 0) / 60,
      ),
    };
    const synced = joined.map((item) => ({
      ...item,
      progress: progressById[item.challenge_id] ?? 0,
    }));
    setParticipations(synced);
    await Promise.all(
      synced
        .filter((item, index) => item.progress !== joined[index].progress)
        .map((item) => updateChallengeProgress(item.id, item.progress)),
    );
    setLeaderboards(
      Object.fromEntries(
        challenges.map((challenge, index) => [
          challenge.id,
          (boards[index] ?? [])
            .map((item) =>
              item.user_id === user.uid
                ? { ...item, progress: progressById[challenge.id] ?? 0 }
                : item,
            )
            .sort((a, b) => b.progress - a.progress),
        ]),
      ),
    );
    const daily = new Map<
      string,
      { sessions: number; minutes: number; sets: number }
    >();
    weekly.forEach((log) => {
      const date = new Date(String(log.completed_at));
      const key = localDateKey(date);
      const current = daily.get(key) ?? { sessions: 0, minutes: 0, sets: 0 };
      current.sessions += 1;
      current.minutes += Math.round((log.duration_seconds || 0) / 60);
      current.sets += log.set_logs?.length ?? 0;
      daily.set(key, current);
    });
    const weeklyMinutes = [...daily.values()].reduce(
      (sum, day) => sum + day.minutes,
      0,
    );
    const weeklySets = [...daily.values()].reduce(
      (sum, day) => sum + day.sets,
      0,
    );
    const completedChallenges = synced.filter(
      (item) => item.progress >= item.target,
    ).length;
    const activityPoints = [...daily.values()].reduce(
      (sum, day) =>
        sum +
        Math.min(day.sessions, 2) * 100 +
        Math.floor(Math.min(day.minutes, 120) / 30) * 30 +
        Math.min(50, Math.floor(day.sets / 5) * 5),
      0,
    );
    const points =
      activityPoints +
      completedChallenges * 300 +
      (weekly.length >= 3 ? 150 : 0);
    const weekId = localDateKey(weekStart);
    const weeklyScorePayload = {
      display_name: me?.display_name || user.displayName || "Membre Repflow",
      avatar_url: me?.avatar_url || user.photoURL || "",
      sport: me?.sport || "Musculation",
      week_id: weekId,
      points,
      workouts: weekly.length,
      minutes: weeklyMinutes,
      sets: weeklySets,
      completed_challenges: completedChallenges,
      level: scoreLevel(points),
      enabled: Boolean(me?.enabled),
    } as const;
    setMyWeeklyScore({
      id: `${weekId}_${user.uid}`,
      user_id: user.uid,
      ...weeklyScorePayload,
    });
    try {
      await saveWeeklyScore(user.uid, weeklyScorePayload);
      setWeeklyScores(await loadWeeklyScores(weekId));
    } catch {
      setWeeklyScores([]);
    }
    if (me)
      setProfileForm({
        display_name: me.display_name,
        bio: me.bio,
        sport: me.sport,
        level: me.level,
        goal: me.goal,
        avatar_url: me.avatar_url,
        enabled: me.enabled,
      });
  };
  useEffect(() => {
    void refresh()
      .catch((e) => {
        setFailed(true);
        reportError(e);
      })
      .finally(() => setLoading(false));
  }, [user?.uid]);
  const visibleProfiles = useMemo(
    () =>
      profiles.filter(
        (p) =>
          p.user_id !== user?.uid &&
          !blocks.has(p.user_id) &&
          [p.display_name, p.sport, p.level, p.goal]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [profiles, query, blocks, user?.uid],
  );
  const visiblePosts = useMemo(
    () =>
      orderFeed(
        posts
          .filter(
            (p) =>
              !blocks.has(p.author_id) &&
              profiles.some(
                (profile) => profile.user_id === p.author_id && profile.enabled,
              ),
          )
          .filter((post) => {
            if (sportFilter === "Tous") return true;
            const author = profiles.find(
              (item) => item.user_id === post.author_id,
            );
            return (
              (post.sport || author?.sport || "Musculation") === sportFilter
            );
          }),
        mode,
        following,
        profile?.sport,
        user?.uid,
      ),
    [
      posts,
      blocks,
      profiles,
      sportFilter,
      mode,
      following,
      profile?.sport,
      user?.uid,
    ],
  );
  const members=visibleProfiles.filter(p=>audience==="Tous"||(audience==="Abonnés"?fans:following).has(p.user_id));
  const saveProfile = async () => {
    if (!user || !profileForm.display_name.trim()) return;
    setBusy(true);
    try {
      await savePublicProfile(user.uid, profileForm);
      await refresh();
      setEditingProfile(false);
      notify(
        profileForm.enabled
          ? "Profil public enregistré"
          : "Profil public désactivé",
      );
    } catch (e) {
      reportError(e);
    } finally {
      setBusy(false);
    }
  };
  const publish = async () => {
    if (!user || !profile?.enabled || !canPublish) return;
    setUploadPercent(0);
    setUploadError("");
    setBusy(true);
    try {
      if ((attached || needsLink) && !validSession(attached))
        return notify(
          "Cette séance ne peut pas être partagée. Retirez-la ou vérifiez les séries.",
        );
      await createSocialPost(
        user.uid,
        profile,
        video ? flowType === "nutrition" ? "nutrition" : attached ? "training" : "note" : kind,
        postText,
        postImage,
        attached,
        video ? flowType : undefined,
        setUploadPercent,
      );
      clearDraft();
      setCompose(false);
      setMode("Pour toi");
      setSportFilter("Tous");
      setPostText("");
      setPostImage(null);
      link(undefined);
      if (postImagePreview) URL.revokeObjectURL(postImagePreview);
      setPostImagePreview("");
      notify("Publication ajoutée au fil");
      void refresh().catch(reportError);
    } catch (e) {
      if (video) {
        const code = (e as {code?: string})?.code;
        setUploadError(code === "storage/unauthorized" || code === "permission-denied"
          ? "Publication refusée. Vérifie que ton profil public est actif et reconnecte-toi."
          : "Envoi interrompu. Vérifie ta connexion puis appuie sur Réessayer.");
      } else reportError(e);
    } finally {
      setBusy(false);
    }
  };
  const choosePostImage = (file?: File) => {
    if (!file) return;
    if (/\.(mp4|m4v)$/i.test(file.name) && ["", "application/octet-stream", "video/x-m4v"].includes(file.type))
      file = new File([file], file.name, {type:"video/mp4"});
    if (file.type === "video/mp4") {
      if (!file.size || file.size >= 30 * 1024 * 1024) return notify("Choisissez un MP4 de moins de 30 Mo");
    } else if (!file.type.startsWith("image/")) return notify("Choisissez une image ou un MP4");
    else if (file.size >= 8 * 1024 * 1024)
      return notify("L’image doit faire moins de 8 Mo");
    setVideoError("");
    setUploadError("");
    link(undefined);
    setFlowType(draft ? "session" : "classic");
    if (postImagePreview) URL.revokeObjectURL(postImagePreview);
    setPostImage(file);
    setPostImagePreview(URL.createObjectURL(file));
  };
  const toggleFollow = async (target: string) => {
    if (!user) return;
    const id = following.get(target);
    if (id) await unfollowUser(id);
    else await followUser(user.uid, target);
  };
  const lastTap = useRef<{ id: string; time: number; x: number; y: number } | null>(null);
  const [photoId, setPhotoId] = useState<string | null>(null);
  const [playingClip, setPlayingClip] = useState("");
  const previewRatios = useRef(new Map<string, number>());
  const trackPreview = useMemo(() => (id: string, ratio: number) => {
    const ratios = previewRatios.current;
    if (ratio >= .45) ratios.set(id, ratio);
    else ratios.delete(id);
    let best = "";
    for (const [key, value] of ratios)
      if (value > (ratios.get(best) ?? 0)) best = key;
    setPlayingClip(best);
  }, []);
  const [subscriptions, filterFlow] = useState(false);
  const [showPlan, viewPlan] = useState(false);
  const swipe = useRef<number | null>(null);
  const clips = orderFeed(posts.filter(p => isFlow(p) && !blocks.has(p.author_id)
    && profiles.some(person => person.user_id === p.author_id && person.enabled)),
    "Pour toi", following, profile?.sport, user?.uid);
  const playlist = subscriptions ? clips.filter(p=>following.has(p.author_id)) : clips;
  const index = playlist.findIndex(p=>p.id === photoId);
  const photo = posts.find(p => p.id === photoId && (p.image_url || isFlow(p)) && !blocks.has(p.author_id)
    && profiles.some(person => person.user_id === p.author_id && person.enabled));
  function moveClip(step: number) {
    cancelTap();
    const next = playlist[index + step];
    if (next) { viewPlan(false); setPhotoId(next.id); }
  }
  const openTimer = useRef<number>();
  function cancelTap() {
    window.clearTimeout(openTimer.current);
    lastTap.current = null;
  }
  useEffect(() => {
    window.addEventListener("scroll", cancelTap, true);
    return () => {
      window.removeEventListener("scroll", cancelTap, true);
      cancelTap();
    };
  }, []);
  const toggleLike = async (postId: string) => {
    if (!user || pendingLikes.has(postId)) return;
    setPendingLikes((v) => new Set(v).add(postId));
    try {
      const id = likes.get(postId);
      if (id) await unlikePost(id);
      else await likePost(user.uid, postId);
    } catch (error) {
      reportError(error);
    } finally {
      setPendingLikes((v) => {
        const n = new Set(v);
        n.delete(postId);
        return n;
      });
    }
  };
  function tapPost(event: React.PointerEvent<HTMLElement>, id: string) {
    const previous = lastTap.current;
    cancelTap();
    const target = event.target as Element;
    const preview = target.closest(".flow-expand");
    if (!event.isPrimary || event.button !== 0 ||
        (!preview && (target.closest("button, a, input, textarea, summary, .flow-plan") ||
        !target.closest(".social-post-visual, .feed-session, .post-photo-viewer > img, .flow-stage video")))) return;
    const { clientX: x, clientY: y, timeStamp: time } = event;
    if (!previous || previous.id !== id || time - previous.time > 320 ||
        Math.hypot(x - previous.x, y - previous.y) > 36) {
      lastTap.current = { id, time, x, y };
      const image = target.closest(".social-post-visual")?.querySelector("img");
      if (preview) {
        openTimer.current = window.setTimeout(() => {
          lastTap.current = null;
          if (preview.isConnected) { filterFlow(false); setPhotoId(id); }
        }, 320);
      }
      if (target instanceof HTMLVideoElement) {
        openTimer.current = window.setTimeout(() => {
          lastTap.current = null;
          if (target.isConnected) target.dispatchEvent(new Event("flow-toggle"));
        }, 320);
      }
      if (image) {
        openTimer.current = window.setTimeout(() => {
          lastTap.current = null;
          if (image.isConnected) setPhotoId(id);
        }, 320);
      }
      return;
    }
    if (!user || pendingLikes.has(id)) return;
    void toggleLike(id);
    const heart = event.currentTarget.querySelector<HTMLElement>(".tap-heart");
    if (!heart) return;
    heart.classList.toggle("removing", likes.has(id));
    const bounds = event.currentTarget.getBoundingClientRect();
    heart.style.left = Math.max(40, Math.min(bounds.width - 40, x - bounds.left)) + "px";
    heart.style.top = (y - bounds.top) + "px";
    heart.getAnimations().forEach(animation => animation.cancel());
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    heart.animate(reduced ? [{ opacity: 1 }, { opacity: 1 }] : [
      { opacity: 0, transform: "scale(.55)" },
      { opacity: 1, transform: "scale(1.12)", offset: .24 },
      { opacity: 1, transform: "scale(1)", offset: .68 },
      { opacity: 0, transform: "scale(.94)" },
    ], { duration: reduced ? 280 : 580, easing: "ease-out" });
  }
  const block = async (target: string) => {
    if (
      !user ||
      !(await confirmAction(
        "Bloquer ce membre ? Ses publications ne seront plus affichées.",
        "Bloquer",
      ))
    )
      return;
    const id = await blockUser(user.uid, target);
    setBlocks((v) => new Map(v).set(target, id));
    notify("Membre bloqué");
  };
  const report = async (post: SocialPost) => {
    if (!user) return;
    const reason = window.prompt("Pourquoi signalez-vous cette publication ?");
    if (!reason?.trim()) return;
    await reportPost(user.uid, post, reason.trim());
    notify("Signalement envoyé");
  };
  const sharePost = async (post: SocialPost) => {
    const text = `${post.author_name} sur Repflow — ${post.text}`;
    if (navigator.share) await navigator.share({ title: "Repflow", text });
    else {
      await navigator.clipboard.writeText(text);
      notify("Publication copiée");
    }
  };
  const toggleSavedPost = (postId: string) => {
    setSavedPosts((current) => {
      const next = new Set(current);
      if (next.has(postId)) next.delete(postId);
      else next.add(postId);
      localStorage.setItem("repflow:saved-posts", JSON.stringify([...next]));
      return next;
    });
  };
  const join = async (challenge: (typeof challenges)[number]) => {
    if (!user || !profile?.enabled) {
      setEditingProfile(true);
      notify("Activez votre profil public pour participer.");
      return;
    }
    try {
      await joinChallenge(
        user.uid,
        profile.display_name,
        challenge.id,
        challenge.target,
      );
      await refresh();
      notify("Défi rejoint");
    } catch (error) {
      reportError(error);
    }
  };
  const leave = async (participant: ChallengeParticipant) => {
    if (
      !(await confirmAction(
        "Quitter ce défi ? Votre progression ne sera plus affichée.",
        "Quitter",
      ))
    )
      return;
    try {
      await leaveChallenge(participant.id);
      await refresh();
      notify("Défi quitté");
    } catch (error) {
      reportError(error);
    }
  };
  const own = !!athlete && athlete === user?.uid;
  const person = own ? profile : profiles.find(p=>p.user_id===athlete && !blocks.has(athlete));
  const grid = posts.filter(p=>p.author_id===athlete).sort((a,b)=>
    (b.created_at?.toDate?.().getTime()||0)-(a.created_at?.toDate?.().getTime()||0));
  const list = (label:string) => {
    setAudience(label); setQuery(""); showAthlete(""); setTab("discover");
  };
  const nested = !!(detail || athlete || editingProfile || compose || tab !== "feed");
  function back() {
    if (editingProfile) setEditingProfile(false);
    else if (detail) showDetail("");
    else if (athlete) showAthlete("");
    else if (tab!=="feed") setTab("feed");
    else if (compose) setCompose(false);
    else setTab("feed");
  }
  useEffect(()=>{window.scrollTo(0,0);},[tab,athlete,detail,editingProfile,compose]);
  const ranked = weeklyScores.filter(score =>
    !blocks.has(score.user_id) && profiles.some(p => p.user_id === score.user_id && p.enabled));
  const myWeeklyRank = ranked.findIndex(score => score.user_id === user?.uid) + 1;
  const nextLevel = !myWeeklyScore
    ? { name: "Argent", target: 500 }
    : myWeeklyScore.points < 500
      ? { name: "Argent", target: 500 }
      : myWeeklyScore.points < 1000
        ? { name: "Or", target: 1000 }
        : myWeeklyScore.points < 1800
          ? { name: "Platine", target: 1800 }
          : null;
  return (
    <div className={"page social-page"+(detail?" rf-detail":"")}>
      <Dialog.Root open={!!photo} onOpenChange={open => { if (!open) { cancelTap(); viewPlan(false); setPhotoId(null); } }}>
        <Dialog.Portal>
          <Dialog.Overlay className="post-photo-shade" />
          <Dialog.Content className="post-photo-viewer" aria-describedby={undefined}
            onPointerUp={event => photo && tapPost(event, photo.id)} onPointerCancel={cancelTap}>
            <Dialog.Title className="post-photo-title">Publication de {photo?.author_name}</Dialog.Title>
            {photo && <>
              {isFlow(photo) && photo.flow ? <div className="flow-stage" key={photo.id}
                onPointerDown={e=>{swipe.current = e.target instanceof HTMLVideoElement ? e.clientY : null;}}
                onPointerUp={e=>{
                  if (swipe.current !== null && Math.abs(e.clientY - swipe.current) > 48) {
                    e.stopPropagation(); moveClip(e.clientY < swipe.current ? 1 : -1);
                  }
                  swipe.current = null;
                }}>
                <FlowPlayer post={photo} paused={showPlan}/>
                <nav>
                  {[false,true].map(sub=><button key={String(sub)} aria-pressed={subscriptions===sub} onClick={()=>{
                    const first = clips.find(p=>!sub || following.has(p.author_id));
                    if (!first) return notify("Aucune vidéo dans vos abonnements");
                    filterFlow(sub); viewPlan(false); setPhotoId(first.id);
                  }}>{sub ? "Abonnements" : "Pour toi"}</button>)}
                </nav>
                <div className="flow-caption">
                  <small>FLOW · {flowNames[photo.flow]}</small>
                  <strong>{photo.author_name}</strong>
                  <p>{photo.text}</p>
                  {validSession(photo.session) && <button onClick={()=>viewPlan(true)}>
                    {photo.flow === "exercise" ? "Voir l’exercice" : "Voir la séance"} · {photo.session.title}
                  </button>}
                </div>
                {showPlan && validSession(photo.session) && <div className="flow-plan">
                  <button onClick={()=>viewPlan(false)}>Retour à la vidéo</button>
                  {photo.flow === "exercise" && photo.session.exercises.length === 1 && user ?
                    <ExerciseSave session={photo.session} uid={user.uid}/> :
                    <SessionPost session={photo.session} copyFor={photo.author_id !== user?.uid ? user?.uid : undefined}/>}
                </div>}
              </div> : <img src={photo.image_url || undefined} alt={`Publication de ${photo.author_name}`} />}
              <span className="tap-heart" aria-hidden="true"><Heart fill="currentColor" /></span>
              <div className="photo-actions" role="group" aria-label="Actions de la publication">
                <button disabled={pendingLikes.has(photo.id)} aria-pressed={likes.has(photo.id)}
                  aria-label={likes.has(photo.id) ? "Retirer mon J’aime" : "J’aime"}
                  onClick={() => void toggleLike(photo.id)}>
                  <Heart fill={likes.has(photo.id) ? "currentColor" : "none"} />
                  {photo.like_count || 0}
                </button>
                {user && <Discussion key={photo.id} fullscreen uid={user.uid} postId={photo.id} owner={photo.author_id}
                  profile={profile} profiles={profiles} blocks={blocks} />}
                <button aria-label="Partager" onClick={() => void sharePost(photo).catch(error => {
                  if (error?.name !== "AbortError") reportError(error);
                })}><Send /></button>
                <button className="photo-save" aria-label={savedPosts.has(photo.id) ? "Retirer des enregistrements" : "Enregistrer"}
                  aria-pressed={savedPosts.has(photo.id)} onClick={() => toggleSavedPost(photo.id)}>
                  <Bookmark fill={savedPosts.has(photo.id) ? "currentColor" : "none"} />
                </button>
                {isFlow(photo) && playlist.length > 1 && <>
                  <button aria-label="Vidéo précédente" disabled={index<=0} onClick={()=>moveClip(-1)}><ChevronUp/></button>
                  <button aria-label="Vidéo suivante" disabled={index>=playlist.length-1} onClick={()=>moveClip(1)}><ChevronDown/></button>
                </>}
              </div>
            </>}
            <Dialog.Close data-repflow-back aria-label="Fermer"><X /></Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <header className="rf-header">
        {nested ? <button data-repflow-back aria-label="Retour" onClick={back}><ArrowLeft/></button> : <MobileBack/>}
        <h1>{editingProfile?"Modifier le profil":detail?"Publication":athlete?person?.display_name || "Profil":tab==="discover"?"Sportifs":tab==="challenges"?"Défis":"Communauté"}</h1>
        {!nested && <button aria-label="Publier" onClick={()=>profile?.enabled?setCompose(true):setEditingProfile(true)}><Plus/></button>}
        <button aria-label="Messages" onClick={messages}><Send size={21}/>{inbox.unread.length>0&&<i/>}</button>
      </header>
      {(editingProfile || (!loading && !profile?.enabled && !athlete && tab==="feed")) && (
        <section className="public-profile-editor">
          <div>
            <h2>
              {profile ? "Gérer mon profil public" : "Créer mon profil public"}
            </h2>
            <p>
              Seules les informations ci-dessous seront visibles. Poids,
              nutrition et performances restent privés.
            </p>
          </div>
          <div className="public-profile-grid">
            <label>
              Pseudo unique
              <input
                maxLength={60}
                value={profileForm.display_name}
                onChange={(e) =>
                  setProfileForm({
                    ...profileForm,
                    display_name: e.target.value,
                  })
                }
              />
            </label>
            <label>
              Discipline
              <select
                value={profileForm.sport}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, sport: e.target.value })
                }
              >
                {sportOptions.map((sport) => (
                  <option key={sport}>{sport}</option>
                ))}
              </select>
            </label>
            <label>
              Niveau
              <select
                value={profileForm.level}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, level: e.target.value })
                }
              >
                <option>Débutant</option>
                <option>Intermédiaire</option>
                <option>Confirmé</option>
                <option>Coach</option>
              </select>
            </label>
            <label>
              Objectif
              <input
                value={profileForm.goal}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, goal: e.target.value })
                }
              />
            </label>
            <label className="wide">
              Bio
              <textarea
                value={profileForm.bio}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, bio: e.target.value })
                }
                placeholder="Présentez votre pratique sans information sensible."
              />
            </label>
            <label className="public-toggle wide">
              <input
                type="checkbox"
                checked={profileForm.enabled}
                onChange={(e) =>
                  setProfileForm({ ...profileForm, enabled: e.target.checked })
                }
              />
              <span>Rendre mon profil visible dans Découvrir</span>
            </label>
          </div>
          <button
            className="primary"
            disabled={busy}
            onClick={() => void saveProfile()}
          >
            {busy ? "Enregistrement…" : "Enregistrer mon profil public"}
          </button>
        </section>
      )}
      {!athlete && !editingProfile && <nav className="social-tabs">

        <button
          className={tab === "feed" ? "active" : ""}
          onClick={() => setTab("feed")}
        >
          <MessageCircle />
          Fil
        </button>
        <button
          className={tab === "discover" ? "active" : ""}
          onClick={() => list("Tous")}
        >
          <UsersRound />
          Découvrir
        </button>
        <button
          className={tab === "challenges" ? "active" : ""}
          onClick={() => setTab("challenges")}
        >
          <Trophy />
          Défis
        </button>
        <button onClick={()=>profile?.enabled ? showAthlete(profile.user_id) : setEditingProfile(true)}><UserRound/>Profil</button>
      </nav>}
      {athlete && !detail && !editingProfile && (person?.enabled ?
        <section className="rf-profile">
          <div className="rf-stats">
            <Portrait person={person}/>
            <span><b>{grid.length}</b>Publications</span>
            {own && <>
              <button onClick={()=>list("Abonnés")}><b>{fans.size}</b>Abonnés</button>
              <button onClick={()=>list("Abonnements")}><b>{following.size}</b>Abonnements</button>
            </>}
          </div>
          <strong>{person.sport} · {person.level}</strong>
          <p>{person.bio || person.goal}</p>
          <div className="rf-actions">
            {own ? <>
              <button onClick={()=>setEditingProfile(true)}>Modifier le profil</button>
              <button onClick={async()=>{
                const text="Retrouve "+person.display_name+" sur Repflow · "+person.sport;
                try {if(navigator.share) await navigator.share({text});
                else {await navigator.clipboard.writeText(text);notify("Profil copié");}}
                catch(e){if((e as Error).name!=="AbortError")reportError(e);}
              }}>Partager le profil</button>
            </> : <>
              <button onClick={()=>void toggleFollow(athlete).catch(reportError)}>{following.has(athlete)?"Ne plus suivre":"Suivre"}</button>
              <button onClick={()=>inbox.open(athlete)}>Message</button>
            </>}
          </div>
          <h2><Grid3X3 size={18}/> Publications</h2>
          <div className="rf-grid">{grid.map(p=><button key={p.id} onClick={()=>showDetail(p.id)}>
            {isFlow(p)?<><Play/><span>Flow</span></>:p.image_url?<img src={p.image_url} alt={p.text} loading="lazy"/>:<><small>{kindLabels[p.kind]}</small><span>{p.text}</span></>}
          </button>)}</div>
          {!grid.length && <p>Aucune publication pour le moment.</p>}
        </section> : <p>Profil indisponible.</p>)}
      {!editingProfile && (detail || (!athlete && tab === "feed")) && (

        <>
          {!detail && profile?.enabled && <Stories key={profile.user_id} me={profile} contacts={profiles.filter(p=>following.has(p.user_id)&&!blocks.has(p.user_id)&&p.user_id!==profile.user_id)}/>}
          <div
            className="social-mobile-sports"
            aria-label="Filtrer par discipline"
          >
            {["Tous", ...sportOptions.slice(0, 7)].map((sport) => (
              <button
                className={sportFilter === sport ? "active" : ""}
                onClick={() => setSportFilter(sport)}
                key={sport}
              >
                {sport}
              </button>
            ))}
          </div>
          <div className="social-layout">
            <aside className="social-sport-rail">
              <header>
                <span>DISCIPLINES</span>
                <button onClick={() => setSportFilter("Tous")}>
                  Tout voir
                </button>
              </header>
              <div>
                {["Tous", ...sportOptions.slice(0, 6)].map((sport) => {
                  const count =
                    sport === "Tous"
                      ? posts.length
                      : posts.filter((post) => {
                          const author = profiles.find(
                            (item) => item.user_id === post.author_id,
                          );
                          return (post.sport || author?.sport) === sport;
                        }).length;
                  return (
                    <button
                      className={sportFilter === sport ? "active" : ""}
                      onClick={() => setSportFilter(sport)}
                      key={sport}
                    >
                      <span>
                        <Dumbbell />
                      </span>
                      <div>
                        <b>{sport}</b>
                        <small>
                          {count} publication{count > 1 ? "s" : ""}
                        </small>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>
            <div className="social-feed-column">
              <div
                className="feed-modes"
                role="group"
                aria-label="Ordre du fil"
              >
                <button onClick={()=>{filterFlow(false); if (clips.length) setPhotoId(clips[0].id);
                  else {if (profile?.enabled) setCompose(true); else setEditingProfile(true);
                    notify("Publiez le premier Flow avec le bouton Média");}}}>Flow</button>
                {(["Pour toi", "Abonnements", "Populaires"] as FeedMode[]).map(
                  (label) => (
                    <button
                      key={label}
                      aria-pressed={mode === label}
                      onClick={() => setMode(label)}
                    >
                      {label}
                    </button>
                  ),
                )}
              </div>
              {loading ? (
                <p>Chargement du fil…</p>
              ) : failed ? (
                <p>Chargement impossible. Actualisez la page.</p>
              ) : profile?.enabled ? (!detail && compose &&
                <section className="post-composer">
                  <div className="avatar">
                    {user?.photoURL || profile.avatar_url ? (
                      <img className="account-photo" src={user?.photoURL || profile.avatar_url} alt="" />
                    ) : profile.display_name.slice(0, 2).toUpperCase()}
                  </div>
                  <textarea
                    value={postText}
                    onChange={(e) => setPostText(e.target.value)}
                    maxLength={800}
                    disabled={busy}
                    placeholder={video ? "Légende facultative…" : "Partagez une séance, un record ou un conseil…"}
                  />
                  {draft && (
                    <div className="feed-draft">
                      <p>
                        Aperçu privé. En publiant, vous partagez le titre, la
                        durée, les exercices, les temps de repos et les séries
                        réalisées avec les membres de RepFlow. Ils pourront
                        copier la séance.
                      </p>
                      <SessionPost session={draft} />
                      <button
                        className="secondary"
                        onClick={() => {
                          clearDraft();
                          setPostText("");
                        }}
                      >
                        Retirer la séance
                      </button>
                    </div>
                  )}
                  {video && user && <div className="flow-picker">
                    <label>Type de Flow
                      <select disabled={!!draft || busy} value={flowType} onChange={e=>{link(undefined);setFlowType(e.target.value as FlowType);}}>
                        {Object.entries(flowNames).map(([v,label])=><option key={v} value={v}>{label}</option>)}
                      </select>
                    </label>
                    {!draft && needsLink && <FlowPicker key={flowType} uid={user.uid} type={flowType} select={link}/>}
                    {linked && validSession(linked) && <SessionPost session={linked}/>}
                  </div>}
                  {postImagePreview && (
                    <div className="post-image-preview">
                      {video ? <video key={postImagePreview} src={postImagePreview} controls playsInline muted preload="metadata"
                        onLoadedData={e=>setVideoError(e.currentTarget.videoWidth ? "" : "Ce fichier ne contient pas d’image vidéo.")}
                        onError={()=>setVideoError("Vidéo illisible sur cet appareil. Choisis un MP4 H.264.")}/> : <img src={postImagePreview} alt="Aperçu" />}
                      <button
                        disabled={busy}
                        onClick={() => {
                          URL.revokeObjectURL(postImagePreview);
                          setPostImage(null);
                          setPostImagePreview("");
                        }}
                        aria-label="Retirer le média"
                      >
                        <X />
                      </button>
                    </div>
                  )}
                  {video && <div className="flow-upload-status" aria-live="polite">
                    {busy ? <>
                      <progress value={uploadPercent} max={100} aria-label="Envoi de la vidéo"/>
                      {uploadPercent === 100 ? "Publication en cours…" : `Envoi de la vidéo · ${uploadPercent} %`}
                    </> : videoError || uploadError ? <span role="alert">{videoError || uploadError}</span>
                      : missingLink ? (flowType === "exercise" ? "Choisis un exercice pour publier." : "Choisis une séance valide pour publier.")
                      : "Légende facultative · Tu peux publier la vidéo seule."}
                  </div>}
                  <div className="post-composer-actions">
                    {!video && <select
                      disabled={!!draft}
                      value={kind}
                      onChange={(e) =>
                        setKind(e.target.value as SocialPost["kind"])
                      }
                    >
                      {Object.entries(kindLabels).map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                    </select>}
                    <label className="post-image-picker">
                      <ImagePlus />
                      <span>Média</span>
                      <input
                        type="file"
                        accept="image/*,video/mp4,.mp4,.m4v"
                        aria-label="Photo ou vidéo MP4 de moins de 30 Mo"
                        disabled={busy}
                        onChange={(event) => {
                          choosePostImage(event.target.files?.[0]);
                          event.target.value = "";
                        }}
                      />
                    </label>
                    <span>{postText.length}/800</span>
                    <button
                      className="primary"
                      disabled={!canPublish}
                      onClick={() => void publish()}
                    >
                      <Plus />
                      {busy ? "Envoi…" : video && uploadError ? "Réessayer" : "Publier"}
                    </button>
                  </div>
                </section>
              ) : (
                <section className="social-callout">
                  <ShieldCheck />
                  <div>
                    <b>Créez votre profil public pour publier</b>
                    <p>
                      Votre compte Repflow reste privé tant que vous ne
                      l’activez pas.
                    </p>
                  </div>
                  <button onClick={() => setEditingProfile(true)}>
                    Configurer
                  </button>
                </section>
              )}
              {loading || failed ? null : (detail ? person?.enabled && grid.some(p=>p.id===detail) : visiblePosts.length) ? (
                (detail ? grid.filter(p=>p.id===detail) : visiblePosts).map((post) => {
                  const PostIcon = kindIcons[post.kind];
                  const authorProfile = profiles.find(
                    (item) => item.user_id === post.author_id,
                  );
                  return (
                    <article
                      className={`social-post social-post-${post.kind}`}
                      key={post.id}
                      onPointerUp={event => tapPost(event, post.id)}
                      onPointerCancel={cancelTap}
                    >
                      <header>
                        {post.author_avatar ? (
                          <img
                            className="avatar social-avatar-photo"
                            src={post.author_avatar}
                            alt=""
                          />
                        ) : (
                          <span className="avatar">
                            {post.author_name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                        <div>
                          <button className="rf-author" onClick={()=>{showDetail("");showAthlete(post.author_id);}}>{authorProfile?.display_name || post.author_name}</button>
                          <small>
                            {authorProfile?.sport || "Membre Repflow"} ·{" "}
                            {postDate(post)}
                          </small>
                        </div>
                        {post.author_id !== user?.uid && (
                          <button
                            className="social-follow-button"
                            aria-pressed={following.has(post.author_id)}
                            onClick={() => void toggleFollow(post.author_id).catch(reportError)}
                          >
                            {following.has(post.author_id) ? "Suivi" : "Suivre"}
                          </button>
                        )}
                        <PostActions
                          mine={post.author_id === user?.uid}
                          text={post.text}
                          share={() => sharePost(post)}
                          report={() => report(post)}
                          edit={async text => {
                            await editSocialPost(post.id, text);
                            notify("Publication modifiée");
                          }}
                          remove={async () => {
                            await deleteSocialPost(post.id);
                            if (detail === post.id) showDetail("");
                            if (savedPosts.has(post.id)) toggleSavedPost(post.id);
                            notify("Publication supprimée");
                          }}
                        />
                      </header>
                      {isFlow(post) && post.flow ? <FlowPreview post={post} visibility={trackPreview}
                        playing={!photo && playingClip === post.id}
                        open={()=>{filterFlow(false);setPhotoId(post.id);}}/> : validSession(post.session) && (
                        <SessionPost
                          session={post.session}
                          copyFor={
                            post.author_id !== user?.uid ? user?.uid : undefined
                          }
                        />
                      )}
                      {!isFlow(post) && (!validSession(post.session) || post.image_url) && (
                        <div
                          className={`social-post-visual ${post.image_url ? "has-image" : ""}`}
                          role={post.image_url ? "button" : undefined}
                          tabIndex={post.image_url ? 0 : undefined}
                          aria-label={post.image_url ? "Agrandir la photo de " + post.author_name : undefined}
                          onKeyDown={event => {
                            if (post.image_url && (event.key === "Enter" || event.key === " ")) {
                              event.preventDefault();
                              event.currentTarget.click();
                            }
                          }}
                          onClick={event => {
                            if (event.detail === 0 && post.image_url) {
                              cancelTap();
                              setPhotoId(post.id);
                            }
                          }}
                        >
                          {post.image_url && (
                            <img
                              className="social-post-image"
                              src={post.image_url}
                              alt={`Publication de ${post.author_name}`}
                              loading="lazy"
                            />
                          )}
                          <span className="social-post-kind">
                            <PostIcon />
                            {kindLabels[post.kind]}
                          </span>
                          <PostIcon className="social-post-watermark" />
                          <div>
                            <small>
                              {authorProfile?.goal || "Objectif personnel"}
                            </small>
                            <strong>
                              {post.kind === "record"
                                ? "Nouveau record"
                                : post.kind === "training"
                                  ? "Séance terminée"
                                  : post.kind === "nutrition"
                                    ? "Nutrition"
                                    : "La communauté"}
                            </strong>
                          </div>
                        </div>
                      )}
                      <span className="tap-heart" aria-hidden="true"><Heart fill="currentColor" /></span>
                      <div className="post-summary">
                      <PostCaption author={post.author_name} text={post.text} />
                      <div className="social-post-badges">
                        <span>
                          <Dumbbell />
                          {post.sport || authorProfile?.sport || "Musculation"}
                        </span>
                        <span>{kindLabels[post.kind]}</span>
                      </div>
                      <footer>
                        <button
                          disabled={pendingLikes.has(post.id)}
                          aria-label={likes.has(post.id) ? "Retirer mon J’aime" : "J’aime"}
                          aria-pressed={likes.has(post.id)}
                          className={likes.has(post.id) ? "active" : ""}
                          onClick={() => void toggleLike(post.id)}
                        >
                          <Heart fill={likes.has(post.id) ? "currentColor" : "none"} />
                          <span className="action-label">{likes.has(post.id) ? "Aimé" : "J’aime"}</span>
                          <span className="post-like-count">{post.like_count || 0}</span>
                        </button>
                        <button aria-label="Partager" onClick={() => void sharePost(post).catch(error => {
                          if (error?.name !== "AbortError") reportError(error);
                        })}>
                          <Send />
                          <span className="action-label">Partager</span>
                        </button>
                        <button
                          className={savedPosts.has(post.id) ? "saved" : ""}
                          aria-label={savedPosts.has(post.id) ? "Retirer des enregistrements" : "Enregistrer"}
                          aria-pressed={savedPosts.has(post.id)}
                          onClick={() => toggleSavedPost(post.id)}
                        >
                          <Bookmark
                            fill={
                              savedPosts.has(post.id) ? "currentColor" : "none"
                            }
                          />
                          <span className="action-label">{savedPosts.has(post.id)
                            ? "Enregistré"
                            : "Enregistrer"}</span>
                        </button>
                      </footer>
                      {user && (
                        <Discussion
                          uid={user.uid}
                          postId={post.id}
                          owner={post.author_id}
                          profile={profile}
                          profiles={profiles}
                          blocks={blocks}
                        />
                      )}
                      </div>
                    </article>
                  );
                })
              ) : (
                <div className="social-empty">
                  <UsersRound />
                  <b>Le fil est encore calme.</b>
                  <span>
                    {mode === "Abonnements"
                      ? "Suivez des sportifs dans Découvrir pour voir leurs publications."
                      : "Soyez le premier à partager une progression."}
                  </span>
                </div>
              )}
            </div>
            <aside className="social-right-rail">
              <section className="social-trending-challenges">
                <header>
                  <span>DÉFIS POPULAIRES</span>
                  <button onClick={() => setTab("challenges")}>
                    Voir tout
                  </button>
                </header>
                {challenges.slice(0, 2).map((challenge) => {
                  const ChallengeIcon = challenge.icon;
                  const joined = participations.find(
                    (item) => item.challenge_id === challenge.id,
                  );
                  const progress = joined?.progress ?? 0;
                  return (
                    <button
                      className="social-mini-challenge"
                      onClick={() => setTab("challenges")}
                      key={challenge.id}
                    >
                      <span>
                        <ChallengeIcon />
                      </span>
                      <div>
                        <b>{challenge.title}</b>
                        <small>
                          {Math.min(progress, challenge.target)}/
                          {challenge.target} {challenge.unit}
                        </small>
                        <i>
                          <em
                            style={{
                              width: `${Math.min(100, (progress / challenge.target) * 100)}%`,
                            }}
                          />
                        </i>
                      </div>
                    </button>
                  );
                })}
              </section>
              <section className="social-suggestions">
                <h3>Sportifs à découvrir</h3>
                {visibleProfiles.slice(0, 4).map((person) => (
                  <div key={person.id}>
                    {person.avatar_url ? (
                      <img
                        className="avatar social-avatar-photo"
                        src={person.avatar_url}
                        alt=""
                      />
                    ) : (
                      <span className="avatar">
                        {person.display_name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <p>
                      <b>{person.display_name}</b>
                      <small>
                        {person.sport} · {person.level}
                      </small>
                    </p>
                    <button className="social-follow-button" aria-pressed={following.has(person.user_id)} onClick={() => void toggleFollow(person.user_id).catch(reportError)}>
                      {following.has(person.user_id) ? "Suivi" : "Suivre"}
                    </button>
                  </div>
                ))}
              </section>
            </aside>
          </div>
        </>
      )}
      {!athlete && !editingProfile && tab === "discover" && (
        <section className="discover-members">
          <div className="discover-search">
            <Search />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nom, discipline, niveau ou objectif"
            />
          </div>
          <div className="dm-tabs">
            {["Tous","Abonnés","Abonnements"].map((label,i)=><button key={label} aria-pressed={audience===label} onClick={()=>setAudience(label)}>{label}{i===1?" "+fans.size:i===2?" "+following.size:""}</button>)}
          </div>
          <div className="member-discovery-grid">
            {!loading && !members.length && <p>{query ? "Aucun profil public trouvé pour cette recherche." : "Aucun sportif visible ici pour le moment."}</p>}
            {members.map((person) => (
              <article key={person.id}>
                {person.avatar_url ? (
                  <img
                    className="avatar large social-avatar-photo"
                    src={person.avatar_url}
                    alt=""
                  />
                ) : (
                  <span className="avatar large">
                    {person.display_name.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <h3><button className="rf-author" onClick={()=>showAthlete(person.user_id)}>{person.display_name}</button></h3>
                <small>
                  {person.sport} · {person.level}
                </small>
                <p>{person.bio || person.goal}</p>
                <div>
                  <button
                    className="primary"
                    onClick={() => void toggleFollow(person.user_id).catch(reportError)}
                  >
                    <UserPlus />
                    {following.has(person.user_id)
                      ? "Ne plus suivre"
                      : "Suivre"}
                  </button>
                  <button
                    className="secondary"
                    onClick={()=>inbox.open(person.user_id)}>
                    <MessageCircle /> Message
                  </button>
                  <button className="secondary" aria-label="Bloquer ce membre" onClick={() => void block(person.user_id)}
                  >
                    <Ban />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      {!athlete && !editingProfile && tab === "challenges" && (
        <section className="challenges-page">
          <div className="challenge-intro">
            <div>
              <span className="eyebrow">DÉFIS REPFLOW</span>
              <h2>Un objectif commun, à votre rythme.</h2>
              <p>
                Votre progression se met à jour depuis vos séances terminées.
                Vous choisissez les défis auxquels vous participez.
              </p>
            </div>
            <ShieldCheck />
          </div>
          <section className="weekly-ranking-overview">
            <div className="weekly-my-rank">
              <span
                className={`rank-medal rank-${(myWeeklyScore?.level ?? "Bronze").toLowerCase()}`}
              >
                <Award />
              </span>
              <div>
                <small>MON RANG CETTE SEMAINE</small>
                <h3>
                  {myWeeklyRank
                  ? `${myWeeklyRank}e sur ${ranked.length}`
                    : "Pas encore classé"}
                </h3>
                <p>
                  <b>{myWeeklyScore?.points ?? 0} points</b> · Niveau{" "}
                  {myWeeklyScore?.level ?? "Bronze"}
                </p>
              </div>
              {nextLevel ? (
                <div className="rank-next-level">
                  <small>Prochain niveau</small>
                  <b>{nextLevel.name}</b>
                  <span>
                    {Math.max(
                      0,
                      nextLevel.target - (myWeeklyScore?.points ?? 0),
                    )}{" "}
                    points restants
                  </span>
                </div>
              ) : (
                <div className="rank-next-level">
                  <small>Niveau maximal</small>
                  <b>Platine</b>
                  <span>Cadre de profil débloqué</span>
                </div>
              )}
            </div>
            <div className="weekly-top-five">
              <header>
                <div>
                  <Crown />
                  <span>
                    <b>Top 5 hebdomadaire</b>
                    <small>Réinitialisé chaque lundi</small>
                  </span>
                </div>
                <em>Récompense virtuelle</em>
              </header>
              {ranked.slice(0, 5).map((score, index) => (
                <div
                  className={score.user_id === user?.uid ? "me" : ""}
                  key={score.id}
                >
                  <strong>{index + 1}</strong>
                  <span className="avatar">
                    {score.display_name.slice(0, 2).toUpperCase()}
                  </span>
                  <p>
                    <b>
                      {score.display_name}
                      {score.user_id === user?.uid ? " · vous" : ""}
                    </b>
                    <small>
                      {score.sport} · {score.level}
                    </small>
                  </p>
                  <em>{score.points} pts</em>
                </div>
              ))}
              {!ranked.length && (
                <p className="weekly-ranking-empty">
                  Terminez une séance pour inaugurer le classement.
                </p>
              )}
              <footer>
                <Award />
                <span>
                  Le Top 5 reçoit le titre « Athlète de la semaine » et un badge
                  temporaire.
                </span>
              </footer>
            </div>
          </section>
          <div className="challenge-grid">
            {challenges.map((challenge) => {
              const participant = participations.find(
                (item) => item.challenge_id === challenge.id,
              );
              const progress = participant?.progress ?? 0;
              const percent = Math.min(
                100,
                Math.round((progress / challenge.target) * 100),
              );
              const board = leaderboards[challenge.id] ?? [];
              const Icon = challenge.icon;
              return (
                <article
                  className={`challenge-card ${percent >= 100 ? "completed" : ""}`}
                  key={challenge.id}
                >
                  <div className="challenge-card-head">
                    <span className="challenge-icon">
                      <Icon />
                    </span>
                    {percent >= 100 && participant && (
                      <span className="challenge-done">Terminé</span>
                    )}
                  </div>
                  <h3>{challenge.title}</h3>
                  <p>{challenge.description}</p>
                  {participant ? (
                    <>
                      <div className="challenge-progress-label">
                        <b>
                          {progress} / {challenge.target}
                        </b>
                        <span>{challenge.unit}</span>
                      </div>
                      <div
                        className="challenge-progress"
                        role="progressbar"
                        aria-valuenow={percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                      >
                        <span style={{ width: `${percent}%` }} />
                      </div>
                      <div className="challenge-ranking">
                        <h4>
                          <Trophy /> Classement
                        </h4>
                        {board.slice(0, 3).map((member, index) => (
                          <div
                            key={member.id}
                            className={member.user_id === user?.uid ? "me" : ""}
                          >
                            <b>{index + 1}</b>
                            <span>
                              {member.display_name}
                              {member.user_id === user?.uid ? " · vous" : ""}
                            </span>
                            <strong>
                              {Math.min(member.progress, member.target)}
                            </strong>
                          </div>
                        ))}
                        {!board.length && (
                          <small>
                            Le classement apparaîtra dès la première
                            participation.
                          </small>
                        )}
                      </div>
                      <button
                        className="challenge-leave"
                        onClick={() => void leave(participant)}
                      >
                        Quitter le défi
                      </button>
                    </>
                  ) : (
                    <button
                      className="primary challenge-join"
                      onClick={() => void join(challenge)}
                    >
                      <Plus /> Participer
                    </button>
                  )}
                </article>
              );
            })}
          </div>
          <p className="challenge-privacy">
            <ShieldCheck /> Seuls votre pseudo et votre score sont partagés. Vos
            séances détaillées restent privées.
          </p>
        </section>
      )}
    </div>
  );
}
