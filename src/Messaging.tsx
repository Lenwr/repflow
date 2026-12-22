import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { addDoc, collection, doc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where, writeBatch } from 'firebase/firestore';
import { Bell, FileText, Image, MessageCircle, Paperclip, Video, X } from 'lucide-react';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { toast } from 'react-toastify';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { firebaseAuth, firestore, firebaseStorage } from './lib/firebase';
import { loadCoachClients } from './lib/firebaseCoach';
import { reportError } from './lib/feedback';
import type { Role } from './types';

type Attachment = { name: string; url: string; type: 'image' | 'pdf'; size: number };
type Message = { id: string; sender_id: string; recipient_id: string; body: string; attachment?: Attachment; created_at?: { toMillis(): number; toDate(): Date }; read_at?: unknown; pending: boolean };
type VideoAlert = { id: string; memberId: string; kind: 'member_request' | 'coach_invite'; label: string };
type Inbox = { userId: string; messages: Message[]; unread: Message[]; videoAlerts: VideoAlert[]; error: string; loading: boolean; requested: { id: string; sequence: number } | null; requestedVideo: { memberId: string; sequence: number } | null; open: (id: string) => void; openVideo: (memberId: string) => void };
const Context = createContext<Inbox>({ userId: '', messages: [], unread: [], videoAlerts: [], error: '', loading: false, requested: null, requestedVideo: null, open: () => {}, openVideo: () => {} });
const notifiedMessageIds = new Set<string>();
const notificationPreferences = (userId: string) => {
  try {
    return JSON.parse(localStorage.getItem(`repflow:notification-preferences:${userId}`) ?? '{}') as { messages?: boolean; video?: boolean; sound?: boolean };
  } catch {
    return {};
  }
};
export const useInbox = () => useContext(Context);
export function MessagingProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [requested, setRequested] = useState<Inbox['requested']>(null);
  const [requestedVideo, setRequestedVideo] = useState<Inbox['requestedVideo']>(null);
  const [videoAlerts, setVideoAlerts] = useState<VideoAlert[]>([]);
  const open = (id: string) => setRequested({ id, sequence: Date.now() });
  const openVideo = (memberId: string) => setRequestedVideo({ memberId, sequence: Date.now() });
  useEffect(() => {
    if (!userId || !Capacitor.isNativePlatform()) return;
    let active = true;
    const listeners: Array<{ remove: () => Promise<void> }> = [];
    const tokenId = async (token: string) => {
      const bytes = new TextEncoder().encode(token);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
    };
    void (async () => {
      listeners.push(await PushNotifications.addListener('registration', async ({ value }) => {
        if (!active) return;
        await setDoc(doc(firestore, 'push_tokens', await tokenId(value)), {
          user_id: userId,
          token: value,
          platform: Capacitor.getPlatform(),
          updated_at: serverTimestamp(),
        });
      }));
      listeners.push(await PushNotifications.addListener('registrationError', (reason) => reportError(reason)));
      listeners.push(await PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
        const data = notification.data as Record<string, string>;
        if (data?.kind === 'message' && data.senderId) open(data.senderId);
        if (data?.kind === 'video' && data.memberId) openVideo(data.memberId);
      }));
      const permission = await PushNotifications.checkPermissions();
      const receive = permission.receive === 'prompt'
        ? (await PushNotifications.requestPermissions()).receive
        : permission.receive;
      if (receive === 'granted') {
        if (Capacitor.getPlatform() === 'android') {
          await Promise.all([
            PushNotifications.createChannel({ id: 'repflow_alerts', name: 'Alertes Repflow', description: 'Son et vibration', importance: 5, vibration: true, sound: 'default' }),
            PushNotifications.createChannel({ id: 'repflow_sound', name: 'Alertes Repflow avec son', description: 'Son sans vibration', importance: 5, vibration: false, sound: 'default' }),
            PushNotifications.createChannel({ id: 'repflow_vibrate', name: 'Alertes Repflow avec vibration', description: 'Vibration sans son', importance: 4, vibration: true }),
            PushNotifications.createChannel({ id: 'repflow_silent', name: 'Alertes Repflow silencieuses', description: 'Sans son ni vibration', importance: 3, vibration: false }),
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
  useEffect(() => onAuthStateChanged(firebaseAuth, (user) => { setUserId(user?.uid ?? ''); setRequested(null); setMessages([]); }), []);
  useEffect(() => {
    if (!userId) { setMessages([]); return; }
    setLoading(true); setError(''); let initialized = false;
    const seen = new Set<string>();
    return onSnapshot(query(collection(firestore, 'messages'), where('participant_ids', 'array-contains', userId)), { includeMetadataChanges: true }, (snapshot) => {
      const next = snapshot.docs.map((entry) => ({ ...entry.data(), id: entry.id, pending: entry.metadata.hasPendingWrites } as Message));
      for (const message of next) {
        if (initialized && !seen.has(message.id) && !notifiedMessageIds.has(message.id) && message.recipient_id === userId && !message.read_at && !message.pending) {
          notifiedMessageIds.add(message.id);
          if (notificationPreferences(userId).messages !== false) toast.info(message.attachment ? `Nouvelle pièce jointe : ${message.attachment.name}` : 'Nouveau message reçu — ouvrir la conversation', { toastId: `message-${message.id}`, onClick: () => open(message.sender_id) });
        }
        seen.add(message.id);
      }
      if (!snapshot.metadata.fromCache) initialized = true;
      setMessages(next.sort((a, b) => (a.created_at?.toMillis?.() ?? Number.MAX_SAFE_INTEGER) - (b.created_at?.toMillis?.() ?? Number.MAX_SAFE_INTEGER) || a.id.localeCompare(b.id)));
      setLoading(false);
    }, (e) => { setError('Messagerie indisponible. Rechargez la page pour réessayer.'); setLoading(false); reportError(e); });
  }, [userId]);
  useEffect(() => {
    if (!userId) { setVideoAlerts([]); return; }
    const alerts = new Map<string,VideoAlert>();
    const publish = () => setVideoAlerts([...alerts.values()]);
    const announce = (alert: VideoAlert) => {
      const preferences = notificationPreferences(userId);
      if (preferences.video === false) return;
      const key = `repflow-video-alert:${alert.id}`;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key,'1');
      toast.info(alert.label, { toastId:key, onClick:() => openVideo(alert.memberId) });
      if (preferences.sound !== false) try { const AudioCtx = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (AudioCtx) { const context = new AudioCtx(); const oscillator = context.createOscillator(); const gain = context.createGain(); oscillator.frequency.value = 660; gain.gain.value = .035; oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + .12); } } catch { /* Le son reste optionnel. */ }
    };
    const stopRequests = onSnapshot(query(collection(firestore,'video_requests'),where('coach_id','==',userId),where('status','==','requested')), (snapshot) => {
      [...alerts.keys()].filter((key) => key.startsWith('request-')).forEach((key) => alerts.delete(key));
      snapshot.docs.forEach((entry) => { const memberId=String(entry.data().member_id); const alert={id:`request-${entry.id}`,memberId,kind:'member_request' as const,label:'Un membre vous invite à rejoindre son direct'}; alerts.set(alert.id,alert); announce(alert); }); publish();
    }, () => undefined);
    const stopInvites = onSnapshot(query(collection(firestore,'video_calls'),where('member_id','==',userId),where('status','==','ringing')), (snapshot) => {
      [...alerts.keys()].filter((key) => key.startsWith('invite-')).forEach((key) => alerts.delete(key));
      snapshot.docs.forEach((entry) => { const alert={id:`invite-${entry.id}`,memberId:userId,kind:'coach_invite' as const,label:'Votre coach vous invite à un direct vidéo'}; alerts.set(alert.id,alert); announce(alert); }); publish();
    }, () => undefined);
    return () => { stopRequests(); stopInvites(); };
  }, [userId]);
  const unread = useMemo(() => messages.filter((m) => m.recipient_id === userId && !m.read_at && !m.pending), [messages, userId]);
  return <Context.Provider value={{ userId, messages, unread, videoAlerts, error, loading, requested, requestedVideo, open, openVideo }}>{children}</Context.Provider>;
}

export function MessageNotifications() {
  const { unread, videoAlerts, error, open, openVideo } = useInbox();
  const total = unread.length + videoAlerts.length;
  const [expanded, setExpanded] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!expanded) return;
    const close = (event: MouseEvent) => { if (!panel.current?.contains(event.target as Node)) setExpanded(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setExpanded(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', escape); };
  }, [expanded]);
  return <div className="message-notifications" ref={panel}><button className="icon-button" aria-label={`Notifications : ${total} élément(s)`} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}><Bell size={19} />{total > 0 && <span className="unread-badge">{total > 99 ? '99+' : total}</span>}</button>
    {expanded && <section className="notification-panel" aria-label="Notifications"><b>Notifications</b>{error ? <p role="alert">{error}</p> : total === 0 ? <p>Aucune nouvelle notification.</p> : <>{videoAlerts.map((alert) => <button key={alert.id} onClick={() => { openVideo(alert.memberId); setExpanded(false); }}><Video size={17}/><span>{alert.label}<small>{alert.kind === 'member_request' ? 'Rejoindre le direct' : 'Répondre à la demande'}</small></span></button>)}{[...unread].reverse().slice(0, 20).map((message) => <button key={message.id} onClick={() => { open(message.sender_id); setExpanded(false); }}>{message.attachment ? <Paperclip size={17}/> : <MessageCircle size={17} />}<span>{message.body.slice(0, 100) || message.attachment?.name}<small>Ouvrir la conversation</small></span></button>)}</>}</section>}
  </div>;
}

export function Messenger({ role, initialRecipient = '' }: { role: Role; initialRecipient?: string }) {
  const inbox = useInbox();
  const [contacts, setContacts] = useState<{ id: string; name: string }[]>([]);
  const [otherId, setOtherId] = useState(initialRecipient);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [contactError, setContactError] = useState('');
  const [sendError, setSendError] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const sendingRef = useRef(false);
  useEffect(() => {
    if (initialRecipient) setOtherId(initialRecipient);
  }, [initialRecipient]);
  const bottom = useRef<HTMLDivElement>(null);
  const reading = useRef(new Set<string>());
  const [visible, setVisible] = useState(document.visibilityState === 'visible' && document.hasFocus());
  useEffect(() => { const update = () => setVisible(document.visibilityState === 'visible' && document.hasFocus()); window.addEventListener('focus', update); window.addEventListener('blur', update); document.addEventListener('visibilitychange', update); return () => { window.removeEventListener('focus', update); window.removeEventListener('blur', update); document.removeEventListener('visibilitychange', update); }; }, []);
  useEffect(() => { if (initialRecipient) setOtherId(initialRecipient); }, [initialRecipient]);
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!inbox.userId) return;
      try {
        const list = role === 'coach' ? await loadCoachClients() : (await getDocs(query(collection(firestore, 'coach_clients'), where('client_id', '==', inbox.userId)))).docs.filter((d) => d.data().status === 'active').map((d) => ({ id: String(d.data().coach_id), name: 'Mon coach' }));
        if (active) { setContacts(list); setOtherId((id) => id || list[0]?.id || ''); }
      } catch (e) { if (active) { setContactError('Impossible de charger les contacts.'); reportError(e); } }
    }; void load(); return () => { active = false; };
  }, [role, inbox.userId]);
  const allContacts = [...contacts];
  for (const message of inbox.messages) { const id = message.sender_id === inbox.userId ? message.recipient_id : message.sender_id; if (!allContacts.some((c) => c.id === id)) allContacts.push({ id, name: 'Ancienne conversation' }); }
  const messages = inbox.messages.filter((m) => m.sender_id === otherId || m.recipient_id === otherId);
  const pendingReads = inbox.unread.filter((m) => m.sender_id === otherId);
  const readKey = pendingReads.map((m) => m.id).join(',');
  useEffect(() => {
    if (!visible || !otherId) return;
    const ids = readKey.split(',').filter((id) => id && !reading.current.has(id));
    if (!ids.length) return;
    ids.forEach((id) => reading.current.add(id));
    void (async () => { for (let start = 0; start < ids.length; start += 400) { const batch = writeBatch(firestore); ids.slice(start, start + 400).forEach((id) => batch.update(doc(firestore, 'messages', id), { read_at: serverTimestamp() })); await batch.commit(); } })().catch((e) => { ids.forEach((id) => reading.current.delete(id)); reportError(e); });
  }, [readKey, visible, otherId]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'nearest' }); }, [messages.length, otherId]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); const body = drafts[otherId]?.trim();
    if ((!body && !attachment) || sendingRef.current || !inbox.userId || !otherId) return;
    sendingRef.current = true; setSending(true); setSendError(''); const recipient = otherId;
    try {
      let uploaded: Attachment | undefined;
      if (attachment) {
        if (attachment.size >= 10 * 1024 * 1024) throw new Error('La pièce jointe doit faire moins de 10 Mo.');
        if (!attachment.type.startsWith('image/') && attachment.type !== 'application/pdf') throw new Error('Seules les images et les PDF sont acceptés.');
        const safeName = attachment.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const fileRef = ref(firebaseStorage, `message_attachments/${inbox.userId}/${recipient}/${crypto.randomUUID()}-${safeName}`);
        await uploadBytes(fileRef, attachment, { contentType: attachment.type });
        uploaded = { name: attachment.name, url: await getDownloadURL(fileRef), type: attachment.type === 'application/pdf' ? 'pdf' : 'image', size: attachment.size };
      }
      await addDoc(collection(firestore, 'messages'), { sender_id: inbox.userId, recipient_id: recipient, participant_ids: [inbox.userId, recipient], body: body ?? '', ...(uploaded ? { attachment: uploaded } : {}), created_at: serverTimestamp() });
      setDrafts((current) => ({ ...current, [recipient]: '' })); setAttachment(null);
    }
    catch (e) { setSendError('Message non envoyé. Votre texte est conservé, vous pouvez réessayer.'); reportError(e); }
    finally { sendingRef.current = false; setSending(false); }
  };
  const composer = <form className="message-composer" onSubmit={(e) => void submit(e)}>{attachment && <div className="attachment-preview"><Paperclip size={15}/><span>{attachment.name}</span><button type="button" onClick={() => setAttachment(null)} aria-label="Retirer la pièce jointe"><X size={15}/></button></div>}<label className="attachment-button" title="Ajouter une image ou un PDF"><Paperclip size={19}/><input type="file" accept="image/*,application/pdf" disabled={sending} onChange={(e) => setAttachment(e.target.files?.[0] ?? null)}/></label><textarea aria-label="Votre message" disabled={sending} value={drafts[otherId] ?? ''} maxLength={4000} onChange={(e) => setDrafts((current) => ({ ...current, [otherId]: e.target.value }))} placeholder="Écrire un message…" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} /><button className="primary" disabled={sending || (!drafts[otherId]?.trim() && !attachment)}>{sending ? 'Envoi…' : 'Envoyer'}</button></form>;
  return <div className="page messages-page"><h1>Messages</h1>{(inbox.error || contactError) && <p role="alert">{inbox.error || contactError}</p>}
    <label className="message-recipient">Conversation<select value={otherId} disabled={sending} onChange={(e) => { setOtherId(e.target.value); setSendError(''); }}><option value="">Choisir…</option>{allContacts.map((contact) => { const count = inbox.unread.filter((m) => m.sender_id === contact.id).length; return <option key={contact.id} value={contact.id}>{contact.name}{count ? ` (${count} non lus)` : ''}</option>; })}</select></label>
    {!otherId ? <p>Aucune conversation disponible pour le moment.</p> : <section className="messages-card"><div className="messages-card-head"><b>{allContacts.find((c) => c.id === otherId)?.name ?? 'Conversation'}</b></div><div className="message-list" role="log" aria-label="Conversation">
      {inbox.loading ? <p>Chargement…</p> : !messages.length ? <p>Aucun message. Lancez la conversation.</p> : messages.map((message) => <div key={message.id} className={`message-row ${message.sender_id === inbox.userId ? 'mine' : 'theirs'}`}><div className="message-bubble">{message.body && <span>{message.body}</span>}{message.attachment && (message.attachment.type === 'image' ? <a href={message.attachment.url} target="_blank" rel="noreferrer" className="message-attachment image"><img src={message.attachment.url} alt={message.attachment.name}/><span><Image size={15}/>{message.attachment.name}</span></a> : <a href={message.attachment.url} target="_blank" rel="noreferrer" className="message-attachment"><FileText size={20}/><span>{message.attachment.name}</span></a>)}<small>{message.created_at?.toDate?.().toLocaleString('fr-FR') ?? 'À l’instant'}{message.sender_id === inbox.userId && ` · ${message.pending ? 'Envoi en cours…' : message.read_at ? 'Lu' : 'Envoyé'}`}</small></div></div>)}<div ref={bottom} /></div>
      {sendError && <p role="alert">{sendError}</p>}{!contacts.some((c) => c.id === otherId) ? <p>Accompagnement terminé : historique en lecture seule.</p> : Capacitor.isNativePlatform() ? createPortal(composer, document.body) : composer}
    </section>}</div>;
}
