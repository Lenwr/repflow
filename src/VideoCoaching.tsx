import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Camera, CameraOff, Mic, MicOff, PhoneOff, Video } from "lucide-react";
import { addDoc, collection, doc, getDoc, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { firebaseAuth, firebaseFunctions, firestore } from "./lib/firebase";
import { notify, reportError } from "./lib/feedback";

type CallStatus = "ringing" | "accepted" | "declined" | "ended";
type CallData = { coach_id: string; member_id: string; status: CallStatus; offer?: RTCSessionDescriptionInit; answer?: RTCSessionDescriptionInit };
const fallbackIceServers: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
async function getRtcConfig(peerId: string): Promise<RTCConfiguration> {
  try {
    const result = await httpsCallable<{ peerId: string }, RTCIceServer[]>(firebaseFunctions, "getTurnCredentials")({ peerId });
    const iceServers = result.data;
    if (!Array.isArray(iceServers) || !iceServers.some((server) => String(server.urls).includes("turn"))) throw new Error("Réponse TURN invalide");
    return { iceServers: [...fallbackIceServers, ...iceServers], iceCandidatePoolSize: 4 };
  } catch (error) {
    reportError(error);
    return { iceServers: fallbackIceServers };
  }
}
const stopStream = (stream: MediaStream | null) => stream?.getTracks().forEach((track) => track.stop());
const isMediaPermissionError = (error: unknown) =>
  error instanceof DOMException && ["NotAllowedError", "PermissionDeniedError"].includes(error.name);

export function CoachVideoRequest({ memberId, memberName, autoStartToken, requestedByMember = false }: { memberId: string; memberName: string; autoStartToken?: number; requestedByMember?: boolean }) {
  const [callId, setCallId] = useState("");
  const [status, setStatus] = useState<CallStatus | "">("");
  const [busy, setBusy] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [remoteSoundBlocked, setRemoteSoundBlocked] = useState(false);
  const [connectionState, setConnectionState] = useState<RTCPeerConnectionState>("new");
  const videoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const remoteStreamRef = useRef(new MediaStream());
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const pendingCandidates = useRef<RTCIceCandidateInit[]>([]);
  const handledAutoStart = useRef<number>();

  useEffect(() => {
    if (!callId) return;
    return onSnapshot(doc(firestore, "video_calls", callId), (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data() as CallData;
      setStatus(data.status);
      if (data.answer && peerRef.current && !peerRef.current.currentRemoteDescription) void peerRef.current.setRemoteDescription(data.answer).then(async () => {
        for (const candidate of pendingCandidates.current.splice(0)) await peerRef.current?.addIceCandidate(candidate);
      });
      if (data.status === "declined") notify(`${memberName} a refusé le direct vidéo.`);
    });
  }, [callId, memberName]);

  useEffect(() => {
    if (!callId) return;
    return onSnapshot(collection(firestore, "video_calls", callId, "member_candidates"), (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type !== "added") return;
        const candidate = change.doc.data() as RTCIceCandidateInit;
        if (peerRef.current?.currentRemoteDescription) void peerRef.current.addIceCandidate(candidate).catch(reportError);
        else pendingCandidates.current.push(candidate);
      });
    });
  }, [callId]);

  const requestVideo = async () => {
    const coachId = firebaseAuth.currentUser?.uid;
    if (!coachId || busy) return;
    setBusy(true);
    let microphone: MediaStream | null = null;
    try {
      let microphoneTimedOut = false;
      const microphoneRequest = navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      microphone = await Promise.race<MediaStream | null>([
        microphoneRequest,
        new Promise<null>((resolve) => window.setTimeout(() => { microphoneTimedOut = true; resolve(null); }, 4000)),
      ]).catch(() => null);
      if (microphoneTimedOut) void microphoneRequest.then((lateStream) => stopStream(lateStream)).catch(() => undefined);
      setLocalStream(microphone);
      const callRef = doc(collection(firestore, "video_calls"));
      const peer = new RTCPeerConnection(await getRtcConfig(memberId)); peerRef.current = peer;
      if (microphone) microphone.getAudioTracks().forEach((track) => peer.addTrack(track, microphone!));
      else peer.addTransceiver("audio", { direction: "recvonly" });
      peer.addTransceiver("video", { direction: "recvonly" });
      let callReady = false;
      const queuedCoachCandidates: RTCIceCandidateInit[] = [];
      peer.onconnectionstatechange = () => setConnectionState(peer.connectionState);
      peer.ontrack = (event) => {
        if (!remoteStreamRef.current.getTracks().some((track) => track.id === event.track.id)) remoteStreamRef.current.addTrack(event.track);
        if (event.track.kind === "video" && videoRef.current) {
          videoRef.current.srcObject = new MediaStream([event.track]);
          void videoRef.current.play().catch(reportError);
        }
        if (event.track.kind === "audio" && remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = new MediaStream([event.track]);
          void remoteAudioRef.current.play().then(() => setRemoteSoundBlocked(false)).catch(() => setRemoteSoundBlocked(true));
        }
      };
      peer.onicecandidate = (event) => {
        if (!event.candidate) return;
        const candidate = event.candidate.toJSON();
        if (callReady) void addDoc(collection(callRef, "coach_candidates"), candidate).catch(reportError);
        else queuedCoachCandidates.push(candidate);
      };
      const offer = await peer.createOffer(); await peer.setLocalDescription(offer);
      await setDoc(callRef, { coach_id: coachId, member_id: memberId, status: "ringing", offer: { type: offer.type, sdp: offer.sdp }, created_at: serverTimestamp(), updated_at: serverTimestamp() });
      callReady = true;
      for (const candidate of queuedCoachCandidates.splice(0)) await addDoc(collection(callRef, "coach_candidates"), candidate);
      await updateDoc(doc(firestore,"video_requests",memberId), { status:"accepted", updated_at:serverTimestamp() }).catch(() => undefined);
      setCallId(callRef.id); setStatus("ringing"); notify(microphone ? "Invitation vidéo envoyée au membre." : "Invitation envoyée. Le micro du coach n’est pas actif.");
    } catch (error) {
      stopStream(microphone); setLocalStream(null); reportError(error); peerRef.current?.close(); peerRef.current = null;
    } finally { setBusy(false); }
  };
  useEffect(() => {
    if (!autoStartToken || handledAutoStart.current === autoStartToken) return;
    handledAutoStart.current = autoStartToken;
    void requestVideo();
  }, [autoStartToken]);
  const end = async () => {
    stopStream(localStream); setLocalStream(null); setMuted(false);
    peerRef.current?.close(); peerRef.current = null;
    remoteStreamRef.current = new MediaStream();
    setRemoteSoundBlocked(false); setConnectionState("new");
    if (callId) await updateDoc(doc(firestore, "video_calls", callId), { status: "ended", updated_at: serverTimestamp() }).catch(reportError);
    setCallId(""); setStatus("");
  };
  const toggleMicrophone = () => { const next = !muted; localStream?.getAudioTracks().forEach((track) => { track.enabled = !next; }); setMuted(next); };
  const enableRemoteSound = () => { void remoteAudioRef.current?.play().then(() => setRemoteSoundBlocked(false)).catch(reportError); };
  useEffect(() => () => { peerRef.current?.getSenders().forEach((sender) => sender.track?.stop()); peerRef.current?.close(); }, []);

  return <>
    <button className={requestedByMember ? "primary client-video-button" : "secondary client-video-button"} disabled={busy || Boolean(callId)} onClick={() => void requestVideo()}><Video size={17}/>{busy ? "Connexion…" : requestedByMember ? "Rejoindre le direct" : "Demander un direct vidéo"}</button>
    <Dialog.Root open={Boolean(callId)} onOpenChange={(open) => { if (!open) void end(); }}><Dialog.Portal><Dialog.Overlay className="modal-backdrop"/><Dialog.Content className="video-call-dialog">
      <Dialog.Title>Direct avec {memberName}</Dialog.Title><p>{status === "ringing" ? "Invitation envoyée, en attente de son accord…" : connectionState === "connected" ? "Direct connecté" : status === "accepted" ? "Connexion à la caméra du membre…" : "Le direct est terminé."}</p>
      <audio ref={remoteAudioRef} autoPlay/>
      <div className="remote-video"><video ref={videoRef} autoPlay muted playsInline/><Camera size={40}/>{status === "accepted" && connectionState !== "connected" && <span className="video-connecting">Connexion vidéo…</span>}</div>
      <div className="video-controls">{remoteSoundBlocked && <button className="primary" onClick={enableRemoteSound}><Mic size={18}/> Activer le son du membre</button>}<button className="secondary" onClick={toggleMicrophone}>{muted ? <MicOff size={18}/> : <Mic size={18}/>} {muted ? "Réactiver mon micro" : "Couper mon micro"}</button><button className="danger" onClick={() => void end()}><PhoneOff size={18}/> Terminer le direct</button></div>
    </Dialog.Content></Dialog.Portal></Dialog.Root>
  </>;
}

