import { useEffect, useState } from "react";
import { MessageCircle, Trash2, Plus, ChevronDown } from "lucide-react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from "firebase/firestore";
import { firestore } from "./lib/firebase";
import { createPersonalWorkout } from "./lib/firestoreWorkouts";
import { copyExercises, type SharedSession } from "./lib/feed";
import { notify, reportError } from "./lib/feedback";
import type { PublicProfile } from "./lib/social";

export function SessionPost({
  session,
  copyFor,
}: {
  session: SharedSession;
  copyFor?: string;
}) {
  const [status, setStatus] = useState<"ready" | "saving" | "saved">("ready");
  const sets = session.exercises.flatMap((e) => e.plan);
  const volume = sets.reduce((sum, row) => {
    const kg = row.load
      .replace(",", ".")
      .replace(/\s*kg$/i, "")
      .trim();
    return (
      sum +
      (/^\d+(\.\d+)?$/.test(kg) && /^\d+$/.test(row.reps)
        ? Number(kg) * Number(row.reps)
        : 0)
    );
  }, 0);
  async function save() {
    if (!copyFor || status !== "ready") return;
    setStatus("saving");
    try {
      await createPersonalWorkout(
        copyFor,
        session.title,
        copyExercises(session),
      );
      setStatus("saved");
      notify("Séance ajoutée à Mes séances");
    } catch (err) {
      setStatus("ready");
      reportError(err);
    }
  }
  return (
    <section className="feed-session">
      <small>SÉANCE TERMINÉE</small>
      <h3>{session.title}</h3>
      <div className="feed-stats">
        <span>
          <b>
            {Math.floor(session.seconds / 60)}:
            {String(session.seconds % 60).padStart(2, "0")}
          </b>
          Durée
        </span>
        <span>
          <b>{session.exercises.length}</b>Exercices
        </span>
        <span>
          <b>{sets.length}</b>Séries
        </span>
        {volume > 0 && (
          <span>
            <b>{volume.toLocaleString("fr-FR")} kg</b>Volume
          </span>
        )}
      </div>
      <details>
        <summary>
          Voir la séance <ChevronDown size={16} />
        </summary>
        {session.exercises.map((e, i) => (
          <div key={i}>
            <strong>{e.name}</strong>
            <small>Repos {e.rest} s</small>
            <p>
              {e.plan
                .map((row) =>
                  [
                    row.load ? row.load.replace(/\s*kg$/i, "") + " kg" : "",
                    row.reps,
                  ]
                    .filter(Boolean)
                    .join(" × "),
                )
                .join("  ·  ")}
            </p>
          </div>
        ))}
      </details>
      {copyFor && (
        <button
          className="secondary"
          disabled={status !== "ready"}
          onClick={save}
        >
          <Plus size={16} />
          {status === "ready"
            ? "Ajouter à mes séances"
            : status === "saving"
              ? "Ajout…"
              : "Séance ajoutée"}
        </button>
      )}
    </section>
  );
}

type Comment = { id: string; author_id: string; text: string; parent: string };
export function Discussion({
  fullscreen = false,
  postId,
  owner,
  profile,
  profiles,
  blocks,
  uid,
}: {
  postId: string;
  fullscreen?: boolean;
  owner: string;
  profile: PublicProfile | null;
  profiles: PublicProfile[];
  blocks: Map<string, string>;
  uid: string;
}) {
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false);
  const [items, setItems] = useState<Comment[]>([]),
    [text, setText] = useState(""),
    [reply, setReply] = useState<Comment | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const path = ["social_posts", postId, "comments"] as const;
  useEffect(() => {
    setState("loading");
    return onSnapshot(
      query(collection(firestore, ...path), orderBy("created_at")),
      (s) => {
        setItems(s.docs.map((d) => ({ ...d.data(), id: d.id }) as Comment));
        setState("ready");
      },
      () => setState("error"),
    );
  }, [postId]);
  const people = new Map(
    profiles
      .filter((p) => p.enabled && !blocks.has(p.user_id))
      .map((p) => [p.user_id, p.display_name]),
  );
  const visible = items.filter((c) => people.has(c.author_id));
  const target = visible.find((c) => c.id === reply?.id);
  async function submit() {
    if (!text.trim() || busy || !profile?.enabled) return;
    setBusy(true);
    try {
      await addDoc(collection(firestore, ...path), {
        author_id: uid,
        text: text.trim(),
        parent: target?.id || "",
        created_at: serverTimestamp(),
      });
      setText("");
      setReply(null);
    } catch (e) {
      reportError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="feed-discussion">
      <button aria-label={open ? "Masquer les commentaires" : "Commentaires"} aria-expanded={open} onClick={() => setOpen(!open)}>
        <MessageCircle size={17} />
        <span className="action-label">{open ? "Masquer les commentaires" : "Commentaires"}</span>
        {state === "ready" && visible.length}
      </button>
      {open && (
        <div>
          {fullscreen && <button className="close-photo-comments" onClick={() => setOpen(false)}>Fermer les commentaires</button>}
          {state === "error" ? (
            <p>Commentaires indisponibles pour le moment.</p>
          ) : state === "loading" ? (
            <p>Chargement…</p>
          ) : (
            <>
              {!visible.length && <p>Aucun commentaire pour le moment.</p>}
              {visible.map((c) => {
                const parent = visible.find((item) => item.id === c.parent);
                return (
                  <section key={c.id}>
                    <b>{people.get(c.author_id)}</b>
                    {parent && (
                      <small>
                        {" "}
                        en réponse à {people.get(parent.author_id)}
                      </small>
                    )}
                    <p>{c.text}</p>
                    {profile?.enabled && (
                      <button onClick={() => setReply(c)}>Répondre</button>
                    )}
                    {(uid === c.author_id || owner === uid) && (
                      <button
                        aria-label="Supprimer le commentaire"
                        onClick={() =>
                          void deleteDoc(doc(firestore, ...path, c.id)).catch(
                            reportError,
                          )
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </section>
                );
              })}
              {profile?.enabled ? (
                <form
                  onSubmit={(ev) => {
                    ev.preventDefault();
                    void submit();
                  }}
                >
                  {target && (
                    <button type="button" onClick={() => setReply(null)}>
                      Réponse à {people.get(target.author_id)} ×
                    </button>
                  )}
                  <textarea
                    placeholder="Écrire un commentaire…"
                    aria-label="Commentaire"
                    maxLength={500}
                    value={text}
                    onChange={(ev) => setText(ev.target.value)}
                    disabled={busy}
                  />
                  <button className="primary" disabled={!text.trim() || busy}>
                    Envoyer
                  </button>
                </form>
              ) : (
                <p>Activez votre profil public pour commenter.</p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
