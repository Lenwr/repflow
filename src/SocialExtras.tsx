import { useEffect, useState } from "react";
import {
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { Camera, Plus, Trash2, X } from "lucide-react";
import { firestore } from "./lib/firebase";
import { reportError, notify } from "./lib/feedback";
import type { PublicProfile } from "./lib/social";

export function Portrait({ person }: { person: PublicProfile }) {
  return (
    <span className="rf-portrait">
      {person.avatar_url ? (
        <img src={person.avatar_url} alt="" />
      ) : (
        person.display_name.slice(0, 2).toUpperCase()
      )}
    </span>
  );
}

type Story = { at: number; text: string; photo: string };
const day = 86400000;
async function resize(file: File) {
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    const scale = Math.min(1, 1080 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = img.width * scale;
    canvas.height = img.height * scale;
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const photo = canvas.toDataURL("image/jpeg", 0.74);
    if (photo.length > 650000) throw Error("Image trop volumineuse.");
    return photo;
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

export function Stories({
  me,
  contacts,
}: {
  me: PublicProfile;
  contacts: PublicProfile[];
}) {
  const [stories, update] = useState<Record<string, Story>>({});
  const [view, open] = useState("");
  const [text, write] = useState("");
  const [photo, preview] = useState("");
  const [busy, wait] = useState(false);
  const [now, tick] = useState(Date.now);
  const ids = JSON.stringify([me.user_id, ...contacts.map((p) => p.user_id)]);
  useEffect(() => {
    const clock = setInterval(() => tick(Date.now()), 15000);
    const stops = (JSON.parse(ids) as string[]).map((uid) => {
      const clear = () =>
        update((prev) => {
          const next = { ...prev };
          delete next[uid];
          return next;
        });
      return onSnapshot(
        doc(firestore, "social_stories", uid),
        (snap) => {
          const data = snap.data({ serverTimestamps: "estimate" });
          if (!data) return clear();
          update((prev) => ({
            ...prev,
            [uid]: {
              at: data.at.toMillis(),
              text: data.text,
              photo: data.photo,
            },
          }));
        },
        clear,
      );
    });
    return () => {
      clearInterval(clock);
      stops.forEach((stop) => stop());
    };
  }, [ids]);
  const active = [me, ...contacts].filter(
    (p) => stories[p.user_id]?.at > now - day,
  );
  const author = active.find((p) => p.user_id === view);
  const mine = doc(firestore, "social_stories", me.user_id);
  async function publish() {
    wait(true);
    try {
      await setDoc(mine, { text: text.trim(), photo, at: serverTimestamp() });
      write("");
      preview("");
      open("");
      notify("Story publiée pour 24 h");
    } catch (e) {
      reportError(e);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    if (view && view !== "compose" && !author) open("");
  }, [view, author]);
  return (
    <>
      <div className={active.length ? "rf-stories" : "rf-first-story"}>
        <button onClick={() => open("compose")}>
          <span className="rf-add">
            <Plus />
          </span>
          {active.length ? "Ma story" : "Ajouter une story"}
        </button>
        {active.map((p) => (
          <button key={p.user_id} onClick={() => open(p.user_id)}>
            <Portrait person={p} />
            {p.user_id === me.user_id ? "Voir la mienne" : p.display_name}
          </button>
        ))}
      </div>
      {view && (
        <dialog
          className="rf-story"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => open("")}
        >
          <header>
            <strong>{author?.display_name || "Ma story"}</strong>
            <button
              data-repflow-back
              aria-label="Fermer"
              onClick={() => open("")}
            >
              <X />
            </button>
          </header>
          {author ? (
            <>
              {stories[view].photo && (
                <img src={stories[view].photo} alt="Story" />
              )}
              <p>{stories[view].text}</p>
              {view === me.user_id && (
                <button
                  onClick={() =>
                    void deleteDoc(mine)
                      .then(() => open(""))
                      .catch(reportError)
                  }
                >
                  <Trash2 size={18} /> Supprimer
                </button>
              )}
            </>
          ) : (
            <>
              <small>
                Visible 24 h par les membres. Une nouvelle story remplace la
                précédente.
              </small>
              {photo && <img src={photo} alt="Aperçu" />}
              <textarea
                maxLength={240}
                placeholder="Ton moment sportif…"
                value={text}
                onChange={(e) => write(e.target.value)}
              />
              <label>
                <Camera /> {photo ? "Changer la photo" : "Ajouter une photo"}
                <input
                  hidden
                  disabled={busy}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    wait(true);
                    void resize(file)
                      .then(preview)
                      .catch(reportError)
                      .finally(() => wait(false));
                  }}
                />
              </label>
              <button
                className="primary"
                disabled={busy || (!text.trim() && !photo)}
                onClick={() => void publish()}
              >
                Publier
              </button>
            </>
          )}
        </dialog>
      )}
    </>
  );
}

export function useChatPresence(uid: string, ids: string[]) {
  const key = "repflow:presence:" + uid;
  const [enabled, toggle] = useState(() => localStorage.getItem(key) === "yes");
  const [times, setTimes] = useState<Record<string, number>>({});
  const [now, tick] = useState(Date.now);
  const list = JSON.stringify(ids.sort());
  useEffect(() => {
    if (!uid || !enabled) return;
    const ref = doc(firestore, "chat_presence", uid);
    const ping = () => {
      if (document.hidden) void deleteDoc(ref).catch(() => {});
      else
        void setDoc(ref, { at: serverTimestamp() }).catch(() => {
          toggle(false);
          localStorage.removeItem(key);
          notify("Statut en ligne indisponible.");
        });
    };
    ping();
    const interval = setInterval(() => {
      if (!document.hidden) ping();
    }, 60000);
    document.addEventListener("visibilitychange", ping);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", ping);
      void deleteDoc(ref).catch(() => {});
    };
  }, [uid, enabled, key]);
  useEffect(() => {
    const clock = setInterval(() => tick(Date.now()), 15000);
    const stops = (JSON.parse(list) as string[]).map((id) => {
      const set = (at: number) => setTimes((old) => ({ ...old, [id]: at }));
      return onSnapshot(
        doc(firestore, "chat_presence", id),
        (snap) => set(snap.data()?.at?.toMillis() || 0),
        () => set(0),
      );
    });
    return () => {
      clearInterval(clock);
      stops.forEach((stop) => stop());
    };
  }, [list]);
  return {
    enabled,
    change: () => {
      localStorage.setItem(key, enabled ? "no" : "yes");
      toggle(!enabled);
    },
    online: (id: string) => ids.includes(id) && times[id] > now - 90000,
  };
}
