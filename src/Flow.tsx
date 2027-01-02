import { useEffect, useRef, useState } from "react";
import { Play, Volume2, VolumeX, Minimize, Maximize } from "lucide-react";
import { getDownloadURL, ref } from "firebase/storage";
import { doc, runTransaction, serverTimestamp } from "firebase/firestore";
import { firebaseStorage, firestore } from "./lib/firebase";
import { loadVideoCatalog } from "./lib/exerciseVideos";
import {
  createPersonalWorkout,
  loadFirebaseWorkouts,
} from "./lib/firestoreWorkouts";
import { copyExercises, sessionForFeed, type SharedSession } from "./lib/feed";
import type { SocialPost } from "./lib/social";

export const flowNames = {
  classic: "Classique",
  exercise: "Exercice",
  session: "Séance",
  nutrition: "Nutrition",
};
export type FlowType = keyof typeof flowNames;
export function isFlow(post: SocialPost) {
  return (
    typeof post.flow === "string" &&
    Object.prototype.hasOwnProperty.call(flowNames, post.flow) &&
    /^[\w-]+$/.test(post.author_id) &&
    /^[\w-]+$/.test(post.id)
  );
}

function useOptions(uid: string, type: FlowType) {
  const [options, set] = useState<{ id: string; session: SharedSession }[]>([]);
  const [status, message] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    set([]);
    message("Chargement…");
    async function read() {
      if (type === "exercise") {
        const catalog = await loadVideoCatalog(c.signal);
        return catalog.map((e) => ({
          id: e.id,
          session: {
            title: e.name,
            seconds: 0,
            exercises: [
              {
                name: e.name,
                muscle: e.primaryMuscles[0] || "",
                videoId: e.id,
                rest: 60,
                plan: [{ kind: "normal" as const, load: "", reps: "10" }],
              },
            ],
          },
        }));
      }
      if (type !== "session") return [];
      const rows = await loadFirebaseWorkouts(uid);
      return rows
        .filter((r) => r.ownerId === uid)
        .map(({ workout: w }) => ({
          id: w.id,
          session: sessionForFeed(
            {
              ...w,
              exercises: w.exercises.map((e) => ({
                ...e,
                done: e.sets,
                performed: undefined,
              })),
            },
            w.duration * 60,
          ),
        }));
    }
    read()
      .then((rows) => {
        if (!c.signal.aborted) {
          set(rows);
          message(rows.length ? "" : "Aucun élément disponible");
        }
      })
      .catch(() => {
        if (!c.signal.aborted) message("Chargement impossible");
      });
    return () => c.abort();
  }, [type, uid, attempt]);
  return { options, status, reload: () => retry((n) => n + 1) };
}

export function FlowPicker({
  uid,
  type,
  select,
}: {
  uid: string;
  type: FlowType;
  select: (s?: SharedSession) => void;
}) {
  const { options, status, reload } = useOptions(uid, type);
  const [query, search] = useState("");
  if (status)
    return (
      <p>
        {status}{" "}
        {status === "Chargement impossible" && (
          <button onClick={reload}>Réessayer</button>
        )}
      </p>
    );
  return (
    <>
      {type === "exercise" && (
        <input
          placeholder="Rechercher un mouvement"
          aria-label="Rechercher un mouvement"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            select(undefined);
          }}
        />
      )}
      <select
        key={query}
        aria-label="Associer à la vidéo"
        defaultValue=""
        onChange={(e) =>
          select(options.find((o) => o.id === e.target.value)?.session)
        }
      >
        <option value="">
          {type === "session" ? "Choisir ma séance" : "Choisir un exercice"}
        </option>
        {options
          .filter((o) =>
            o.session.title.toLowerCase().includes(query.toLowerCase()),
          )
          .map((o) => (
            <option key={o.id} value={o.id}>
              {o.session.title}
            </option>
          ))}
      </select>
      <small>Le détail affiché sera public et copiable par les membres.</small>
    </>
  );
}

