import { useChatPresence } from "./SocialExtras";
import { MobileBack } from "./MobileBack";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { onAuthStateChanged } from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { Bell, FileText, MessageCircle, Paperclip, Video } from "lucide-react";
import { getBlob, getMetadata, ref, uploadBytes } from "firebase/storage";
import { toast } from "react-toastify";
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { firebaseAuth, firestore, firebaseStorage } from "./lib/firebase";
import { loadCoachClients } from "./lib/firebaseCoach";
import { reportError } from "./lib/feedback";
import type { Role } from "./types";

import { updateDoc, deleteDoc } from "firebase/firestore";
import {
  ArrowLeft,
  Mic,
  Send,
  Square,
  Dumbbell,
  Search,
  Reply,
  Flag,
  Ban,
  CheckCheck,
  Plus,
} from "lucide-react";
import { blockUser, type PublicProfile } from "./lib/social";
import { confirmAction } from "./lib/feedback";
import {
  loadFirebaseWorkouts,
  createPersonalWorkout,
} from "./lib/firestoreWorkouts";
import {
  validSession,
  copyExercises,
  sessionForFeed,
  type SharedSession,
} from "./lib/feed";
import "./direct.css";
type Invite = {
  id: string;
  participants: [string, string];
  status: "pending" | "accepted" | "declined";
};
type Attachment = {
  name: string;
  url: string;
  type: "image" | "pdf" | "audio" | "video";
  size: number;
};
type Message = {
  reply?: string;
  session?: SharedSession;
  senderReaction?: string;
  recipientReaction?: string;
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  attachment?: Attachment;
  created_at?: { toMillis(): number; toDate(): Date };
  read_at?: unknown;
  pending: boolean;
};
type VideoAlert = {
  id: string;
  memberId: string;
  kind: "member_request" | "coach_invite";
  label: string;
};
type Inbox = {
  invites: Invite[];
  blocked: Map<string, string>;
  userId: string;
  messages: Message[];
  unread: Message[];
  videoAlerts: VideoAlert[];
  error: string;
  loading: boolean;
  requested: { id: string; sequence: number } | null;
  requestedVideo: { memberId: string; sequence: number } | null;
  open: (id: string) => void;
  openVideo: (memberId: string) => void;
};
const Context = createContext<Inbox>({
  invites: [],
  blocked: new Map(),
  userId: "",
  messages: [],
  unread: [],
  videoAlerts: [],
  error: "",
  loading: false,
  requested: null,
  requestedVideo: null,
  open: () => {},
  openVideo: () => {},
});
const notifiedMessageIds = new Set<string>();
const notificationPreferences = (userId: string) => {
  try {
    return JSON.parse(
      localStorage.getItem(`repflow:notification-preferences:${userId}`) ??
        "{}",
    ) as { messages?: boolean; video?: boolean; sound?: boolean };
  } catch {
    return {};
  }
};
export const useInbox = () => useContext(Context);
export function MessagingProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [requested, setRequested] = useState<Inbox["requested"]>(null);
  const [requestedVideo, setRequestedVideo] =
    useState<Inbox["requestedVideo"]>(null);
  const [videoAlerts, setVideoAlerts] = useState<VideoAlert[]>([]);
  const open = (id: string) => setRequested({ id, sequence: Date.now() });
  const openVideo = (memberId: string) =>
    setRequestedVideo({ memberId, sequence: Date.now() });
  useEffect(() => {
    if (!userId || !Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("PushNotifications")) return;
    let active = true;
    const listeners: Array<{ remove: () => Promise<void> }> = [];
    const tokenId = async (token: string) => {
      const bytes = new TextEncoder().encode(token);
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      return Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
    };
    void (async () => {
      listeners.push(
        await PushNotifications.addListener(
          "registration",
          async ({ value }) => {
            if (!active) return;
            await setDoc(doc(firestore, "push_tokens", await tokenId(value)), {
              user_id: userId,
              token: value,
              platform: Capacitor.getPlatform(),
              updated_at: serverTimestamp(),
            });
          },
        ),
      );
      listeners.push(
        await PushNotifications.addListener("registrationError", (reason) =>
          reportError(reason),
        ),
      );
      listeners.push(
        await PushNotifications.addListener(
          "pushNotificationActionPerformed",
          ({ notification }) => {
            const data = notification.data as Record<string, string>;
            if (data?.kind === "message" && data.senderId) open(data.senderId);
            if (data?.kind === "video" && data.memberId)
              openVideo(data.memberId);
          },
        ),
      );
      const permission = await PushNotifications.checkPermissions();
      const receive =
        permission.receive === "prompt"
          ? (await PushNotifications.requestPermissions()).receive
          : permission.receive;
      if (receive === "granted") {
        if (Capacitor.getPlatform() === "android") {
          await Promise.all([
            PushNotifications.createChannel({
              id: "repflow_alerts",
              name: "Alertes Repflow",
              description: "Son et vibration",
              importance: 5,
              vibration: true,
              sound: "default",
            }),
            PushNotifications.createChannel({
              id: "repflow_sound",
              name: "Alertes Repflow avec son",
              description: "Son sans vibration",
              importance: 5,
              vibration: false,
              sound: "default",
            }),
            PushNotifications.createChannel({
              id: "repflow_vibrate",
              name: "Alertes Repflow avec vibration",
              description: "Vibration sans son",
              importance: 4,
              vibration: true,
            }),
            PushNotifications.createChannel({
              id: "repflow_silent",
              name: "Alertes Repflow silencieuses",
              description: "Sans son ni vibration",
              importance: 3,
              vibration: false,
            }),
          ]);
        }
        await PushNotifications.register();
      }
    })().catch(reportError);
    return () => {
      active = false;
      listeners.forEach((listener) => void listener.remove());
    };
  }, [userId]);
  useEffect(
    () =>
      onAuthStateChanged(firebaseAuth, (user) => {
        setUserId(user?.uid ?? "");
        setRequested(null);
        setMessages([]);
      }),
    [],
  );
  useEffect(() => {
    if (!userId) {
      setMessages([]);
      return;
    }
    setLoading(true);
    setError("");
    let initialized = false;
    const seen = new Set<string>();
    return onSnapshot(
      query(
        collection(firestore, "messages"),
        where("participant_ids", "array-contains", userId),
      ),
      { includeMetadataChanges: true },
      (snapshot) => {
        const next = snapshot.docs.map(
          (entry) =>
            ({
              ...entry.data(),
              id: entry.id,
              pending: entry.metadata.hasPendingWrites,
            }) as Message,
        );
        for (const message of next) {
          if (
            initialized &&
            !seen.has(message.id) &&
            !notifiedMessageIds.has(message.id) &&
            message.recipient_id === userId &&
            !message.read_at &&
            !message.pending
          ) {
            notifiedMessageIds.add(message.id);
            if (notificationPreferences(userId).messages !== false)
              toast.info(
                message.attachment
                  ? `Nouvelle pièce jointe : ${message.attachment.name}`
                  : "Nouveau message reçu — ouvrir la conversation",
                {
                  toastId: `message-${message.id}`,
                  onClick: () => open(message.sender_id),
                },
              );
          }
          seen.add(message.id);
        }
        if (!snapshot.metadata.fromCache) initialized = true;
        setMessages(
          next.sort(
            (a, b) =>
              (a.created_at?.toMillis?.() ?? Number.MAX_SAFE_INTEGER) -
                (b.created_at?.toMillis?.() ?? Number.MAX_SAFE_INTEGER) ||
              a.id.localeCompare(b.id),
          ),
        );
        setLoading(false);
      },
      (e) => {
        setError("Messagerie indisponible. Rechargez la page pour réessayer.");
        setLoading(false);
        reportError(e);
      },
    );
  }, [userId]);
  useEffect(() => {
    if (!userId) {
      setVideoAlerts([]);
      return;
    }
    const alerts = new Map<string, VideoAlert>();
    const publish = () => setVideoAlerts([...alerts.values()]);
    const announce = (alert: VideoAlert) => {
      const preferences = notificationPreferences(userId);
      if (preferences.video === false) return;
      const key = `repflow-video-alert:${alert.id}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
      toast.info(alert.label, {
        toastId: key,
        onClick: () => openVideo(alert.memberId),
      });
      if (preferences.sound !== false)
        try {
          const AudioCtx =
            window.AudioContext ||
            (
              window as typeof window & {
                webkitAudioContext?: typeof AudioContext;
              }
            ).webkitAudioContext;
          if (AudioCtx) {
            const context = new AudioCtx();
            const oscillator = context.createOscillator();
            const gain = context.createGain();
            oscillator.frequency.value = 660;
            gain.gain.value = 0.035;
            oscillator.connect(gain);
            gain.connect(context.destination);
            oscillator.start();
            oscillator.stop(context.currentTime + 0.12);
          }
        } catch {
          /* Le son reste optionnel. */
        }
    };
    const stopRequests = onSnapshot(
      query(
        collection(firestore, "video_requests"),
        where("coach_id", "==", userId),
        where("status", "==", "requested"),
      ),
      (snapshot) => {
        [...alerts.keys()]
          .filter((key) => key.startsWith("request-"))
          .forEach((key) => alerts.delete(key));
        snapshot.docs.forEach((entry) => {
          const memberId = String(entry.data().member_id);
          const alert = {
            id: `request-${entry.id}`,
            memberId,
            kind: "member_request" as const,
            label: "Un membre vous invite à rejoindre son direct",
          };
          alerts.set(alert.id, alert);
          announce(alert);
        });
        publish();
      },
      () => undefined,
    );
    const stopInvites = onSnapshot(
      query(
        collection(firestore, "video_calls"),
        where("member_id", "==", userId),
        where("status", "==", "ringing"),
      ),
      (snapshot) => {
        [...alerts.keys()]
          .filter((key) => key.startsWith("invite-"))
          .forEach((key) => alerts.delete(key));
        snapshot.docs.forEach((entry) => {
          const alert = {
            id: `invite-${entry.id}`,
            memberId: userId,
            kind: "coach_invite" as const,
            label: "Votre coach vous invite à un direct vidéo",
          };
          alerts.set(alert.id, alert);
          announce(alert);
        });
        publish();
      },
      () => undefined,
    );
    return () => {
      stopRequests();
      stopInvites();
    };
  }, [userId]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [blocked, setBlocked] = useState(new Map<string, string>());
  useEffect(() => {
    setInvites([]);
    setBlocked(new Map());
    if (!userId) return;
    const stop = onSnapshot(
      query(
        collection(firestore, "chat_requests"),
        where("participants", "array-contains", userId),
      ),
      (snapshot) =>
        setInvites(
          snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as Invite),
        ),
      () => setError("Invitations indisponibles."),
    );
    const unblock = onSnapshot(
      query(
        collection(firestore, "social_blocks"),
        where("blocker_id", "==", userId),
      ),
      (snapshot) =>
        setBlocked(
          new Map(snapshot.docs.map((d) => [d.data().blocked_id, d.id])),
        ),
      reportError,
    );
    return () => {
      stop();
      unblock();
    };
  }, [userId]);
  const unread = useMemo(
    () =>
      messages.filter(
        (m) =>
          m.recipient_id === userId &&
          !m.read_at &&
          !m.pending &&
          !blocked.has(m.sender_id),
      ),
    [messages, userId, blocked],
  );
  return (
    <Context.Provider
      value={{
        invites,
        blocked,
        userId,
        messages,
        unread,
        videoAlerts,
        error,
        loading,
        requested,
        requestedVideo,
        open,
        openVideo,
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function MessageNotifications() {
  const {
    unread,
    videoAlerts,
    error,
    open,
    openVideo,
    invites,
    blocked,
    userId,
  } = useInbox();
  const requests = invites.filter(
    (r) =>
      r.status === "pending" &&
      r.participants[1] === userId &&
      !blocked.has(r.participants[0]),
  );
  const total = unread.length + videoAlerts.length + requests.length;
  const [expanded, setExpanded] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!expanded) return;
    const close = (event: MouseEvent) => {
      if (!panel.current?.contains(event.target as Node)) setExpanded(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [expanded]);
  return (
    <div className="message-notifications" ref={panel}>
      <button
        className="icon-button"
        aria-label={`Notifications : ${total} élément(s)`}
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <Bell size={19} />
        {total > 0 && (
          <span className="unread-badge">{total > 99 ? "99+" : total}</span>
        )}
      </button>
      {expanded && (
        <section className="notification-panel" aria-label="Notifications">
          <b>Notifications</b>
          {error ? (
            <p role="alert">{error}</p>
          ) : total === 0 ? (
            <p>Aucune nouvelle notification.</p>
          ) : (
            <>
              {requests.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    open(r.participants[0]);
                    setExpanded(false);
                  }}
                >
                  <MessageCircle />
                  Demande de discussion
                </button>
              ))}
              {videoAlerts.map((alert) => (
                <button
                  key={alert.id}
                  onClick={() => {
                    openVideo(alert.memberId);
                    setExpanded(false);
                  }}
                >
                  <Video size={17} />
                  <span>
                    {alert.label}
                    <small>
                      {alert.kind === "member_request"
                        ? "Rejoindre le direct"
                        : "Répondre à la demande"}
                    </small>
                  </span>
                </button>
              ))}
              {[...unread]
                .reverse()
                .slice(0, 20)
                .map((message) => (
                  <button
                    key={message.id}
                    onClick={() => {
                      open(message.sender_id);
                      setExpanded(false);
                    }}
                  >
                    {message.attachment ? (
                      <Paperclip size={17} />
                    ) : (
                      <MessageCircle size={17} />
                    )}
                    <span>
                      {message.body.slice(0, 100) || message.attachment?.name}
                      <small>Ouvrir la conversation</small>
                    </span>
                  </button>
                ))}
            </>
          )}
        </section>
      )}
    </div>
  );
}

type Person = {
  id: string;
  name: string;
  avatar?: string;
  tag?: string;
  direct?: boolean;
};
const other = (m: Message, id: string) =>
  m.sender_id === id ? m.recipient_id : m.sender_id;
const clock = (m: Message) =>
  m.created_at
    ?.toDate?.()
    .toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) ?? "…";
const summary = (m: Message) =>
  m.body ||
  (m.attachment?.type === "audio" ? "Message vocal" : "") ||
  m.attachment?.name ||
  (validSession(m.session) ? m.session.title : "Séance");
function Face({ person: p }: { person: Person }) {
  return p.avatar ? (
    <img className="dm-face" src={p.avatar} alt="" />
  ) : (
    <span className="dm-face">{p.name.trim().slice(0, 2).toUpperCase()}</span>
  );
}
export function Messenger({
  role,
  initialRecipient = "",
}: {
  role: Role;
  initialRecipient?: string;
}) {
  const inbox = useInbox(),
    uid = inbox.userId;
  const [id, select] = useState(initialRecipient);
  const [contacts, setContacts] = useState<Person[]>([]);
  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [filter, setFilter] = useState("Discussions");
  const [search, find] = useState("");
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  useEffect(() => {
    if (initialRecipient) select(initialRecipient);
  }, [initialRecipient, inbox.requested?.sequence]);
  useEffect(() => {
    if (!uid) return;
    let active = true;
    setLoading(true);
    const stop = onSnapshot(
      query(
        collection(firestore, "public_profiles"),
        where("enabled", "==", true),
      ),
      (s) =>
        setProfiles(
          s.docs.map((d) => ({ ...d.data(), id: d.id }) as PublicProfile),
        ),
      reportError,
    );
    void Promise.all([
      getDocs(
        query(
          collection(firestore, "coach_clients"),
          where("client_id", "==", uid),
        ),
      ),
      role === "coach" ? loadCoachClients() : Promise.resolve([]),
    ])
      .then(([links, clients]) => {
        if (active)
          setContacts([
            ...links.docs
              .filter((d) => d.data().status === "active")
              .map((d) => ({
                id: String(d.data().coach_id),
                name: "Mon coach",
                tag: "Coach",
                direct: true,
              })),
            ...clients.map((c) => ({
              id: c.id,
              name: c.name,
              tag: "Élève",
              direct: true,
            })),
          ]);
      })
      .catch(reportError)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      stop();
    };
  }, [uid, role]);
  const people = new Map<string, Person>();
  for (const p of profiles)
    people.set(p.user_id, {
      id: p.user_id,
      name: p.display_name,
      avatar: p.avatar_url,
      tag: p.sport,
    });
  for (const c of contacts)
    people.set(c.id, {
      ...people.get(c.id),
      ...c,
      name: c.tag === "Coach" ? people.get(c.id)?.name || c.name : c.name,
    });
  const latest = new Map<string, Message>();
  for (const m of inbox.messages) latest.set(other(m, uid), m);
  const requests = new Map(
    inbox.invites.map((r) => [
      r.participants[0] === uid ? r.participants[1] : r.participants[0],
      r,
    ]),
  );
  const pending = (k: string) =>
    requests.get(k)?.status === "pending" &&
    requests.get(k)?.participants[1] === uid;
  for (const k of [
    ...requests.keys(),
    ...latest.keys(),
    ...inbox.blocked.keys(),
  ])
    if (!people.has(k)) people.set(k, { id: k, name: "Profil privé" });
  const count = [...requests.keys()].filter(
    (k) => pending(k) && !inbox.blocked.has(k),
  ).length;
  const rows = [...people.values()]
    .filter((p) => {
      if (
        p.id === uid ||
        !p.name.toLowerCase().includes(search.trim().toLowerCase())
      )
        return false;
      if (inbox.blocked.has(p.id)) return filter === "Bloqués";
      if (filter === "Bloqués") return false;
      if (filter === "Demandes") return pending(p.id);
      if (filter === "Sportifs" || search.trim()) return true;
      return (
        p.direct ||
        latest.has(p.id) ||
        requests.get(p.id)?.status === "accepted" ||
        (requests.get(p.id)?.status === "pending" && !pending(p.id))
      );
    })
    .sort(
      (a, b) =>
        (latest.get(b.id)?.created_at?.toMillis?.() ?? 0) -
          (latest.get(a.id)?.created_at?.toMillis?.() ?? 0) ||
        Number(!!b.direct) - Number(!!a.direct) ||
        a.name.localeCompare(b.name),
    );
  const presence = useChatPresence(uid,[...people.values()].filter(p=>p.id!==uid && !inbox.blocked.has(p.id) && (p.direct || requests.get(p.id)?.status==="accepted")).map(p=>p.id));
  const online = rows.filter(p => presence.online(p.id));
  const person = people.get(id);
  return (
    <div className={"page dm " + (id ? "dm-open" : "")}>
      <div className="dm-shell">
        <aside className="dm-side">
          <h1>
            <MobileBack />Messages{" "}
            <button
              title="Nouvelle discussion"
              aria-label="Nouvelle discussion"
              onClick={() => {
                find("");
                setFilter("Sportifs");
              }}
            >
              <Plus />
            </button>
          </h1>
          <label className="dm-search">
            <Search size={17} />
            <input
              aria-label="Chercher un sportif"
              placeholder="Rechercher un pseudo"
              value={search}
              onChange={(e) => find(e.target.value)}
            />
          </label>
          {!search && filter === "Discussions" && online.length > 0 && (
            <div className="rf-stories" aria-label="Contacts en ligne">
              {online.map(p => (
                <button key={p.id} onClick={() => select(p.id)}>
                  <span className="rf-face"><Face person={p}/><i/></span>
                  {p.name}
                </button>
              ))}
            </div>
          )}
          <div className="dm-tabs">
            {[
              "Discussions",
              "Demandes",
              "Sportifs",
              ...(inbox.blocked.size ? ["Bloqués"] : []),
            ].map((t) => (
              <button
                key={t}
                aria-pressed={t === filter}
                onClick={() => {
                  setFilter(t);
                  find("");
                }}
              >
                {t==="Demandes"?"Invitations":t}
                {t === "Demandes" && count ? " " + count : ""}
              </button>
            ))}
          </div>
          <button className="rf-presence" aria-pressed={presence.enabled} onClick={presence.change}>
            <i/> {presence.enabled?"En ligne · visible par mes contacts":"Afficher ma présence à mes contacts"}
          </button>
          {inbox.error && <p role="alert">{inbox.error}</p>}
          {rows.map((p) => {
            const m = latest.get(p.id),
              n = inbox.unread.filter((x) => x.sender_id === p.id).length;
            return (
              <button
                key={p.id}
                className="dm-contact" data-unread={n>0}
                aria-current={p.id === id}
                onClick={() => select(p.id)}
              >
                <span className="rf-face"><Face person={p} />{presence.online(p.id)&&<i aria-label="En ligne"/>}</span>
                <span>
                  <b>{p.name}</b>
                  <small>
                    {m
                      ? summary(m)
                      : pending(p.id)
                        ? "Souhaite discuter"
                        : requests.get(p.id)?.status === "pending"
                          ? "Demande envoyée"
                          : p.tag}
                  </small>
                </span>
                <span>
                  {m && <small>{clock(m)}</small>}
                  {n > 0 && <em>{n}</em>}
                </span>
              </button>
            );
          })}
          {!rows.length && (
            <p className="dm-empty">
              {loading
                ? "Chargement…"
                : filter === "Demandes"
                  ? "Aucune demande en attente."
                  : filter === "Discussions" && !search
                    ? "Choisis un sportif avec le bouton + pour commencer."
                    : "Aucun profil trouvé."}
            </p>
          )}
        </aside>
        {!id ? (
          <div className="dm-empty">
            <MessageCircle size={34} />
            <h2>Tes conversations</h2>Choisis un contact pour lui écrire.
          </div>
        ) : (
          <section className="dm-thread">
            <header>
              <button
                className="thread-back"
                data-repflow-back
                aria-label="Retour aux discussions"
                onClick={() => select("")}
              >
                <ArrowLeft />
              </button>
              {person && (
                <>
                  <Face person={person} />
                  <span>
                    <b>{person.name}</b>
                    <small>{presence.online(id)?"En ligne":person.tag}</small>
                  </span>
                  {!inbox.blocked.has(id) && (
                    <button
                      aria-label="Bloquer"
                      title="Bloquer"
                      onClick={async () => {
                        if (
                          await confirmAction(
                            "Bloquer ce contact et masquer ses messages ?",
                            "Bloquer",
                          )
                        )
                          void blockUser(uid, id).catch(reportError);
                      }}
                    >
                      <Ban size={18} />
                    </button>
                  )}
                </>
              )}
            </header>
            {loading ? (
              <p>Chargement…</p>
            ) : inbox.blocked.has(id) ? (
              <div className="dm-empty">
                <button
                  className="primary"
                  onClick={() =>
                    void deleteDoc(
                      doc(firestore, "social_blocks", inbox.blocked.get(id)!),
                    ).catch(reportError)
                  }
                >
                  Débloquer
                </button>
              </div>
            ) : !person ? (
              <p className="dm-empty">Ce profil est indisponible.</p>
            ) : person.direct ||
              requests.get(id)?.status === "accepted" ||
              latest.has(id) ? (
              <Thread
                key={uid + ":" + id}
                person={person}
                invite={requests.get(id)}
                draft={drafts[id] || ""}
                change={(s) => setDrafts((d) => ({ ...d, [id]: s }))}
              />
            ) : (
              <Invitation
                key={id}
                person={person}
                mine={profiles.some((p) => p.user_id === uid)}
                invite={requests.get(id)}
              />
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function Invitation({
  person,
  mine,
  invite,
}: {
  person: Person;
  mine: boolean;
  invite?: Invite;
}) {
  const { userId } = useInbox(),
    [busy, setBusy] = useState(false);
  const act = async (status: "pending" | "accepted" | "declined") => {
    setBusy(true);
    try {
      if (invite)
        await updateDoc(doc(firestore, "chat_requests", invite.id), { status });
      else
        await setDoc(
          doc(firestore, "chat_requests", userId + "_" + person.id),
          {
            participants: [userId, person.id],
            status,
            created_at: serverTimestamp(),
          },
        );
    } catch {
      toast.error(
        "Demande indisponible. Vérifie le profil ou réessaie plus tard.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="dm-empty">
      <Face person={person} />
      <h2>{person.name}</h2>
      {invite?.status === "declined" ? (
        "Discussion indisponible."
      ) : invite ? (
        invite.participants[0] === userId ? (
          "Invitation envoyée. Tu pourras écrire après acceptation."
        ) : (
          <>
            <p>Accepter cette discussion privée ?</p>
            <button
              className="primary"
              disabled={busy}
              onClick={() => void act("accepted")}
            >
              Accepter
            </button>{" "}
            <button
              className="secondary"
              disabled={busy}
              onClick={() => void act("declined")}
            >
              Refuser
            </button>
          </>
        )
      ) : mine ? (
        <>
          <p>
            Envoie une invitation avant de partager des messages ou des
            fichiers.
          </p>
          <button
            className="primary"
            disabled={busy}
            onClick={() => void act("pending")}
          >
            Demander à discuter
          </button>
        </>
      ) : (
        "Active ton profil public dans Communauté pour envoyer une invitation."
      )}
    </div>
  );
}
function Thread({
  person,
  invite,
  draft,
  change,
}: {
  person: Person;
  invite?: Invite;
  draft: string;
  change: (s: string) => void;
}) {
  const { messages: all, userId: uid } = useInbox(),
    id = person.id;
  const writable = person.direct || invite?.status === "accepted";
  const messages = all.filter((m) => other(m, uid) === id);
  const [file, attach] = useState<File | null>(null),
    [busy, setBusy] = useState(false),
    [reply, quote] = useState<Message>(),
    [typing, setTyping] = useState(false);
  const [sessions, choose] = useState<SharedSession[]>([]),
    [session, share] = useState<SharedSession>();
  const end = useRef<HTMLDivElement>(null),
    last = useRef(0),
    lock = useRef(false);
  const [visible, show] = useState(
    document.visibilityState === "visible" && document.hasFocus(),
  );
  useEffect(() => {
    const update = () =>
      show(document.visibilityState === "visible" && document.hasFocus());
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  const unread = messages
    .filter((m) => m.recipient_id === uid && !m.read_at && !m.pending)
    .map((m) => m.id)
    .join(",");
  useEffect(() => {
    if (!visible || !unread) return;
    const batch = writeBatch(firestore);
    unread
      .split(",")
      .slice(0, 400)
      .forEach((k) =>
        batch.update(doc(firestore, "messages", k), {
          read_at: serverTimestamp(),
        }),
      );
    void batch.commit().catch(reportError);
  }, [visible, unread]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length]);
  useEffect(() => {
    let timer = 0;
    const stop = onSnapshot(
      doc(firestore, "chat_typing", id + "_" + uid),
      (snap) => {
        window.clearTimeout(timer);
        const delay = (snap.data()?.at?.toMillis?.() ?? 0) + 4200 - Date.now();
        setTyping(delay > 0);
        if (delay > 0)
          timer = window.setTimeout(
            () => setTyping(false),
            Math.min(delay, 4200),
          );
      },
      () => setTyping(false),
    );
    return () => {
      stop();
      window.clearTimeout(timer);
    };
  }, [id, uid]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lock.current || (!draft.trim() && !file && !session)) return;
    lock.current = true;
    setBusy(true);
    try {
      let attachment: Attachment | undefined;
      if (file) {
        if (file.size >= 10 * 1024 * 1024)
          throw Error("Fichier trop lourd. Limite de 10 Mo.");
        const type =
          file.type === "application/pdf"
            ? "pdf"
            : file.type.startsWith("image/")
              ? "image"
              : file.type.startsWith("video/")
                ? "video"
                : file.type.startsWith("audio/")
                  ? "audio"
                  : null;
        if (
          !type ||
          (type === "image" &&
            !/^image\/(jpeg|png|gif|webp|avif|heic|heif)$/i.test(file.type))
        )
          throw Error("Choisis une image, une vidéo, un audio ou un PDF.");
        const path = person.direct
          ? "message_attachments"
          : "chat_media/" + invite!.id;
        const dest = ref(
          firebaseStorage,
          [
            path,
            uid,
            id,
            crypto.randomUUID() +
              "-" +
              file.name.replace(/[^a-zA-Z0-9._-]/g, "_"),
          ].join("/"),
        );
        try {
          await uploadBytes(dest, file, { contentType: file.type });
        } catch (error) {
          if ((error as { code?: string })?.code === "storage/unauthorized") {
            toast.error("Envoi refusé. La pièce jointe reste prête à envoyer dans cette discussion. Réessaie plus tard.");
            return;
          }
          throw error;
        }
        attachment = {
          name: file.name,
          size: file.size,
          type,
          url: dest.fullPath,
        };
      }
      await addDoc(collection(firestore, "messages"), {
        sender_id: uid,
        recipient_id: id,
        participant_ids: [uid, id],
        body: draft.trim(),
        created_at: serverTimestamp(),
        ...(attachment ? { attachment } : {}),
        ...(reply ? { reply: reply.id } : {}),
        ...(session ? { session } : {}),
      });
      change("");
      attach(null);
      quote(undefined);
      share(undefined);
    } catch (e) {
      reportError(e);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  };
  const pick = async () => {
    if (sessions.length) {
      choose([]);
      return;
    }
    const workouts = await loadFirebaseWorkouts(uid);
    const items = workouts
      .map(({ workout: w }) =>
        sessionForFeed(
          {
            ...w,
            exercises: w.exercises.map((x) => ({
              ...x,
              performed: undefined,
              done: x.sets,
            })),
          },
          0,
        ),
      )
      .filter(validSession);
    if (!items.length) toast.info("Aucune séance à partager.");
    choose(items);
  };
  return (
    <>
      <div className="dm-log" role="log" aria-label="Conversation">
        {!messages.length && (
          <p className="dm-empty">Envoie le premier message à {person.name}.</p>
        )}
        {messages.map((m) => {
          const mine = m.sender_id === uid,
            field = mine ? "senderReaction" : "recipientReaction",
            parent = m.reply && messages.find((p) => p.id === m.reply);
          return (
            <article key={m.id} className={mine ? "dm-out" : ""}>
              <div className="dm-bubble">
                {parent && (
                  <blockquote>{summary(parent).slice(0, 120)}</blockquote>
                )}
                {m.body && <div>{m.body}</div>}
                {m.attachment && <Media attachment={m.attachment} />}
                {validSession(m.session) && (
                  <details>
                    <summary>🏋 {m.session.title}</summary>
                    {m.session.exercises.map((x, i) => (
                      <p key={i}>
                        {x.name} · {x.plan.length} séries
                      </p>
                    ))}
                    <button
                      onClick={() =>
                        void createPersonalWorkout(
                          uid,
                          m.session!.title,
                          copyExercises(m.session!),
                        )
                          .then(() => toast.success("Séance ajoutée"))
                          .catch(reportError)
                      }
                    >
                      Ajouter à mes séances
                    </button>
                  </details>
                )}
                <small>
                  {clock(m)}{" "}
                  {mine &&
                    (m.pending ? (
                      " · Envoi…"
                    ) : m.read_at ? (
                      <>
                        <CheckCheck size={14} /> Lu
                      </>
                    ) : (
                      " · Envoyé"
                    ))}{" "}
                  {typeof m.senderReaction === "string" && m.senderReaction}{" "}
                  {typeof m.recipientReaction === "string" &&
                    m.recipientReaction}
                </small>
              </div>
              <div className="dm-tools">
                {writable && (
                  <>
                    <button aria-label="Répondre" onClick={() => quote(m)}>
                      <Reply size={15} />
                    </button>
                    <details>
                      <summary>Réagir</summary>
                      {["❤️", "🔥", "👏", "😂", "👍"].map((emoji) => (
                        <button
                          key={emoji}
                          aria-pressed={emoji === m[field]}
                          onClick={(e) => {
                            e.currentTarget
                              .closest("details")
                              ?.removeAttribute("open");
                            void updateDoc(doc(firestore, "messages", m.id), {
                              [field]: emoji === m[field] ? "" : emoji,
                            }).catch(reportError);
                          }}
                        >
                          {emoji}
                        </button>
                      ))}
                    </details>
                  </>
                )}
                {!mine && (
                  <button
                    aria-label="Signaler le message"
                    onClick={async () => {
                      if (
                        await confirmAction(
                          "Signaler ce message à la modération ?",
                          "Signaler",
                        )
                      )
                        void addDoc(collection(firestore, "content_reports"), {
                          reporter_id: uid,
                          content_type: "message",
                          content_id: m.id,
                          content_author_id: id,
                          reason: "Message inapproprié",
                          status: "open",
                          created_at: serverTimestamp(),
                        })
                          .then(() => toast.success("Signalement envoyé"))
                          .catch(reportError);
                    }}
                  >
                    <Flag size={14} />
                  </button>
                )}
              </div>
            </article>
          );
        })}
        <div ref={end} />
      </div>
      {!writable ? (
        <p className="dm-empty">
          Accompagnement terminé · historique en lecture seule
        </p>
      ) : (
        <form onSubmit={submit} className="dm-compose">
          {typing && <small>{person.name} écrit…</small>}
          {reply && (
            <button type="button" onClick={() => quote(undefined)}>
              ↩ {summary(reply).slice(0, 70)} ×
            </button>
          )}
          {file && (
            <button type="button" onClick={() => attach(null)}>
              {file.name} ×
            </button>
          )}
          {session && (
            <button type="button" onClick={() => share(undefined)}>
              Séance · {session.title} ×
            </button>
          )}
          {!!sessions.length && (
            <select
              aria-label="Partager une séance"
              value=""
              onChange={(e) => {
                share(sessions[Number(e.target.value)]);
                choose([]);
              }}
            >
              <option disabled value="">
                Séance à partager…
              </option>
              {sessions.map((s, i) => (
                <option key={i} value={i}>
                  {s.title}
                </option>
              ))}
            </select>
          )}
          <fieldset disabled={busy}>
            <label title="Joindre un fichier">
              <Paperclip size={18} />
              <input
                aria-label="Joindre un fichier"
                type="file"
                accept="image/*,video/*,audio/*,application/pdf"
                onChange={(e) => {
                  attach(e.target.files?.[0] ?? null);
                  e.target.value = "";
                }}
              />
            </label>
            <button
              type="button"
              aria-label="Partager une séance"
              onClick={() => void pick().catch(reportError)}
            >
              <Dumbbell size={19} />
            </button>
            <textarea
              rows={1}
              maxLength={4000}
              placeholder="Message…"
              aria-label="Votre message"
              value={draft}
              onChange={(e) => {
                change(e.target.value);
                if (e.target.value && Date.now() - last.current > 2500) {
                  last.current = Date.now();
                  void setDoc(doc(firestore, "chat_typing", uid + "_" + id), {
                    participants: [uid, id],
                    at: serverTimestamp(),
                  }).catch(() => {});
                }
              }}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing
                ) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <Voice attach={attach} />
            <button
              className="dm-send"
              aria-label="Envoyer"
              disabled={!draft.trim() && !file && !session}
            >
              <Send size={18} />
            </button>
          </fieldset>
        </form>
      )}
    </>
  );
}

// New messages keep a storage path. Read it with the viewer's Firebase
// session only when requested, without embedding a reusable download token.
function Media({ attachment: a }: { attachment: Attachment }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const local = useRef("");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (local.current) URL.revokeObjectURL(local.current);
    };
  }, []);
  const open = async () => {
    setBusy(true);
    try {
      const source = ref(firebaseStorage, a.url);
      const raw = await getBlob(source, 10 * 1024 * 1024);
      const data = raw.type
        ? raw
        : raw.slice(0, raw.size, (await getMetadata(source)).contentType);
      if (!mounted.current) return;
      if (
        !/^(image\/(jpeg|png|gif|webp|avif|heic|heif)|audio\/[a-z0-9.+-]+|video\/[a-z0-9.+-]+|application\/pdf)$/i.test(
          data.type.split(";")[0],
        )
      )
        throw Error();
      local.current = URL.createObjectURL(data);
      setUrl(local.current);
    } catch {
      toast.error("Impossible de charger cette pièce jointe.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  if (typeof a.url !== "string") return null;
  let src = url;
  if (!src) {
    if (/^(message_attachments|chat_media)\//.test(a.url))
      return (
        <button disabled={busy} onClick={open}>
          <Paperclip size={15} /> {busy ? "Chargement…" : a.name}
        </button>
      );
    try {
      const u = new URL(a.url);
      if (
        u.origin !== "https://firebasestorage.googleapis.com" ||
        !u.pathname.startsWith(
          "/v0/b/" +
            firebaseStorage.app.options.storageBucket +
            "/o/message_attachments%2F",
        )
      )
        return null;
      src = u.href;
    } catch {
      return null;
    }
  }
  if (a.type === "audio") return <audio controls src={src} />;
  if (a.type === "video") return <video playsInline controls src={src} />;
  return (
    <a href={src} target="_blank" rel="noreferrer">
      {a.type === "image" ? (
        <img src={src} alt={a.name} />
      ) : (
        <>
          <FileText />
          {a.name}
        </>
      )}
    </a>
  );
}

const voiceLimit = 60;
function Voice({ attach }: { attach: (file: File) => void }) {
  const rec = useRef<MediaRecorder>(),
    [started, setStarted] = useState<number | null>(null),
    [remaining, setRemaining] = useState(voiceLimit),
    alive = useRef(true);
  const recording = started !== null;
  useEffect(() => {
    if (started === null) return;
    const timer = window.setInterval(() => {
      const left = voiceLimit - Math.floor((Date.now() - started) / 1000);
      setRemaining(Math.max(0, left));
    }, 200);
    return () => window.clearInterval(timer);
  }, [started]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      rec.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);
  const start = async () => {
    if (rec.current?.state === "recording") {
      rec.current.stop();
      return;
    }
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current || rec.current?.stream.active) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = new MediaRecorder(stream),
        chunks: Blob[] = [];
      rec.current = r;
      r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      r.start();
      const timeout = setTimeout(() => {
        if (r.state === "recording") r.stop();
      }, voiceLimit * 1000);
      r.onstop = () => {
        clearTimeout(timeout);
        r.stream.getTracks().forEach((t) => t.stop());
        if (!alive.current) return;
        setStarted(null);
        if (!chunks.length) return void toast.error("Le vocal est vide. Réessaie de l’enregistrer.");
        if (chunks.length)
          attach(
            new File(
              chunks,
              "Vocal." + (r.mimeType.includes("mp4") ? "m4a" : "webm"),
              { type: r.mimeType.split(";")[0] },
            ),
          );
      };
      setRemaining(voiceLimit);
      setStarted(Date.now());
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      toast.error("Micro indisponible. Vérifie les autorisations.");
    }
  };
  return (
    <button
      type="button"
      aria-label={recording ? "Arrêter le vocal" : "Enregistrer un vocal"}
      aria-pressed={recording}
      onClick={start}
    >
      {recording ? (
        <span className="dm-recording">
          <Square size={14} fill="currentColor" />
          <span role="timer" aria-label="Temps restant">
            {remaining === 60 ? "01:00" : "00:" + String(remaining).padStart(2, "0")}
          </span>
        </span>
      ) : <Mic size={18} />}
    </button>
  );
}
