import { useAndroidBack } from "./lib/useAndroidBack";
import { RpeTarget, RpeScale, RpeHistory } from "./Rpe";
import { validRpe, exerciseRatings, type ExerciseRating } from "./lib/rpe";
import { useEffect, useMemo, useRef, useState } from "react";
import { TrainingManager, TrainingEditor } from "./CoachTraining";
import { Messenger, MessageNotifications, useInbox } from "./Messaging";
import { CoachVideoRequest, MemberVideoInvites } from "./VideoCoaching";
import { CoachLivePanel, requestCoachVideo } from "./LiveTracking";
import { Nutrition } from "./Nutrition";
import { sessionForFeed, type SharedSession } from "./lib/feed";
import { Community } from "./Community";
import {
  notify as showToast,
  confirmAction,
  reportError,
} from "./lib/feedback";
import { MuscleAtlas, type AtlasItem } from "./MuscleAtlas";
import {
  onAuthStateChanged,
  updateEmail,
  updatePassword,
  updateProfile,
  type User,
} from "firebase/auth";
import {
  collection,
  doc,
  getDocs,
  query,
  where,
  getDoc,
  setDoc,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import * as Dialog from "@radix-ui/react-dialog";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  ChefHat,
  Check,
  ChevronRight,
  CircleAlert,
  Clock3,
  Dumbbell,
  Flame,
  Home,
  LogOut,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Pause,
  Play,
  Pencil,
  Plus,
  Search,
  ScanBarcode,
  Share2,
  Settings,
  Sparkles,
  TimerReset,
  Trash2,
  RotateCcw,
  Upload,
  Utensils,
  Video,
  UserRound,
  UsersRound,
  Eye,
  EyeOff,
  X,
} from "lucide-react";
import { workout as seedWorkout } from "./data";
import { plannedSet, setGroup, nextSeries } from "./types";
import type { Effort, Exercise, Role, Workout } from "./types";
import { parseWorkoutText } from "./lib/importProgram";
import {
  catalogImage,
  catalogSource,
  findCatalogExercise,
  normalizeName,
  type CatalogExercise,
} from "./lib/exerciseCatalog";
import { extractWorkoutText } from "./lib/fileImport";
import { analyzeWorkoutWithAi, type AiWorkoutImport } from "./lib/aiImport";
import {
  importWasCorrected,
  loadSimilarImportCorrections,
} from "./lib/importLearning";
import { firebaseAuth, firebaseFunctions, firebaseStorage, firestore } from "./lib/firebase";
import { playTimerCue } from "./lib/timerAudio";
import {
  findExerciseVideo,
  loadVideoCatalog,
  type VideoExercise,
} from "./lib/exerciseVideos";
import {
  calculateNutritionGoals,
  defaultNutritionProfile,
  loadNutritionDay,
  loadNutritionGoals,
  loadNutritionProfile,
  saveNutritionGoals,
  type NutritionProfile,
} from "./lib/nutrition";
import {
  loadMyChallengeParticipations,
  loadWeeklyScores,
} from "./lib/social";
import {
  acceptCoachInvite,
  addClientNote,
  addProgramBlock,
  addProgramExercise,
  assignProgram,
  createCoachInvite,
  createProgram,
  createProgramWorkout,
  deleteProgram,
  createStandaloneWorkout,
  assignStandaloneWorkout,
  deactivateAssignment,
  endCoaching as endFirebaseCoaching,
  loadClientDetails,
  loadCoachClients,
  loadProgramEditor,
  loadPrograms,
  loadRecentLogs,
  replaceProgramExercises,
} from "./lib/firebaseCoach";
import {
  deleteFirebaseWorkout,
  loadFirebaseProgress,
  loadExerciseProgress,
  loadFirebaseWorkouts,
  loadLatestWorkoutPerformance,
  loadNextFirebaseWorkout,
  loadPlannedWorkouts,
  markPlannedWorkoutCompleted,
  planWorkout,
  planWorkoutForClient,
  unplanWorkout,
  saveFirebaseWorkout,
  updateFirebaseWorkout,
  createWorkoutShare,
  createPersonalWorkout,
  loadWorkoutShare,
  acceptWorkoutShare,
  type WorkoutListItem,
  type PlannedWorkout,
} from "./lib/firestoreWorkouts";

type AppSession = { user: User & { user_metadata?: Record<string, unknown> } };

function isAppRole(value: unknown): value is Role {
  return value === "solo" || value === "client" || value === "coach";
}

function savedRoleKey(userId: string) {
  return `repflow-role:${userId}`;
}

function stripUndefined<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined),
  ) as T;
}

function isBodyweightExercise(name: string) {
  return /traction|pull[- ]?up|chin[- ]?up|dips?|pompe|push[- ]?up|muscle[- ]?up|gainage|planche/i.test(
    name,
  );
}

const frenchMuscles: Record<string, string> = {
  "hip flexors":"fléchisseurs de hanche", obliques:"obliques", rhomboids:"rhomboïdes",
  "ankle stabilizers":"stabilisateurs de la cheville", core:"sangle abdominale",
  "cardiovascular system":"système cardiovasculaire", "rear deltoids":"deltoïdes postérieurs",
  trapezius:"trapèzes", ankles:"chevilles", feet:"pieds", deltoids:"deltoïdes",
  "serratus anterior":"dentelé antérieur", brachialis:"brachial", groin:"aine",
  wrists:"poignets", "rotator cuff":"coiffe des rotateurs", "upper chest":"haut des pectoraux",
  "latissimus dorsi":"grand dorsal", "wrist flexors":"fléchisseurs du poignet",
  "wrist extensors":"extenseurs du poignet", "grip muscles":"muscles de la préhension",
  "lower abs":"bas des abdominaux", "inner thighs":"intérieur des cuisses", soleus:"soléaire",
  "levator scapulae":"élévateur de la scapula", sternocleidomastoid:"sterno-cléido-mastoïdien",
  hands:"mains", shins:"tibias",
  abdominals: "abdominaux",
  abductors: "abducteurs",
  adductors: "adducteurs",
  biceps: "biceps",
  calves: "mollets",
  chest: "pectoraux",
  forearms: "avant-bras",
  glutes: "fessiers",
  hamstrings: "ischio-jambiers",
  lats: "dorsaux",
  "lower back": "bas du dos",
  "middle back": "milieu du dos",
  neck: "cou",
  quadriceps: "quadriceps",
  shoulders: "épaules",
  traps: "trapèzes",
  triceps: "triceps",
  back: "dos",
  "full body": "corps entier",
};
const frenchEquipment: Record<string, string> = {
  "body weight":"poids du corps", "leverage machine":"machine à leviers", assisted:"assistance",
  "stability ball":"ballon de gym", band:"élastique", rope:"corde", "ez barbell":"barre EZ",
  "sled machine":"presse à chariot", "upper body ergometer":"ergomètre à bras",
  kettlebell:"kettlebell", "olympic barbell":"barre olympique", weighted:"lest",
  "bosu ball":"demi-ballon", "resistance band":"bande élastique", roller:"rouleau",
  "skierg machine":"ergomètre de ski", hammer:"masse", "smith machine":"barre guidée",
  "wheel roller":"roue abdominale", "stationary bike":"vélo stationnaire", tire:"pneu",
  "trap bar":"barre hexagonale", "elliptical machine":"vélo elliptique", "stepmill machine":"escalier mécanique",
  "body only": "poids du corps",
  barbell: "barre",
  dumbbell: "haltères",
  machine: "machine",
  cable: "poulie",
  kettlebells: "kettlebell",
  "foam roll": "rouleau de massage",
  bands: "élastiques",
  other: "autre",
  "exercise ball": "ballon de gym",
  "medicine ball": "médecine-ball",
  "e-z curl bar": "barre EZ",
};
const catalogEquipmentFilters = [
  { id: "dumbbell", label: "Haltères", values: ["dumbbell"] },
  { id: "kettlebells", label: "Kettlebell", values: ["kettlebells","kettlebell"] },
  { id: "bands", label: "Élastiques", values: ["bands","band","resistance band"] },
  { id: "barbell", label: "Barres", values: ["barbell", "e-z curl bar","ez barbell","olympic barbell","trap bar"] },
  { id: "machine", label: "Machines et poulies", values: ["machine", "cable","leverage machine","smith machine","sled machine"] },
  { id: "body", label: "Poids du corps", values: ["body only","body weight"] },
] as const;
type CatalogEquipmentFilter = (typeof catalogEquipmentFilters)[number]["id"];
function frenchLabel(
  value: string | null | undefined,
  map: Record<string, string>,
  fallback: string,
) {
  return value ? (map[value.toLowerCase()] ?? value) : fallback;
}
type MuscleZone =
  | "pectoraux"
  | "épaules"
  | "biceps"
  | "triceps"
  | "avant-bras"
  | "abdominaux"
  | "dorsaux"
  | "trapèzes"
  | "lombaires"
  | "fessiers"
  | "quadriceps"
  | "ischio-jambiers"
  | "adducteurs"
  | "abducteurs"
  | "mollets";

const muscleZoneLabels: Record<MuscleZone, string> = {
  pectoraux: "Pectoraux",
  épaules: "Épaules",
  biceps: "Biceps",
  triceps: "Triceps",
  "avant-bras": "Avant-bras",
  abdominaux: "Abdominaux",
  dorsaux: "Dorsaux",
  trapèzes: "Trapèzes",
  lombaires: "Lombaires",
  fessiers: "Fessiers",
  quadriceps: "Quadriceps",
  "ischio-jambiers": "Ischio-jambiers",
  adducteurs: "Adducteurs",
  abducteurs: "Abducteurs",
  mollets: "Mollets",
};

function normalizeMuscleText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function inferExerciseMuscles(exercise: Exercise): {
  primary: MuscleZone[];
  secondary: MuscleZone[];
} {
  const text = normalizeMuscleText(`${exercise.name} ${exercise.muscle}`);
  const has = (pattern: RegExp) => pattern.test(text);
  if (has(/squat|presse a cuisse|leg press|leg extension|fente|lunge/))
    return {
      primary: ["quadriceps"],
      secondary: ["fessiers", "adducteurs", "ischio-jambiers"],
    };
  if (has(/hip thrust|glute|fessier|abduction/))
    return {
      primary: ["fessiers"],
      secondary: ["ischio-jambiers", "adducteurs"],
    };
  if (has(/leg curl|ischio|hamstring|souleve de terre|deadlift/))
    return {
      primary: ["ischio-jambiers", "fessiers"],
      secondary: ["lombaires", "dorsaux"],
    };
  if (has(/mollet|calf/)) return { primary: ["mollets"], secondary: [] };
  if (has(/adduct/))
    return { primary: ["adducteurs"], secondary: ["fessiers"] };
  if (
    has(
      /developpe couche|bench press|chest press|ecarte|fly|pompe|push-up|pector/,
    )
  )
    return { primary: ["pectoraux"], secondary: ["triceps", "épaules"] };
  if (
    has(
      /developpe militaire|shoulder press|overhead press|elevation laterale|lateral raise|epaule|deltoid/,
    )
  )
    return { primary: ["épaules"], secondary: ["triceps", "trapèzes"] };
  if (has(/traction|pull-up|chin-up|tirage|rowing|row|dorsal|lat pulldown/))
    return {
      primary: ["dorsaux"],
      secondary: ["biceps", "trapèzes", "avant-bras"],
    };
  if (has(/shrug|trapez/))
    return { primary: ["trapèzes"], secondary: ["épaules"] };
  if (has(/curl|biceps/))
    return { primary: ["biceps"], secondary: ["avant-bras"] };
  if (has(/triceps|pushdown|extension.*bras|dips/))
    return { primary: ["triceps"], secondary: ["pectoraux", "épaules"] };
  if (has(/avant-bras|forearm|poignet|wrist/))
    return { primary: ["avant-bras"], secondary: ["biceps"] };
  if (has(/abdo|crunch|gainage|plank|sit-up|core/))
    return { primary: ["abdominaux"], secondary: ["lombaires"] };
  const direct = (Object.keys(muscleZoneLabels) as MuscleZone[]).find((zone) =>
    text.includes(normalizeMuscleText(zone)),
  );
  return direct
    ? { primary: [direct], secondary: [] }
    : { primary: [], secondary: [] };
}

function WorkoutMuscleMap({
  exercises,
  selected,
  onSelect,
}: {
  exercises: Exercise[];
  selected: MuscleZone | null;
  onSelect: (zone: MuscleZone | null) => void;
}) {
  const items: AtlasItem[] = [];
  for (const zone of Object.keys(muscleZoneLabels) as MuscleZone[]) {
    const matches = exercises
      .map(inferExerciseMuscles)
      .filter((m) => m.primary.includes(zone) || m.secondary.includes(zone));
    if (matches.length)
      items.push({
        zone,
        primary: matches.some((m) => m.primary.includes(zone)),
        count: matches.length,
      });
  }
  return <MuscleAtlas items={items} selected={selected} onSelect={onSelect} />;
}

type Screen =
  | "home"
  | "sessions"
  | "planning"
  | "messages"
  | "workout"
  | "tools"
  | "guide"
  | "progress"
  | "nutrition"
  | "social"
  | "clients"
  | "client-detail"
  | "programs"
  | "program-detail"
  | "profile";