export function MemberVideoInvites() {
  const [incoming, setIncoming] = useState<{ id: string; data: CallData } | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [muted, setMuted] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const pendingCandidates = useRef<RTCIceCandidateInit[]>([]);
  const closeLocal = () => { stopStream(stream); peerRef.current?.close(); peerRef.current = null; setStream(null); setAccepted(false); setMuted(false); setIncoming(null); };

  useEffect(() => {
    const memberId = firebaseAuth.currentUser?.uid; if (!memberId) return;
    const calls = query(collection(firestore, "video_calls"), where("member_id", "==", memberId), where("status", "in", ["ringing", "accepted"]));
    return onSnapshot(calls, (snapshot) => {
      const sorted = snapshot.docs.sort((a, b) => a.id.localeCompare(b.id));
      const found = sorted[sorted.length - 1];
      if (found) setIncoming({ id: found.id, data: found.data() as CallData }); else if (!accepted) setIncoming(null);
    }, reportError);
  }, [accepted]);
  useEffect(() => {
    if (!incoming) return;
    return onSnapshot(collection(firestore, "video_calls", incoming.id, "coach_candidates"), (snapshot) => snapshot.docChanges().forEach((change) => {
      if (change.type !== "added") return;
      const candidate = change.doc.data() as RTCIceCandidateInit;
      if (peerRef.current?.currentRemoteDescription) void peerRef.current.addIceCandidate(candidate).catch(reportError);
      else pendingCandidates.current.push(candidate);
    }));
  }, [incoming?.id]);
  useEffect(() => {
    if (!incoming) return;
    return onSnapshot(doc(firestore, "video_calls", incoming.id), (snapshot) => { if (snapshot.data()?.status === "ended") closeLocal(); });
  }, [incoming?.id, stream]);
  useEffect(() => {
    if (accepted && stream && videoRef.current) videoRef.current.srcObject = stream;
  }, [accepted, stream]);

  const decline = async () => {
    if (!incoming) return; await updateDoc(doc(firestore, "video_calls", incoming.id), { status: "declined", updated_at: serverTimestamp() }); setIncoming(null); notify("Invitation vidéo refusée.");
  };
  const accept = async () => {
    if (!incoming) return;
    let media: MediaStream | null = null;
    try {
      media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: true });
      setStream(media); if (videoRef.current) videoRef.current.srcObject = media;
      const data = (await getDoc(doc(firestore, "video_calls", incoming.id))).data() as CallData;
      if (!data.offer || data.status !== "ringing") throw new Error("Cette invitation n’est plus disponible.");
      const peer = new RTCPeerConnection(await getRtcConfig(data.coach_id)); peerRef.current = peer;
      peer.ontrack = (event) => { if (event.track.kind === "audio" && audioRef.current) audioRef.current.srcObject = new MediaStream([event.track]); };
      peer.onicecandidate = (event) => { if (event.candidate) void addDoc(collection(firestore, "video_calls", incoming.id, "member_candidates"), event.candidate.toJSON()); };
      await peer.setRemoteDescription(data.offer);
      const audioTrack = media.getAudioTracks()[0];
      const videoTrack = media.getVideoTracks()[0];
      const audioTransceiver = peer.getTransceivers().find((item) => item.receiver.track.kind === "audio");
      const videoTransceiver = peer.getTransceivers().find((item) => item.receiver.track.kind === "video");
      if (!videoTransceiver || !videoTrack) throw new Error("La piste vidéo n’a pas pu être partagée.");
      if (audioTransceiver && audioTrack) { await audioTransceiver.sender.replaceTrack(audioTrack); audioTransceiver.direction = "sendrecv"; }
      await videoTransceiver.sender.replaceTrack(videoTrack); videoTransceiver.direction = "sendonly";
      for (const candidate of pendingCandidates.current.splice(0)) await peer.addIceCandidate(candidate);
      const answer = await peer.createAnswer(); await peer.setLocalDescription(answer);
      await updateDoc(doc(firestore, "video_calls", incoming.id), { status: "accepted", answer: { type: answer.type, sdp: answer.sdp }, accepted_at: serverTimestamp(), updated_at: serverTimestamp() });
      setAccepted(true); notify("Caméra et micro partagés avec votre coach.");
    } catch (error) {
      stopStream(media);
      if (isMediaPermissionError(error)) {
        notify("Caméra ou micro refusé. Ouvrez Réglages Android > Applications > Repflow > Autorisations, puis activez Caméra et Microphone.");
      } else {
        reportError(error);
      }
    }
  };
  const end = async () => { if (incoming) await updateDoc(doc(firestore, "video_calls", incoming.id), { status: "ended", updated_at: serverTimestamp() }).catch(reportError); closeLocal(); };
  const toggleMicrophone = () => { const next = !muted; stream?.getAudioTracks().forEach((track) => { track.enabled = !next; }); setMuted(next); };
  useEffect(() => () => { peerRef.current?.getSenders().forEach((sender) => sender.track?.stop()); peerRef.current?.close(); }, []);

  return <Dialog.Root open={Boolean(incoming)} onOpenChange={() => undefined}><Dialog.Portal><Dialog.Overlay className="modal-backdrop"/><Dialog.Content className="video-call-dialog">
    <Dialog.Title>{accepted ? "Direct vidéo en cours" : "Votre coach demande un direct vidéo"}</Dialog.Title>
    <p>{accepted ? "Vous gardez le contrôle de votre caméra et de votre micro à tout moment." : "Acceptez uniquement si vous souhaitez partager votre caméra et parler avec votre coach. Aucun enregistrement n’est effectué."}</p>
    <audio ref={audioRef} autoPlay/>
    {accepted && <div className="local-video"><video ref={videoRef} autoPlay muted playsInline/><span><Camera size={15}/> Caméra et micro partagés</span></div>}
    <div className="modal-actions">{accepted ? <><button className="secondary" onClick={toggleMicrophone}>{muted ? <MicOff size={17}/> : <Mic size={17}/>} {muted ? "Réactiver mon micro" : "Couper mon micro"}</button><button className="danger" onClick={() => void end()}><CameraOff size={17}/> Arrêter le direct</button></> : <><button className="secondary" onClick={() => void decline()}>Refuser</button><button className="primary" onClick={() => void accept()}><Camera size={17}/> Accepter caméra et micro</button></>}</div>
  </Dialog.Content></Dialog.Portal></Dialog.Root>;
}
