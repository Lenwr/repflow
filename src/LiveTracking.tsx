import { useEffect, useRef, useState } from "react";
import { collection, doc, onSnapshot, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { Activity, Check, Clock3, Pause, Video } from "lucide-react";
import { toast } from "react-toastify";
import { firestore } from "./lib/firebase";
import { CoachVideoRequest } from "./VideoCoaching";

export type LiveWorkout = {
  member_id: string; coach_id: string; member_name?: string; workout_id: string; workout_title: string;
  status: "in_progress" | "paused" | "completed"; completed_sets: number; total_sets: number;
  exercise_name?: string; exercise_index?: number; exercise_total?: number; elapsed_seconds: number;
  effort?: string | null; updated_at?: { toMillis?: () => number };
};

export function CoachLivePanel({ coachId, names, onOpenClient }: { coachId: string; names: Record<string,string>; onOpenClient: (id: string) => void }) {
  const [items, setItems] = useState<LiveWorkout[]>([]);
  const [requests, setRequests] = useState<Record<string, boolean>>({});
  const previous = useRef<Record<string,string>>({});
  const ready = useRef(false);
  useEffect(() => onSnapshot(query(collection(firestore,"active_workouts"), where("coach_id","==",coachId)), (snapshot) => {
    const now = Date.now();
    const next = snapshot.docs.map((entry) => entry.data() as LiveWorkout).filter((item) => item.status !== "completed" || now - (item.updated_at?.toMillis?.() ?? now) < 86400000);
    next.forEach((item) => {
      const old = previous.current[item.member_id];
      if (ready.current && !old && item.status === "in_progress") toast.info(`${names[item.member_id] ?? "Un membre"} vient de commencer sa séance.`);
      if (old && old !== item.status && item.status === "completed") toast.success(`${names[item.member_id] ?? "Un membre"} a terminé sa séance.`);
      previous.current[item.member_id] = item.status;
    });
    setItems(next);
    ready.current = true;
  }, () => setItems([])), [coachId, names]);
  useEffect(() => onSnapshot(query(collection(firestore,"video_requests"), where("coach_id","==",coachId), where("status","==","requested")), (snapshot) => {
    const next: Record<string,boolean> = {}; snapshot.docs.forEach((entry) => { next[String(entry.data().member_id)] = true; }); setRequests(next);
  }, () => setRequests({})), [coachId]);
  if (!items.length && !Object.keys(requests).length) return <section className="live-coach-section"><div className="section-title"><div><span className="eyebrow">SUIVI TEMPS RÉEL</span><h2>Membres en séance</h2></div></div><div className="data-empty">Aucun membre en séance actuellement.</div></section>;
  return <section className="live-coach-section"><div className="section-title"><div><span className="eyebrow">SUIVI TEMPS RÉEL</span><h2>Membres en séance</h2></div><span className="live-indicator"><i/> EN DIRECT</span></div><div className="live-client-grid">{items.map((item) => {
    const progress = item.total_sets ? Math.round(item.completed_sets / item.total_sets * 100) : 0;
    return <article className={`live-client-card ${item.status}`} key={item.member_id}><div className="live-client-status">{item.status === "completed" ? <Check/> : item.status === "paused" ? <Pause/> : <Activity/>}<span>{item.status === "completed" ? "Terminée" : item.status === "paused" ? "En pause" : "En cours"}</span>{requests[item.member_id] && <b><Video size={13}/> Direct demandé</b>}</div><h3>{names[item.member_id] ?? item.member_name ?? "Membre"}</h3><p>{item.workout_title}</p>{item.status !== "completed" && <><strong>{item.exercise_name || "Préparation"}</strong><small>Exercice {(item.exercise_index ?? 0) + 1}/{item.exercise_total ?? 0} · {item.completed_sets}/{item.total_sets} séries</small><div className="live-progress"><i style={{width:`${progress}%`}}/></div></>}<div className="live-card-actions"><button className="secondary" onClick={() => onOpenClient(item.member_id)}>Voir le suivi</button><CoachVideoRequest memberId={item.member_id} memberName={names[item.member_id] ?? "Membre"} requestedByMember={Boolean(requests[item.member_id])}/></div><span className="live-elapsed"><Clock3 size={14}/>{Math.floor(item.elapsed_seconds/60)} min</span></article>;
  })}</div></section>;
}

export async function requestCoachVideo(memberId: string, coachId: string) {
  await setDoc(doc(firestore,"video_requests",memberId), { member_id: memberId, coach_id: coachId, status:"requested", created_at:serverTimestamp() });
}