function App() {
  const [role, setRole] = useState<Role | null>(null);
  const [profilePhoto, setProfilePhoto] = useState("");
  const [session, setSession] = useState<AppSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [startupDelayed, setStartupDelayed] = useState(false);
  useEffect(() => {
    if (authReady) return;
    const timer = window.setTimeout(() => setStartupDelayed(true), 12000);
    return () => window.clearTimeout(timer);
  }, [authReady]);
  const [demoMode, setDemoMode] = useState(false);
  const [screen, setScreen] = useState<Screen>("home");
  const [nutritionAction, setNutritionAction] = useState<
    "scanner" | "recipes" | null
  >(null);
  const inbox = useInbox();
  const [messageRecipient, setMessageRecipient] = useState("");
  useEffect(() => {
    if (inbox.requested) {
      setMessageRecipient(inbox.requested.id);
      setScreen("messages");
    }
  }, [inbox.requested]);
  useEffect(() => {
    if (inbox.requestedVideo && role === "coach") {
      setSelectedClientId(inbox.requestedVideo.memberId);
      setScreen("client-detail");
    }
  }, [inbox.requestedVideo, role]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [workout, setWorkout] = useState<Workout>(seedWorkout);
  const [active, setActive] = useState(false);
  const [workoutPaused, setWorkoutPaused] = useState(false);
  const [workoutElapsedSeconds, setWorkoutElapsedSeconds] = useState(0);
  const [workoutStartCountdown, setWorkoutStartCountdown] = useState<
    number | null
  >(null);
  const [feedDraft,setFeedDraft]=useState<SharedSession | undefined>();
  useEffect(()=>{if(screen!=="social")setFeedDraft(undefined)},[screen,session?.user.uid]);
  const [workoutSummary, setWorkoutSummary] = useState<{
    title: string;
    duration: number;
    completed: number;
    total: number;
    effort: Effort | null;
  } | null>(null);
  const [activeRestoreReady, setActiveRestoreReady] = useState(false);
  const [effort, setEffort] = useState<Effort | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const trail = useRef<Screen[]>(["home"]);
  useEffect(() => {
    const stack = trail.current;
    if (screen === "home") trail.current = ["home"];
    else if (stack[stack.length - 1] !== screen) stack.push(screen);
  }, [screen]);
  useAndroidBack(() => {
    if (mobileMenuOpen) setMobileMenuOpen(false);
    else if (importOpen) setImportOpen(false);
    else if (screen !== "home") {
      trail.current.pop();
      setScreen(trail.current[trail.current.length - 1] ?? "home");
    } else return false;
    return true;
  });
  const [toolPreset, setToolPreset] = useState<ToolPreset | null>(null);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [selectedProgramId, setSelectedProgramId] = useState("");
  const [linkedCoachId, setLinkedCoachId] = useState("");
  const completed = workout.exercises.reduce((n, e) => n + e.done, 0);
  const total = workout.exercises.reduce((n, e) => n + e.sets, 0);
  const liveElapsedSeconds = Math.floor(workoutElapsedSeconds / 10) * 10;
  const displayName =
    session?.user.displayName ||
    (session?.user.user_metadata?.display_name as string | undefined) ||
    session?.user.email?.split("@")[0] ||
    (role === "coach" ? "Coach" : "Membre");
  const initials = displayName
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const avatar = profilePhoto && session ? (
    <img className="account-photo" src={profilePhoto} alt="" onError={() => setProfilePhoto("")} />
  ) : initials;
  const notify = showToast;
  const restoreLastPerformance = (
    next: Workout,
    userId: string,
    synced: Record<string, Record<number, { load: string; reps: string }>> = {},
  ) => {
    let values: Record<
      string,
      Record<number, { load: string; reps: string }>
    > = {};
    try {
      const saved = window.localStorage.getItem(
        `repflow-last-performance:${userId}:${next.id}`,
      );
      if (saved)
        values = JSON.parse(saved) as Record<
          string,
          Record<number, { load: string; reps: string }>
        >;
    } catch {
      // L'historique distant reste disponible même si la copie locale est invalide.
    }
    return {
      ...next,
      exercises: next.exercises.map((exercise) => ({
        ...exercise,
        performed:
          synced[exercise.id] ??
          values[exercise.id] ??
          values[exercise.name] ??
          exercise.performed,
      })),
    };
  };
  const chooseRole = async (nextRole: Role) => {
    if (session && !demoMode) {
      try {
        await setDoc(
          doc(firestore, "profiles", session.user.uid),
          {
            display_name:
              session.user.displayName ??
              session.user.email?.split("@")[0] ??
              "Membre",
            email: session.user.email ?? null,
            role: nextRole,
            created_at: serverTimestamp(),
          },
          { merge: true },
        );
      } catch (error) {
        notify(
          error instanceof Error
            ? error.message
            : "Impossible d’enregistrer votre choix.",
        );
        return;
      }
    }
    if (session)
      window.localStorage.setItem(savedRoleKey(session.user.uid), nextRole);
    setRole(nextRole);
    setScreen("home");
  };

  const signOut = async () => {
    await firebaseAuth.signOut();
    setSession(null);
    setRole(null);
    setDemoMode(false);
    setScreen("home");
  };

  useEffect(() => {
    const applySession = async (next: User | null) => {
      setProfilePhoto(next?.photoURL ?? "");
      setSession(next ? { user: next as AppSession["user"] } : null);
      if (!next) {
        setRole(null);
        setAuthReady(true);
        return;
      }
      try {
        const profile = await getDoc(doc(firestore, "profiles", next.uid));
        if (firebaseAuth.currentUser?.uid !== next.uid) return;
        setProfilePhoto(profile.data()?.avatar_url ?? next.photoURL ?? "");
        const remoteRole = profile.data()?.role;
        if (isAppRole(remoteRole)) {
          window.localStorage.setItem(savedRoleKey(next.uid), remoteRole);
          setRole(remoteRole);
        } else {
          const localRole = window.localStorage.getItem(savedRoleKey(next.uid));
          setRole(isAppRole(localRole) ? localRole : null);
        }
      } catch (error) {
        console.error("Impossible de charger le profil Firebase", error);
        const localRole = window.localStorage.getItem(savedRoleKey(next.uid));
        setRole(isAppRole(localRole) ? localRole : null);
      }
      setAuthReady(true);
    };
    const startupError = (error: unknown) => {
      console.error("Erreur de démarrage Firebase", error);
      setStartupDelayed(true);
    };
    return onAuthStateChanged(firebaseAuth, (next) => {
      void applySession(next).catch(startupError);
    }, startupError);
  }, []);

  useEffect(() => {
    if (!session || !role || role === "coach") return;
    const storageKey = `repflow-active-workout:${session.user.uid}`;
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const restored = JSON.parse(saved) as {
          workout: Workout;
          paused: boolean;
          elapsedSeconds: number;
          savedAt: number;
        };
        if (restored.workout?.id) {
          const offlineSeconds = restored.paused
            ? 0
            : Math.max(0, Math.floor((Date.now() - restored.savedAt) / 1000));
          setWorkout(restored.workout);
          setWorkoutPaused(restored.paused);
          setWorkoutElapsedSeconds(restored.elapsedSeconds + offlineSeconds);
          setActive(true);
          setActiveRestoreReady(true);
          return;
        }
      }
    } catch {
      window.localStorage.removeItem(storageKey);
    }
    (session
      ? loadNextFirebaseWorkout(session.user.uid)
      : Promise.resolve(null)
    )
      .then(async (next) => {
        if (next) {
          let synced: Record<
            string,
            Record<number, { load: string; reps: string }>
          > = {};
          try {
            synced = await loadLatestWorkoutPerformance(
              session.user.uid,
              next.id,
            );
          } catch {
            // The workout remains usable if the performance history is unavailable.
          }
          setWorkout(restoreLastPerformance(next, session.user.uid, synced));
        } else
          setWorkout({
            id: "empty",
            title: "Aucune séance planifiée",
            subtitle: "Importez une séance pour commencer",
            duration: 0,
            exercises: [],
            status: "planned",
            day: "",
          });
      })
      .catch(() => notify("Impossible de charger votre programme."))
      .finally(() => setActiveRestoreReady(true));
  }, [session, role]);

  useEffect(() => {
    if (!active || workoutPaused) return;
    const timer = window.setInterval(
      () => setWorkoutElapsedSeconds((value) => value + 1),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [active, workoutPaused]);

  useEffect(() => {
    if (workoutStartCountdown === null) return;
    if (workoutStartCountdown === 0) {
      void playTimerCue("start");
      setWorkoutPaused(false);
      setWorkout(current=>({...current,exercises:current.exercises.map(e=>({...e,rpe:null}))}));
      setActive(true);
      setWorkoutStartCountdown(null);
      return;
    }
    const timer = window.setTimeout(() => {
      const next = workoutStartCountdown - 1;
      if (next > 0) void playTimerCue("countdown");
      setWorkoutStartCountdown(next);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [workoutStartCountdown]);

  useEffect(() => {
    if (!active || workoutPaused || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== "visible" || lock) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (cancelled) await next.release();
        else lock = next;
      } catch {
        /* Certains navigateurs mobiles ne proposent pas le verrouillage d’écran. */
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      if (lock) void lock.release();
    };
  }, [active, workoutPaused]);

  useEffect(() => {
    if (!session || role === "coach") {
      setLinkedCoachId("");
      return;
    }
    getDocs(
      query(
        collection(firestore, "coach_clients"),
        where("client_id", "==", session.user.uid),
        where("status", "==", "active"),
      ),
    )
      .then((snapshot) =>
        setLinkedCoachId(String(snapshot.docs[0]?.data().coach_id ?? "")),
      )
      .catch(reportError);
  }, [session, role]);

  useEffect(() => {
    if (!session || !linkedCoachId || !active || demoMode) return;
    const currentIndex = workout.exercises.findIndex(
      (exercise) => exercise.done < exercise.sets,
    );
    const timer = window.setTimeout(() => {
      void setDoc(
        doc(firestore, "active_workouts", session.user.uid),
        {
          member_id: session.user.uid,
          coach_id: linkedCoachId,
          member_name: displayName,
          workout_id: workout.id,
          workout_title: workout.title,
          status: workoutPaused ? "paused" : "in_progress",
          completed_sets: completed,
          total_sets: total,
          exercise_name:
            currentIndex >= 0 ? workout.exercises[currentIndex].name : "",
          exercise_index: Math.max(0, currentIndex),
          exercise_total: workout.exercises.length,
          elapsed_seconds: liveElapsedSeconds,
          updated_at: serverTimestamp(),
        },
        { merge: true },
      ).catch(reportError);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    session,
    linkedCoachId,
    active,
    workoutPaused,
    workout,
    completed,
    total,
    liveElapsedSeconds,
    displayName,
    demoMode,
  ]);

  useEffect(() => {
    if (!session || !activeRestoreReady || role === "coach") return;
    const storageKey = `repflow-active-workout:${session.user.uid}`;
    if (!active) {
      window.localStorage.removeItem(storageKey);
      return;
    }
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        workout,
        paused: workoutPaused,
        elapsedSeconds: workoutElapsedSeconds,
        savedAt: Date.now(),
      }),
    );
  }, [
    session,
    role,
    activeRestoreReady,
    active,
    workout,
    workoutPaused,
    workoutElapsedSeconds,
  ]);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("invite");
    if (!session || !token) return;
    const accept = async () => {
      try {
        await acceptCoachInvite(token);
      } catch (error) {
        notify(
          error instanceof Error
            ? error.message
            : "Invitation invalide ou expirée.",
        );
        return;
      }
      setRole("client");
      window.localStorage.setItem(savedRoleKey(session.user.uid), "client");
      setScreen("home");
      window.history.replaceState({}, "", window.location.pathname);
      notify("Coach connecté avec succès");
    };
    void accept();
  }, [session]);

  if (!authReady)
    return (
      <div className="loading-screen">
        <Brand />
        {startupDelayed ? (
          <div role="alert" style={{ maxWidth: "85vw", textAlign: "center" }}>
            <p>{session ? "Chargement du profil en attente." : "Connexion à Repflow en attente."}</p>
            <p>Vérifie ta connexion Internet puis réessaie.</p>
            <button type="button" className="primary" onClick={() => window.location.reload()}>
              Réessayer
            </button>
          </div>
        ) : <span />}
      </div>
    );
  if (!session && !demoMode)
    return <AuthScreen onDemo={() => setDemoMode(true)} />;

  if (!role)
    return (
      <Onboarding
        onSelect={(r) => {
          void chooseRole(r);
        }}
      />
    );

  const finish = async (durationSeconds = 0) => {
    if (session && !demoMode) {
      try {
        await saveFirebaseWorkout(
          session.user.uid,
          workout,
          effort,
          durationSeconds,
        );
      } catch (error) {
        notify(
          error instanceof Error ? error.message : "Échec de l’enregistrement.",
        );
        return;
      }
    }
    if (session) {
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      try {
        await markPlannedWorkoutCompleted(session.user.uid, workout.id, today);
      } catch {
        // La séance reste enregistrée même si le statut du planning ne peut pas être actualisé.
      }
      const values: Record<
        string,
        Record<number, { load: string; reps: string }>
      > = {};
      workout.exercises.forEach((exercise) => {
        if (exercise.performed) values[exercise.id] = exercise.performed;
      });
      if (Object.keys(values).length) {
        window.localStorage.setItem(
          `repflow-last-performance:${session.user.uid}:${workout.id}`,
          JSON.stringify(values),
        );
      }
      if (linkedCoachId)
        await setDoc(
          doc(firestore, "active_workouts", session.user.uid),
          {
            member_id: session.user.uid,
            coach_id: linkedCoachId,
            member_name: displayName,
            workout_id: workout.id,
            workout_title: workout.title,
            status: "completed",
            completed_sets: completed,
            total_sets: total,
            elapsed_seconds: durationSeconds,
            effort,
            updated_at: serverTimestamp(),
          },
          { merge: true },
        ).catch(reportError);
    }
    setWorkoutSummary({
      title: workout.title,
      duration: durationSeconds,
      completed,
      total,
      effort,
    });
    void playTimerCue("complete");
    setActive(false);
    setWorkoutPaused(false);
    setWorkoutElapsedSeconds(0);
    setEffort(null);
    notify("Séance enregistrée — beau travail !");
  };
  const beginWorkout = () => {
    if (active) {
      setWorkoutPaused(false);
      return;
    }
    setWorkoutElapsedSeconds(0);
    setWorkoutStartCountdown(5);
    void playTimerCue("countdown");
  };
  const goBack = () => {
    if (screen === "workout") setScreen("sessions");
    else if (screen === "client-detail") setScreen("clients");
    else if (screen === "program-detail") setScreen("programs");
    else setScreen("home");
  };
  const navigateMobile = (next: Screen) => {
    setScreen(next);
    setMobileMenuOpen(false);
  };
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <nav>
          {role === "coach" ? (
            <>
              <Nav
                active={screen === "messages"}
                icon={<MessageCircle />}
                label={`Messages${inbox.unread.length ? ` (${inbox.unread.length})` : ""}`}
                onClick={() => setScreen("messages")}
              />
              <Nav
                active={screen === "social"}
                icon={<UsersRound />}
                label="Communauté"
                onClick={() => setScreen("social")}
              />
              <Nav
                active={screen === "home"}
                icon={<Home />}
                label="Vue d’ensemble"
                onClick={() => setScreen("home")}
              />
              <Nav
                active={screen === "clients"}
                icon={<UsersRound />}
                label="Clients"
                onClick={() => setScreen("clients")}
              />
              <Nav
                active={screen === "programs"}
                icon={<CalendarDays />}
                label="Programmes"
                onClick={() => setScreen("programs")}
              />
              <Nav
                active={screen === "progress"}
                icon={<BarChart3 />}
                label="Analyses"
                onClick={() => setScreen("progress")}
              />
              <Nav
                active={screen === "tools"}
                icon={<TimerReset />}
                label="Outils"
                onClick={() => setScreen("tools")}
              />
              <Nav
                active={screen === "guide"}
                icon={<BookOpen />}
                label="Guide"
                onClick={() => setScreen("guide")}
              />
              <Nav
                active={screen === "profile"}
                icon={<UserRound />}
                label="Profil"
                onClick={() => setScreen("profile")}
              />
            </>
          ) : (
            <>
              <Nav
                active={screen === "home"}
                icon={<Home />}
                label="Accueil"
                onClick={() => setScreen("home")}
              />
              <Nav
                active={screen === "sessions" || screen === "workout"}
                icon={<Dumbbell />}
                label="Séances"
                onClick={() => setScreen("sessions")}
              />
              <Nav
                active={screen === "planning"}
                icon={<CalendarDays />}
                label="Planning"
                onClick={() => setScreen("planning")}
              />
              <Nav
                active={screen === "messages"}
                icon={<MessageCircle />}
                label={`Messages${inbox.unread.length ? ` (${inbox.unread.length})` : ""}`}
                onClick={() => setScreen("messages")}
              />
              <Nav
                active={screen === "social"}
                icon={<UsersRound />}
                label="Communauté"
                onClick={() => setScreen("social")}
              />
              <Nav
                active={screen === "progress"}
                icon={<BarChart3 />}
                label="Progression"
                onClick={() => setScreen("progress")}
              />
              <Nav
                active={screen === "nutrition"}
                icon={<Utensils />}
                label="Nutrition"
                onClick={() => setScreen("nutrition")}
              />
              <Nav
                active={screen === "tools"}
                icon={<TimerReset />}
                label="Outils"
                onClick={() => setScreen("tools")}
              />
              <Nav
                active={screen === "guide"}
                icon={<BookOpen />}
                label="Guide"
                onClick={() => setScreen("guide")}
              />
              <Nav
                active={screen === "profile"}
                icon={<UserRound />}
                label="Profil"
                onClick={() => setScreen("profile")}
              />
            </>
          )}
        </nav>
        <button
          className="sidebar-bottom"
          onClick={() => setScreen("profile")}
          title="Ouvrir le profil"
        >
          <span className="avatar">{avatar}</span>
          <div>
            <b>{displayName}</b>
            <small>{role === "coach" ? "Coach" : "Membre"}</small>
          </div>
          <MoreHorizontal />
        </button>
      </aside>
      <main>
        <header className="topbar">
          <button
            className="mobile-menu-button"
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Ouvrir le menu"
          >
            <Menu size={21} />
          </button>
          <Brand mobile />
          <div className="top-actions">
            {demoMode && <span className="demo-pill">Mode démonstration</span>}
            <MessageNotifications />
            <button
              className="avatar small"
              onClick={() => setScreen("profile")}
              title="Ouvrir le profil"
            >
              {avatar}
            </button>
          </div>
        </header>
        {mobileMenuOpen && (
          <>
            <button
              className="mobile-menu-backdrop"
              type="button"
              aria-label="Fermer le menu"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="mobile-drawer" aria-label="Menu de navigation">
              <div className="mobile-drawer-head">
                <Brand />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Fermer"
                >
                  <X size={21} />
                </button>
              </div>
              <nav>
                <button
                  className={screen === "home" ? "active" : ""}
                  onClick={() => navigateMobile("home")}
                >
                  <Home size={19} />
                  Accueil
                </button>
                {role === "coach" ? (
                  <>
                    <button
                      className={screen === "clients" ? "active" : ""}
                      onClick={() => navigateMobile("clients")}
                    >
                      <UsersRound size={19} />
                      Clients
                    </button>
                    <button
                      className={screen === "programs" ? "active" : ""}
                      onClick={() => navigateMobile("programs")}
                    >
                      <CalendarDays size={19} />
                      Programmes
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      className={
                        screen === "sessions" || screen === "workout"
                          ? "active"
                          : ""
                      }
                      onClick={() => navigateMobile("sessions")}
                    >
                      <Dumbbell size={19} />
                      Séances
                    </button>
                    <button
                      className={screen === "planning" ? "active" : ""}
                      onClick={() => navigateMobile("planning")}
                    >
                      <CalendarDays size={19} />
                      Planning
                    </button>
                  </>
                )}
                <button
                  className={screen === "messages" ? "active" : ""}
                  onClick={() => navigateMobile("messages")}
                >
                  <MessageCircle size={19} />
                  Messages
                  {inbox.unread.length ? ` (${inbox.unread.length})` : ""}
                </button>
                <button
                  className={screen === "social" ? "active" : ""}
                  onClick={() => navigateMobile("social")}
                >
                  <UsersRound size={19} />
                  Communauté
                </button>
                <button
                  className={screen === "progress" ? "active" : ""}
                  onClick={() => navigateMobile("progress")}
                >
                  <BarChart3 size={19} />
                  Progression
                </button>
                {role !== "coach" && (
                  <button
                    className={screen === "nutrition" ? "active" : ""}
                    onClick={() => navigateMobile("nutrition")}
                  >
                    <Utensils size={19} />
                    Nutrition
                  </button>
                )}
                <button
                  className={screen === "tools" ? "active" : ""}
                  onClick={() => navigateMobile("tools")}
                >
                  <TimerReset size={19} />
                  Outils
                </button>
                <button
                  className={screen === "guide" ? "active" : ""}
                  onClick={() => navigateMobile("guide")}
                >
                  <BookOpen size={19} />
                  Guide
                </button>
                <button
                  className={screen === "profile" ? "active" : ""}
                  onClick={() => navigateMobile("profile")}
                >
                  <UserRound size={19} />
                  Profil
                </button>
              </nav>
            </aside>
          </>
        )}
        {screen !== "home" && (
          <button className="page-back-button" onClick={goBack}>
            <ArrowLeft size={17} /> Retour
          </button>
        )}
        {screen === "tools" ? (
          <WorkoutTools initial={toolPreset} />
        ) : screen === "guide" ? (
          <MovementGuide />
        ) : screen === "messages" ? (
          <Messenger
            key={inbox.userId}
            role={role ?? "solo"}
            initialRecipient={messageRecipient}
          />
        ) : screen === "social" ? (
          <Community draft={feedDraft} clearDraft={()=>setFeedDraft(undefined)}/>
        ) : role === "coach" ? (
          screen === "profile" ? (
            <Profile
              onPhotoChange={setProfilePhoto}
              role={role}
              displayName={displayName}
              email={session?.user.email ?? ""}
              demoMode={demoMode}
              onRole={() => setRole(null)}
              onSignOut={() => void signOut()}
              onNotifications={() => setScreen("messages")}
            />
          ) : (
            <Coach
              screen={screen}
              setScreen={setScreen}
              notify={notify}
              displayName={displayName}
              onImport={() => setImportOpen(true)}
              selectedClientId={selectedClientId}
              videoRequestToken={
                inbox.requestedVideo?.memberId === selectedClientId
                  ? inbox.requestedVideo.sequence
                  : undefined
              }
              onSelectClient={(id) => {
                setSelectedClientId(id);
                setScreen("client-detail");
              }}
              onMessageClient={() => {
                setMessageRecipient(selectedClientId);
                setScreen("messages");
              }}
              selectedProgramId={selectedProgramId}
              onSelectProgram={(id) => {
                setSelectedProgramId(id);
                setScreen("program-detail");
              }}
            />
          )
        ) : screen === "home" ? (
          <MemberHome
            role={role}
            displayName={displayName}
            workout={workout}
            start={() => {
              setScreen("workout");
              beginWorkout();
            }}
            setScreen={setScreen}
            onImport={() => setImportOpen(true)}
            onNutritionAction={(action) => {
              setNutritionAction(action);
              setScreen("nutrition");
            }}
            onRecommendedWorkout={(next) => {
              setWorkout(next);
              setScreen("workout");
              setActive(false);
              setWorkoutPaused(false);
              setWorkoutElapsedSeconds(0);
            }}
          />
        ) : screen === "sessions" ? (
          <SessionsPage
            onOpen={(next) => {
              const isCurrentWorkout = active && next.id === workout.id;
              if (!isCurrentWorkout) {
                const userId = session?.user.uid;
                setWorkout(next);
                if (userId) {
                  void loadLatestWorkoutPerformance(userId, next.id)
                    .then((history) =>
                      setWorkout((current) =>
                        current.id === next.id
                          ? restoreLastPerformance(next, userId, history)
                          : current,
                      ),
                    )
                    .catch(() =>
                      setWorkout((current) =>
                        current.id === next.id
                          ? restoreLastPerformance(next, userId)
                          : current,
                      ),
                    );
                }
                setActive(false);
                setWorkoutPaused(false);
                setWorkoutElapsedSeconds(0);
              }
              setScreen("workout");
            }}
            onImport={() => setImportOpen(true)}
            notify={notify}
            activeWorkoutId={active ? workout.id : null}
          />
        ) : screen === "planning" ? (
          <PlanningPage notify={notify} />
        ) : screen === "workout" ? (
          <WorkoutScreen
            workout={workout}
            setWorkout={setWorkout}
            active={active}
            setActive={setActive}
            beginWorkout={beginWorkout}
            paused={workoutPaused}
            setPaused={setWorkoutPaused}
            elapsedSeconds={workoutElapsedSeconds}
            completed={completed}
            total={total}
            effort={effort}
            setEffort={setEffort}
            finish={finish}
            coachId={linkedCoachId}
            memberId={session?.user.uid ?? ""}
            onLaunchBlock={(exercise) => {
              if (!exercise.blockType) return;
              setToolPreset({
                mode: exercise.blockType,
                work: exercise.workSeconds ?? exercise.blockDuration ?? 60,
                rest: exercise.blockRest ?? 0,
                rounds: exercise.blockRounds ?? 1,
              });
              setScreen("tools");
            }}
          />
        ) : screen === "nutrition" ? (
          <Nutrition
            initialAction={nutritionAction}
            onActionHandled={() => setNutritionAction(null)}
          />
        ) : screen === "progress" ? (
          <Progress />
        ) : (
          <Profile
            onPhotoChange={setProfilePhoto}
            role={role}
            displayName={displayName}
            email={session?.user.email ?? ""}
            demoMode={demoMode}
            onRole={() => setRole(null)}
            onSignOut={() => void signOut()}
            onNotifications={() => setScreen("messages")}
          />
        )}
      </main>
      {importOpen && (
        <ImportWorkout
          onClose={() => setImportOpen(false)}
          onSaved={(next) => {
            setWorkout(next);
            setActive(false);
            setWorkoutPaused(false);
            setWorkoutElapsedSeconds(0);
            setScreen(role === "coach" ? "programs" : "workout");
            setImportOpen(false);
            notify("Séance importée dans votre programme");
          }}
        />
      )}
      {session && new URLSearchParams(window.location.search).get("share") && (
        <SharedWorkoutInvite
          userId={session.user.uid}
          onAccepted={(next) => {
            setWorkout(next);
            setActive(false);
            setScreen("sessions");
            notify("Séance ajoutée à votre compte");
          }}
        />
      )}
      {session && role !== "coach" && <MemberVideoInvites />}
      <MobileNav
        role={role}
        screen={screen}
        setScreen={setScreen}
        onNutritionAction={(action) => {
          setNutritionAction(action);
          setScreen("nutrition");
        }}
      />
      {workoutStartCountdown !== null && (
        <div className="workout-countdown" role="status" aria-live="assertive">
          <span>PRÉPAREZ-VOUS</span>
          <strong>{workoutStartCountdown || "GO"}</strong>
          <small>La séance démarre</small>
          <button type="button" onClick={() => setWorkoutStartCountdown(null)}>
            Annuler
          </button>
        </div>
      )}
      <Dialog.Root
        open={Boolean(workoutSummary)}
        onOpenChange={(open) => !open && setWorkoutSummary(null)}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="modal-backdrop" />
          <Dialog.Content className="confirm-dialog workout-summary-dialog">
            <Dialog.Title>Séance terminée !</Dialog.Title>
            {workoutSummary && (
              <>
                <div className="workout-summary-score">
                  <Check />
                  <strong>
                    {workoutSummary.completed}/{workoutSummary.total}
                  </strong>
                  <span>séries validées</span>
                </div>
                <h3>{workoutSummary.title}</h3>
                <div className="workout-summary-stats">
                  <span>
                    <Clock3 />
                    <b>
                      {Math.floor(workoutSummary.duration / 60)} min{" "}
                      {workoutSummary.duration % 60}s
                    </b>
                    <small>Durée</small>
                  </span>
                  <span>
                    <Activity />
                    <b>{workoutSummary.effort ?? "Non indiqué"}</b>
                    <small>Ressenti</small>
                  </span>
                </div>
                <RpeHistory rows={exerciseRatings(workout.exercises)}/>
                {session && !demoMode && workoutSummary.completed>0 && <button className="secondary wide" onClick={()=>{
                  setFeedDraft(sessionForFeed(workout,workoutSummary.duration))
                  setWorkoutSummary(null)
                  setScreen("social")
                }}><Share2 size={17}/> Préparer un partage</button>}
                <Dialog.Close asChild>
                  <button className="primary wide">Continuer</button>
                </Dialog.Close>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

function SharedWorkoutInvite({
  userId,
  onAccepted,
}: {
  userId: string;
  onAccepted: (workout: Workout) => void;
}) {
  const token = new URLSearchParams(window.location.search).get("share") ?? "";
  const [shared, setShared] = useState<Workout | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (!token) return;
    loadWorkoutShare(token)
      .then(setShared)
      .catch((reason) =>
        setError(
          reason instanceof Error ? reason.message : "Partage indisponible.",
        ),
      );
  }, [token]);
  const close = () => {
    setOpen(false);
    const url = new URL(window.location.href);
    url.searchParams.delete("share");
    window.history.replaceState(
      {},
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  };
  const accept = async () => {
    setBusy(true);
    try {
      const next = await acceptWorkoutShare(userId, token);
      close();
      onAccepted(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Ajout impossible.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => !nextOpen && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="modal-backdrop" />
        <Dialog.Content className="confirm-dialog shared-workout-dialog">
          <Dialog.Title>Séance partagée avec vous</Dialog.Title>
          {error ? (
            <div className="data-error">
              <CircleAlert />
              {error}
            </div>
          ) : shared ? (
            <>
              <div className="shared-workout-preview">
                <Dumbbell />
                <div>
                  <h3>{shared.title}</h3>
                  <p>
                    {shared.exercises.length} exercices · environ{" "}
                    {shared.duration} min
                  </p>
                </div>
              </div>
              <ol>
                {shared.exercises.slice(0, 6).map((exercise) => (
                  <li key={exercise.id}>
                    <b>{exercise.name}</b>
                    <span>
                      {exercise.sets} × {exercise.reps}
                    </span>
                  </li>
                ))}
              </ol>
              {shared.exercises.length > 6 && (
                <p>+ {shared.exercises.length - 6} autres exercices</p>
              )}
            </>
          ) : (
            <p>Chargement de la séance…</p>
          )}
          <div className="modal-actions">
            <Dialog.Close asChild>
              <button className="secondary">Refuser</button>
            </Dialog.Close>
            <button
              className="primary"
              disabled={!shared || busy || Boolean(error)}
              onClick={() => void accept()}
            >
              {busy ? "Ajout…" : "Ajouter à mes séances"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Brand({ mobile = false }: { mobile?: boolean }) {
  return (
    <div className={"brand " + (mobile ? "mobile" : "")}>
      <span>
        <Dumbbell size={20} />
      </span>
      <b>Repflow</b>
    </div>
  );
}
function Nav({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button className={active ? "nav-active" : ""} onClick={onClick}>
      {icon}
      <span>{label}</span>
    </button>
  );
}

function PasswordField({ label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const [visible, setVisible] = useState(false);
  const action = visible ? "Masquer le mot de passe" : "Afficher le mot de passe";
  return (
    <div className="password-field">
      <label htmlFor={props.id}>
        {label}
        <input {...props} type={visible ? "text" : "password"} />
      </label>
      <button type="button" aria-label={action} title={action}
        onMouseDown={event => event.preventDefault()}
        onClick={() => setVisible(value => !value)}>
        {visible ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
      </button>
    </div>
  );
}

function AuthScreen({ onDemo }: { onDemo: () => void }) {
  const [signup, setSignup] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("solo");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const {
        createUserWithEmailAndPassword,
        signInWithEmailAndPassword,
        updateProfile,
      } = await import("firebase/auth");
      const credential = signup
        ? await createUserWithEmailAndPassword(firebaseAuth, email, password)
        : await signInWithEmailAndPassword(firebaseAuth, email, password);
      if (signup) {
        await updateProfile(credential.user, { displayName: name });
        await setDoc(doc(firestore, "profiles", credential.user.uid), {
          display_name: name,
          role,
          email,
          created_at: serverTimestamp(),
        });
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Authentification impossible.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth-layout">
      <section className="auth-story">
        <Brand />
        <div>
          <span className="eyebrow">ENTRAÎNEZ-VOUS, SIMPLEMENT</span>
          <h1>
            Moins de gestion.
            <br />
            <em>Plus de progression.</em>
          </h1>
          <p>
            Vos programmes, vos performances et votre coach réunis dans une
            expérience sans friction.
          </p>
        </div>
        <small>Repflow · Votre entraînement, bien guidé.</small>
      </section>
      <section className="auth-panel">
        <form onSubmit={submit}>
          <span className="eyebrow">
            {signup ? "CRÉER VOTRE ESPACE" : "HEUREUX DE VOUS REVOIR"}
          </span>
          <h2>{signup ? "Commencer avec Repflow" : "Connexion"}</h2>
          <p>
            {signup
              ? "Quelques secondes suffisent pour commencer."
              : "Retrouvez votre prochaine séance."}
          </p>
          {signup && (
            <>
              <label>
                Nom complet
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Martin"
                />
              </label>
              <label>
                Je souhaite
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as Role)}
                >
                  <option value="solo">M’entraîner seul</option>
                  <option value="client">Rejoindre mon coach</option>
                  <option value="coach">Accompagner mes clients</option>
                </select>
              </label>
            </>
          )}
          <label>
            Adresse e-mail
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vous@exemple.fr"
            />
          </label>
          <PasswordField
              key={signup ? "signup" : "login"}
              id="auth-password"
              label="Mot de passe"
              autoComplete={signup ? "new-password" : "current-password"}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="6 caractères minimum"
            />
          {message && <div className="auth-message">{message}</div>}
          <button disabled={busy} className="primary wide" type="submit">
            {busy
              ? "Veuillez patienter…"
              : signup
                ? "Créer mon compte"
                : "Se connecter"}
          </button>
          <button
            className="auth-switch"
            type="button"
            onClick={() => {
              setSignup(!signup);
              setMessage("");
            }}
          >
            {signup
              ? "Déjà membre ? Se connecter"
              : "Pas encore de compte ? S’inscrire"}
          </button>
          <button className="demo-link" type="button" onClick={onDemo}>
            Continuer avec la démonstration
          </button>
        </form>
      </section>
    </div>
  );
}

function Onboarding({ onSelect }: { onSelect: (r: Role) => void }) {
  return (
    <div className="onboarding">
      <div className="onboard-card">
        <Brand />
        <div className="eyebrow">BIENVENUE SUR REPFLOW</div>
        <h1>
          Votre entraînement.
          <br />
          <em>Sans friction.</em>
        </h1>
        <p>
          Une expérience claire pour avancer seul ou avec un coach, sans passer
          votre séance à gérer une application.
        </p>
        <h3>Comment souhaitez-vous commencer ?</h3>
        <div className="role-grid">
          <RoleCard
            icon={<Dumbbell />}
            title="Je m’entraîne seul"
            text="Créez ou importez votre programme et suivez vos progrès."
            onClick={() => onSelect("solo")}
          />
          <RoleCard
            icon={<UserRound />}
            title="J’ai un coach"
            text="Rejoignez votre coach avec son code d’invitation."
            onClick={() => onSelect("client")}
          />
          <RoleCard
            icon={<UsersRound />}
            title="Je suis coach"
            text="Programmez, suivez et accompagnez vos clients."
            onClick={() => onSelect("coach")}
          />
        </div>
        <small className="legal">
          En continuant, vous acceptez les <a href="?page=cgu">conditions d’utilisation</a>.
          Consultez la <a href="?page=confidentialite">politique de confidentialité</a>.
        </small>
      </div>
    </div>
  );
}
function RoleCard({
  icon,
  title,
  text,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  onClick: () => void;
}) {
  return (
    <button className="role-card" onClick={onClick}>
      <span className="role-icon">{icon}</span>
      <div>
        <b>{title}</b>
        <p>{text}</p>
      </div>
      <ChevronRight />
    </button>
  );
}

type AdviceFeeling = "forme" | "normal" | "fatigue" | "douleur";
type AdviceGoal = "prevue" | "renforcement" | "cardio" | "mobilite";
type AdviceEquipment =
  "tout" | "poids-corps" | "halteres" | "kettlebell" | "elastiques";
type WorkoutAdvice = {
  kind: "normal" | "light" | "express" | "recovery" | "tools";
  title: string;
  explanation: string[];
  workout?: Workout;
};

function equipmentMatches(exercise: Exercise, equipment: AdviceEquipment) {
  if (equipment === "tout") return true;
  const name = `${exercise.name} ${exercise.notes ?? ""}`.toLowerCase();
  if (equipment === "poids-corps")
    return (
      isBodyweightExercise(exercise.name) ||
      /gainage|squat|fente|burpee|crunch/.test(name)
    );
  if (equipment === "halteres") return /halt[eè]re|dumbbell/.test(name);
  if (equipment === "kettlebell") return /kettlebell|swing|goblet/.test(name);
  return /[ée]lastique|bande|band/.test(name);
}

function buildWorkoutAdvice(
  workout: Workout,
  feeling: AdviceFeeling,
  minutes: number,
  goal: AdviceGoal,
  equipment: AdviceEquipment,
  painZone: string,
): WorkoutAdvice {
  if (feeling === "douleur")
    return {
      kind: "recovery",
      title: "Récupération conseillée",
      explanation: [
        `Vous avez signalé une douleur${painZone ? ` au niveau ${painZone}` : ""}.`,
        "Repflow ne modifie pas la séance en cas de douleur.",
        "Évitez les mouvements douloureux et demandez un avis professionnel si elle persiste.",
      ],
    };
  if (goal === "mobilite")
    return {
      kind: "recovery",
      title: "Mobilité et récupération",
      explanation: [
        "Votre objectif du jour est de récupérer.",
        `Vous disposez de ${minutes} minutes : privilégiez une mobilité douce et sans douleur.`,
      ],
    };
  if (goal === "cardio")
    return {
      kind: "tools",
      title: "Circuit cardio chronométré",
      explanation: [
        "Votre priorité est le cardio.",
        `Un intervalle de ${minutes} minutes correspond au temps disponible.`,
      ],
    };

  let exercises = workout.exercises.filter((exercise) =>
    equipmentMatches(exercise, equipment),
  );
  const reasons: string[] = [];
  if (!exercises.length) {
    exercises = workout.exercises;
    reasons.push(
      "Aucun exercice du programme ne correspond clairement au matériel choisi : le programme reste inchangé.",
    );
  } else if (equipment !== "tout")
    reasons.push(
      "Les exercices compatibles avec votre matériel ont été privilégiés.",
    );
  let kind: WorkoutAdvice["kind"] = "normal";
  if (feeling === "fatigue") {
    kind = "light";
    exercises = exercises.map((exercise) => ({
      ...exercise,
      sets: Math.max(1, Math.ceil(exercise.sets * 0.7)),
      done: 0,
    }));
    reasons.push(
      "Le volume est réduit d’environ 30 % car vous vous sentez fatigué.",
    );
  }
  if (minutes < workout.duration) {
    kind = "express";
    const ratio = Math.max(0.25, minutes / Math.max(1, workout.duration));
    exercises = exercises
      .slice(0, Math.max(1, Math.ceil(exercises.length * ratio)))
      .map((exercise) => ({
        ...exercise,
        sets: Math.min(exercise.sets, minutes <= 15 ? 2 : 3),
        done: 0,
      }));
    reasons.push(
      `La séance est raccourcie pour tenir en environ ${minutes} minutes.`,
    );
  }
  if (!reasons.length)
    reasons.push(
      "Votre état de forme et votre temps permettent de suivre la séance prévue normalement.",
    );
  if (goal === "renforcement")
    reasons.push(
      "La sélection conserve la priorité au renforcement musculaire.",
    );
  const adapted = {
    ...workout,
    title:
      kind === "normal"
        ? workout.title
        : `${workout.title} — ${kind === "light" ? "allégée" : "express"}`,
    duration: Math.min(workout.duration, minutes),
    exercises: exercises.map((exercise) => ({ ...exercise, done: 0 })),
  };
  return {
    kind,
    title:
      kind === "normal"
        ? "Séance prévue"
        : kind === "light"
          ? "Version allégée"
          : "Version express",
    explanation: reasons,
    workout: adapted,
  };
}

function MemberHome({
  role,
  displayName,
  workout,
  start,
  setScreen,
  onImport,
  onRecommendedWorkout,
  onNutritionAction,
}: {
  role: Role;
  displayName: string;
  workout: Workout;
  start: () => void;
  setScreen: (s: Screen) => void;
  onImport: () => void;
  onRecommendedWorkout: (workout: Workout) => void;
  onNutritionAction: (action: "scanner" | "recipes") => void;
}) {
  type HomeLog = {
    completed_at: string | null;
    duration_seconds: number;
    workouts: { title: string } | null;
    set_logs: { load: number | null; reps: number | null }[];
  };
  const [recentLogs, setRecentLogs] = useState<HomeLog[]>([]);
  const [todayNutrition, setTodayNutrition] = useState({ consumed: 0, goal: 0, remaining: 0, objective: "Maintien" });
  const [homeRank, setHomeRank] = useState({ points: 0, rank: 0, total: 0, level: "Bronze" });
  const [homeChallenge, setHomeChallenge] = useState<{ title: string; progress: number; target: number } | null>(null);
  const [adviceOpen, setAdviceOpen] = useState(false);
  const [feeling, setFeeling] = useState<AdviceFeeling>("normal");
  const [availableMinutes, setAvailableMinutes] = useState(30);
  const [adviceGoal, setAdviceGoal] = useState<AdviceGoal>("prevue");
  const [equipment, setEquipment] = useState<AdviceEquipment>("tout");
  const [painZone, setPainZone] = useState("");
  const [advice, setAdvice] = useState<WorkoutAdvice | null>(null);
  useEffect(() => {
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) return;
    loadRecentLogs(uid)
      .then((data) => setRecentLogs(data as HomeLog[]))
      .catch(() => setRecentLogs([]));
  }, []);
  useEffect(() => {
    const uid = firebaseAuth.currentUser?.uid;
    if (!uid) return;
    const now = new Date();
    const localKey = (date: Date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const weekStart = new Date(now);
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    void Promise.all([
      loadNutritionGoals(uid),
      loadNutritionDay(uid, localKey(now)),
      loadNutritionProfile(uid),
      loadWeeklyScores(localKey(weekStart)),
      loadMyChallengeParticipations(uid),
    ])
      .then(([goals, entries, profile, scores, participations]) => {
        const consumed = Math.round(entries.reduce((sum, entry) => sum + entry.calories, 0));
        setTodayNutrition({
          consumed,
          goal: goals.calories,
          remaining: Math.round(goals.calories - consumed),
          objective: profile.goal === "loss" ? "Perte de poids" : profile.goal === "gain" ? "Prise de masse" : profile.goal === "muscle_gain" ? "Prise de muscle" : "Maintien",
        });
        const rankIndex = scores.findIndex((score) => score.user_id === uid);
        const mine = rankIndex >= 0 ? scores[rankIndex] : null;
        setHomeRank({ points: mine?.points ?? 0, rank: rankIndex + 1, total: scores.length, level: mine?.level ?? "Bronze" });
        const labels: Record<string, string> = {
          "week-3": "3 séances cette semaine",
          "month-12": "12 séances ce mois-ci",
          "sets-100": "100 séries ce mois-ci",
          "minutes-300": "300 minutes actives",
        };
        const priority = [...participations]
          .filter((item) => item.progress < item.target)
          .sort((a, b) => b.progress / Math.max(1, b.target) - a.progress / Math.max(1, a.target))[0];
        setHomeChallenge(priority ? { title: labels[priority.challenge_id] ?? "Défi Repflow", progress: priority.progress, target: priority.target } : null);
      })
      .catch(() => undefined);
  }, []);
  const today = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  const currentHour = new Date().getHours();
  const greeting =
    currentHour < 12
      ? "Bonjour"
      : currentHour < 18
        ? "Bon après-midi"
        : "Bonsoir";
  const hasWorkout = workout.id !== "empty" && workout.exercises.length > 0;
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  weekStart.setHours(0, 0, 0, 0);
  const weeklyLogs = recentLogs.filter(
    (log) => log.completed_at && new Date(log.completed_at) >= weekStart,
  );
  const activeDays = new Set(
    weeklyLogs.map((log) => new Date(log.completed_at!).getDay()),
  );
  const latest = recentLogs[0];
  const latestBest = Math.max(
    0,
    ...(latest?.set_logs ?? []).map((set) => set.load ?? 0),
  );
  const nutritionAdvice =
    todayNutrition.goal === 0
      ? "Complétez votre profil nutritionnel pour recevoir un conseil adapté."
      : todayNutrition.remaining <= 0
        ? "Votre objectif calorique du jour est atteint. Privilégiez maintenant l’hydratation et l’écoute de votre faim."
        : todayNutrition.objective === "Prise de masse"
          ? `Il vous reste ${todayNutrition.remaining} kcal : prévoyez un repas avec protéines et glucides.`
          : todayNutrition.objective === "Perte de poids"
            ? `Il vous reste ${todayNutrition.remaining} kcal : privilégiez protéines, légumes et aliments rassasiants.`
            : `Il vous reste ${todayNutrition.remaining} kcal pour équilibrer votre journée.`;
  return (
    <div className="page">
      <section className="home-assistant">
        <div className="home-assistant-heading">
          <span className="eyebrow">{today.toUpperCase()}</span>
          <h1>
            {greeting} {displayName.split(" ")[0]} <span>👋</span>
          </h1>
          <p>Qu’est-ce qu’on fait aujourd’hui ?</p>
        </div>
        <div className="home-quick-actions">
          <button
            className="home-action primary-action"
            disabled={!hasWorkout}
            onClick={start}
          >
            <span>
              <Play fill="currentColor" />
            </span>
            <div>
              <b>{hasWorkout ? "Faire ma séance" : "Aucune séance prévue"}</b>
              <small>
                {hasWorkout
                  ? `${workout.title} · ${workout.duration} min`
                  : "Ajoutez ou importez une séance"}
              </small>
            </div>
            <ChevronRight />
          </button>
          <button className="home-action" onClick={() => setScreen("sessions")}>
            <span>
              <Dumbbell />
            </span>
            <div>
              <b>M’entraîner librement</b>
              <small>Choisir une séance</small>
            </div>
            <ChevronRight />
          </button>
          <button className="home-action" onClick={() => setScreen("tools")}>
            <span>
              <TimerReset />
            </span>
            <div>
              <b>Lancer un chrono</b>
              <small>EMOM, AMRAP, intervalles</small>
            </div>
            <ChevronRight />
          </button>
          <button
            className="home-action"
            onClick={() => {
              setAdvice(null);
              setAdviceOpen(true);
            }}
          >
            <span>
              <Sparkles />
            </span>
            <div>
              <b>Je ne sais pas</b>
              <small>Obtenir un conseil personnalisé</small>
            </div>
            <ChevronRight />
          </button>
        </div>
        <div className="home-assistant-foot">
          <div className="streak">
            <Flame />
            <div>
              <b>
                {weeklyLogs.length} séance{weeklyLogs.length > 1 ? "s" : ""}
              </b>
              <small>cette semaine</small>
            </div>
          </div>
          {role === "solo" && (
            <button className="secondary" onClick={onImport}>
              <Sparkles />
              Importer une séance
            </button>
          )}
        </div>
      </section>
      <section className="today-dashboard">
        <div className="today-dashboard-head">
          <div><span className="eyebrow">AUJOURD’HUI</span><h2>Votre journée en un coup d’œil</h2></div>
          <small>Données mises à jour depuis vos activités</small>
        </div>
        <div className="today-kpi-grid">
          <button className="today-kpi nutrition" onClick={() => setScreen("nutrition")}>
            <span><Utensils /></span>
            <div><small>NUTRITION · {todayNutrition.objective.toUpperCase()}</small><b>{todayNutrition.remaining >= 0 ? `${todayNutrition.remaining} kcal restantes` : `${Math.abs(todayNutrition.remaining)} kcal dépassées`}</b><em>{todayNutrition.consumed} / {todayNutrition.goal || "—"} kcal</em></div>
            <ChevronRight />
          </button>
          <button className="today-kpi ranking" onClick={() => setScreen("social")}>
            <span><BarChart3 /></span>
            <div><small>CLASSEMENT HEBDOMADAIRE</small><b>{homeRank.rank ? `${homeRank.rank}e sur ${homeRank.total}` : "Pas encore classé"}</b><em>{homeRank.points} points · {homeRank.level}</em></div>
            <ChevronRight />
          </button>
          <button className="today-kpi challenge" onClick={() => setScreen("social")}>
            <span><Flame /></span>
            <div><small>DÉFI PRIORITAIRE</small><b>{homeChallenge?.title ?? "Choisir un défi"}</b><em>{homeChallenge ? `${homeChallenge.progress} / ${homeChallenge.target}` : "Rejoignez un objectif collectif"}</em></div>
            <ChevronRight />
          </button>
        </div>
        <div className="today-recommendation">
          <span><Sparkles /></span>
          <div><small>RECOMMANDATION REPFLOW</small><b>{nutritionAdvice}</b></div>
          <button onClick={() => onNutritionAction("scanner")}><ScanBarcode /> Scanner</button>
          <button onClick={() => onNutritionAction("recipes")}><ChefHat /> Recettes</button>
        </div>
      </section>
      <Dialog.Root open={adviceOpen} onOpenChange={setAdviceOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="modal-backdrop" />
          <Dialog.Content className="advice-dialog">
            <div className="advice-dialog-head">
              <div>
                <span className="eyebrow">CONSEILLER REPFLOW</span>
                <Dialog.Title>
                  {advice ? advice.title : "Comment vous sentez-vous ?"}
                </Dialog.Title>
              </div>
              <Dialog.Close asChild>
                <button aria-label="Fermer">
                  <X />
                </button>
              </Dialog.Close>
            </div>
            {!advice ? (
              <div className="advice-form">
                <fieldset>
                  <legend>État de forme</legend>
                  <div className="choice-grid four">
                    {(
                      [
                        ["forme", "En forme"],
                        ["normal", "Normal"],
                        ["fatigue", "Fatigué"],
                        ["douleur", "Douleur"],
                      ] as [AdviceFeeling, string][]
                    ).map(([value, label]) => (
                      <button
                        type="button"
                        className={feeling === value ? "selected" : ""}
                        onClick={() => setFeeling(value)}
                        key={value}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </fieldset>
                {feeling === "douleur" && (
                  <label>
                    Zone douloureuse
                    <select
                      value={painZone}
                      onChange={(event) => setPainZone(event.target.value)}
                    >
                      <option value="">Sélectionner</option>
                      <option>du dos</option>
                      <option>des épaules</option>
                      <option>des bras</option>
                      <option>des jambes</option>
                      <option>des genoux</option>
                      <option>des chevilles</option>
                    </select>
                  </label>
                )}
                <fieldset>
                  <legend>Temps disponible</legend>
                  <div className="choice-grid">
                    {[15, 30, 45, 60].map((value) => (
                      <button
                        type="button"
                        className={availableMinutes === value ? "selected" : ""}
                        onClick={() => setAvailableMinutes(value)}
                        key={value}
                      >
                        {value} min
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend>Objectif</legend>
                  <div className="choice-grid">
                    {(
                      [
                        ["prevue", "Séance prévue"],
                        ["renforcement", "Renforcement"],
                        ["cardio", "Cardio"],
                        ["mobilite", "Mobilité"],
                      ] as [AdviceGoal, string][]
                    ).map(([value, label]) => (
                      <button
                        type="button"
                        className={adviceGoal === value ? "selected" : ""}
                        onClick={() => setAdviceGoal(value)}
                        key={value}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <label>
                  Matériel disponible
                  <select
                    value={equipment}
                    onChange={(event) =>
                      setEquipment(event.target.value as AdviceEquipment)
                    }
                  >
                    <option value="tout">Tout le matériel</option>
                    <option value="poids-corps">Poids du corps</option>
                    <option value="halteres">Haltères</option>
                    <option value="kettlebell">Kettlebell</option>
                    <option value="elastiques">Élastiques</option>
                  </select>
                </label>
                <button
                  className="primary wide"
                  onClick={() =>
                    setAdvice(
                      buildWorkoutAdvice(
                        workout,
                        feeling,
                        availableMinutes,
                        adviceGoal,
                        equipment,
                        painZone,
                      ),
                    )
                  }
                >
                  <Sparkles />
                  Voir mon conseil
                </button>
                <small className="advice-disclaimer">
                  Conseil automatique basé sur des règles, sans intelligence
                  artificielle. Il ne remplace pas un avis médical.
                </small>
              </div>
            ) : (
              <div className={`advice-result ${advice.kind}`}>
                <span className="advice-result-icon">
                  {advice.kind === "recovery" ? (
                    <Activity />
                  ) : advice.kind === "tools" ? (
                    <TimerReset />
                  ) : (
                    <Dumbbell />
                  )}
                </span>
                <ul>
                  {advice.explanation.map((reason) => (
                    <li key={reason}>
                      <Check />
                      {reason}
                    </li>
                  ))}
                </ul>
                {advice.workout && (
                  <div className="advice-workout-preview">
                    <b>{advice.workout.title}</b>
                    <span>
                      {advice.workout.exercises.length} exercices ·{" "}
                      {advice.workout.exercises.reduce(
                        (sum, item) => sum + item.sets,
                        0,
                      )}{" "}
                      séries · environ {advice.workout.duration} min
                    </span>
                  </div>
                )}
                <div className="modal-actions">
                  <button className="secondary" onClick={() => setAdvice(null)}>
                    Modifier mes réponses
                  </button>
                  {advice.kind === "recovery" ? (
                    <button
                      className="primary"
                      onClick={() => {
                        setAdviceOpen(false);
                        setScreen("guide");
                      }}
                    >
                      Ouvrir le guide
                    </button>
                  ) : advice.kind === "tools" ? (
                    <button
                      className="primary"
                      onClick={() => {
                        setAdviceOpen(false);
                        setScreen("tools");
                      }}
                    >
                      Ouvrir les chronos
                    </button>
                  ) : (
                    <button
                      className="primary"
                      onClick={() => {
                        if (advice.workout)
                          onRecommendedWorkout(advice.workout);
                        setAdviceOpen(false);
                      }}
                    >
                      Prévisualiser la séance
                    </button>
                  )}
                </div>
              </div>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <section className="next-card">
        <div className="next-copy">
          <div className="card-label">
            <span>PROCHAINE SÉANCE</span>
            <i>Aujourd’hui</i>
          </div>
          <h2>{workout.title}</h2>
          <p>
            {workout.subtitle} · {workout.exercises.length} exercices
          </p>
          <div className="meta">
            <span>
              <Clock3 />
              {workout.duration} min
            </span>
            <span>
              <Activity />
              {workout.exercises.reduce(
                (sum, exercise) => sum + exercise.sets,
                0,
              )}{" "}
              séries
            </span>
          </div>
          <button className="primary" onClick={start}>
            <Play fill="currentColor" />
            Commencer la séance
          </button>
          <button className="text-button" onClick={() => setScreen("workout")}>
            Voir le détail
          </button>
        </div>
        <div className="next-art">
          <div className="plate plate-one" />
          <div className="plate plate-two" />
          <Dumbbell />
        </div>
      </section>
      <div className="two-col">
        <section>
          <div className="section-title">
            <div>
              <span className="eyebrow">CETTE SEMAINE</span>
              <h2>Votre rythme</h2>
            </div>
            <button
              className="text-button"
              onClick={() => setScreen("progress")}
            >
              Voir tout
            </button>
          </div>
          <div className="weekly">
            <div className="ring">
              <span>{weeklyLogs.length}</span>
            </div>
            <div>
              <b>
                {weeklyLogs.length
                  ? "Activité enregistrée"
                  : "Aucune séance cette semaine"}
              </b>
              <p>
                Ces données proviennent de vos séances réellement terminées.
              </p>
              <div className="days">
                {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
                  <span
                    className={
                      activeDays.has(i === 6 ? 0 : i + 1)
                        ? "done"
                        : new Date().getDay() === (i === 6 ? 0 : i + 1)
                          ? "today"
                          : ""
                    }
                    key={i}
                  >
                    {activeDays.has(i === 6 ? 0 : i + 1) ? <Check /> : d}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
        <section>
          <div className="section-title">
            <div>
              <span className="eyebrow">DERNIÈRE ACTIVITÉ</span>
              <h2>Progression</h2>
            </div>
          </div>
          <div className="progress-card">
            <div className="mini-icon">
              <BarChart3 />
            </div>
            <div>
              <small>{latest?.workouts?.title ?? "Aucune activité"}</small>
              <b>
                {latest
                  ? `${latest.set_logs?.length ?? 0} séries enregistrées`
                  : "Terminez une séance"}
              </b>
              <span>
                {latestBest
                  ? `Charge maximale : ${latestBest} kg`
                  : "Vos résultats apparaîtront ici"}
              </span>
            </div>
            <Sparkles />
          </div>
        </section>
      </div>
    </div>
  );
}

function ImportWorkout({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (workout: Workout) => void;
}) {
  const [text, setText] = useState(
    "Séance Push\nDéveloppé couché 4×8 — repos 2 min\nDéveloppé incliné haltères 3×10\nÉlévations latérales 4×15 — repos 60s\nExtension triceps 3×12",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileStatus, setFileStatus] = useState("");
  const [processingFile, setProcessingFile] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiParsed, setAiParsed] = useState<AiWorkoutImport | null>(null);
  const [editedParsed, setEditedParsed] = useState<AiWorkoutImport | null>(
    null,
  );
  const [editingExercise, setEditingExercise] = useState<number | null>(null);
  const [draggedExercise, setDraggedExercise] = useState<number | null>(null);
  const [catalog, setCatalog] = useState<CatalogExercise[]>([]);
  const localParsed = useMemo(() => parseWorkoutText(text), [text]);
  const parsed = editedParsed ?? aiParsed ?? localParsed;
  const updateImportedExercise = (
    index: number,
    changes: Partial<AiWorkoutImport["exercises"][number]>,
  ) => {
    setEditedParsed((current) => {
      const source = current ?? {
        ...(aiParsed ?? localParsed),
        exercises: [...(aiParsed ?? localParsed).exercises],
      };
      return {
        ...source,
        exercises: source.exercises.map((exercise, exerciseIndex) =>
          exerciseIndex === index ? { ...exercise, ...changes } : exercise,
        ),
      };
    });
  };
  const removeImportedExercise = (index: number) => {
    setEditedParsed((current) => {
      const source = current ?? {
        ...(aiParsed ?? localParsed),
        exercises: [...(aiParsed ?? localParsed).exercises],
      };
      return {
        ...source,
        exercises: source.exercises.filter(
          (_, exerciseIndex) => exerciseIndex !== index,
        ),
      };
    });
    setEditingExercise(null);
  };
  const addImportedExercise = () => {
    setEditedParsed((current) => {
      const source = current ?? {
        ...(aiParsed ?? localParsed),
        exercises: [...(aiParsed ?? localParsed).exercises],
      };
      return {
        ...source,
        exercises: [
          ...source.exercises,
          { name: "", sets: 1, reps: "10", rest: 90 },
        ],
      };
    });
    setEditingExercise((aiParsed ?? localParsed).exercises.length);
  };
  const moveImportedExercise = (from: number, to: number) => {
    if (from === to) return;
    setEditedParsed((current) => {
      const source = current ?? {
        ...(aiParsed ?? localParsed),
        exercises: [...(aiParsed ?? localParsed).exercises],
      };
      const exercises = [...source.exercises];
      const [moved] = exercises.splice(from, 1);
      exercises.splice(to, 0, moved);
      return { ...source, exercises };
    });
    setEditingExercise((current) => {
      if (current === null) return current;
      if (current === from) return to;
      if (from < current && current <= to) return current - 1;
      if (to <= current && current < from) return current + 1;
      return current;
    });
  };
  const setImportedBlockType = (
    index: number,
    blockType: AiWorkoutImport["exercises"][number]["blockType"],
  ) => {
    const defaults =
      blockType === "EMOM"
        ? { workSeconds: 60, blockRest: 0, blockRounds: 10, blockDuration: 600 }
        : blockType === "AMRAP"
          ? {
              workSeconds: null,
              blockRest: 0,
              blockRounds: 1,
              blockDuration: 600,
            }
          : blockType === "Tabata"
            ? {
                workSeconds: 20,
                blockRest: 10,
                blockRounds: 8,
                blockDuration: 240,
              }
            : blockType === "Intervalles"
              ? {
                  workSeconds: 30,
                  blockRest: 30,
                  blockRounds: 10,
                  blockDuration: 600,
                }
              : blockType === "Circuit"
                ? {
                    workSeconds: 45,
                    blockRest: 15,
                    blockRounds: 4,
                    blockDuration: 240,
                  }
                : {
                    workSeconds: null,
                    blockRest: null,
                    blockRounds: null,
                    blockDuration: null,
                  };
    updateImportedExercise(index, {
      blockType,
      blockKey: blockType ? `bloc-${index + 1}` : null,
      ...defaults,
    });
  };
  useEffect(() => {
    fetch("/data/exercises.json")
      .then((r) => r.json())
      .then(setCatalog)
      .catch(() => setCatalog([]));
  }, []);
  const readFile = async (file?: File) => {
    if (!file) return;
    setError("");
    setFileName(file.name);
    setProcessingFile(true);
    try {
      const extracted = await extractWorkoutText(file, setFileStatus);
      if (!extracted.trim())
        throw new Error("Aucun texte détecté dans ce fichier.");
      setText(extracted);
      setAiParsed(null);
      setEditedParsed(null);
      setEditingExercise(null);
      setFileStatus("Fichier analysé — vérifiez le résultat ci-dessous.");
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Impossible d’analyser le fichier.",
      );
      setFileStatus("");
    } finally {
      setProcessingFile(false);
    }
  };
  const analyzeWithAi = async () => {
    if (!text.trim()) return;
    setAiBusy(true);
    setError("");
    try {
      const user = firebaseAuth.currentUser;
      const examples = user
        ? await loadSimilarImportCorrections(user.uid, text)
        : [];
      const result = await analyzeWorkoutWithAi(text, examples);
      setAiParsed(result);
      setEditedParsed(null);
      setEditingExercise(null);
      setFileStatus("Séance structurée par l’IA — vérifiez avant d’ajouter.");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Analyse IA impossible.",
      );
    } finally {
      setAiBusy(false);
    }
  };
  const save = async () => {
    if (!parsed.exercises.length) {
      setError(
        "Aucun exercice reconnu. Utilisez par exemple : Squat 4×8 — repos 2 min",
      );
      return;
    }
    setBusy(true);
    setError("");
    const user = firebaseAuth.currentUser;
    if (!user) {
      setBusy(false);
      setError("Connectez-vous pour enregistrer cette séance.");
      return;
    }
    try {
      const batch = writeBatch(firestore);
      const program = doc(collection(firestore, "programs"));
      batch.set(program, {
        owner_id: user.uid,
        title: parsed.title,
        description: "Importé depuis le programme de mon coach",
        duration_weeks: 1,
        client_ids: {},
        created_at: serverTimestamp(),
      });
      const workoutExercises = parsed.exercises.map((item, position) => {
        const catalogMatch = findCatalogExercise(catalog, item.name);
        return stripUndefined({
          id: crypto.randomUUID(),
          name: item.name,
          position,
          sets: item.sets,
          reps: item.reps,
          rest: item.rest,
          muscle: catalogMatch?.primaryMuscles?.[0] ?? "Non renseigné",
          done: 0,
          load: item.load ?? undefined,
          notes: item.notes,
          method: item.method,
          blockKey: item.blockKey ?? undefined,
          blockType: item.blockType ?? undefined,
          blockDuration: item.blockDuration ?? undefined,
          workSeconds: item.workSeconds ?? undefined,
          blockRest: item.blockRest ?? undefined,
          blockRounds: item.blockRounds ?? undefined,
          imageUrl: catalogMatch?.images?.[0]
            ? catalogImage(catalogMatch.images[0])
            : undefined,
          sourceUrl: catalogMatch ? catalogSource(catalogMatch.id) : undefined,
        });
      });
      const workout = doc(collection(firestore, "workouts"));
      batch.set(workout, {
        owner_id: user.uid,
        program_id: program.id,
        client_ids: {},
        title: parsed.title,
        position: 1,
        estimated_minutes: 45,
        exercises: workoutExercises,
        warmup: buildWarmupItems(
          parsed.exercises.map((item) => item.name).join(" "),
        ).map(([name, detail], position) => ({ name, detail, position })),
        created_at: serverTimestamp(),
      });
      if (
        aiParsed &&
        editedParsed &&
        importWasCorrected(aiParsed, editedParsed)
      ) {
        const correction = doc(collection(firestore, "import_corrections"));
        batch.set(correction, {
          user_id: user.uid,
          sourceText: text.slice(0, 12000),
          before: JSON.parse(JSON.stringify(aiParsed)),
          after: JSON.parse(JSON.stringify(editedParsed)),
          created_at: serverTimestamp(),
        });
      }
      await batch.commit();
      setBusy(false);
      onSaved({
        id: workout.id,
        title: parsed.title,
        subtitle: "Programme importé",
        duration: 45,
        exercises: workoutExercises,
        status: "planned",
        day: "À faire",
      });
      return;
    } catch (error) {
      setBusy(false);
      setError(
        error instanceof Error
          ? error.message
          : "Impossible de créer le programme Firebase.",
      );
      return;
    }
  };
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="modal-backdrop" />
        <Dialog.Content
          className="import-modal"
          aria-describedby="import-description"
        >
          <div className="modal-head">
            <div>
              <span className="eyebrow">PROGRAMME EXTERNE</span>
              <Dialog.Title>Importer la séance de votre coach</Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button aria-label="Fermer">
                <X />
              </button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="modal-intro" id="import-description">
            Importez le PDF ou la photo reçue de votre coach, ou collez
            directement son message.
          </Dialog.Description>
          <label
            className={"file-drop " + (processingFile ? "processing" : "")}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              void readFile(event.dataTransfer.files[0]);
            }}
          >
            <input
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp,text/plain,text/csv,.pdf,.jpg,.jpeg,.png,.webp,.txt,.csv"
              disabled={processingFile}
              onChange={(event) => void readFile(event.target.files?.[0])}
            />
            <span className="file-icon">
              <Upload />
            </span>
            <div>
              <b>{fileName || "Déposez le programme ici"}</b>
              <p>
                {fileStatus ||
                  "PDF, JPEG, PNG, TXT ou CSV · cliquez pour parcourir"}
              </p>
            </div>
            <span className="file-action">
              {processingFile ? "Analyse…" : "Choisir"}
            </span>
          </label>
          <div className="import-separator">
            <span>ou collez le texte</span>
          </div>
          <label>
            Texte de la séance
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setAiParsed(null);
                setEditedParsed(null);
                setEditingExercise(null);
              }}
              rows={8}
            />
          </label>
          <button
            className="ai-analyze"
            disabled={aiBusy || processingFile || !text.trim()}
            onClick={() => void analyzeWithAi()}
          >
            <Sparkles />
            {aiBusy ? "L’IA structure la séance…" : "Analyser avec l’IA"}
          </button>
          {aiParsed && (
            <p className="ai-success">
              <Check /> Analyse IA terminée : {aiParsed.exercises.length}{" "}
              exercices reconnus.
            </p>
          )}
          <div className="parse-summary">
            <div className="parse-summary-head">
              <div>
                <b>{parsed.title}</b>
                <span>{catalog.length} démonstrations disponibles</span>
              </div>
              <button
                type="button"
                className="secondary add-imported-exercise"
                onClick={addImportedExercise}
              >
                <Plus size={15} /> Ajouter un exercice
              </button>
            </div>
            {parsed.exercises.map((e, index) => {
              const match = findCatalogExercise(catalog, e.name);
              return (
                <div
                  className="parsed-row"
                  key={`${e.name}-${index}`}
                  draggable
                  onDragStart={() => setDraggedExercise(index)}
                  onDragEnd={() => setDraggedExercise(null)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => {
                    if (draggedExercise !== null)
                      moveImportedExercise(draggedExercise, index);
                    setDraggedExercise(null);
                  }}
                >
                  <span
                    className="drag-handle"
                    title="Déplacer l’exercice"
                    aria-label="Déplacer l’exercice"
                  >
                    ⋮⋮
                  </span>
                  {match?.images?.[0] ? (
                    <img src={catalogImage(match.images[0])} alt="" />
                  ) : (
                    <span>
                      <Check />
                    </span>
                  )}
                  <b>{e.name}</b>
                  {e.method && <em>{e.method}</em>}
                  <small>
                    {e.load && e.sets === 1
                      ? `${e.reps} × ${e.load}`
                      : `${e.sets} × ${e.reps}${e.load ? ` · ${e.load}` : ""}`}
                  </small>
                  <small>
                    {e.rest > 0
                      ? `Récupération : ${e.rest}s`
                      : "Récupération : —"}
                  </small>
                  {e.notes && (
                    <p className="parsed-instructions">
                      <b>Consignes :</b> {e.notes}
                    </p>
                  )}
                  <div className="parsed-actions">
                    <button
                      type="button"
                      className="text-button"
                      onClick={() =>
                        setEditingExercise(
                          editingExercise === index ? null : index,
                        )
                      }
                    >
                      <Pencil />{" "}
                      {editingExercise === index ? "Fermer" : "Modifier"}
                    </button>
                    <button
                      type="button"
                      className="text-button danger-text"
                      onClick={() => removeImportedExercise(index)}
                    >
                      <Trash2 /> Supprimer
                    </button>
                  </div>
                  {editingExercise === index && (
                    <div className="parsed-editor">
                      <label>
                        Exercice
                        <input
                          value={e.name}
                          onChange={(event) =>
                            updateImportedExercise(index, {
                              name: event.target.value,
                            })
                          }
                        />
                      </label>
                      <label>
                        Méthode
                        <input
                          value={e.method ?? ""}
                          onChange={(event) =>
                            updateImportedExercise(index, {
                              method: event.target.value || undefined,
                            })
                          }
                        />
                      </label>
                      <label>
                        Format de travail
                        <select
                          value={e.blockType ?? ""}
                          onChange={(event) =>
                            setImportedBlockType(
                              index,
                              (event.target.value ||
                                null) as AiWorkoutImport["exercises"][number]["blockType"],
                            )
                          }
                        >
                          <option value="">Séries classiques</option>
                          <option value="EMOM">EMOM</option>
                          <option value="AMRAP">AMRAP</option>
                          <option value="Tabata">Tabata</option>
                          <option value="Intervalles">Intervalles</option>
                          <option value="Circuit">Circuit</option>
                        </select>
                      </label>
                      <label>
                        Séries
                        <input
                          type="number"
                          min="1"
                          value={e.sets}
                          onChange={(event) =>
                            updateImportedExercise(index, {
                              sets: Math.max(
                                1,
                                Number(event.target.value) || 1,
                              ),
                            })
                          }
                        />
                      </label>
                      <label>
                        Répétitions
                        <input
                          value={e.reps}
                          onChange={(event) =>
                            updateImportedExercise(index, {
                              reps: event.target.value,
                            })
                          }
                        />
                      </label>
                      <label>
                        Charge
                        <input
                          value={e.load ?? ""}
                          placeholder="ex. 115 kg ou PDC"
                          onChange={(event) =>
                            updateImportedExercise(index, {
                              load: event.target.value || null,
                            })
                          }
                        />
                      </label>
                      <label>
                        Récupération (secondes)
                        <input
                          type="number"
                          min="0"
                          value={e.rest}
                          onChange={(event) =>
                            updateImportedExercise(index, {
                              rest: Math.max(
                                0,
                                Number(event.target.value) || 0,
                              ),
                            })
                          }
                        />
                      </label>
                      {e.blockType && (
                        <>
                          <label>
                            Durée totale (secondes)
                            <input
                              type="number"
                              min="1"
                              value={e.blockDuration ?? ""}
                              onChange={(event) =>
                                updateImportedExercise(index, {
                                  blockDuration:
                                    Number(event.target.value) || null,
                                })
                              }
                            />
                          </label>
                          <label>
                            Travail (secondes)
                            <input
                              type="number"
                              min="1"
                              value={e.workSeconds ?? ""}
                              disabled={e.blockType === "AMRAP"}
                              onChange={(event) =>
                                updateImportedExercise(index, {
                                  workSeconds:
                                    Number(event.target.value) || null,
                                })
                              }
                            />
                          </label>
                          <label>
                            Repos du bloc (secondes)
                            <input
                              type="number"
                              min="0"
                              value={e.blockRest ?? 0}
                              onChange={(event) =>
                                updateImportedExercise(index, {
                                  blockRest: Math.max(
                                    0,
                                    Number(event.target.value) || 0,
                                  ),
                                })
                              }
                            />
                          </label>
                          <label>
                            Nombre de tours
                            <input
                              type="number"
                              min="1"
                              value={e.blockRounds ?? 1}
                              onChange={(event) =>
                                updateImportedExercise(index, {
                                  blockRounds: Math.max(
                                    1,
                                    Number(event.target.value) || 1,
                                  ),
                                })
                              }
                            />
                          </label>
                        </>
                      )}
                      <label className="parsed-editor-wide">
                        Consignes
                        <textarea
                          rows={2}
                          value={e.notes ?? ""}
                          onChange={(event) =>
                            updateImportedExercise(index, {
                              notes: event.target.value || undefined,
                            })
                          }
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {error && (
            <div className="data-error">
              <CircleAlert />
              {error}
            </div>
          )}
          <div className="modal-actions">
            <Dialog.Close asChild>
              <button className="secondary">Annuler</button>
            </Dialog.Close>
            <button
              className="primary"
              disabled={busy || !parsed.exercises.length}
              onClick={save}
            >
              {busy ? "Import en cours…" : "Ajouter à mes programmes"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PlanningPage({ notify }: { notify: (message: string) => void }) {
  const [month, setMonth] = useState(() =>
    new Date().toISOString().slice(0, 7),
  );
  const [items, setItems] = useState<WorkoutListItem[]>([]);
  const [planned, setPlanned] = useState<PlannedWorkout[]>([]);
  const [selectedWorkout, setSelectedWorkout] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [phase, setPhase] = useState<"normal" | "deload">("normal");
  const user = firebaseAuth.currentUser;
  const refresh = async () => {
    if (!user) return;
    try {
      setItems(await loadFirebaseWorkouts(user.uid));
      setPlanned(await loadPlannedWorkouts(user.uid, month));
    } catch (error) {
      notify(error instanceof Error ? error.message : "Planning indisponible.");
    }
  };
  useEffect(() => {
    void refresh();
  }, [month]);
  const days = Array.from(
    {
      length: new Date(
        Number(month.slice(0, 4)),
        Number(month.slice(5, 7)),
        0,
      ).getDate(),
    },
    (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`,
  );
  const add = async () => {
    const workout = items.find(
      (item) => item.workout.id === selectedWorkout,
    )?.workout;
    if (!user || !workout || !selectedDate) return;
    try {
      await planWorkout(user.uid, workout, selectedDate, phase);
      await refresh();
      setSelectedDate("");
      notify(
        phase === "deload" ? "Semaine deload planifiée" : "Séance planifiée",
      );
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Impossible de planifier la séance.",
      );
    }
  };
  const remove = async (entry: PlannedWorkout) => {
    await unplanWorkout(entry.id);
    setPlanned((current) => current.filter((item) => item.id !== entry.id));
  };
  return (
    <div className="page">
      <PageTitle
        eyebrow="ORGANISATION"
        title="Mon planning"
        text="Prépare ton mois et associe chaque séance à une date."
      />
      <div className="planning-controls">
        <input
          type="month"
          value={month}
          onChange={(event) => setMonth(event.target.value)}
        />
        <select
          value={selectedWorkout}
          onChange={(event) => setSelectedWorkout(event.target.value)}
        >
          <option value="">Choisir une séance</option>
          {items.map((item) => (
            <option key={item.workout.id} value={item.workout.id}>
              {item.workout.title}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={selectedDate}
          min={`${month}-01`}
          max={`${month}-${String(days.length).padStart(2, "0")}`}
          onChange={(event) => setSelectedDate(event.target.value)}
        />
        <select
          value={phase}
          onChange={(event) =>
            setPhase(event.target.value as "normal" | "deload")
          }
        >
          <option value="normal">Semaine normale</option>
          <option value="deload">Deload (-20 à -30 %)</option>
        </select>
        <button
          className="primary"
          onClick={() => void add()}
          disabled={!selectedWorkout || !selectedDate}
        >
          <Plus /> Planifier
        </button>
      </div>
      <div className="planning-grid">
        {days.map((date) => {
          const entries = planned.filter((item) => item.date === date);
          return (
            <div
              className={"planning-day " + (entries.length ? "planned" : "")}
              key={date}
            >
              <b>
                {new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", {
                  weekday: "short",
                  day: "numeric",
                })}
              </b>
              {entries.length ? (
                entries.map((entry) => (
                  <div
                    className={
                      "planned-entry " + (entry.completed_at ? "completed" : "")
                    }
                    key={entry.id}
                  >
                    <span>
                      {entry.title}
                      <small>
                        {entry.completed_at
                          ? "Réalisée"
                          : entry.phase === "deload"
                            ? "Deload"
                            : "Prévue"}
                      </small>
                    </span>
                    <button
                      onClick={() => void remove(entry)}
                      aria-label="Retirer la séance"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))
              ) : (
                <small>Repos</small>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const seriesLabels = {
  progressive: "Progressive",
  biset: "Biset",
  triset: "Triset",
  normal: "Normale",
  warmup: "Échauffement",
  failure: "Échec",
  drop: "Dégressive",
};
function ExerciseCard({ item }: { item: VideoExercise }) {
  const [failed, setFailed] = useState("");
  const muscles = (list: string[]) =>
    list.map(m => frenchLabel(m, frenchMuscles, m)).join(", ");
  return (
    <div className="movement-card">
      <dl>
        <div><dt>Matériel</dt><dd>{frenchLabel(item.equipment, frenchEquipment, "Sans matériel")}</dd></div>
        <div><dt>Muscles principaux</dt><dd>{muscles(item.primaryMuscles)}</dd></div>
        {!!item.secondaryMuscles.length && <div><dt>Muscles secondaires</dt><dd>{muscles(item.secondaryMuscles)}</dd></div>}
      </dl>
      {item.gifUrl && (
        <figure>
          {failed === item.gifUrl ? (
            <p role="status">Animation indisponible. <button type="button" onClick={() => setFailed("")}>Réessayer</button></p>
          ) : (
            <img key={item.id} src={item.gifUrl} referrerPolicy="no-referrer"
              alt={item.name + " — muscles sollicités en rouge"}
              onError={() => setFailed(item.gifUrl!)} />
          )}
          <figcaption>Animation ExerciseDB · <a href="https://github.com/Alejor-Dev/ejercicios-dataset" target="_blank" rel="noreferrer">Alejor-Dev</a></figcaption>
        </figure>
      )}
      <section>
        <h3>Exécution du mouvement</h3>
        <ol>{item.instructions.map(step => <li key={step}>{step}</li>)}</ol>
      </section>
    </div>
  );
}

function blocks(items: Exercise[]) {
  const result = [];
  for (let i = 0; i < items.length;) {
    const first = items[i];
    const group = first.sets ? setGroup(items, i, 0) : [first];
    const kind = plannedSet(first, 0).kind;
    const complete =
      group.every((e) => e.sets === first.sets) &&
      first.plan?.length === first.sets &&
      first.plan.every((row) => row.kind === kind);
    const members = complete ? group : [first];
    result.push({ members, index: i });
    i += members.length;
  }
  return result;
}

function withRows(e: Exercise, plan: NonNullable<Exercise["plan"]>): Exercise {
  return {
    ...e,
    plan,
    sets: plan.length,
    load: plan[0].load,
    reps: plan[0].reps,
  };
}

function GroupCard({
  members,
  catalog,
  replace,
  watch,
  up,
  down,
}: {
  members: Exercise[];
  catalog: VideoExercise[];
  replace: (items: Exercise[]) => void;
  watch: (item: VideoExercise) => void;
  up?: () => void;
  down?: () => void;
}) {
  const [query, setQuery] = useState("");
  const first = members[0];
  const last = members[members.length - 1];
  const rows = (e: Exercise) =>
    Array.from({ length: e.sets }, (_, j) => plannedSet(e, j));
  const patch = (i: number, e: Exercise) =>
    replace(members.map((item, k) => (k === i ? e : item)));
  return (
    <section className="rf-card rf-group">
      <div className="rf-bar">
        <strong>
          {members.length === 2 ? "Biset" : "Triset"} · {first.sets} tour
          {first.sets > 1 ? "s" : ""}
        </strong>
        <button disabled={!up} onClick={up} aria-label="Monter le groupe">
          ↑
        </button>
        <button
          disabled={!down}
          onClick={down}
          aria-label="Descendre le groupe"
        >
          ↓
        </button>
        <button
          onClick={() =>
            replace(
              members
                .filter((e) => e.name)
                .map((e) =>
                  withRows(
                    { ...e, rest: last.rest },
                    rows(e).map((r) => ({
                      ...r,
                      kind:
                        r.kind === "biset" || r.kind === "triset"
                          ? "normal"
                          : r.kind,
                    })),
                  ),
                ),
            )
          }
        >
          Dissocier
        </button>
      </div>
      {members.map((e, i) => {
        const clip = catalog.find((c) => c.id === e.videoId);
        return (
          <div key={e.id} className="rf-member">
            <strong>
              A{i + 1} · {e.name || "Choisir un exercice"}
            </strong>
            {e.name && <RpeTarget exercise={e} onChange={targetRpe=>patch(i,{...e,targetRpe})}/>}
            {clip && <button onClick={() => watch(clip)}>Démo</button>}
            {i > 0 && (
              <details open={members.findIndex((m) => !m.name) === i}>
                <summary>
                  {e.name ? "Changer d’exercice" : "Bibliothèque"}
                </summary>
                <input
                  type="search"
                  aria-label={"Chercher A" + (i + 1)}
                  placeholder="Rechercher un exercice"
                  value={query}
                  onChange={(ev) => setQuery(ev.target.value)}
                />
                <div className="rf-choices">
                  {catalog
                    .filter((c) =>
                      normalizeName(c.name).includes(normalizeName(query)),
                    )
                    .slice(0, 40)
                    .map((c) => (
                      <button
                        key={c.id}
                        onClick={(ev) => {
                          ev.currentTarget
                            .closest("details")
                            ?.removeAttribute("open");
                          patch(i, {
                            ...e,
                            name: c.name,
                            videoId: c.id,
                            muscle: c.primaryMuscles
                              .map((m) => frenchLabel(m, frenchMuscles, m))
                              .join(", "),
                            instructions: c.instructions,
                          });
                          setQuery("");
                        }}
                      >
                        {c.name}
                      </button>
                    ))}
                </div>
              </details>
            )}{" "}
            {e.name && (
              <input
                placeholder="Consigne"
                value={e.notes ?? ""}
                onChange={(ev) => patch(i, { ...e, notes: ev.target.value })}
              />
            )}
          </div>
        );
      })}
      {rows(first).map((_, j) => (
        <div key={j}>
          <div className="rf-bar">
            <b>Tour {j + 1}</b>
            <span>Kg · Reps</span>
            <button
              disabled={first.sets === 1}
              onClick={() =>
                replace(
                  members.map((e) =>
                    withRows(
                      e,
                      rows(e).filter((_, k) => k !== j),
                    ),
                  ),
                )
              }
              aria-label={"Retirer le tour " + (j + 1)}
            >
              ×
            </button>
          </div>
          {members.map((e, i) => (
            <div key={e.id} className="rf-round">
              <span>
                A{i + 1} · {e.name}
              </span>
              {(["load", "reps"] as const).map((field) => (
                <input
                  key={field}
                  aria-label={
                    e.name +
                    " tour " +
                    (j + 1) +
                    (field === "load" ? " kg" : " répétitions")
                  }
                  placeholder={field === "load" ? "Kg" : "Reps"}
                  inputMode={field === "load" ? "decimal" : "text"}
                  value={plannedSet(e, j)[field].replace(/ kg$/i, "")}
                  onChange={(ev) =>
                    patch(
                      i,
                      withRows(
                        e,
                        rows(e).map((r, k) =>
                          k === j
                            ? {
                                ...r,
                                [field]:
                                  field === "load"
                                    ? ev.target.value.replace(",", ".")
                                    : ev.target.value,
                              }
                            : r,
                        ),
                      ),
                    )
                  }
                />
              ))}
            </div>
          ))}
        </div>
      ))}
      <div className="rf-meta">
        <label>
          Repos après le tour{" "}
          <input
            type="number"
            min={0}
            value={last.rest}
            onChange={(ev) =>
              patch(members.length - 1, {
                ...last,
                rest: Math.max(0, Math.round(Number(ev.target.value))),
              })
            }
          />{" "}
          s
        </label>
      </div>
      <button
        className="rf-add"
        onClick={() =>
          replace(
            members.map((e) =>
              withRows(e, [...rows(e), { ...plannedSet(e, e.sets - 1) }]),
            ),
          )
        }
      >
        + Ajouter un tour
      </button>
    </section>
  );
}

function SetCard({
  group,
  exercises,
  exercise: e,
  index,
  change,
  remove,
  move,
  last,
}: {
  exercises: Exercise[];
  exercise: Exercise;
  index: number;
  change: (patch: Partial<Exercise>) => void;
  remove: () => void;
  move: (direction: number) => void;
  last: boolean;
  group: (size: number) => void;
}) {
  const rows = Array.from({ length: Math.max(1, e.sets) }, (_, j) =>
    plannedSet(e, j),
  );
  const save = (plan: typeof rows) =>
    change({ plan, sets: plan.length, load: plan[0].load, reps: plan[0].reps });
  return (
    <section className="rf-card">
      <div className="rf-line">
        <span
          draggable
          title="Glisser pour déplacer"
          onDragStart={(ev) => {
            ev.dataTransfer.setData("application/x-repflow", String(index));
            ev.dataTransfer.effectAllowed = "move";
          }}
          className="rf-grip"
        >
          ⠿
        </span>
        {e.imageUrl && <img src={e.imageUrl} alt="" />}
        <input
          aria-label="Nom de l’exercice"
          placeholder="Nom de l’exercice"
          value={e.name}
          readOnly={!!e.videoId}
          onChange={(ev) => change({ name: ev.target.value })}
        />
        <button aria-label="Monter" disabled={!index} onClick={() => move(-1)}>
          ↑
        </button>
        <button aria-label="Descendre" disabled={last} onClick={() => move(1)}>
          ↓
        </button>
        <button aria-label="Supprimer l’exercice" onClick={remove}>
          <Trash2 size={16} />
        </button>
      </div>
      <RpeTarget exercise={e} onChange={targetRpe=>change({targetRpe})}/>
      <div className="rf-meta">
        <input
          aria-label="Note"
          placeholder="Ajouter une consigne…"
          value={e.notes ?? ""}
          onChange={(ev) => change({ notes: ev.target.value })}
        />
        <label>
          Repos{" "}
          <input
            aria-label="Repos en secondes"
            type="number"
            min={0}
            value={e.rest}
            onChange={(ev) =>
              change({ rest: Math.max(0, Math.round(Number(ev.target.value))) })
            }
          />{" "}
          s
        </label>
      </div>
      <div className="rf-series rf-head">
        <span>N°</span>
        <span>Type</span>
        <span>Kg</span>
        <span>Reps</span>
      </div>
      {rows.map((row, j) => {
        const update = (patch: Partial<typeof row>) =>
          save(rows.map((r, k) => (k === j ? { ...r, ...patch } : r)));
        return (
          <div key={j} className="rf-series">
            <b>{j + 1}</b>
            <select
              aria-label={`Type de série ${j + 1}`}
              value={row.kind}
              onChange={(ev) =>
                ev.target.value === "biset"
                  ? group(2)
                  : ev.target.value === "triset"
                    ? group(3)
                    : update({ kind: ev.target.value as typeof row.kind })
              }
            >
              {Object.entries(seriesLabels).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
            <input
              aria-label={`Charge série ${j + 1}`}
              inputMode="decimal"
              placeholder="—"
              value={row.load.replace(/ kg$/i, "")}
              onChange={(ev) =>
                update({ load: ev.target.value.replace(",", ".") })
              }
            />
            <input
              aria-label={`Répétitions série ${j + 1}`}
              value={row.reps}
              onChange={(ev) => update({ reps: ev.target.value })}
            />
            <button
              disabled={rows.length === 1}
              aria-label={`Retirer la série ${j + 1}`}
              onClick={() => save(rows.filter((_, k) => k !== j))}
            >
              <X size={15} />
            </button>
          </div>
        );
      })}
      {rows.some((row) => row.kind === "progressive") && (
        <small>
          Progressive · Saisissez une charge croissante au fil des séries.
        </small>
      )}
      {rows.map((row, j) => {
        if (row.kind !== "biset" && row.kind !== "triset") return null;
        const group = setGroup(exercises, index, j);
        return (
          <p key={j}>
            Série {j + 1} · {seriesLabels[row.kind]} ·{" "}
            {group.length > 1
              ? group.map((item) => item.name).join(" → ") + " · repos à la fin"
              : "Ajoutez " +
                (row.kind === "biset"
                  ? "un exercice suivant"
                  : "deux exercices suivants") +
                " avec cette série pour activer l’enchaînement."}
          </p>
        );
      })}
      <button
        className="rf-add"
        onClick={() =>
          save([...rows, { ...rows[rows.length - 1], kind: "normal" }])
        }
      >
        + Ajouter une série
      </button>
    </section>
  );
}

function SessionComposer({
  exercises,
  setExercises,
  move,
  notify,
}: {
  exercises: Exercise[];
  setExercises: React.Dispatch<React.SetStateAction<Exercise[]>>;
  move: (from: number, to: number) => void;
  notify: (message: string) => void;
}) {
  const [catalog, setCatalog] = useState<VideoExercise[]>([]);
  const [search, setSearch] = useState("");
  const [muscle, setMuscle] = useState("");
  const [equipment, setEquipment] = useState("");
  const [demo, setDemo] = useState<VideoExercise | null>(null);
  const [failed, setFailed] = useState(false);
  const [limit, setLimit] = useState(25);
  const [open, setOpen] = useState(false);
  const [zone, setZone] = useState<MuscleZone | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    loadVideoCatalog(controller.signal)
      .then(setCatalog)
      .catch(() => {
        if (!controller.signal.aborted) {
          setFailed(true);
          notify("Le guide est indisponible.");
        }
      });
    return () => controller.abort();
  }, []);
  const muscleLabel = (v: string) => frenchLabel(v, frenchMuscles, v);
  const gear = (item: CatalogExercise) =>
    frenchLabel(item.equipment, frenchEquipment, "Matériel libre");
  const results = useMemo(
    () =>
      catalog.filter(
        (item) =>
          (!muscle || item.primaryMuscles.map(muscleLabel).includes(muscle)) &&
          (!equipment || gear(item) === equipment) &&
          normalizeName(
            [
              item.name,
              item.englishName,
              item.originalName,
              item.animationName,
              gear(item),
              ...item.primaryMuscles.map(muscleLabel),
            ].join(" "),
          ).includes(normalizeName(search)),
      ),
    [catalog, search, muscle, equipment],
  );
  const add = (item: VideoExercise) => {
    const id = crypto.randomUUID();
    setExercises((prev) => [
      ...prev,
      {
        id,
        name: item.name,
        videoId: item.id,
        sets: 1,
        reps: "10",
        load: "",
        rest: 90,
        done: 0,
        muscle:
          item?.primaryMuscles.map(muscleLabel).join(", ") || "Non renseigné",
        ...(item?.images[0] ? { imageUrl: catalogImage(item.images[0]) } : {}),
        ...(item?.instructions.length
          ? { instructions: item.instructions }
          : {}),
      },
    ]);
    setOpen(false);
    requestAnimationFrame(() => {
      const el = document.getElementById("rf-" + id);
      el?.scrollIntoView({ block: "nearest" });
      if (!item) el?.querySelector("input")?.focus();
    });
  };
  return (
    <div className="rf-grid">
      <div className="rf-main">
        <div className="rf-bar">
          <strong>Exercices · {exercises.length}</strong>
          <small>1 série par défaut</small>
        </div>
        {!exercises.length && (
          <p className="rf-empty">
            Ajoutez un exercice avec sa démo depuis la bibliothèque.
          </p>
        )}
        {blocks(exercises).map(({ members, index }) => {
          const e = members[0];
          if (members.length > 1)
            return (
              <GroupCard
                key={e.id}
                members={members}
                catalog={catalog}
                watch={setDemo}
                up={index ? () => move(index, index - 1) : undefined}
                down={
                  index + members.length < exercises.length
                    ? () => move(index, index + members.length)
                    : undefined
                }
                replace={(items) =>
                  setExercises((prev) => [
                    ...prev.slice(0, index),
                    ...items,
                    ...prev.slice(index + members.length),
                  ])
                }
              />
            );
          const clip = e.videoId
            ? catalog.find(
                (v) => v.id === e.videoId || v.sourceId === e.videoId,
              )
            : findExerciseVideo(catalog, e.name);
          return (
            <div
              id={"rf-" + e.id}
              key={e.id}
              onDragOver={(ev) => ev.preventDefault()}
              onDrop={(ev) => {
                ev.preventDefault();
                const source = ev.dataTransfer.getData("application/x-repflow");
                if (source !== "" && exercises[Number(source)])
                  move(Number(source), index);
              }}
            >
              {clip && (
                <button className="rf-watch" onClick={() => setDemo(clip)}>
                  <Video size={16} /> Démo · {clip.name}
                </button>
              )}
              <SetCard
                group={(size) => {
                  const lead = withRows(
                    { ...e, rest: 0 },
                    Array.from({ length: e.sets }, (_, j) => ({
                      ...plannedSet(e, j),
                      kind: size === 2 ? "biset" : "triset",
                    })),
                  );
                  const partners = Array.from({ length: size - 1 }, (_, k) => ({
                    id: crypto.randomUUID(),
                    name: "",
                    sets: e.sets,
                    reps: "10",
                    rest: k === size - 2 ? e.rest : 0,
                    done: 0,
                    muscle: "",
                  }));
                  setExercises((prev) => [
                    ...prev.slice(0, index),
                    lead,
                    ...partners,
                    ...prev.slice(index + 1),
                  ]);
                }}
                exercises={exercises}
                exercise={clip && e.videoId ? { ...e, name: clip.name } : e}
                index={index}
                last={index === exercises.length - 1}
                move={(n) => move(index, index + n)}
                remove={() =>
                  setExercises((prev) => prev.filter((_, k) => k !== index))
                }
                change={(patch) =>
                  setExercises((prev) =>
                    prev.map((row, k) =>
                      k === index ? { ...row, ...patch } : row,
                    ),
                  )
                }
              />
            </div>
          );
        })}
      </div>
      <aside className={open ? "rf-side expanded" : "rf-side"}>
        <div className="rf-summary">
          <strong>{exercises.reduce((n, e) => n + e.sets, 0)} séries</strong>
          <small>
            {[
              ...new Set(
                exercises
                  .map((e) => e.muscle)
                  .filter((m) => m && m !== "Non renseigné"),
              ),
            ].join(" · ") || "Muscles ciblés"}
          </small>
          {!!exercises.length && (
            <details>
              <summary>Carte musculaire</summary>
              <WorkoutMuscleMap
                exercises={exercises}
                selected={zone}
                onSelect={setZone}
              />
            </details>
          )}
        </div>
        <button
          className="rf-mobile"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Retour à la séance" : "＋ Ajouter un exercice"}
        </button>
        <div className="rf-library">
          <strong>Bibliothèque</strong>
          <input
            type="search"
            aria-label="Rechercher un exercice"
            placeholder="Rechercher un exercice…"
            value={search}
            onChange={(ev) => setSearch(ev.target.value)}
          />
          <div className="rf-filters">
            <select
              aria-label="Muscle"
              value={muscle}
              onChange={(ev) => setMuscle(ev.target.value)}
            >
              <option value="">Tous les muscles</option>
              {[
                ...new Set(
                  catalog.flatMap((i) => i.primaryMuscles.map(muscleLabel)),
                ),
              ]
                .sort()
                .map((v) => (
                  <option key={v}>{v}</option>
                ))}
            </select>
            <select
              aria-label="Matériel"
              value={equipment}
              onChange={(ev) => setEquipment(ev.target.value)}
            >
              <option value="">Tout matériel</option>
              {[...new Set(catalog.map(gear))].sort().map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </div>
          <div className="rf-results">
            {results.slice(0, limit).map((i) => (
              <div className="rf-choice" key={i.id}>
                <button
                  onClick={() => setDemo(i)}
                  aria-label={"Démo de " + i.name}
                >
                  {i.images[0] ? (
                    <img
                      loading="lazy"
                      src={catalogImage(i.images[0])}
                      alt=""
                    />
                  ) : (
                    <Video size={18} />
                  )}
                  <span>
                    {i.name}
                    <small>
                      {i.primaryMuscles.map(muscleLabel).join(", ")} · {gear(i)}
                    </small>
                  </span>
                  <b>Démo</b>
                </button>
                <button aria-label={"Ajouter " + i.name} onClick={() => add(i)}>
                  <Plus size={18} />
                </button>
              </div>
            ))}
            {!results.length && (
              <p>
                {failed
                  ? "Fiches indisponibles"
                  : catalog.length
                    ? "Aucun résultat"
                    : "Chargement…"}
              </p>
            )}
            {results.length > limit && (
              <button onClick={() => setLimit(limit + 25)}>Voir plus</button>
            )}
          </div>
        </div>
      </aside>
      <Dialog.Root
        open={!!demo}
        onOpenChange={(v) => {
          if (!v) setDemo(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="rf-screen" />
          <Dialog.Content
            className="rf-preview movement-dialog"
            aria-describedby={undefined}
          >
            <Dialog.Title>{demo?.name}</Dialog.Title>
            {demo && <ExerciseCard item={demo} />}
            <Dialog.Close asChild>
              <button className="secondary">Fermer</button>
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
function SessionsPage({
  onOpen,
  onImport,
  notify,
  activeWorkoutId,
}: {
  onOpen: (workout: Workout) => void;
  onImport: () => void;
  notify: (message: string) => void;
  activeWorkoutId: string | null;
}) {
  const [items, setItems] = useState<WorkoutListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState("");
  const [pendingDelete, setPendingDelete] = useState<WorkoutListItem | null>(
    null,
  );
  const [editing, setEditing] = useState<WorkoutListItem | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editExercises,setEditExercises]=useState<Exercise[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);
  const [sharingId, setSharingId] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [sessionFilter, setSessionFilter] = useState<"coach" | "mine" | "all">(
    "mine",
  );
  const ownId = firebaseAuth.currentUser?.uid;
  const filteredItems = items.filter(
    (item) =>
      sessionFilter === "all" ||
      (sessionFilter === "mine"
        ? item.ownerId === ownId
        : item.ownerId !== ownId),
  );

  const shareWorkout = async (item: WorkoutListItem) => {
    const user = firebaseAuth.currentUser;
    if (!user) return;
    setSharingId(item.workout.id);
    try {
      const token = await createWorkoutShare(user.uid, item.workout);
      setShareUrl(
        `${window.location.origin}${window.location.pathname}?share=${token}`,
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : "Partage impossible.");
    } finally {
      setSharingId("");
    }
  };

  const refresh = async () => {
    const user = firebaseAuth.currentUser;
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setItems(await loadFirebaseWorkouts(user.uid));
    } catch (error) {
      notify(error instanceof Error ? error.message : "Chargement impossible.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);
  const remove = async (item: WorkoutListItem) => {
    const user = firebaseAuth.currentUser;
    if (!user) return;
    setDeleting(item.programId);
    try {
      await deleteFirebaseWorkout(item.programId, item.workout.id);
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Suppression impossible.",
      );
      setDeleting("");
      return;
    }
    setDeleting("");
    setItems((current) =>
      current.filter((row) => row.programId !== item.programId),
    );
    setPendingDelete(null);
    notify("Séance supprimée");
  };

  const [saveError, setSaveError] = useState("");
  useEffect(() => setSaveError(""), [editing, editTitle, editExercises]);
  const unnamed = editExercises.findIndex(e => !e.name.trim());
  const editIssue = !editTitle.trim() ? "Donnez un nom à la séance."
    : !editExercises.length ? "Ajoutez au moins un exercice."
    : unnamed >= 0 ? `Complétez l’exercice n° ${unnamed + 1}.` : "";
  const saveEdit = async () => {
    if (!editing || editIssue || savingEdit) return;
    setSaveError("");
    setSavingEdit(true);
    try {
      const exercises = editExercises
        .filter((exercise) => exercise.name.trim())
        .map((exercise, position) => stripUndefined({
          ...exercise,
          name: exercise.name.trim(),
          position,
          done: 0,
        }));
      if (editing.workout.id === "new") {
        const user = firebaseAuth.currentUser;
        if (!user) throw new Error("Votre session a expiré.");
        const created = await createPersonalWorkout(user.uid, editTitle, exercises);
        setSessionFilter("mine");
        setItems(current => [created, ...current.filter(row => row.workout.id !== created.workout.id)]);
      } else {
        await updateFirebaseWorkout(editing.workout.id, editTitle, exercises);
      }
      setItems((current) =>
        current.map((item) =>
          item.workout.id === editing.workout.id
            ? {
                ...item,
                workout: {
                  ...item.workout,
                  title: editTitle.trim(),
                  exercises,
                },
              }
            : item,
        ),
      );
      setEditing(null);
      notify(editing.workout.id === "new" ? "Séance créée" : "Séance modifiée");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Enregistrement impossible. Réessayez.");
    } finally {
      setSavingEdit(false);
    }
  };
  const moveEditExercise = (from: number, to: number) => {
    if (from === to) return;
    setEditExercises((current) => {
      const list = blocks(current);
      const locate = (pos:number)=>list.findIndex(b=>pos>=b.index && pos<b.index+b.members.length);
      const source=locate(from), target=locate(to);
      if(source<0 || target<0) return current;
      list.splice(target,0,list.splice(source,1)[0]);
      return list.flatMap(b=>b.members);
    });
  };

  return (
    <div className="page">
      <div className="page-actions">
        <PageTitle
          eyebrow="MES ENTRAÎNEMENTS"
          title="Mes séances"
          text="Choisissez une séance à commencer ou supprimez un ancien import."
        />
        <div className="session-create-actions">
          <button className="secondary" onClick={onImport}>
            <Upload /> Importer
          </button>
          <button
            className="primary"
            onClick={() => {
              setSessionFilter("mine");
              setEditing({
                ownerId: ownId,
                programId: "new",
                createdAt: new Date().toISOString(),
                workout: {
                  id: "new",
                  title: "",
                  subtitle: "Séance personnelle",
                  duration: 45,
                  exercises: [],
                  status: "planned",
                  day: "",
                },
              });
              setEditTitle("");
              setEditExercises([]);
            }}
          >
            <Plus /> Créer une séance
          </button>
        </div>
      </div>
      <div
        className="session-source-tabs"
        role="tablist"
        aria-label="Origine des séances"
      >
        <button
          className={sessionFilter === "coach" ? "active" : ""}
          onClick={() => setSessionFilter("coach")}
        >
          Mon coach{" "}
          <span>{items.filter((item) => item.ownerId !== ownId).length}</span>
        </button>
        <button
          className={sessionFilter === "mine" ? "active" : ""}
          onClick={() => setSessionFilter("mine")}
        >
          Mes séances{" "}
          <span>{items.filter((item) => item.ownerId === ownId).length}</span>
        </button>
        <button
          className={sessionFilter === "all" ? "active" : ""}
          onClick={() => setSessionFilter("all")}
        >
          Toutes
        </button>
      </div>
      {loading ? (
        <div
          className="session-list loading-list"
          aria-label="Chargement des séances"
        >
          {[1, 2, 3].map((item) => (
            <div className="skeleton-session" key={item}>
              <span />
              <div>
                <i />
                <i />
                <i />
              </div>
            </div>
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="data-empty">
          <Dumbbell />
          <h3>Aucune séance enregistrée</h3>
          <p>
            {sessionFilter === "coach"
              ? "Votre coach ne vous a encore attribué aucune séance."
              : "Aucune séance dans cette catégorie."}
          </p>
          <button className="primary" onClick={onImport}>
            Importer une séance
          </button>
        </div>
      ) : (
        <div className="session-list">
          {filteredItems.map((item) => (
            <article className="session-list-card" key={item.workout.id}>
              <span className="program-icon">
                <Dumbbell />
              </span>
              <div>
                <small>
                  {item.ownerId !== ownId
                    ? "PRÉPARÉE PAR MON COACH · "
                    : "MA SÉANCE · "}
                  {new Intl.DateTimeFormat("fr-FR", {
                    dateStyle: "medium",
                  }).format(new Date(item.createdAt))}
                </small>
                <h3>{item.workout.title}</h3>
                <p>
                  {item.workout.exercises.length} exercices · environ{" "}
                  {item.workout.duration} min
                </p>
              </div>
              <button
                className={
                  activeWorkoutId === item.workout.id ? "primary" : "secondary"
                }
                onClick={() => onOpen(item.workout)}
              >
                <Play />{" "}
                {activeWorkoutId === item.workout.id
                  ? "Continuer"
                  : "Commencer"}
              </button>
              <button
                className="secondary"
                disabled={item.ownerId !== firebaseAuth.currentUser?.uid}
                title={
                  item.ownerId !== firebaseAuth.currentUser?.uid
                    ? "Séance gérée par votre coach"
                    : "Modifier la séance"
                }
                onClick={() => {
                  setEditing(item);
                  setEditTitle(item.workout.title);
                  setEditExercises(item.workout.exercises);
                }}
              >
                Modifier
              </button>
              <button
                className="secondary share-session"
                disabled={sharingId === item.workout.id}
                onClick={() => void shareWorkout(item)}
              >
                <Share2 />{" "}
                {sharingId === item.workout.id ? "Création…" : "Partager"}
              </button>
              <button
                className="delete-session"
                disabled={
                  deleting === item.programId ||
                  item.ownerId !== firebaseAuth.currentUser?.uid
                }
                onClick={() => setPendingDelete(item)}
                title="Supprimer la séance"
              >
                <Trash2 />
              </button>
            </article>
          ))}
        </div>
      )}
      <AlertDialog.Root
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => !open && setPendingDelete(null)}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="modal-backdrop" />
          <AlertDialog.Content className="confirm-dialog">
            <AlertDialog.Title>Supprimer cette séance ?</AlertDialog.Title>
            <AlertDialog.Description>
              « {pendingDelete?.workout.title} » sera définitivement supprimée
              avec toutes ses séries.
            </AlertDialog.Description>
            <div className="modal-actions">
              <AlertDialog.Cancel asChild>
                <button className="secondary">Annuler</button>
              </AlertDialog.Cancel>
              <AlertDialog.Action asChild>
                <button
                  className="danger-button"
                  disabled={
                    !pendingDelete || deleting === pendingDelete.programId
                  }
                  onClick={() => pendingDelete && void remove(pendingDelete)}
                >
                  {deleting ? "Suppression…" : "Supprimer"}
                </button>
              </AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
      <Dialog.Root
        open={Boolean(shareUrl)}
        onOpenChange={(open) => !open && setShareUrl("")}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="modal-backdrop" />
          <Dialog.Content className="confirm-dialog share-dialog">
            <Dialog.Title>Partager cette séance</Dialog.Title>
            <Dialog.Description>
              Envoyez ce lien à une personne qui possède Repflow. Elle pourra
              consulter la séance puis l’ajouter à son compte.
            </Dialog.Description>
            <label>
              Lien valable 30 jours
              <input
                value={shareUrl}
                readOnly
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
            <div className="modal-actions">
              <Dialog.Close asChild>
                <button className="secondary">Fermer</button>
              </Dialog.Close>
              <button
                className="primary"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(shareUrl)
                    .then(() => notify("Lien copié"))
                }
              >
                Copier le lien
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <Dialog.Root
        open={Boolean(editing)}
        onOpenChange={(open) => !open && !savingEdit && setEditing(null)}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="modal-backdrop" />
          <Dialog.Content className="rf-composer" aria-describedby={undefined}>
            <header><Dialog.Title>{editing?.workout.id==="new"?"Créer une séance":"Modifier la séance"}</Dialog.Title>
            <input aria-label="Nom de la séance" placeholder="Nom de la séance" value={editTitle} onChange={ev=>setEditTitle(ev.target.value)} enterKeyHint="done" onKeyDown={ev => { if (ev.key === "Enter") ev.currentTarget.blur(); }} autoFocus/></header>
            <SessionComposer exercises={editExercises} setExercises={setEditExercises} move={moveEditExercise} notify={notify}/>
            <div className="modal-actions">
              <small role="alert" style={{marginRight:"auto", overflowWrap:"anywhere"}}>{saveError || editIssue}</small>
              <Dialog.Close asChild>
                <button className="secondary" disabled={savingEdit}>Annuler</button>
              </Dialog.Close>
              <button
                className="primary"
                disabled={Boolean(editIssue) || savingEdit}
                onClick={() => void saveEdit()}
              >
                {savingEdit ? "Enregistrement…" : "Enregistrer"}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

const academyDisciplines = [
  { name: "Musculation", text: "Développer force, muscle ou endurance avec des charges, des machines ou le poids du corps.", focus: "Séries · répétitions · charge" },
  { name: "Calisthénie", text: "Maîtriser son corps avec tractions, dips, handstand, planche et progressions techniques.", focus: "Contrôle · gainage · leviers" },
  { name: "HYROX", text: "Alterner course et ateliers fonctionnels comme le sled, les fentes, le rameur et les wall balls.", focus: "Endurance · force · rythme" },
  { name: "CrossFit", text: "Combiner gymnastique, haltérophilie et cardio dans des séances variées et souvent chronométrées.", focus: "Technique · intensité · variété" },
  { name: "Powerlifting", text: "Améliorer la force maximale au squat, développé couché et soulevé de terre.", focus: "Force · spécificité · récupération" },
  { name: "Haltérophilie", text: "Développer puissance et coordination avec l’arraché et l’épaulé-jeté.", focus: "Vitesse · mobilité · précision" },
  { name: "Running", text: "Développer l’endurance avec footing, intervalles, tempo et sorties longues.", focus: "Allure · volume · récupération" },
  { name: "Mobilité", text: "Améliorer l’amplitude active et le contrôle articulaire sans forcer dans la douleur.", focus: "Amplitude · respiration · contrôle" },
];

const academyMethods = [
  { name: "Hypertrophie", range: "6–15 répétitions le plus souvent", text: "Choisissez une charge qui laisse environ 1 à 3 répétitions possibles à la fin de la série. Quand toutes les séries atteignent le haut de la fourchette avec une technique propre, augmentez légèrement la charge." },
  { name: "Force", range: "1–6 répétitions", text: "Charges lourdes, repos longs de 2 à 5 minutes et exécution très contrôlée. La priorité reste la qualité du mouvement, pas l’échec systématique." },
  { name: "Endurance musculaire", range: "15–30 répétitions ou temps long", text: "Charges légères à modérées et repos plus courts. Le but est de maintenir l’effort et la technique malgré la fatigue." },
  { name: "Puissance", range: "1–5 répétitions explosives", text: "Déplacer une charge adaptée avec vitesse tout en gardant le contrôle. Arrêtez la série lorsque la vitesse chute nettement." },
  { name: "Progression", range: "Charge, répétitions ou séries", text: "La surcharge progressive consiste à augmenter une seule variable progressivement : quelques répétitions, un peu de charge, une série ou une meilleure amplitude." },
];

const academyTerms = [
  ["Scapula", "L’omoplate. Elle glisse sur la cage thoracique et doit pouvoir s’élever, s’abaisser, se rapprocher ou s’écarter selon le mouvement."],
  ["Rétraction scapulaire", "Rapprocher doucement les omoplates, comme pour tenir un crayon entre elles. Utile sur certains tirages et développés."],
  ["Protraction scapulaire", "Éloigner les omoplates l’une de l’autre. Importante en fin de pompe et dans plusieurs mouvements de calisthénie."],
  ["Rétroversion du bassin", "Faire pivoter le bassin pour rapprocher légèrement le pubis des côtes et réduire la cambrure excessive."],
  ["Antéversion du bassin", "Incliner le bassin vers l’avant, ce qui accentue la courbure lombaire. Ce n’est pas toujours mauvais : cela dépend du mouvement et de l’amplitude."],
  ["Gainage", "Créer une tension coordonnée du tronc pour transmettre la force et contrôler la colonne, sans forcément rentrer le ventre au maximum."],
  ["Amplitude", "Distance parcourue pendant une répétition. Utilisez l’amplitude que vous contrôlez sans douleur et faites-la progresser progressivement."],
  ["Tempo", "Vitesse des phases du mouvement. Par exemple 3-1-1 signifie trois secondes de descente, une pause, puis une seconde de montée."],
  ["RIR", "Repetitions In Reserve : estimation du nombre de répétitions encore possibles. RIR 2 signifie que vous auriez pu faire environ deux répétitions propres de plus."],
  ["RPE", "Échelle d’effort de 1 à 10. Un RPE 8 correspond approximativement à deux répétitions en réserve."],
  ["Concentrique", "Phase où le muscle se raccourcit pour produire le mouvement, comme la montée d’un curl."],
  ["Excentrique", "Phase où le muscle résiste en s’allongeant, comme la descente contrôlée d’un squat."],
  ["Chaîne cinétique", "Ensemble des articulations et muscles qui coopèrent. Un défaut à la cheville peut par exemple modifier le mouvement du genou ou de la hanche."],
  ["Valgus du genou", "Déplacement du genou vers l’intérieur. Il peut être naturel à faible niveau, mais doit rester contrôlé et sans douleur sous charge."],
];

type GuideDiscipline = "gym" | "calisthenics" | "streetlifting";
const disciplineGuides: Array<{ id: GuideDiscipline; name: string; tagline: string; equipment: string; sessions: string[] }> = [
  { id: "gym", name: "Musculation en salle", tagline: "Machines, haltères et barres pour construire muscle et force.", equipment: "Haltères · barres · machines · poulies", sessions: ["Push : pectoraux, épaules, triceps", "Pull : dos, biceps, arrière d’épaule", "Legs : quadriceps, ischios, fessiers, mollets"] },
  { id: "calisthenics", name: "Calisthénie", tagline: "Progressions au poids du corps, figures et contrôle moteur.", equipment: "Barre fixe · parallèles · anneaux · élastiques", sessions: ["Bases : pompes, tractions, dips, squats", "Skills : handstand, muscle-up, front lever", "Gainage : hollow body, L-sit, planche"] },
  { id: "streetlifting", name: "Streetlifting", tagline: "Force lestée sur les mouvements fondamentaux de calisthénie.", equipment: "Ceinture de lest · disques · barre fixe · parallèles", sessions: ["Tractions lestées : séries de force", "Dips lestés : séries de force", "Muscle-up et squat selon la fédération"] },
];

const calisthenicsSkills = [
  { name: "Hollow body hold", level: "Fondation", type: "Gainage", prerequisite: "Aucun", target: "3 × 30–45 s", steps: ["Dead bug contrôlé", "Hollow tuck", "Une jambe tendue", "Hollow complet"], cue: "Plaquez doucement les lombaires et gardez les côtes vers le bassin." },
  { name: "Support hold", level: "Fondation", type: "Appui", prerequisite: "10 pompes propres", target: "3 × 30 s", steps: ["Appui sur banc", "Appui sur parallèles pieds assistés", "Support libre", "Support avec dépression scapulaire"], cue: "Bras tendus, épaules abaissées et corps grand." },
  { name: "L-sit", level: "Débutant", type: "Statique", prerequisite: "Support hold 30 s", target: "3 × 15–20 s", steps: ["Tuck sit", "Une jambe tendue", "L-sit alterné", "L-sit complet", "V-sit progressif"], cue: "Poussez fort dans les parallèles et évitez de laisser les épaules monter." },
  { name: "Crow / Frog stand", level: "Débutant", type: "Équilibre", prerequisite: "20 s de planche haute", target: "3 × 20 s", steps: ["Transfert de poids mains au sol", "Un pied décollé", "Frog stand", "Crow avec genoux décollés"], cue: "Regardez légèrement devant les mains et progressez sur une surface dégagée." },
  { name: "Handstand", level: "Intermédiaire", type: "Équilibre", prerequisite: "Pike hold et poignets confortables", target: "20–30 s libre", steps: ["Mobilité poignets et épaules", "Pike handstand", "Handstand ventre au mur", "Décollages contrôlés", "Entrées libres", "Maintien libre"], cue: "Poussez le sol, serrez fessiers et abdominaux, puis corrigez avec les doigts." },
  { name: "Muscle-up", level: "Intermédiaire", type: "Dynamique", prerequisite: "8–10 tractions et 10–15 dips", target: "3 répétitions propres", steps: ["Tractions explosives poitrine-barre", "Straight bar dips", "Transition basse avec pieds", "Muscle-up avec élastique", "Négatives contrôlées", "Muscle-up strict"], cue: "Montez la poitrine au-dessus de la barre avant de basculer les épaules, sans douleur aux coudes." },
  { name: "Back lever", level: "Intermédiaire", type: "Statique", prerequisite: "Skin the cat contrôlé", target: "3 × 10–15 s", steps: ["German hang confortable", "Tuck back lever", "Advanced tuck", "Une jambe", "Straddle", "Back lever complet"], cue: "Gardez les coudes verrouillés et réduisez immédiatement l’amplitude si l’épaule tire." },
  { name: "Front lever", level: "Avancé", type: "Statique", prerequisite: "10 tractions et 20 s hollow", target: "3 × 10–15 s", steps: ["Tractions scapulaires", "Tuck front lever", "Advanced tuck", "Une jambe", "Straddle", "Front lever complet"], cue: "Abaissez les omoplates, poussez la barre vers les hanches et gardez le bassin aligné." },
  { name: "Human flag", level: "Avancé", type: "Statique", prerequisite: "Tractions, dips et gainage latéral solides", target: "3 × 8–12 s", steps: ["Appui vertical sur espalier", "Tuck flag", "Une jambe", "Straddle flag", "Human flag complet"], cue: "Le bras du bas pousse et celui du haut tire ; entraînez les deux côtés." },
  { name: "Elbow lever", level: "Intermédiaire", type: "Équilibre", prerequisite: "Frog stand 20 s", target: "3 × 15 s", steps: ["Placement des coudes sur l’abdomen", "Pieds au sol", "Un pied décollé", "Deux pieds décollés", "Jambes tendues"], cue: "Avancez progressivement les épaules et protégez les poignets avec un bon échauffement." },
  { name: "Planche", level: "Expert", type: "Statique", prerequisite: "Handstand et pseudo-planche solides", target: "3 × 8–12 s", steps: ["Planche lean", "Tuck planche", "Advanced tuck", "Straddle planche", "Planche complète"], cue: "Protraction forte, bras tendus et progression lente pour préserver poignets et coudes." },
  { name: "Handstand push-up", level: "Avancé", type: "Poussée", prerequisite: "Handstand au mur 30 s et 10 pike push-ups", target: "3–5 répétitions", steps: ["Pike push-up", "Pieds surélevés", "Négative au mur", "Amplitude partielle", "HSPU complet au mur", "HSPU libre"], cue: "Descendez la tête légèrement devant les mains pour créer une base triangulaire." },
  { name: "Traction à un bras", level: "Expert", type: "Tirage", prerequisite: "12–15 tractions et traction lestée solide", target: "1 répétition par côté", steps: ["Suspension à un bras", "Archer pull-up", "Traction assistée à la serviette", "Excentrique un bras", "Isométriques", "Traction à un bras"], cue: "Progressez symétriquement et évitez les volumes élevés sur les coudes." },
  { name: "Pistol squat", level: "Intermédiaire", type: "Jambes", prerequisite: "Squat complet stable", target: "5–8 répétitions par jambe", steps: ["Mobilité cheville", "Pistol sur banc", "Pistol assisté", "Négative", "Pistol complet", "Pistol lesté"], cue: "Gardez le pied entier au sol et laissez le genou suivre la direction des orteils." },
];

function matchesGuideDiscipline(item: CatalogExercise, discipline: GuideDiscipline | null) {
  if (!discipline) return true;
  const text = normalizeName(`${item.name} ${item.englishName ?? ""} ${item.equipment ?? ""} ${(item.equipmentDetails ?? []).join(" ")}`);
  if (discipline === "gym") return ["barbell", "dumbbell", "machine", "cable", "kettlebells", "ez barbell", "smith machine"].includes(item.equipment ?? "");
  if (discipline === "calisthenics") return item.equipment === "body only" || /traction|pull up|chin up|dips?|pompe|push up|muscle up|handstand|front lever|back lever|l sit|pistol|planche|hollow|anneaux/.test(text);
  return /traction|pull up|chin up|dips?|muscle up|squat/.test(text);
}

function TrainingAcademy() {
  const [termSearch, setTermSearch] = useState("");
  const terms = academyTerms.filter(([term, definition]) => normalizeName(`${term} ${definition}`).includes(normalizeName(termSearch)));
  return (
    <section className="training-academy">
      <header className="academy-hero">
        <img src="/images/academy/disciplines.png" alt="Musculation, calisthénie et HYROX" />
        <div><span className="eyebrow">ACADÉMIE REPFLOW</span><h2>Comprendre avant de progresser.</h2><p>Découvrez les disciplines, les méthodes d’entraînement et le vocabulaire utilisé dans vos séances.</p></div>
      </header>
      <details open>
        <summary>Les disciplines sportives <span>{academyDisciplines.length} guides</span></summary>
        <div className="academy-discipline-grid">{academyDisciplines.map((item) => <article key={item.name}><h3>{item.name}</h3><p>{item.text}</p><small>{item.focus}</small></article>)}</div>
      </details>
      <details>
        <summary>Construire son entraînement <span>Charges et répétitions</span></summary>
        <div className="academy-feature"><img src="/images/academy/hypertrophy.png" alt="Progression des charges pour l’hypertrophie" /><div><h3>Comment choisir sa charge ?</h3><p>Commencez avec une charge permettant une technique stable. Notez la charge et les répétitions réellement réalisées. La séance suivante, essayez une petite progression sans sacrifier l’amplitude.</p><strong>Exemple hypertrophie : 3 × 8–12</strong><p>Si vous réalisez 12, 12 et 12 répétitions avec encore 1 à 2 répétitions possibles, augmentez légèrement la charge. Si vous n’atteignez pas 8 proprement, réduisez-la.</p></div></div>
        <div className="academy-method-grid">{academyMethods.map((item) => <article key={item.name}><h3>{item.name}</h3><b>{item.range}</b><p>{item.text}</p></article>)}</div>
      </details>
      <details>
        <summary>Glossaire technique <span>{academyTerms.length} termes</span></summary>
        <div className="academy-feature"><img src="/images/academy/technique.png" alt="Scapulas, bassin et gainage" /><div><h3>Les mots du mouvement</h3><p>Ces repères servent à mieux comprendre une consigne. Ils ne remplacent pas une adaptation individuelle en cas de douleur.</p><label className="academy-search"><Search /><input value={termSearch} onChange={(event) => setTermSearch(event.target.value)} placeholder="Rechercher : scapula, tempo, RIR…" /></label></div></div>
        <dl className="academy-glossary">{terms.map(([term, definition]) => <div key={term}><dt>{term}</dt><dd>{definition}</dd></div>)}</dl>
      </details>
    </section>
  );
}

function MovementGuide() {
  const [atlasMuscle, setAtlasMuscle] = useState<MuscleZone | null>(null);
  const [catalog, setCatalog] = useState<VideoExercise[]>([]);
  const [catalogStatus, setCatalogStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [search, setSearch] = useState("");
  const [equipmentFilter, setEquipmentFilter] =
    useState<CatalogEquipmentFilter | null>(null);
  const [disciplineFilter, setDisciplineFilter] = useState<GuideDiscipline | null>(null);
  const [catalogPage, setCatalogPage] = useState(1);
  const [selectedExercise, setSelectedExercise] =
    useState<VideoExercise | null>(null);
  const catalogRef = useRef<HTMLElement | null>(null);
  const scrollToCatalog = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    setCatalogStatus("loading");
    loadVideoCatalog(controller.signal)
      .then((items) => {
        setCatalog(items);
        setCatalogStatus("ready");
      })
      .catch((error) => {
        if (error instanceof DOMException && error.name === "AbortError")
          return;
        setCatalog([]);
        setCatalogStatus("error");
      });
    return () => controller.abort();
  }, []);
  const catalogZones = (item: CatalogExercise) => {
    const mapping: Record<string, MuscleZone> = {
      chest: "pectoraux",
      shoulders: "épaules",
      biceps: "biceps",
      triceps: "triceps",
      forearms: "avant-bras",
      abdominals: "abdominaux",
      lats: "dorsaux",
      "middle back": "dorsaux",
      traps: "trapèzes",
      neck: "trapèzes",
      "lower back": "lombaires",
      glutes: "fessiers",
      quadriceps: "quadriceps",
      hamstrings: "ischio-jambiers",
      adductors: "adducteurs",
      abductors: "abducteurs",
      calves: "mollets",
    };
    return [...item.primaryMuscles, ...item.secondaryMuscles]
      .map((value) => mapping[value])
      .filter(Boolean);
  };
  const [includeGuides, setIncludeGuides] = useState(false);
  const videoExercises = includeGuides ? catalog : catalog.filter(item => item.gifUrl);
  const atlasItems = (Object.keys(muscleZoneLabels) as MuscleZone[]).map(
    (zone) => ({
      zone,
      primary: true,
      count: videoExercises.filter((item) => catalogZones(item).includes(zone)).length,
    }),
  );
  const selectedEquipment = catalogEquipmentFilters.find(
    (filter) => filter.id === equipmentFilter,
  );
  const normalizedSearch = normalizeName(search);
  const filtered = videoExercises.filter((item) => {
    const searchable = normalizeName(
      [
        item.name,
        item.englishName ?? "",
        item.originalName ?? "",
        item.animationName ?? "",
        ...item.primaryMuscles,
        ...item.secondaryMuscles,
        ...item.primaryMuscles.map((muscle) =>
          frenchLabel(muscle, frenchMuscles, muscle),
        ),
        ...item.secondaryMuscles.map((muscle) =>
          frenchLabel(muscle, frenchMuscles, muscle),
        ),
        item.equipment ?? "",
        ...(item.equipmentDetails ?? []),
        frenchLabel(item.equipment, frenchEquipment, "materiel libre"),
      ].join(" "),
    );
    return (

      (!normalizedSearch || searchable.includes(normalizedSearch)) &&
      matchesGuideDiscipline(item, disciplineFilter) &&
      (!atlasMuscle || catalogZones(item).includes(atlasMuscle)) &&
      (!selectedEquipment ||
        selectedEquipment.values.some((value) => value === item.equipment))
    );
  });
  const pageSize = 20;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageNumbers = [
    ...new Set([1, catalogPage - 1, catalogPage, catalogPage + 1, pageCount]),
  ]
    .filter((page) => page >= 1 && page <= pageCount)
    .sort((left, right) => left - right);
  const paginationItems: Array<number | string> = [];
  pageNumbers.forEach((page, index) => {
    if (index > 0 && page - pageNumbers[index - 1] > 1)
      paginationItems.push(`gap-${page}`);
    paginationItems.push(page);
  });
  const visible = filtered.slice(
    (catalogPage - 1) * pageSize,
    catalogPage * pageSize,
  );
  const changeSearch = (value: string) => {
    setSearch(value);
    setCatalogPage(1);
  };
  const selectAtlasMuscle = (zone: MuscleZone | null) => {
    scrollToCatalog.current = Boolean(zone);
    setAtlasMuscle(zone);
    setCatalogPage(1);
  };
  const resetGuideFilters = () => {
    setSearch("");
    setEquipmentFilter(null);
    setDisciplineFilter(null);
    setAtlasMuscle(null);
    setCatalogPage(1);
  };
  const hasActiveFilters = Boolean(search || equipmentFilter || atlasMuscle || disciplineFilter);
  useEffect(() => {
    if (!atlasMuscle || !scrollToCatalog.current) return;
    scrollToCatalog.current = false;
    const frame = window.requestAnimationFrame(() => {
      catalogRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [atlasMuscle]);
  return (
    <div className="page tools-page">
      <PageTitle
        eyebrow="BIBLIOTHÈQUE"
        title="Guide des mouvements"
        text="Comprenez chaque exercice avant de le pratiquer."
      />
      <TrainingAcademy />
      <section className="discipline-paths">
        <div className="section-title"><div><span className="eyebrow">CHOISIR MA PRATIQUE</span><h2>Un catalogue adapté à votre sport</h2></div>{disciplineFilter && <button className="secondary" onClick={() => setDisciplineFilter(null)}>Afficher tout</button>}</div>
        <div className="discipline-path-grid">
          {disciplineGuides.map((item) => (
            <article className={disciplineFilter === item.id ? "active" : ""} key={item.id}>
              <span>{item.id === "gym" ? "GYM" : item.id === "calisthenics" ? "CALI" : "STREET"}</span>
              <h3>{item.name}</h3><p>{item.tagline}</p><small>{item.equipment}</small>
              <ul>{item.sessions.map((session) => <li key={session}>{session}</li>)}</ul>
              <button className="primary" onClick={() => { setDisciplineFilter(item.id); setCatalogPage(1); window.requestAnimationFrame(() => catalogRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })); }}>Voir les exercices</button>
            </article>
          ))}
        </div>
        {disciplineFilter === "streetlifting" && <p className="discipline-note"><CircleAlert /> Le catalogue affiche les mouvements de base. Commencez au poids du corps, puis ajoutez progressivement une ceinture de lest lorsque la technique est stable.</p>}
        {disciplineFilter === "calisthenics" && (
          <section className="calisthenics-skill-guide">
            <header><div><span className="eyebrow">FIGURES & SKILLS</span><h3>Apprendre une figure étape par étape</h3></div><small>{calisthenicsSkills.length} progressions</small></header>
            <p className="discipline-note"><CircleAlert /> Travaillez d’abord les prérequis. Passez à l’étape suivante quand vous réussissez la cible avec une technique stable pendant au moins deux séances, sans douleur.</p>
            <div className="calisthenics-skill-grid">
              {calisthenicsSkills.map((skill) => (
                <details key={skill.name}>
                  <summary><span><b>{skill.name}</b><small>{skill.type} · {skill.level}</small></span><em>{skill.target}</em></summary>
                  <div><p><strong>Prérequis :</strong> {skill.prerequisite}</p><ol>{skill.steps.map((step, index) => <li key={step}><span>{index + 1}</span>{step}</li>)}</ol><p className="skill-cue"><Check /> {skill.cue}</p></div>
                </details>
              ))}
            </div>
            <footer><b>Fréquence conseillée</b><span>Choisissez 1 à 2 figures par cycle, pratiquez-les 2 à 4 fois par semaine en début de séance, avec des séries courtes et du repos.</span></footer>
          </section>
        )}
      </section>
      <MuscleAtlas
        guide
        items={atlasItems}
        selected={atlasMuscle}
        onSelect={selectAtlasMuscle}
      />
      {atlasMuscle && (
        <p role="status">
          {filtered.length} exercices associés à {muscleZoneLabels[atlasMuscle]}{" "}
          — résultats dans le catalogue ci-dessous.
        </p>
      )}
      <section
        className="catalog-guide"
        ref={catalogRef}
        key={`${atlasMuscle ?? "all"}-${equipmentFilter ?? "none"}`}
      >
        <div className="section-title">
          <div>
            <span className="eyebrow">
              {atlasMuscle ? "RÉSULTATS FILTRÉS" : "CATALOGUE COMPLET"}
            </span>
            <h2>
              {atlasMuscle
                ? `Exercices : ${muscleZoneLabels[atlasMuscle]}`
                : "Tous les exercices"}
            </h2>
          </div>
          <span className="count-pill">
            {filtered.length} résultat{filtered.length > 1 ? "s" : ""}
          </span>
        </div>
        <label>
          <input type="checkbox" checked={includeGuides} onChange={(event) => {
            setIncludeGuides(event.target.checked);
            setCatalogPage(1);
          }} /> Inclure les fiches sans démo
        </label>
        <div className="catalog-toolbar">
          <label className="guide-search-label">
            <span>Rechercher dans le catalogue</span>
            <span className="guide-search-control">
              <Search />
              <input
                className="guide-search"
                value={search}
                onChange={(event) => changeSearch(event.target.value)}
                placeholder="Nom, muscle ou matériel…"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => changeSearch("")}
                  aria-label="Effacer la recherche"
                >
                  <X />
                </button>
              )}
            </span>
          </label>
          <div
            className="equipment-filters"
            role="group"
            aria-label="Filtrer par matériel"
          >
            {catalogEquipmentFilters.map((filter) => (
              <button
                type="button"
                key={filter.id}
                aria-pressed={equipmentFilter === filter.id}
                onClick={() => {
                  setEquipmentFilter((current) =>
                    current === filter.id ? null : filter.id,
                  );
                  setCatalogPage(1);
                }}
              >
                {filter.label}
              </button>
            ))}
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              className="guide-reset-filters"
              onClick={resetGuideFilters}
            >
              Effacer les filtres
            </button>
          )}
        </div>
        {(catalogStatus === "loading") && (
          <div className="guide-loading" role="status">
            <span />
            Chargement des exercices…
          </div>
        )}
        {(catalogStatus === "error") && (
          <div className="data-error" role="alert">
            <CircleAlert />
            Le catalogue ne peut pas être chargé. Rechargez la page pour
            réessayer.
          </div>
        )}
        {catalogStatus === "ready" && !visible.length && (
          <div className="data-empty">
            <Search />
            <h3>Aucun exercice trouvé</h3>
            <p>Essayez un muscle, un matériel ou un autre terme.</p>
          </div>
        )}
        {visible.map((item) => {
          return (
            <button
              type="button"
              className="catalog-guide-row"
              key={item.id}
              onClick={(event) => {
                event.preventDefault();
                
                setSelectedExercise(item);
              }}
            >
              {item.gifUrl || item.images[0] ? (
                <img
                  className="catalog-guide-thumb"
                  src={item.gifUrl || catalogImage(item.images[0])}
                  referrerPolicy="no-referrer"
                  alt=""
                  loading="lazy"
                />
              ) : (
                <span className="catalog-guide-thumb catalog-guide-placeholder">
                  <Dumbbell />
                </span>
              )}
              <div>
                <b>
                  {item.name}
                  <em className="catalog-video-badge">
                    {item.gifUrl ? <><Play fill="currentColor" /> Démo</> : "Fiche"}
                  </em>
                </b>
                <small>
                  {item.primaryMuscles
                    ?.map((muscle) =>
                      frenchLabel(muscle, frenchMuscles, muscle),
                    )
                    .join(" · ") || "Muscles à préciser"}{" "}
                  ·{" "}
                  {frenchLabel(
                    item.equipment,
                    frenchEquipment,
                    "Matériel libre",
                  )}
                </small>
              </div>
              <span>
                {item.gifUrl ? "Voir la démo" : "Voir la fiche"} <ChevronRight size={15} />
              </span>
            </button>
          );
        })}
        {catalogStatus === "ready" && filtered.length > 0 && (
          <div className="catalog-pagination">
            <button
              type="button"
              disabled={catalogPage === 1}
              onClick={() => setCatalogPage((page) => page - 1)}
            >
              Précédent
            </button>
            {paginationItems.map((page) =>
              typeof page === "string" ? (
                <span className="pagination-gap" aria-hidden="true" key={page}>
                  …
                </span>
              ) : (
                <button
                  type="button"
                  className={page === catalogPage ? "selected" : ""}
                  onClick={() => setCatalogPage(page)}
                  key={page}
                >
                  {page}
                </button>
              ),
            )}
            <button
              type="button"
              disabled={catalogPage === pageCount}
              onClick={() => setCatalogPage((page) => page + 1)}
            >
              Suivant
            </button>
          </div>
        )}
      </section>
      {selectedExercise && (
        <Dialog.Root
          open
          onOpenChange={(open) => !open && setSelectedExercise(null)}
        >
          <Dialog.Portal>
            <Dialog.Overlay className="modal-backdrop" />
            <Dialog.Content className="exercise-guide-dialog movement-dialog" aria-describedby={undefined}>
              <Dialog.Title>
                {selectedExercise.name}
              </Dialog.Title>
              <ExerciseCard item={selectedExercise} />
              <aside className="exercise-safety-note">
                <b>Sécurité</b>
                <span>
                  Travaillez sans à-coups, adaptez la charge à votre niveau et
                  arrêtez-vous en cas de douleur inhabituelle.
                </span>
              </aside>
              <button
                type="button"
                className="primary wide"
                onClick={() => setSelectedExercise(null)}
              >
                Fermer
              </button>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </div>
  );
}

type TimerMode =
  "Chronomètre" | "EMOM" | "AMRAP" | "Tabata" | "Intervalles" | "Circuit";
type ToolPreset = {
  mode: TimerMode;
  work: number;
  rest: number;
  rounds: number;
};

const timerPresets: Record<
  TimerMode,
  { work: number; rest: number; rounds: number }
> = {
  Chronomètre: { work: 0, rest: 0, rounds: 1 },
  EMOM: { work: 60, rest: 0, rounds: 10 },
  AMRAP: { work: 600, rest: 0, rounds: 1 },
  Tabata: { work: 20, rest: 10, rounds: 8 },
  Intervalles: { work: 30, rest: 30, rounds: 10 },
  Circuit: { work: 45, rest: 15, rounds: 4 },
};

function TimerDial({ seconds }: { seconds: number }) {
  const angle = seconds * 6;
  return (
    <svg
      className="stopwatch-dial"
      viewBox="-110 -110 220 220"
      aria-hidden="true"
    >
      <circle r="106" fill="none" stroke="var(--line)" />
      {Array.from({ length: 60 }, (_, i) => {
        const major = i % 5 === 0;
        const radians = (i * Math.PI) / 30;
        return (
          <g key={i}>
            <line
              transform={`rotate(${i * 6})`}
              y1="-99"
              y2={major ? -89 : -94}
              stroke="currentColor"
              strokeWidth={major ? 2.5 : 1}
              strokeLinecap="round"
              opacity={major ? 1 : 0.45}
            />
            {major && (
              <text
                x={75 * Math.sin(radians)}
                y={-75 * Math.cos(radians)}
                textAnchor="middle"
                dy=".35em"
                fill="currentColor"
                fontSize="12"
                fontWeight="700"
              >
                {i || 60}
              </text>
            )}
          </g>
        );
      })}
      <g transform={`rotate(${angle})`} fill="currentColor">
        <path d="M-2.5 16 L-1 -96 H1 L2.5 16 Z" />
        <circle r="5" />
        <circle r="2" fill="var(--lime)" />
      </g>
    </svg>
  );
}

const timerModes = [
  "AMRAP",
  "Chronomètre",
  "EMOM",
  "Tabata",
  "Intervalles",
  "Circuit",
] as const;

function WorkoutTools({ initial = null }: { initial?: ToolPreset | null }) {
  const [menu, setMenu] = useState(!initial);
  const [analog, setAnalog] = useState(false);
  const first = initial ?? { mode: "EMOM" as TimerMode, ...timerPresets.EMOM };
  const [mode, setMode] = useState<TimerMode>(first.mode);
  const [work, setWork] = useState(first.work);
  const [rest, setRest] = useState(first.rest);
  const [rounds, setRounds] = useState(first.rounds);
  const [remaining, setRemaining] = useState(first.work);
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState<"work" | "rest" | "done">("work");
  const [running, setRunning] = useState(false);
  const [prepDuration, setPrepDuration] = useState(0);
  const [startCountdown, setStartCountdown] = useState<number | null>(null);
  const [amrapRounds, setAmrapRounds] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);
  const wakeLock = useRef<WakeLockSentinel | null>(null);

  const stopwatchStart = useRef(0);
  const startTimer = () => {
    if (mode === "Chronomètre")
      stopwatchStart.current = performance.now() - remaining * 1000;
    setRunning(true);
  };
  const configure = (next: TimerMode) => {
    const preset = timerPresets[next];
    setMenu(false);
    setMode(next);
    setWork(preset.work);
    setRest(preset.rest);
    setRounds(preset.rounds);
    setRemaining(next === "Chronomètre" ? 0 : preset.work);
    setRound(1);
    setPhase("work");
    setRunning(false);
    setStartCountdown(null);
    setAmrapRounds(0);
    setLaps([]);
  };
  const reset = () => {
    setRunning(false);
    setStartCountdown(null);
    setRound(1);
    setPhase("work");
    setRemaining(mode === "Chronomètre" ? 0 : work);
    setAmrapRounds(0);
    setLaps([]);
  };

  useEffect(() => {
    if (!initial) return;
    setMenu(false);
    setMode(initial.mode);
    setWork(initial.work);
    setRest(initial.rest);
    setRounds(initial.rounds);
    setRemaining(initial.work);
    setRound(1);
    setPhase("work");
    setRunning(false);
    setStartCountdown(null);
    setLaps([]);
  }, [initial]);

  useEffect(() => {
    if (startCountdown === null) return;
    const timer = window.setTimeout(() => {
      if (startCountdown > 1) {
        setStartCountdown(startCountdown - 1);
        void playTimerCue("countdown");
        return;
      }
      setStartCountdown(null);
      startTimer();
      void playTimerCue("work");
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [startCountdown]);

  useEffect(() => {
    if (!running || !("wakeLock" in navigator)) return;
    let active = true;

    const keepScreenAwake = async () => {
      if (document.visibilityState !== "visible" || wakeLock.current) return;
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (!active) {
          await lock.release();
          return;
        }
        wakeLock.current = lock;
        lock.addEventListener("release", () => {
          if (wakeLock.current === lock) wakeLock.current = null;
        });
      } catch {
        // Certains navigateurs ou modes d'économie d'énergie refusent le verrouillage.
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void keepScreenAwake();
    };
    void keepScreenAwake();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      const lock = wakeLock.current;
      wakeLock.current = null;
      if (lock) void lock.release();
    };
  }, [running]);

  useEffect(() => {
    if (!running || phase === "done") return;
    if (mode === "Chronomètre") return;
    const timer = window.setInterval(() => {
      setRemaining((current) => {
        if (current > 1) {
          const next = current - 1;
          if (next <= 3) void playTimerCue("countdown");
          return next;
        }
        if (
          mode === "AMRAP" ||
          (round >= rounds &&
            ((phase === "work" && rest === 0) || phase === "rest"))
        ) {
          void playTimerCue("complete");
          setRunning(false);
          setPhase("done");
          return 0;
        }
        if (phase === "work" && rest > 0) {
          void playTimerCue("rest");
          setPhase("rest");
          return rest;
        }
        void playTimerCue("work");
        setRound((value) => value + 1);
        setPhase("work");
        return work;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, phase, mode, rest, round, rounds, work]);

  const updateWork = (value: number) => {
    const safe = Math.max(1, value || 1);
    setWork(safe);
    if (!running && phase === "work") setRemaining(safe);
  };
  const minutes = Math.floor(remaining / 60);
  const seconds = Math.floor(remaining) % 60;

  useEffect(() => {
    if (mode !== "Chronomètre" || !running) return;
    const tick = () =>
      setRemaining(
        Math.floor((performance.now() - stopwatchStart.current) / 100) / 10,
      );
    const interval = window.setInterval(tick, 100);
    return () => window.clearInterval(interval);
  }, [mode, running]);

  return (
    <div className="page tools-page">
      <section className="timer-studio">
        {menu ? (
          <div className="timer-menu">
            <h1>
              RepFlow<small>Timer</small>
            </h1>
            {timerModes.map((name) => (
              <button
                key={name}
                onClick={() => {
                  configure(name);
                }}
              >
                {name}
              </button>
            ))}
          </div>
        ) : (
          <>
            <button
              className="timer-back"
              onClick={() => {
                setRunning(false);
                setStartCountdown(null);
                setMenu(true);
              }}
            >
              <ArrowLeft size={20} /> Modes
            </button>
            <h1>{mode}</h1>
            <div
              className="tool-tabs"
              role="group"
              aria-label="Affichage du temps"
            >
              <button
                className={!analog ? "selected" : ""}
                aria-pressed={!analog}
                onClick={() => setAnalog(false)}
              >
                Numérique
              </button>
              <button
                className={analog ? "selected" : ""}
                aria-pressed={analog}
                onClick={() => setAnalog(true)}
              >
                Analogique
              </button>
            </div>
            <div className="tool-layout">
              <section
                className={`timer-card ${analog ? "analog" : ""} ${running ? "is-running" : "is-paused"} ${startCountdown !== null ? "is-countdown" : `phase-${phase}`} mode-${mode.toLowerCase().replace(/è/g, "e")}`}
              >
                <span>
                  {startCountdown !== null
                    ? "PRÉPAREZ-VOUS"
                    : phase === "done"
                      ? "TERMINÉ"
                      : phase === "rest"
                        ? "RÉCUPÉRATION"
                        : mode}
                </span>
                <div className="timer-state-indicator" aria-hidden="true">
                  <i />
                </div>
                {analog && (
                  <TimerDial seconds={mode === "EMOM"
                    ? startCountdown !== null ? -startCountdown : work - remaining
                    : startCountdown ?? remaining} />
                )}
                <b className="timer-display" role="timer">
                  {startCountdown !== null
                    ? `00:${String(startCountdown).padStart(2, "0")}`
                    : `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`}
                  {mode === "Chronomètre" && startCountdown === null && (
                    <small>,{Math.round(remaining * 10) % 10}</small>
                  )}
                </b>
                <p>
                  {mode === "Chronomètre"
                    ? `${laps.length} tour${laps.length > 1 ? "s" : ""} enregistré${laps.length > 1 ? "s" : ""}`
                    : mode === "AMRAP"
                      ? `${amrapRounds} tours complétés`
                      : `Tour ${round} sur ${rounds}`}
                </p>
                <div className="timer-actions">
                  <button className="secondary" onClick={reset}>
                    <RotateCcw /> Réinitialiser
                  </button>
                  <button
                    className="primary"
                    disabled={phase === "done"}
                    onClick={() => {
                      if (startCountdown !== null) {
                        setStartCountdown(null);
                        return;
                      }
                      if (running) {
                        if (mode === "Chronomètre")
                          setRemaining(
                            Math.floor(
                              (performance.now() - stopwatchStart.current) /
                                100,
                            ) / 10,
                          );
                        setRunning(false);
                        return;
                      }
                      if (
                        prepDuration > 0 &&
                        !(mode === "Chronomètre" && remaining > 0)
                      ) {
                        setStartCountdown(prepDuration);
                        void playTimerCue("countdown");
                      } else {
                        startTimer();
                        void playTimerCue("work");
                      }
                    }}
                  >
                    {startCountdown !== null
                      ? "Annuler"
                      : running
                        ? "Pause"
                        : mode === "Chronomètre" && remaining > 0
                          ? "Reprendre"
                          : "Démarrer"}
                  </button>
                </div>
                {mode === "AMRAP" && phase !== "done" && (
                  <button
                    className="lap-button"
                    onClick={() => setAmrapRounds((value) => value + 1)}
                  >
                    + Tour terminé
                  </button>
                )}
                {mode === "Chronomètre" && (
                  <>
                    <button
                      className="lap-button"
                      disabled={!running || remaining === 0}
                      onClick={() =>
                        setLaps((current) => [remaining, ...current])
                      }
                    >
                      + Enregistrer un tour
                    </button>
                    {laps.length > 0 && (
                      <ol className="stopwatch-laps">
                        {laps.map((lap, index) => (
                          <li
                            style={{
                              animationDelay: `${Math.min(index, 5) * 35}ms`,
                            }}
                            key={`${lap}-${index}`}
                          >
                            <span>Tour {laps.length - index}</span>
                            <b>
                              {String(Math.floor(lap / 60)).padStart(2, "0")}:
                              {String(Math.floor(lap) % 60).padStart(2, "0")},
                              {Math.round(lap * 10) % 10}
                            </b>
                          </li>
                        ))}
                      </ol>
                    )}
                  </>
                )}
              </section>
              <section className="tool-config">
                <label>
                  Décompte avant départ
                  <select
                    value={prepDuration}
                    disabled={running || startCountdown !== null}
                    onChange={(event) =>
                      setPrepDuration(Number(event.target.value))
                    }
                  >
                    <option value={0}>Aucun — départ immédiat</option>
                    <option value={3}>3 secondes</option>
                    <option value={5}>5 secondes</option>
                    <option value={10}>10 secondes</option>
                  </select>
                </label>
                {mode === "Chronomètre" ? (
                  <p>
                    Chronomètre libre avec pause, reprise et enregistrement des
                    tours.
                  </p>
                ) : (
                  <>
                    <label>
                      Travail (secondes)
                      <input
                        type="number"
                        min="1"
                        value={work}
                        disabled={running}
                        onChange={(e) => updateWork(Number(e.target.value))}
                      />
                    </label>
                    {mode !== "AMRAP" && (
                      <label>
                        Repos (secondes)
                        <input
                          type="number"
                          min="0"
                          value={rest}
                          disabled={running}
                          onChange={(e) =>
                            setRest(Math.max(0, Number(e.target.value)))
                          }
                        />
                      </label>
                    )}
                    {mode !== "AMRAP" && (
                      <label>
                        Nombre de tours
                        <input
                          type="number"
                          min="1"
                          value={rounds}
                          disabled={running}
                          onChange={(e) =>
                            setRounds(Math.max(1, Number(e.target.value)))
                          }
                        />
                      </label>
                    )}
                    <p>
                      {mode === "EMOM"
                        ? "Chaque tour commence toutes les minutes."
                        : mode === "AMRAP"
                          ? "Réalisez le maximum de tours avant la fin."
                          : "Alternez automatiquement travail et récupération."}
                    </p>
                  </>
                )}
              </section>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function WorkoutScreen({
  workout,
  setWorkout,
  active,
  setActive,
  beginWorkout,
  paused,
  setPaused,
  elapsedSeconds,
  completed,
  total,
  effort,
  setEffort,
  finish,
  onLaunchBlock,
  coachId,
  memberId,
}: {
  workout: Workout;
  setWorkout: (w: Workout) => void;
  active: boolean;
  setActive: (v: boolean) => void;
  beginWorkout: () => void;
  paused: boolean;
  setPaused: React.Dispatch<React.SetStateAction<boolean>>;
  elapsedSeconds: number;
  completed: number;
  total: number;
  effort: Effort | null;
  setEffort: (e: Effort | null) => void;
  finish: (durationSeconds: number) => void;
  onLaunchBlock: (exercise: Exercise) => void;
  coachId: string;
  memberId: string;
}) {
  const progress = total ? Math.round((completed / total) * 100) : 0;
  const isStructured = workout.exercises.some((exercise) => exercise.method);
  const progressUnit = isStructured ? "étapes" : "séries";
  const [demo, setDemo] = useState<Exercise | null>(null);
  const [workoutVideoCatalog, setWorkoutVideoCatalog] = useState<VideoExercise[]>([]);

  const [selectedMuscle, setSelectedMuscle] = useState<MuscleZone | null>(null);
  const [restRemaining, setRestRemaining] = useState<number | null>(null);
  const current = nextSeries(workout.exercises);
  const currentExerciseIndex = current?.index ?? -1;
  const currentExercise =
    currentExerciseIndex >= 0 ? workout.exercises[currentExerciseIndex] : null;
  const currentSetIndex = currentExercise?.done ?? 0;
  const visibleExercises = selectedMuscle
    ? workout.exercises.filter((exercise) => {
        const muscles = inferExerciseMuscles(exercise);
        return (
          muscles.primary.includes(selectedMuscle) ||
          muscles.secondary.includes(selectedMuscle)
        );
      })
    : workout.exercises;
  const elapsed = `${String(Math.floor(elapsedSeconds / 60)).padStart(2, "0")}:${String(elapsedSeconds % 60).padStart(2, "0")}`;
  useEffect(() => {
    const controller = new AbortController();
    loadVideoCatalog(controller.signal).then(setWorkoutVideoCatalog).catch(()=>setWorkoutVideoCatalog([]));
    return ()=>controller.abort();
  },[]);
  const videoForExercise = (exercise: Exercise) => {
    const match = exercise.videoId
      ? workoutVideoCatalog.find(v => v.id === exercise.videoId || v.sourceId === exercise.videoId)
      : undefined;
    return match ?? findExerciseVideo(workoutVideoCatalog, exercise.name);
  };
  const hasDemo = (e: Exercise) => Boolean(e.imageUrl || e.instructions?.length || videoForExercise(e));
  useEffect(() => {
    if (restRemaining === null) return;
    if (restRemaining <= 0) {
      setRestRemaining(null);
      void playTimerCue("work");
      return;
    }
    const timer = window.setTimeout(
      () => setRestRemaining((value) => (value === null ? null : value - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [restRemaining]);
  const mark = (id: string, index: number) => {
    const exercise = workout.exercises.find((item) => item.id === id);
    const isValidation = Boolean(exercise && index >= exercise.done);
    setWorkout({
      ...workout,
      exercises: workout.exercises.map((e) =>
        e.id === id
          ? {
              ...e,
              rpe: index===0 && e.done>0 ? null : e.rpe ?? null,
              // A tap validates this set and every preceding one. Tapping an
              // already completed set reopens it and the following sets.
              done: index < e.done ? index : Math.min(e.sets, index + 1),
            }
          : e,
      ),
    });
    const chain = currentExercise?.id === id && currentSetIndex === index && current?.next;
    const finished = workout.exercises.every(e => e.id === id ? index + 1 >= e.sets : e.done >= e.sets);
    if (!isValidation || chain || finished || !exercise?.rest) {
      setRestRemaining(null);
    } else {
      setRestRemaining(exercise.rest);
      void playTimerCue("rest");
    }
  };
  const updateSet = (
    id: string,
    index: number,
    field: "load" | "reps",
    value: string,
  ) =>
    setWorkout({
      ...workout,
      exercises: workout.exercises.map((exercise) => {
        if (exercise.id !== id) return exercise;
        const current = exercise.performed?.[index] ?? {
          load: plannedSet(exercise,index).load.replace(" kg", ""),
          reps: plannedSet(exercise,index).reps,
        };
        return {
          ...exercise,
          performed: {
            ...exercise.performed,
            [index]: { ...current, [field]: value },
          },
        };
      }),
    });
  const setStatus = (exercise: Exercise, index: number) => {
    if (index >= exercise.done) return "À faire";
    const performed = exercise.performed?.[index];
    if (!performed) return "Conforme";
    const plannedLoad =
      Number.parseFloat(plannedSet(exercise,index).load) || 0;
    const actualLoad = Number.parseFloat(performed.load) || 0;
    const plannedReps = Number.parseInt(plannedSet(exercise,index).reps, 10) || 0;
    const actualReps = Number.parseInt(performed.reps, 10) || 0;
    return actualLoad < plannedLoad || actualReps < plannedReps
      ? "Adaptée"
      : "Conforme";
  };
  return (
    <div className="page workout-page">
      <div className="workout-head">
        <div>
          <span className="eyebrow">SÉANCE DU JOUR</span>
          <h1>{workout.title}</h1>
          <p>
            {workout.subtitle} · {workout.duration} minutes
          </p>
        </div>
        {active && (
          <div className="session-time">
            <TimerReset />
            <div>
              <small>{paused ? "CHRONO EN PAUSE" : "TEMPS ÉCOULÉ"}</small>
              <b>{elapsed}</b>
            </div>
            <button
              className="secondary timer-toggle"
              onClick={() =>
                setPaused((value) => {
                  void playTimerCue(value ? "work" : "rest");
                  return !value;
                })
              }
            >
              {paused ? "Reprendre" : "Pause"}
            </button>
          </div>
        )}
      </div>
      {!active ? (
        <div className="workout-preview">
          <div className="preview-top">
            <div>
              <h2>{workout.exercises.length} exercices</h2>
              <p>
                {total} {progressUnit} au total
              </p>
            </div>
            <span>
              <Clock3 />≈ {workout.duration} min
            </span>
          </div>
          <WorkoutMuscleMap
            exercises={workout.exercises}
            selected={selectedMuscle}
            onSelect={setSelectedMuscle}
          />
          {selectedMuscle && (
            <div className="muscle-filter-result">
              <b>
                {visibleExercises.length} exercice
                {visibleExercises.length > 1 ? "s" : ""}
              </b>{" "}
              pour {muscleZoneLabels[selectedMuscle]}
              <button type="button" onClick={() => setSelectedMuscle(null)}>
                Effacer le filtre
              </button>
            </div>
          )}
          {visibleExercises.map((e) => (
            <div className="exercise-row" key={e.id}>
              <span className="order">
                {String(
                  workout.exercises.findIndex(
                    (exercise) => exercise.id === e.id,
                  ) + 1,
                ).padStart(2, "0")}
              </span>
              <button
                className="exercise-thumb"
                onClick={() => hasDemo(e) && setDemo(e)}
              >
                {e.imageUrl ? (
                  <img src={e.imageUrl} alt={e.name} />
                ) : (
                  <Dumbbell />
                )}
              </button>
              <div className="exercise-name">
                <b>{videoForExercise(e)?.name ?? e.name}</b>
                <small>{e.method || e.muscle}{validRpe(e.targetRpe) ? " · RPE cible "+e.targetRpe+"/10" : ""}</small>
                {e.notes && <small className="exercise-note">{e.notes}</small>}
              </div>
              <div>
                <b>
                  {e.plan ? e.plan.map(row=>row.reps || "—").join(" / ") + " reps" : `${e.sets} × ${e.reps}`}
                </b>
                <small>
                  {e.plan ? e.plan.map(row=>row.load || "—").join(" / ") + " kg" : e.load ||
                    (isBodyweightExercise(e.name) ? "PDC" : "Charge libre")}
                </small>
              </div>
              <div>
                <small>Repos</small>
                <b>{e.rest ? `${e.rest}s` : "—"}</b>
              </div>
              <ChevronRight />
            </div>
          ))}
          <WarmupPlan workout={workout} />
          <button className="primary wide" onClick={beginWorkout}>
            <Play fill="currentColor" />
            Démarrer
          </button>
        </div>
      ) : (
        <>
          {total === 0 && (
            <div className="empty-workout-warning">
              <CircleAlert />
              <div>
                <h2>Cette séance ne contient aucun exercice</h2>
                <p>
                  Le coach doit ajouter les exercices avant qu’elle puisse être
                  réalisée.
                </p>
              </div>
              <button className="secondary" onClick={() => setActive(false)}>
                Quitter la séance
              </button>
            </div>
          )}
          {total > 0 && (
            <>
              <div className="session-progress">
                <div>
                  <span>
                    {completed} sur {total} {progressUnit}
                  </span>
                  <b>{progress}%</b>
                </div>
                <i>
                  <span style={{ width: `${progress}%` }} />
                </i>
              </div>
              <section className="training-focus" aria-label="Étape actuelle">
                <div className="training-focus-copy">
                  <span className="eyebrow">
                    {currentExercise
                      ? `EXERCICE ${currentExerciseIndex + 1} SUR ${workout.exercises.length}`
                      : "SÉANCE COMPLÈTE"}
                  </span>
                  <h2>
                    {currentExercise?.name ?? "Toutes les séries sont validées"}
                  </h2>
                  {currentExercise ? (
                    <p>
                      Série{" "}
                      <b>
                        {currentSetIndex + 1} sur {currentExercise.sets}
                        {current && current.kind !== "normal" && " · " + seriesLabels[current.kind]}
                        {current?.next && " → " + current.next.name + " sans repos"}
                      </b>{" "}
                      · objectif{" "}
                      <b>
                        {plannedSet(currentExercise,currentSetIndex).load ||
                          (isBodyweightExercise(currentExercise.name)
                            ? "PDC"
                            : "charge libre")}{" "}
                        × {plannedSet(currentExercise,currentSetIndex).reps}
                        {validRpe(currentExercise.targetRpe) && " · RPE cible " + currentExercise.targetRpe + "/10"}
                      </b>
                    </p>
                  ) : (
                    <p>Choisissez votre ressenti puis enregistrez la séance.</p>
                  )}
                </div>
                <div
                  className="focus-progress"
                  style={
                    {
                      "--focus-progress": `${progress * 3.6}deg`,
                    } as React.CSSProperties
                  }
                >
                  <strong>{progress}%</strong>
                  <small>progression</small>
                </div>
                {currentExercise && hasDemo(currentExercise) && (
                  <button
                    className="focus-video-button"
                    onClick={() => setDemo(currentExercise)}
                  >
                    <Video /> Voir la démonstration
                  </button>
                )}
              </section>
              {coachId && (
                <div className="member-live-request">
                  <div>
                    <Video size={19} />
                    <span>
                      <b>Besoin du regard de votre coach ?</b>
                      <small>Envoyez-lui une demande de direct vidéo.</small>
                    </span>
                  </div>
                  <button
                    className="secondary"
                    onClick={() =>
                      void requestCoachVideo(memberId, coachId)
                        .then(() => showToast("Demande vidéo envoyée au coach"))
                        .catch(reportError)
                    }
                  >
                    <Video size={17} /> Demander un direct
                  </button>
                </div>
              )}
              {workout.exercises.some((exercise) => exercise.performed) && (
                <div className="previous-performance-note">
                  <Check size={15} /> Les valeurs de votre dernière séance sont
                  préremplies.
                </div>
              )}
              <div className="exercise-stack">
                {workout.exercises.map((e, i) => (
                  <div
                    className={`exercise-live ${e.done === e.sets ? "complete" : ""} ${i === currentExerciseIndex ? "current" : i > currentExerciseIndex && currentExerciseIndex >= 0 ? "upcoming" : ""}`}
                    key={e.id}
                  >
                    <div className="live-title">
                      <button
                        className="exercise-thumb"
                        onClick={() => hasDemo(e) && setDemo(e)}
                      >
                        {e.imageUrl ? (
                          <img src={e.imageUrl} alt={e.name} />
                        ) : (
                          <Dumbbell />
                        )}
                      </button>
                      <div>
                        <small>EXERCICE {i + 1}</small>
                        <h3>{videoForExercise(e)?.name ?? e.name}</h3>
                        {validRpe(e.targetRpe) && <small>RPE cible {e.targetRpe}/10</small>}
                        {e.method && (
                          <span className="method-badge">{e.method}</span>
                        )}
                        {e.notes && (
                          <p className="live-note">
                            <b>Consignes :</b> {e.notes}
                          </p>
                        )}
                        {e.blockType &&
                          workout.exercises.findIndex(
                            (item) => item.blockKey === e.blockKey,
                          ) === i && (
                            <button
                              className="launch-block"
                              onClick={() => onLaunchBlock(e)}
                            >
                              <TimerReset /> Lancer le bloc {e.blockType}
                            </button>
                          )}
                      </div>
                      <button
                        className={videoForExercise(e) ? "exercise-demo-action available" : "exercise-demo-action"}
                        onClick={() => setDemo(e)}
                        disabled={!hasDemo(e)}
                        aria-label={videoForExercise(e) ? `Voir la fiche de ${e.name}` : `Voir la fiche de ${e.name}`}
                      >
                        {videoForExercise(e) ? <><Play /><span>{videoForExercise(e)?.gifUrl ? "GIF" : "Fiche"}</span></> : e.imageUrl ? <Play /> : <MoreHorizontal />}
                      </button>
                    </div>
                    <div className="set-header">
                      <span>SÉRIE</span>
                      <span>PRÉVU</span>
                      <span>KG</span>
                      <span>REPS</span>
                      <span>STATUT</span>
                    </div>
                    {Array.from({ length: e.sets }).map((_, j) => (
                      <div
                        className={"set-row " + (j < e.done ? "checked" : "")}
                        key={j}
                      >
                        <b>{j + 1}</b>
                        <span>
                          {plannedSet(e,j).load ||
                            (isBodyweightExercise(e.name) ? "PDC" : "—")}{" "}
                          × {plannedSet(e,j).reps}
                          {plannedSet(e,j).kind !== "normal" && <small> · {seriesLabels[plannedSet(e,j).kind]}</small>}
                        </span>
                        <label className="set-entry load-entry">
                          <small>Charge réalisée</small>
                          <input
                            inputMode="decimal"
                            aria-label={`Charge réalisée, série ${j + 1}`}
                            value={e.performed?.[j]?.load ?? ""}
                            placeholder={
                              plannedSet(e,j).load.replace(" kg", "") ||
                              (isBodyweightExercise(e.name) ? "PDC" : "—")
                            }
                            onChange={(event) =>
                              updateSet(e.id, j, "load", event.target.value)
                            }
                          />
                        </label>
                        <label className="set-entry reps-entry">
                          <small>Répétitions réalisées</small>
                          <input
                            inputMode="numeric"
                            aria-label={`Répétitions réalisées, série ${j + 1}`}
                            value={e.performed?.[j]?.reps ?? ""}
                            placeholder={plannedSet(e,j).reps}
                            onChange={(event) =>
                              updateSet(e.id, j, "reps", event.target.value)
                            }
                          />
                        </label>
                        <div
                          className={`set-status ${setStatus(e, j).toLowerCase()}`}
                        >
                          <span>{setStatus(e, j)}</span>
                          <button
                            className="set-done-button"
                            onClick={() => mark(e.id, j)}
                            title={
                              j < e.done
                                ? "Décocher cette série"
                                : "Marquer la série comme faite"
                            }
                            aria-pressed={j < e.done}
                          >
                            <Check />
                            <span>{j < e.done ? "Fait" : "Valider"}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                    {e.done>0 && <RpeScale exercise={e} onChange={rpe=>setWorkout({...workout,exercises:workout.exercises.map(item=>item.id===e.id?{...item,rpe}:item)})}/>}
                    {e.rest > 0 && (
                      <div className="rest-note">
                        <Clock3 />
                        Repos indiqué : {e.rest} secondes
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <div className="finish-panel">
                <div>
                  <b>Comment était la séance ?</b>
                  <div className="efforts">
                    {(["Facile", "Bien", "Difficile"] as Effort[]).map((e) => (
                      <button
                        className={effort === e ? "selected" : ""}
                        onClick={() => setEffort(e)}
                        key={e}
                      >
                        {e}
                      </button>
                    ))}
                  </div>
                </div>
                {completed === total ? (
                  <div className="workout-complete-message">
                    Toutes les séries sont validées. Séance prête à être
                    enregistrée.
                  </div>
                ) : (
                  <div className="workout-complete-message">
                    Validez encore {total - completed} série
                    {total - completed > 1 ? "s" : ""} pour terminer.
                  </div>
                )}
                <button
                  className="primary"
                  onClick={async () => {
                    if (
                      completed !== total &&
                      !(await confirmAction(
                        `Il reste ${total - completed} série${total - completed > 1 ? "s" : ""} non validée${total - completed > 1 ? "s" : ""}. Terminer quand même ?`,
                      ))
                    )
                      return;
                    finish(elapsedSeconds);
                  }}
                >
                  {completed === total
                    ? "Terminer la séance"
                    : "Terminer quand même"}
                </button>
              </div>
              <div className="mobile-training-action">
                {restRemaining !== null ? (
                  <div className="mobile-rest-timer">
                    <span>
                      <Clock3 />
                      <small>REPOS</small>
                      <strong>
                        {String(Math.floor(restRemaining / 60)).padStart(
                          2,
                          "0",
                        )}
                        :{String(restRemaining % 60).padStart(2, "0")}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setRestRemaining(null);
                        void playTimerCue("work");
                      }}
                    >
                      Passer
                    </button>
                  </div>
                ) : (
                  <div className="mobile-session-status">
                    <span>
                      <Clock3 />
                      {elapsed}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setPaused((value) => {
                          void playTimerCue(value ? "work" : "rest");
                          return !value;
                        })
                      }
                    >
                      {paused ? <Play /> : <Pause />}
                      {paused ? "Reprendre" : "Pause"}
                    </button>
                  </div>
                )}
                {currentExercise ? (
                  <button
                    className="primary"
                    onClick={() => mark(currentExercise.id, currentSetIndex)}
                  >
                    <Check /> Valider la série {currentSetIndex + 1}
                  </button>
                ) : (
                  <button
                    className="primary"
                    onClick={() =>
                      document
                        .querySelector(".finish-panel")
                        ?.scrollIntoView({
                          behavior: "smooth",
                          block: "center",
                        })
                    }
                  >
                    <Check /> Finaliser la séance
                  </button>
                )}
              </div>
            </>
          )}
        </>
      )}
      {demo && (
        <ExerciseDemo
          exercise={demo}
          video={videoForExercise(demo)}
          onClose={() => setDemo(null)}
        />
      )}
    </div>
  );
}

function WarmupPlan({ workout }: { workout: Workout }) {
  const names = workout.exercises
    .map((exercise) => exercise.name.toLowerCase())
    .join(" ");
  const lower =
    /squat|hack|presse|leg |hip thrust|fessier|mollet|ischio|quadriceps|cuisses/.test(
      names,
    );
  const upperPull = /traction|tirage|row|rowing|dos|biceps|curl/.test(names);
  const focus = lower
    ? "Bas du corps"
    : upperPull
      ? "Dos et tirage"
      : "Haut du corps";
  const exercises = buildWarmupItems(names);
  return (
    <section className="warmup-plan">
      <div className="section-title">
        <div>
          <span className="eyebrow">AVANT DE COMMENCER</span>
          <h2>Échauffement recommandé</h2>
        </div>
        <span className="count-pill">{focus}</span>
      </div>
      <p className="muted-copy">
        Préparez progressivement les articulations et les muscles sollicités,
        sans vous fatiguer.
      </p>
      <div className="warmup-list">
        {exercises.map(([name, detail], index) => (
          <div className="warmup-row" key={`${name}-${index}`}>
            <span>{String(index + 1).padStart(2, "0")}</span>
            <b>{name}</b>
            <small>{detail}</small>
          </div>
        ))}
      </div>
      <p className="warmup-note">
        Adaptez ou arrêtez l’exercice en cas de douleur inhabituelle.
      </p>
    </section>
  );
}

function buildWarmupItems(names: string): Array<[string, string]> {
  const lower =
    /squat|hack|presse|leg |hip thrust|fessier|mollet|ischio|quadriceps|cuisses/.test(
      names,
    );
  const upperPull = /traction|tirage|row|rowing|dos|biceps|curl/.test(names);
  return lower
    ? [
        ["Vélo", "5 min · intensité légère"],
        ["Mobilité chevilles et hanches", "2 × 10 par côté"],
        ["Squat au poids du corps", "2 × 8 répétitions"],
        ["Glute bridge", "2 × 12 répétitions"],
        ["Marche latérale avec élastique", "2 × 10 par côté"],
        [
          "Série de préparation du premier exercice",
          "à vide, puis 50 % et 70 % de la charge prévue",
        ],
      ]
    : upperPull
      ? [
          ["Rameur ou vélo", "5 min · intensité légère"],
          ["Cercles d’épaules", "10 vers l’avant et 10 vers l’arrière"],
          ["Band pull-aparts", "2 × 12 répétitions"],
          ["Scapular pull-ups ou tirage élastique", "2 × 8 répétitions"],
          [
            "Série de préparation du premier tirage",
            "charge légère, puis progressive",
          ],
        ]
      : [
          ["Vélo ou rameur", "5 min · intensité légère"],
          ["Cercles d’épaules", "10 dans chaque direction"],
          ["Rotations externes avec élastique", "2 × 10 par côté"],
          ["Pompes faciles", "2 × 8 répétitions"],
          [
            "Série de préparation du premier exercice",
            "charge légère, puis progressive",
          ],
        ];
}

function ExerciseDemo({
  exercise,
  video,
  onClose,
}: {
  exercise: Exercise;
  video?: VideoExercise;
  onClose: () => void;
}) {
  return (
    <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
      <Dialog.Portal>
      <Dialog.Overlay className="rf-screen" />
      <Dialog.Content className="rf-preview demo-modal movement-dialog" aria-describedby={undefined}>
        <div className="modal-head">
          <div>
            <span className="eyebrow">DÉMONSTRATION</span>
            <Dialog.Title>{video?.name ?? exercise.name}</Dialog.Title>
          </div>
          <button type="button" aria-label="Fermer la démonstration" onClick={onClose}>
            <X />
          </button>
        </div>
        {!video?.gifUrl && exercise.imageUrl && (
          <img src={exercise.imageUrl} alt={exercise.name} style={{ maxWidth: "100%", maxHeight: "50dvh" }} />
        )}
        {video ? <ExerciseCard item={video} /> : exercise.instructions?.length ? (
          <ol>{exercise.instructions.map(step => <li key={step}>{step}</li>)}</ol>
        ) : !exercise.imageUrl && <p>Aucune animation disponible pour cet exercice.</p>}
      </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Progress() {
  type LogRow = {
    id: string;
    completed_at: string | null;
    duration_seconds: number;
    effort: string | null;
    exercise_rpe?: ExerciseRating[];
    workouts: { title: string } | null;
    set_logs: { load: number | null; reps: number | null }[];
  };
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [exerciseProgress, setExerciseProgress] = useState<
    {
      name: string;
      bestLoad: number;
      bestReps: number;
      volume: number;
      sessions: number;
    }[]
  >([]);
  const [exerciseSearch, setExerciseSearch] = useState("");
  const [chartRange, setChartRange] = useState<"8" | "20" | "all">("8");
  useEffect(() => {
    const user = firebaseAuth.currentUser;
    if (!user) {
      setLoading(false);
      return;
    }
    Promise.all([
      loadFirebaseProgress(user.uid),
      loadExerciseProgress(user.uid),
    ])
      .then(([data, exercises]) => {
        setLogs(data as LogRow[]);
        setExerciseProgress(exercises);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const thisMonth = logs.filter(
    (log) => log.completed_at && new Date(log.completed_at) >= monthStart,
  ).length;
  const startOfWeek = (date: Date) => {
    const next = new Date(date);
    const day = next.getDay() || 7;
    next.setDate(next.getDate() - day + 1);
    next.setHours(0, 0, 0, 0);
    return next;
  };
  const now = new Date();
  const currentWeekStart = startOfWeek(now);
  const previousWeekStart = new Date(currentWeekStart);
  previousWeekStart.setDate(previousWeekStart.getDate() - 7);
  const datedLogs = logs
    .map((log) => ({
      ...log,
      date: log.completed_at ? new Date(log.completed_at) : null,
    }))
    .filter((log) => log.date && !Number.isNaN(log.date.getTime()));
  const volumeOf = (rows: typeof logs) =>
    rows.reduce(
      (total, log) =>
        total +
        (log.set_logs ?? []).reduce(
          (sum, set) => sum + (set.load ?? 0) * (set.reps ?? 0),
          0,
        ),
      0,
    );
  const currentWeekLogs = datedLogs.filter(
    (log) => log.date! >= currentWeekStart,
  );
  const previousWeekLogs = datedLogs.filter(
    (log) => log.date! >= previousWeekStart && log.date! < currentWeekStart,
  );
  const currentWeekVolume = volumeOf(currentWeekLogs);
  const previousWeekVolume = volumeOf(previousWeekLogs);
  const volumeDelta = previousWeekVolume
    ? Math.round(
        ((currentWeekVolume - previousWeekVolume) / previousWeekVolume) * 100,
      )
    : currentWeekVolume
      ? 100
      : 0;
  const currentWeekSets = currentWeekLogs.reduce(
    (sum, log) => sum + (log.set_logs?.length ?? 0),
    0,
  );
  const currentWeekMinutes = Math.round(
    currentWeekLogs.reduce((sum, log) => sum + (log.duration_seconds || 0), 0) /
      60,
  );
  const insight =
    currentWeekLogs.length === 0
      ? {
          tone: "neutral",
          title: "Commencez votre semaine",
          text: "Votre prochaine séance alimentera automatiquement ce tableau.",
        }
      : volumeDelta > 10
        ? {
            tone: "positive",
            title: "Vous progressez",
            text: `Votre volume est en hausse de ${volumeDelta}% par rapport à la semaine précédente.`,
          }
        : volumeDelta < -15
          ? {
              tone: "attention",
              title: "Semaine plus légère",
              text: "Votre charge de travail a diminué. Cela peut aussi correspondre à une récupération utile.",
            }
          : {
              tone: "stable",
              title: "Progression stable",
              text: "Votre rythme reste régulier par rapport à la semaine précédente.",
            };
  const rangeCount = chartRange === "all" ? logs.length : Number(chartRange);
  const chartLogs = logs.slice(0, rangeCount).reverse();
  const chartValues = chartLogs
    .reverse()
    .map((log) =>
      (log.set_logs ?? []).reduce(
        (sum, set) => sum + (set.load ?? 0) * (set.reps ?? 0),
        0,
      ),
    )
    .reverse();
  const chartMax = Math.max(...chartValues, 1);
  const trainingDays = new Set(
    datedLogs.map((log) => log.date!.toISOString().slice(0, 10)),
  );
  const calendarDays = Array.from({ length: 28 }, (_, index) => {
    const date = new Date(now);
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - (27 - index));
    return date;
  });
  const filteredExercises = exerciseProgress.filter((exercise) =>
    exercise.name
      .toLocaleLowerCase("fr")
      .includes(exerciseSearch.trim().toLocaleLowerCase("fr")),
  );
  const totalVolume = volumeOf(logs);
  return (
    <div className="page">
      <PageTitle
        eyebrow="VOTRE ÉVOLUTION"
        title="Progression"
        text="L’essentiel pour voir que vos efforts portent leurs fruits."
      />
      <section className={`progress-insight ${insight.tone}`}>
        <span>
          <Activity />
        </span>
        <div>
          <small>BILAN DE LA SEMAINE</small>
          <h2>{insight.title}</h2>
          <p>{insight.text}</p>
        </div>
      </section>
      <div className="stats-grid">
        <Stat
          label="Cette semaine"
          value={String(currentWeekLogs.length)}
          note="séances terminées"
        />
        <Stat
          label="Volume semaine"
          value={
            currentWeekVolume >= 1000
              ? `${(currentWeekVolume / 1000).toFixed(1)} t`
              : `${Math.round(currentWeekVolume)} kg`
          }
          note={
            previousWeekVolume
              ? `${volumeDelta >= 0 ? "+" : ""}${volumeDelta}% vs semaine passée`
              : "première référence"
          }
        />
        <Stat
          label="Séries réalisées"
          value={String(currentWeekSets)}
          note="cette semaine"
        />
        <Stat
          label="Temps d’entraînement"
          value={`${currentWeekMinutes} min`}
          note={`${thisMonth} séance${thisMonth > 1 ? "s" : ""} ce mois-ci`}
        />
      </div>
      <section className="training-calendar-card">
        <div>
          <span className="eyebrow">RÉGULARITÉ</span>
          <h2>28 derniers jours</h2>
          <p>
            {trainingDays.size} jour{trainingDays.size > 1 ? "s" : ""}{" "}
            d’entraînement ·{" "}
            {totalVolume >= 1000
              ? `${(totalVolume / 1000).toFixed(1)} tonnes`
              : `${Math.round(totalVolume)} kg`}{" "}
            enregistrés au total
          </p>
        </div>
        <div
          className="training-calendar"
          aria-label="Jours d’entraînement des quatre dernières semaines"
        >
          {calendarDays.map((date) => {
            const key = date.toISOString().slice(0, 10);
            return (
              <span
                key={key}
                className={`${trainingDays.has(key) ? "trained" : ""} ${key === now.toISOString().slice(0, 10) ? "today" : ""}`}
                title={`${date.toLocaleDateString("fr-FR")} : ${trainingDays.has(key) ? "entraînement" : "repos"}`}
              >
                <i />
              </span>
            );
          })}
        </div>
      </section>
      <section className="chart-card">
        <div className="section-title">
          <div>
            <span className="eyebrow">VOLUME PAR SÉANCE</span>
            <h2>Votre charge de travail</h2>
          </div>
          <select
            value={chartRange}
            onChange={(event) =>
              setChartRange(event.target.value as "8" | "20" | "all")
            }
          >
            <option value="8">8 dernières séances</option>
            <option value="20">20 dernières séances</option>
            <option value="all">Toutes les séances</option>
          </select>
        </div>
        <div className="chart">
          {chartValues.length ? (
            chartValues.map((value, index) => (
              <span
                key={index}
                style={{
                  height: `${Math.max(8, Math.round((value / chartMax) * 100))}%`,
                }}
              />
            ))
          ) : (
            <div className="chart-empty">
              Terminez une séance pour afficher votre progression.
            </div>
          )}
        </div>
        <div className="chart-labels">
          <span>Anciennes séances</span>
          <span>Aujourd’hui</span>
        </div>
      </section>
      <section className="exercise-progress-card">
        <div className="section-title">
          <div>
            <span className="eyebrow">RECORDS PERSONNELS</span>
            <h2>Vos performances</h2>
          </div>
        </div>
        {exerciseProgress.length ? (
          <>
            <label className="progress-exercise-search">
              <Search />
              <input
                value={exerciseSearch}
                onChange={(event) => setExerciseSearch(event.target.value)}
                placeholder="Rechercher un exercice"
              />
            </label>
            <div className="exercise-progress-list">
              {filteredExercises.slice(0, 20).map((exercise) => (
                <div className="exercise-progress-row" key={exercise.name}>
                  <div>
                    <b>{exercise.name}</b>
                    <small>
                      {exercise.sessions} séance
                      {exercise.sessions > 1 ? "s" : ""} · volume{" "}
                      {Math.round(exercise.volume).toLocaleString("fr-FR")} kg
                    </small>
                  </div>
                  <strong>
                    {exercise.bestLoad ? `${exercise.bestLoad} kg` : "PDC"}
                  </strong>
                  <span>record : {exercise.bestReps} reps</span>
                </div>
              ))}
            </div>
            {!filteredExercises.length && (
              <p className="chart-empty">
                Aucun exercice ne correspond à cette recherche.
              </p>
            )}
          </>
        ) : (
          <p className="chart-empty">
            Terminez une séance pour suivre vos exercices.
          </p>
        )}
      </section>
      <section>
        <div className="section-title">
          <h2>Historique récent</h2>
        </div>
        {loading ? (
          <div
            className="skeleton-history"
            aria-label="Chargement de l’historique"
          >
            {[1, 2, 3].map((item) => (
              <div className="skeleton-history-row" key={item}>
                <span />
                <div>
                  <i />
                  <i />
                </div>
              </div>
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="data-empty">
            <Activity />
            <h3>Aucune séance terminée</h3>
            <p>Vos résultats apparaîtront ici après votre première séance.</p>
          </div>
        ) : (
          logs.map((log) => (
            <div className="history-row" key={log.id}>
              <span className="mini-icon">
                <Check />
              </span>
              <div>
                <b>{log.workouts?.title ?? "Séance"}</b>
                <small>
                  {log.completed_at
                    ? new Intl.DateTimeFormat("fr-FR", {
                        dateStyle: "medium",
                      }).format(new Date(log.completed_at))
                    : "Date inconnue"}{" "}
                  · {log.set_logs?.length ?? 0} séries
                  {log.duration_seconds
                    ? ` · ${Math.floor(log.duration_seconds / 60)} min ${log.duration_seconds % 60}s`
                    : ""}
                </small>
                <RpeHistory rows={log.exercise_rpe}/>
              </div>
              <span>Terminée</span>
              <ChevronRight />
            </div>
          ))
        )}
      </section>
    </div>
  );
}

type CoachClientView = {
  id: string;
  name: string;
  initials: string;
  color: string;
  lastActivity: string | null;
  completedThisWeek: number;
};

function formatActivityDate(value: string | null) {
  if (!value) return "Aucune activité";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(
    new Date(value),
  );
}

function useCoachClients() {
  const [clients, setClients] = useState<CoachClientView[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const load = async () => {
      try {
        setClients(await loadCoachClients());
      } catch {
        setClients([]);
      }
      setLoading(false);
    };
    void load();
  }, []);
  return { clients, loading };
}

function InviteClientButton({ notify }: { notify: (message: string) => void }) {
  const [inviteUrl, setInviteUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const createInvite = async () => {
    setBusy(true);
    try {
      const token = await createCoachInvite();
      setInviteUrl(
        `${window.location.origin}${window.location.pathname}?invite=${token}`,
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : "Invitation impossible");
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    await navigator.clipboard.writeText(inviteUrl);
    notify("Lien d’invitation copié");
  };
  return (
    <>
      <button
        className="primary"
        disabled={busy}
        onClick={() => void createInvite()}
      >
        <Plus /> {busy ? "Création…" : "Inviter un client"}
      </button>
      <Dialog.Root
        open={Boolean(inviteUrl)}
        onOpenChange={(open) => !open && setInviteUrl("")}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="modal-backdrop" />
          <Dialog.Content
            className="confirm-dialog invite-dialog"
            aria-describedby="invite-description"
          >
            <Dialog.Title>Inviter un client</Dialog.Title>
            <Dialog.Description id="invite-description">
              Envoyez ce lien à votre client. Il restera valable pendant 7
              jours.
            </Dialog.Description>
            <label>
              Lien personnel
              <input
                readOnly
                value={inviteUrl}
                onFocus={(event) => event.currentTarget.select()}
              />
            </label>
            <div className="modal-actions">
              <Dialog.Close asChild>
                <button className="secondary">Fermer</button>
              </Dialog.Close>
              <button className="primary" onClick={() => void copy()}>
                Copier le lien
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

function Coach({
  screen,
  setScreen,
  notify,
  displayName,
  onImport,
  selectedClientId,
  videoRequestToken,
  onMessageClient,
  onSelectClient,
  selectedProgramId,
  onSelectProgram,
}: {
  screen: Screen;
  setScreen: (s: Screen) => void;
  notify: (s: string) => void;
  displayName: string;
  onImport: () => void;
  selectedClientId: string;
  videoRequestToken?: number;
  onMessageClient: () => void;
  onSelectClient: (id: string) => void;
  selectedProgramId: string;
  onSelectProgram: (id: string) => void;
}) {
  const { clients: coachClients, loading } = useCoachClients();
  const clientNames = useMemo(
    () =>
      Object.fromEntries(
        coachClients.map((client) => [client.id, client.name]),
      ),
    [coachClients],
  );
  if (screen === "clients")
    return <Clients notify={notify} onOpen={onSelectClient} />;
  if (screen === "client-detail" && selectedClientId)
    return (
      <ClientDetail
        clientId={selectedClientId}
        videoRequestToken={videoRequestToken}
        onBack={() => setScreen("clients")}
        notify={notify}
        onMessage={onMessageClient}
      />
    );
  if (screen === "programs") return <TrainingManager onImport={onImport} />;
  if (screen === "program-detail" && selectedProgramId)
    return (
      <div className="page">
        <TrainingEditor
          item={{ id: selectedProgramId, kind: "program" }}
          onBack={() => setScreen("programs")}
        />
      </div>
    );
  if (screen === "progress") return <Progress />;
  const weeklySessions = coachClients.reduce(
    (sum, client) => sum + client.completedThisWeek,
    0,
  );
  const activeThisWeek = coachClients.filter(
    (client) => client.completedThisWeek > 0,
  ).length;
  const needsAttention = coachClients.filter(
    (client) =>
      !client.lastActivity ||
      Date.now() - new Date(client.lastActivity).getTime() > 7 * 86400000,
  );
  return (
    <div className="page">
      <div className="welcome coach-hero-banner">
        <div>
          <span className="eyebrow">
            {new Intl.DateTimeFormat("fr-FR", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })
              .format(new Date())
              .toUpperCase()}
          </span>
          <h1>
            Bonjour {displayName.split(" ")[0]} <span>👋</span>
          </h1>
          <p>Voici ce qui mérite votre attention aujourd’hui.</p>
        </div>
        <InviteClientButton notify={notify} />
      </div>
      <div className="coach-stats">
        <Stat
          label="Clients actifs"
          value={String(coachClients.length)}
          note={loading ? "Chargement…" : "Relations Supabase"}
        />
        <Stat
          label="Séances cette semaine"
          value={String(weeklySessions)}
          note="Séances réellement terminées"
        />
        <Stat
          label="Actifs cette semaine"
          value={String(activeThisWeek)}
          note={`sur ${coachClients.length} clients`}
        />
      </div>
      {firebaseAuth.currentUser && (
        <CoachLivePanel
          coachId={firebaseAuth.currentUser.uid}
          names={clientNames}
          onOpenClient={onSelectClient}
        />
      )}
      <section>
        <div className="section-title">
          <div>
            <span className="eyebrow">BOÎTE D’ATTENTION</span>
            <h2>À traiter aujourd’hui</h2>
          </div>
          <span className="count-pill">
            {needsAttention.length} élément
            {needsAttention.length > 1 ? "s" : ""}
          </span>
        </div>
        <div className="attention-list">
          {needsAttention.length === 0 ? (
            <div className="data-empty">
              Aucune alerte réelle pour le moment.
            </div>
          ) : (
            needsAttention.map((c, i) => (
              <button
                className="attention"
                key={c.id}
                onClick={() => onSelectClient(c.id)}
              >
                <span
                  className={
                    "status " + (i === 0 ? "green" : i === 1 ? "red" : "orange")
                  }
                >
                  {i === 1 ? <CircleAlert /> : <Activity />}
                </span>
                <span className="avatar" style={{ background: c.color }}>
                  {c.initials}
                </span>
                <div>
                  <b>{c.name}</b>
                  <p>
                    {c.lastActivity
                      ? "Aucune séance depuis plus de 7 jours"
                      : "Aucune séance enregistrée"}
                  </p>
                </div>
                <span className="attention-action">
                  {i === 0
                    ? "Voir le bilan"
                    : i === 1
                      ? "Examiner"
                      : "Relancer"}
                  <ChevronRight />
                </span>
              </button>
            ))
          )}
        </div>
      </section>
      <section>
        <div className="section-title">
          <div>
            <span className="eyebrow">ACTIVITÉ DES CLIENTS</span>
            <h2>Cette semaine</h2>
          </div>
          <button className="text-button" onClick={() => setScreen("clients")}>
            Tous les clients
          </button>
        </div>
        <div className="client-table">
          <div className="table-head">
            <span>CLIENT</span>
            <span>OBJECTIF</span>
            <span>DERNIÈRE ACTIVITÉ</span>
            <span>ADHÉRENCE</span>
            <span>ÉVOLUTION</span>
          </div>
          {coachClients.map((c) => (
            <button
              className="table-row client-table-button"
              key={c.id}
              onClick={() => onSelectClient(c.id)}
            >
              <div>
                <span className="avatar" style={{ background: c.color }}>
                  {c.initials}
                </span>
                <b>{c.name}</b>
              </div>
              <span>Non renseigné</span>
              <span>{formatActivityDate(c.lastActivity)}</span>
              <div>
                <i>
                  <span
                    style={{ width: c.completedThisWeek ? "100%" : "0%" }}
                  />
                </i>
                <b>
                  {c.completedThisWeek} séance
                  {c.completedThisWeek > 1 ? "s" : ""}
                </b>
              </div>
              <span className={c.completedThisWeek ? "positive" : "negative"}>
                {c.completedThisWeek ? "Actif" : "Inactif"}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function ClientDetail({
  clientId,
  videoRequestToken,
  onBack,
  notify,
  onMessage,
}: {
  clientId: string;
  videoRequestToken?: number;
  onBack: () => void;
  notify: (message: string) => void;
  onMessage: () => void;
}) {
  type Assignment = {
    id: string;
    starts_on: string;
    active: boolean;
    programs: {
      id: string;
      title: string;
      workouts: { id: string; title: string }[];
    } | null;
  };
  type ClientLog = {
    id: string;
    completed_at: string | null;
    effort: string | null;
    exercise_rpe?: ExerciseRating[];
    workouts: { title: string } | null;
    set_logs: { load: number | null; reps: number | null }[];
  };
  type PrivateNote = { id: string; content: string; created_at: string };
  const [name, setName] = useState("Client");
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [logs, setLogs] = useState<ClientLog[]>([]);
  const [notes, setNotes] = useState<PrivateNote[]>([]);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingNote, setSavingNote] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await loadClientDetails(clientId);
      setName(data.name);
      setAssignments(data.assignments as Assignment[]);
      setLogs(data.logs as ClientLog[]);
      setNotes(data.notes as PrivateNote[]);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Chargement impossible");
    }
    setLoading(false);
  };
  useEffect(() => {
    void load();
  }, [clientId]);

  const addNote = async () => {
    if (!note.trim()) return;
    setSavingNote(true);
    try {
      await addClientNote(clientId, note.trim());
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Enregistrement impossible",
      );
      setSavingNote(false);
      return;
    }
    setSavingNote(false);
    setNote("");
    notify("Note privée enregistrée");
    void load();
  };
  const deactivate = async (assignmentId: string) => {
    try {
      await deactivateAssignment(assignmentId);
      notify("Programme désactivé");
      void load();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Modification impossible",
      );
    }
  };
  const endCoaching = async () => {
    try {
      await endFirebaseCoaching(clientId);
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Modification impossible",
      );
      return;
    }
    setConfirmEnd(false);
    notify("Accompagnement terminé");
    onBack();
  };
  const initials = name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="page">
      <button className="text-button back-button" onClick={onBack}>
        <ArrowLeft /> Retour aux clients
      </button>
      <div className="client-detail-head">
        <span className="avatar large">{initials}</span>
        <div>
          <span className="eyebrow">SUIVI CLIENT</span>
          <h1>{name}</h1>
          <p>
            {logs.length
              ? `Dernière séance : ${formatActivityDate(logs[0].completed_at)}`
              : "Aucune séance terminée"}
          </p>
        </div>
        <button className="secondary client-message-button" onClick={onMessage}>
          <MessageCircle size={17} /> Écrire un message
        </button>
        <CoachVideoRequest
          memberId={clientId}
          memberName={name}
          autoStartToken={videoRequestToken}
        />
        <button className="danger-outline" onClick={() => setConfirmEnd(true)}>
          Terminer l’accompagnement
        </button>
      </div>
      {loading ? (
        <div className="data-empty">Chargement du suivi…</div>
      ) : (
        <>
          <div className="coach-stats">
            <Stat
              label="Séances terminées"
              value={String(logs.length)}
              note="30 dernières maximum"
            />
            <Stat
              label="Programmes actifs"
              value={String(assignments.filter((item) => item.active).length)}
              note="Attribués par le coach"
            />
          </div>
          <div className="client-detail-grid">
            <section className="detail-card member-training">
              <TrainingManager clientId={clientId} />
            </section>
            <section className="detail-card">
              <h2>Notes privées</h2>
              <textarea
                rows={4}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Observation, adaptation, point à surveiller…"
              />
              <button
                className="primary"
                disabled={!note.trim() || savingNote}
                onClick={() => void addNote()}
              >
                {savingNote ? "Enregistrement…" : "Ajouter la note"}
              </button>
              <div className="private-notes">
                {notes.map((item) => (
                  <article key={item.id}>
                    <p>{item.content}</p>
                    <small>{formatActivityDate(item.created_at)}</small>
                  </article>
                ))}
              </div>
            </section>
          </div>
          <section className="detail-card client-history">
            <h2>Historique récent</h2>
            {logs.length === 0 ? (
              <p className="muted-copy">Aucune séance terminée.</p>
            ) : (
              logs.map((log) => (
                <div className="history-row" key={log.id}>
                  <span className="mini-icon">
                    <Check />
                  </span>
                  <div>
                    <b>{log.workouts?.title ?? "Séance"}</b>
                    <small>
                      {formatActivityDate(log.completed_at)} ·{" "}
                      {log.set_logs?.length ?? 0} séries
                    </small>
                    <RpeHistory rows={log.exercise_rpe}/>
                  </div>
                  <span>{log.effort ?? "Terminé"}</span>
                </div>
              ))
            )}
          </section>
        </>
      )}
      <AlertDialog.Root open={confirmEnd} onOpenChange={setConfirmEnd}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="modal-backdrop" />
          <AlertDialog.Content className="confirm-dialog">
            <AlertDialog.Title>Terminer l’accompagnement ?</AlertDialog.Title>
            <AlertDialog.Description>
              Les programmes actifs seront désactivés et le membre repassera en
              entraînement autonome.
            </AlertDialog.Description>
            <div className="modal-actions">
              <AlertDialog.Cancel asChild>
                <button className="secondary">Annuler</button>
              </AlertDialog.Cancel>
              <button
                className="danger-button"
                onClick={() => void endCoaching()}
              >
                Confirmer
              </button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </div>
  );
}

function Clients({
  notify,
  onOpen,
}: {
  notify: (s: string) => void;
  onOpen: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const { clients: coachClients, loading } = useCoachClients();
  const list = useMemo(
    () =>
      coachClients.filter((c) =>
        c.name.toLowerCase().includes(query.toLowerCase()),
      ),
    [query, coachClients],
  );
  return (
    <div className="page">
      <div className="page-actions">
        <PageTitle
          eyebrow="ACCOMPAGNEMENT"
          title="Clients"
          text="Suivez les personnes qui ont besoin de vous."
        />
        <InviteClientButton notify={notify} />
      </div>
      <div className="search">
        <Search />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher un client…"
        />
      </div>
      {loading ? (
        <div className="data-empty">Chargement des clients…</div>
      ) : list.length === 0 ? (
        <div className="data-empty">
          <UsersRound />
          <h3>Aucun client connecté</h3>
          <p>
            La liste se remplira depuis les relations coach-client Supabase.
          </p>
        </div>
      ) : (
        <div className="client-cards">
          {list.map((c) => (
            <article key={c.id}>
              <div className="client-card-top">
                <span className="avatar large" style={{ background: c.color }}>
                  {c.initials}
                </span>
                <button>
                  <MoreHorizontal />
                </button>
              </div>
              <h3>{c.name}</h3>
              <p>Dernière activité : {formatActivityDate(c.lastActivity)}</p>
              {(!c.lastActivity ||
                Date.now() - new Date(c.lastActivity).getTime() >
                  7 * 86400000) && (
                <div className="client-alert">
                  <CircleAlert />
                  {c.lastActivity
                    ? "Aucune séance depuis plus de 7 jours"
                    : "Aucune séance enregistrée"}
                </div>
              )}
              <div className="client-kpis">
                <div>
                  <small>Cette semaine</small>
                  <b>
                    {c.completedThisWeek} séance
                    {c.completedThisWeek > 1 ? "s" : ""}
                  </b>
                </div>
                <div>
                  <small>Statut</small>
                  <b className={c.completedThisWeek ? "positive" : "negative"}>
                    {c.completedThisWeek ? "Actif" : "Inactif"}
                  </b>
                </div>
              </div>
              <button className="secondary" onClick={() => onOpen(c.id)}>
                Voir le suivi
                <ChevronRight />
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
function Profile({
  onPhotoChange,
  role,
  displayName,
  email,
  demoMode,
  onRole,
  onSignOut,
  onNotifications,
}: {
  role: Role;
  displayName: string;
  email: string;
  onPhotoChange: (url: string) => void;
  demoMode: boolean;
  onRole: () => void;
  onSignOut: () => void;
  onNotifications: () => void;
}) {
  const isCoach = role === "coach";
  const [name, setName] = useState(displayName);
  const [nextEmail, setNextEmail] = useState(email);
  const [password, setPassword] = useState("");
  const [avatarUrl, setAvatarUrl] = useState(firebaseAuth.currentUser?.photoURL ?? "");
  const avatarEdited = useRef(false);
  const [avatarMessage, setAvatarMessage] = useState("");
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [notificationPreferences, setNotificationPreferences] = useState({
    messages: true,
    video: true,
    sound: true,
    vibration: true,
  });
  const [nutritionProfile, setNutritionProfile] = useState<NutritionProfile>(
    defaultNutritionProfile,
  );
  useEffect(() => {
    setName(displayName);
    setNextEmail(email);
    const user = firebaseAuth.currentUser;
    if (!user || demoMode) return;
    getDoc(doc(firestore, "profiles", user.uid)).then((profile) => {
      const data = profile.data();
      if (!avatarEdited.current) setAvatarUrl(data?.avatar_url ?? user.photoURL ?? "");
      setNutritionProfile({
        ...defaultNutritionProfile,
        ...(data?.nutrition_profile ?? {}),
      });
      setNotificationPreferences({
        messages: data?.notification_preferences?.messages !== false,
        video: data?.notification_preferences?.video !== false,
        sound: data?.notification_preferences?.sound !== false,
        vibration: data?.notification_preferences?.vibration !== false,
      });
      window.localStorage.setItem(
        `repflow:notification-preferences:${user.uid}`,
        JSON.stringify({
          messages: data?.notification_preferences?.messages !== false,
          video: data?.notification_preferences?.video !== false,
          sound: data?.notification_preferences?.sound !== false,
          vibration: data?.notification_preferences?.vibration !== false,
        }),
      );
    });
  }, [displayName, email, demoMode]);
  const initials = name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const importAvatar = async (file?: File) => {
    const user = firebaseAuth.currentUser;
    if (!file || !user || demoMode) return;
    if (!file.type.startsWith("image/")) {
      setAvatarMessage("Choisissez une image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarMessage("La photo doit faire moins de 5 Mo.");
      return;
    }
    setAvatarUploading(true);
    setAvatarMessage("");
    try {
      const extension = file.name.split(".").pop()?.replace(/[^a-z0-9]/gi, "") || "jpg";
      const avatarRef = ref(firebaseStorage, `profile_avatars/${user.uid}/avatar-${Date.now()}.${extension}`);
      await uploadBytes(avatarRef, file, { contentType: file.type });
      const url = await getDownloadURL(avatarRef);
      await setDoc(doc(firestore, "profiles", user.uid), { avatar_url: url, updated_at: serverTimestamp() }, { merge: true });
      if (firebaseAuth.currentUser?.uid !== user.uid) return;
      avatarEdited.current = true;
      setAvatarUrl(url);
      onPhotoChange(url);
      const syncPublicPhoto = async () => {
        const publicProfileRef = doc(firestore, "public_profiles", user.uid);
        if ((await getDoc(publicProfileRef)).exists()) {
          await setDoc(publicProfileRef, { avatar_url: url, updated_at: serverTimestamp() }, { merge: true });
        }
      };
      const results = await Promise.allSettled([updateProfile(user, { photoURL: url }), syncPublicPhoto()]);
      setAvatarMessage(results.some(result => result.status === "rejected")
        ? "Photo enregistrée sur votre profil. Synchronisation partielle avec les autres espaces."
        : "Photo de profil mise à jour.");
    } catch (error) {
      setAvatarMessage(error instanceof Error ? error.message : "Import impossible.");
    } finally {
      setAvatarUploading(false);
    }
  };
  const saveProfile = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (demoMode || avatarUploading || saving || !name.trim()) return;
    if (password && password.length < 6) {
      setMessage("Le mot de passe doit contenir au moins 6 caractères.");
      return;
    }
    setSaving(true);
    setMessage("");
    const user = firebaseAuth.currentUser;
    if (!user) {
      setSaving(false);
      setMessage("Votre session a expiré.");
      return;
    }
    const emailChanged = nextEmail.trim() && nextEmail.trim() !== email;
    const calculatedGoals = calculateNutritionGoals(nutritionProfile);
    try {
      await setDoc(
        doc(firestore, "profiles", user.uid),
        {
          display_name: name.trim(),
          avatar_url: avatarUrl.trim() || null,
          nutrition_profile: nutritionProfile,
          notification_preferences: notificationPreferences,
          updated_at: serverTimestamp(),
        },
        { merge: true },
      );
      window.localStorage.setItem(
        `repflow:notification-preferences:${user.uid}`,
        JSON.stringify(notificationPreferences),
      );
      if (calculatedGoals) await saveNutritionGoals(user.uid, calculatedGoals);
      await updateProfile(user, {
        displayName: name.trim(),
        photoURL: avatarUrl.trim() || null,
      });
      onPhotoChange(avatarUrl.trim());
      if (emailChanged) await updateEmail(user, nextEmail.trim());
      if (password) await updatePassword(user, password);
    } catch (error) {
      setSaving(false);
      setMessage(
        error instanceof Error ? error.message : "Modification impossible.",
      );
      return;
    }
    setSaving(false);
    setPassword("");
    setMessage(
      emailChanged
        ? "Profil enregistré. Confirmez le nouvel e-mail depuis votre boîte de réception."
        : calculatedGoals
          ? `Profil enregistré. Objectif Nutrition calculé : ${calculatedGoals.calories} kcal par jour.`
          : "Profil enregistré. Complétez les informations physiques pour calculer vos besoins.",
    );
  };
  const deleteAccount = async () => {
    if (deleteText !== "SUPPRIMER") return;
    setDeleting(true);
    try {
      const removeAccount = httpsCallable(firebaseFunctions, "deleteAccount", { timeout: 540000 });
      await removeAccount({});
    } catch {
      setDeleting(false);
      setMessage(
        "Suppression non confirmée. Reconnectez-vous puis réessayez ou contactez l’assistance.",
      );
      return;
    }
    setDeleteOpen(false);
    onSignOut();
  };
  return (
    <div className="page">
      <PageTitle
        eyebrow="COMPTE"
        title="Votre profil"
        text="Préférences et connexion à votre accompagnement."
      />
      <section className="settings-card">
        <div className="profile-line">
          {avatarUrl ? (
            <img className="profile-avatar-image" src={avatarUrl} alt="" />
          ) : (
            <span className="avatar large">{initials}</span>
          )}
          <div>
            <b>{displayName}</b>
            <small>
              {isCoach
                ? "Compte coach"
                : role === "client"
                  ? "Compte membre accompagné"
                  : "Entraînement autonome"}
            </small>
          </div>
          {!demoMode && (
            <label className="profile-avatar-picker">
              <Upload />
              <span>{avatarUploading ? "Import…" : "Changer la photo"}</span>
              <input type="file" accept="image/*" disabled={avatarUploading || saving} onChange={(event) => { void importAvatar(event.target.files?.[0]); event.target.value = ""; }} />
            </label>
          )}
        </div>
        {avatarMessage && <div role="status" className="profile-message">{avatarMessage}</div>}
        <button onClick={onNotifications}>
          <Bell />
          Notifications de messages
          <ChevronRight />
        </button>
        <button onClick={() => setPreferencesOpen((value) => !value)} aria-expanded={preferencesOpen}>
          <Settings />
          Préférences de notifications
          <ChevronRight />
        </button>
        {preferencesOpen && (
          <div className="notification-preferences" aria-label="Préférences de notifications">
            <label><input type="checkbox" checked={notificationPreferences.messages} onChange={(event) => setNotificationPreferences({ ...notificationPreferences, messages: event.target.checked })} /><span><b>Messages</b><small>Recevoir une alerte pour les nouveaux messages</small></span></label>
            <label><input type="checkbox" checked={notificationPreferences.video} onChange={(event) => setNotificationPreferences({ ...notificationPreferences, video: event.target.checked })} /><span><b>Appels vidéo</b><small>Recevoir les invitations de votre coach ou membre</small></span></label>
            <label><input type="checkbox" checked={notificationPreferences.sound} onChange={(event) => setNotificationPreferences({ ...notificationPreferences, sound: event.target.checked })} /><span><b>Son</b><small>Faire sonner les notifications Repflow</small></span></label>
            <label><input type="checkbox" checked={notificationPreferences.vibration} onChange={(event) => setNotificationPreferences({ ...notificationPreferences, vibration: event.target.checked })} /><span><b>Vibration</b><small>Faire vibrer le téléphone lors d’une alerte</small></span></label>
            <button className="primary" type="button" disabled={saving || avatarUploading} onClick={() => void saveProfile()}>{saving ? "Enregistrement…" : "Enregistrer les préférences"}</button>
          </div>
        )}
        {demoMode && (
          <button onClick={onRole}>
            <UserRound />
            Changer de mode de démonstration
            <ChevronRight />
          </button>
        )}
        <button className="logout-row" onClick={onSignOut}>
          <LogOut />
          {demoMode ? "Quitter la démonstration" : "Se déconnecter"}
          <ChevronRight />
        </button>
      </section>
      {!demoMode && (
        <section className="profile-edit-card physical-profile-card">
          <div className="physical-profile-heading">
            <div>
              <span className="eyebrow">OBJECTIF PERSONNEL</span>
              <h2>Profil physique et nutrition</h2>
            </div>
            {calculateNutritionGoals(nutritionProfile) && (
              <strong>
                {calculateNutritionGoals(nutritionProfile)?.calories} kcal/j
              </strong>
            )}
          </div>
          <p className="profile-helper">
            Ces informations servent uniquement à estimer vos besoins. Le
            résultat ne remplace pas l’avis d’un professionnel de santé.
          </p>
          <div className="physical-profile-grid">
            <label>
              Date de naissance
              <input
                type="date"
                value={nutritionProfile.birthDate}
                onChange={(event) =>
                  setNutritionProfile({
                    ...nutritionProfile,
                    birthDate: event.target.value,
                  })
                }
              />
            </label>
            <label>
              Sexe pour le calcul
              <select
                value={nutritionProfile.biologicalSex}
                onChange={(event) =>
                  setNutritionProfile({
                    ...nutritionProfile,
                    biologicalSex: event.target
                      .value as NutritionProfile["biologicalSex"],
                  })
                }
              >
                <option value="">Sélectionner</option>
                <option value="female">Femme</option>
                <option value="male">Homme</option>
              </select>
            </label>
            <label>
              Taille (cm)
              <input
                type="number"
                inputMode="decimal"
                min="100"
                max="250"
                value={nutritionProfile.heightCm || ""}
                onChange={(event) =>
                  setNutritionProfile({
                    ...nutritionProfile,
                    heightCm: Number(event.target.value),
                  })
                }
              />
            </label>
            <label>
              Poids actuel (kg)
              <input
                type="number"
                inputMode="decimal"
                min="30"
                max="400"
                step="0.1"
                value={nutritionProfile.weightKg || ""}
                onChange={(event) =>
                  setNutritionProfile({
                    ...nutritionProfile,
                    weightKg: Number(event.target.value),
                  })
                }
              />
            </label>
            <label>
              Niveau d’activité
              <select
                value={nutritionProfile.activityLevel}
                onChange={(event) =>
                  setNutritionProfile({
                    ...nutritionProfile,
                    activityLevel: event.target
                      .value as NutritionProfile["activityLevel"],
                  })
                }
              >
                <option value="sedentary">Peu actif</option>
                <option value="light">Légèrement actif (1–2 séances)</option>
                <option value="moderate">Actif (3–4 séances)</option>
                <option value="active">Très actif (5–6 séances)</option>
                <option value="very_active">Activité physique intense</option>
              </select>
            </label>
            <label>
              Objectif
              <select
                value={nutritionProfile.goal}
                onChange={(event) =>
                  setNutritionProfile({
                    ...nutritionProfile,
                    goal: event.target.value as NutritionProfile["goal"],
                  })
                }
              >
                <option value="loss">Perte de poids progressive</option>
                <option value="maintain">Maintien</option>
                <option value="muscle_gain">Prise de muscle (surplus léger)</option>
                <option value="gain">Prise de masse / poids (surplus plus élevé)</option>
              </select>
            </label>
            <label>
              Alimentation
              <select
                value={nutritionProfile.diet}
                onChange={(event) =>
                  setNutritionProfile({
                    ...nutritionProfile,
                    diet: event.target.value as NutritionProfile["diet"],
                  })
                }
              >
                <option value="omnivore">Omnivore</option>
                <option value="vegetarian">Végétarienne</option>
                <option value="vegan">Végane</option>
                <option value="pescatarian">Pescétarienne</option>
              </select>
            </label>
            <label>
              Allergies ou aliments exclus
              <input
                value={nutritionProfile.exclusions}
                onChange={(event) =>
                  setNutritionProfile({
                    ...nutritionProfile,
                    exclusions: event.target.value,
                  })
                }
                placeholder="Ex. arachides, lactose…"
              />
            </label>
          </div>
          {calculateNutritionGoals(nutritionProfile) ? (
            <div className="calorie-estimate">
              <Flame />
              <div>
                <b>Estimation quotidienne</b>
                <span>
                  {calculateNutritionGoals(nutritionProfile)?.calories} kcal ·{" "}
                  {calculateNutritionGoals(nutritionProfile)?.protein} g
                  protéines · {calculateNutritionGoals(nutritionProfile)?.carbs}{" "}
                  g glucides · {calculateNutritionGoals(nutritionProfile)?.fat}{" "}
                  g lipides
                </span>
              </div>
            </div>
          ) : (
            <div className="profile-message">
              Renseignez la date de naissance, le sexe utilisé pour le calcul,
              la taille et le poids.
            </div>
          )}
          <button
            type="button"
            className="primary"
            disabled={saving || avatarUploading || !name.trim()}
            onClick={() => void saveProfile()}
          >
            {saving
              ? "Enregistrement…"
              : "Enregistrer et appliquer à Nutrition"}
          </button>
          {message && <div className="profile-message">{message}</div>}
        </section>
      )}
      {!demoMode && (
        <section className="profile-edit-card">
          <h2>Informations du compte</h2>
          <form onSubmit={saveProfile}>
            <label>
              Nom affiché
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </label>
            <label>
              Adresse e-mail
              <input
                type="email"
                value={nextEmail}
                onChange={(event) => setNextEmail(event.target.value)}
                required
              />
            </label>
            <label>
              Photo de profil — URL
              <input
                type="url"
                value={avatarUrl}
                onChange={(event) => { avatarEdited.current = true; setAvatarUrl(event.target.value); }}
                placeholder="https://…"
              />
            </label>
            <PasswordField
                id="profile-password"
                label="Nouveau mot de passe"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Laisser vide pour ne pas le changer"
                minLength={6}
              />
            {message && <div className="profile-message">{message}</div>}
            <button className="primary" disabled={saving || avatarUploading || !name.trim()}>
              {saving ? "Enregistrement…" : "Enregistrer les modifications"}
            </button>
          </form>
        </section>
      )}
      {!demoMode && (
        <nav className="legal"><a href="?page=confidentialite">Confidentialité</a> · <a href="?page=cgu">CGU</a> · <a href="?page=assistance">Assistance</a></nav>
      )}
      {!demoMode && (
        <section className="danger-zone">
          <div>
            <h2>Supprimer mon compte</h2>
            <p>Cette action efface définitivement le compte et ses données.</p>
          </div>
          <button
            className="danger-outline"
            onClick={() => setDeleteOpen(true)}
          >
            Supprimer mon compte
          </button>
        </section>
      )}
      <AlertDialog.Root open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="modal-backdrop" />
          <AlertDialog.Content className="confirm-dialog account-delete-dialog">
            <AlertDialog.Title>
              Supprimer définitivement le compte ?
            </AlertDialog.Title>
            <AlertDialog.Description>
              Votre profil, vos entraînements, données de nutrition, publications,
              conversations et fichiers associés seront supprimés, y compris les échanges visibles par vos contacts.
              Cette action est irréversible.
            </AlertDialog.Description>
            <label>
              Saisissez SUPPRIMER
              <input
                value={deleteText}
                onChange={(event) => setDeleteText(event.target.value)}
                autoComplete="off"
              />
            </label>
            <div className="modal-actions">
              <AlertDialog.Cancel asChild>
                <button className="secondary">Annuler</button>
              </AlertDialog.Cancel>
              <button
                className="danger-button"
                disabled={deleteText !== "SUPPRIMER" || deleting}
                onClick={() => void deleteAccount()}
              >
                {deleting ? "Suppression…" : "Supprimer définitivement"}
              </button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </div>
  );
}

function PageTitle({
  eyebrow,
  title,
  text,
}: {
  eyebrow: string;
  title: string;
  text: string;
}) {
  return (
    <div className="page-title">
      <span className="eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <p>{text}</p>
    </div>
  );
}
function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className="stat">
      <small>{label}</small>
      <b>{value}</b>
      <span>{note}</span>
    </div>
  );
}
function MobileNav({
  role,
  screen,
  setScreen,
  onNutritionAction,
}: {
  role: Role;
  screen: Screen;
  setScreen: (s: Screen) => void;
  onNutritionAction: (action: "scanner" | "recipes") => void;
}) {
  const [nutritionMenuOpen, setNutritionMenuOpen] = useState(false);
  return (
    <nav className="mobile-nav" aria-label="Navigation principale">
      <Nav
        active={screen === "home"}
        icon={<Home />}
        label="Accueil"
        onClick={() => setScreen("home")}
      />
      {role === "coach" ? (
        <Nav
          active={screen === "clients" || screen === "client-detail"}
          icon={<UsersRound />}
          label="Clients"
          onClick={() => setScreen("clients")}
        />
      ) : (
        <Nav
          active={screen === "sessions" || screen === "workout"}
          icon={<Dumbbell />}
          label="Séances"
          onClick={() => setScreen("sessions")}
        />
      )}
      {role === "coach" ? (
        <Nav
          active={screen === "guide"}
          icon={<BookOpen />}
          label="Guide"
          onClick={() => setScreen("guide")}
        />
      ) : (
        <div className="nutrition-quick-wrap">
          {nutritionMenuOpen && (
            <div className="nutrition-quick-menu" role="menu" data-repflow-back="" onClick={() => setNutritionMenuOpen(false)}>
              <button
                onClick={() => {
                  onNutritionAction("scanner");
                  setNutritionMenuOpen(false);
                }}
              >
                <span>
                  <ScanBarcode />
                </span>
                <b>Scanner</b>
              </button>
              <button
                onClick={() => {
                  onNutritionAction("recipes");
                  setNutritionMenuOpen(false);
                }}
              >
                <span>
                  <ChefHat />
                </span>
                <b>Recettes</b>
              </button>
            </div>
          )}
          <Nav
            active={screen === "nutrition"}
            icon={<Utensils />}
            label="Nutrition"
            onClick={() => setNutritionMenuOpen((open) => !open)}
          />
        </div>
      )}
      <Nav
        active={screen === "social"}
        icon={<UsersRound />}
        label="Communauté"
        onClick={() => setScreen("social")}
      />
      <Nav
        active={screen === "profile"}
        icon={<UserRound />}
        label="Profil"
        onClick={() => setScreen("profile")}
      />
    </nav>
  );
}

export default App;