export function ExerciseSave({
  uid,
  session,
}: {
  uid: string;
  session: SharedSession;
}) {
  const { options, status } = useOptions(uid, "session");
  const [id, choose] = useState("");
  const [state, set] = useState("");
  async function save() {
    set("Ajout…");
    try {
      const rows = copyExercises(session);
      if (!id) await createPersonalWorkout(uid, session.title, rows);
      else
        await runTransaction(firestore, async (tx) => {
          const target = doc(firestore, "workouts", id);
          const current = await tx.get(target);
          const existing =
            current.get("exercises") ?? current.get("workout_exercises");
          if (current.get("owner_id") !== uid || !Array.isArray(existing))
            throw Error();
          const exercises = [...existing, ...rows];
          tx.update(target, {
            exercises,
            workout_exercises: exercises,
            updated_at: serverTimestamp(),
          });
        });
      set("Ajouté dans Mes séances");
    } catch {
      set("Échec, réessayer");
    }
  }
  return (
    <div className="flow-save">
      <p>
        {session.title} · 1 série de 10 répétitions, modifiable dans Mes séances
      </p>
      <select
        aria-label="Séance de destination"
        value={id}
        onChange={(e) => choose(e.target.value)}
        disabled={state.startsWith("Ajout")}
      >
        <option value="">Nouvelle séance</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.session.title}
          </option>
        ))}
      </select>
      {status && <small>{status}</small>}
      <button
        className="primary"
        disabled={state.startsWith("Ajout")}
        onClick={save}
      >
        {state || "Ajouter à ma séance"}
      </button>
    </div>
  );
}

export function FlowPreview({
  post,
  playing,
  visibility,
  open,
}: {
  post: SocialPost;
  playing: boolean;
  visibility: (id: string, ratio: number) => void;
  open: () => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const last = entries[entries.length - 1];
        setVisible(last.isIntersecting);
        visibility(post.id, last.isIntersecting ? last.intersectionRatio : 0);
      },
      { threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      visibility(post.id, 0);
    };
  }, [post.id, visibility]);
  return (
    <div className="flow-preview" ref={frame}>
      {visible && <FlowPlayer post={post} paused={!playing} preview />}
      <button
        className="flow-expand"
        aria-label="Ouvrir la vidéo en plein écran"
        onClick={(e) => {
          if (e.detail === 0) open();
        }}
      >
        <span>
          <Play size={15} fill="currentColor" /> Flow · {flowNames[post.flow!]}
        </span>
        <Maximize size={20} />
      </button>
    </div>
  );
}

export function FlowPlayer({
  post,
  paused,
  preview = false,
}: {
  post: SocialPost;
  paused: boolean;
  preview?: boolean;
}) {
  const player = useRef<HTMLVideoElement>(null);
  const [src, set] = useState("");
  const [error, fail] = useState(false);
  const [muted, mute] = useState(true);
  const [fit, setFit] = useState(false);
  const [stopped, stop] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (preview && paused) mute(true);
  }, [preview, paused]);
  useEffect(() => {
    let active = true;
    getDownloadURL(
      ref(
        firebaseStorage,
        `social_posts/${post.author_id}/${post.id}/flow.mp4`,
      ),
    )
      .then((url) => {
        if (active) set(url);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [post.id, post.author_id, attempt]);
  useEffect(() => {
    const video = player.current;
    if (!video || !src || error) return;
    const sync = () => {
      if (paused || stopped || document.hidden) video.pause();
      else
        video.play().catch((e) => {
          if (e.name !== "AbortError") stop(true);
        });
    };
    const toggle = () => stop((v) => !v);
    sync();
    video.addEventListener("flow-toggle", toggle);
    document.addEventListener("visibilitychange", sync);
    return () => {
      video.pause();
      video.removeEventListener("flow-toggle", toggle);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [src, paused, stopped, error]);
  if (error)
    return (
      <button
        className="flow-play"
        onClick={() => {
          fail(false);
          set("");
          retry((n) => n + 1);
        }}
      >
        Vidéo indisponible · Réessayer
      </button>
    );
  return (
    <>
      {!src && <span role="status">Chargement…</span>}
      <video
        className={fit ? "flow-fit" : undefined}
        src={src || undefined}
        ref={player}
        loop
        playsInline
        muted={muted}
        onError={() => fail(true)}
        aria-label="Lecture ou pause"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === " ") {
            e.preventDefault();
            stop((v) => !v);
          }
        }}
      />
      {!preview && (
        <button
          className="flow-frame"
          aria-label={fit ? "Remplir l’écran" : "Voir la vidéo entière"}
          onClick={() => setFit((v) => !v)}
        >
          {fit ? <Maximize /> : <Minimize />}
        </button>
      )}
      {stopped && (
        <button
          className="flow-play"
          aria-label="Lire"
          onClick={() => stop(false)}
        >
          <Play />
        </button>
      )}
      <button
        className="flow-sound"
        aria-label={muted ? "Activer le son" : "Couper le son"}
        onClick={() => mute(!muted)}
      >
        {muted ? <VolumeX /> : <Volume2 />}
      </button>
    </>
  );
}
