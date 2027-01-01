import { MobileBack } from "./MobileBack";
import { RpeTarget } from "./Rpe";
import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Plus, Pencil, Trash2, X, ArrowLeft } from 'lucide-react';
import { toast } from 'react-toastify';
import { askFields, confirmAction, reportError } from './lib/feedback';
import { createProgramWorkout, loadCoachClients } from './lib/firebaseCoach';
import { assignTraining, createTraining, listTraining, loadTraining, removeTraining, saveCoachWorkout, saveTrainingInfo, type TrainingItem, type TrainingKind } from './lib/coachTraining';
import type { Workout } from './types';

export function TrainingManager({ clientId = '', onImport }: { clientId?: string; onImport?: () => void }) {
  const [items, setItems] = useState<TrainingItem[]>([]);
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editor, setEditor] = useState<TrainingItem | null>(null);
  const [creating, setCreating] = useState<TrainingKind | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [title, setTitle] = useState('');
  const [recipient, setRecipient] = useState(clientId);
  const [date, setDate] = useState('');
  const [existing, setExisting] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    setLoading(true);
    try { setItems(await listTraining()); setError(''); }
    catch (e) { setError('Impossible de charger les séances et programmes.'); reportError(e); }
    finally { setLoading(false); }
  };
  useEffect(() => { void refresh(); void loadCoachClients().then(setClients).catch(reportError); }, [clientId]);
  const openCreate = (kind: TrainingKind) => { setTitle(''); setDate(''); setRecipient(clientId); setCreating(kind); };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); if (busy) return; setBusy(true);
    try {
      if (assigning) {
        const item = items.find((entry) => entry.id === existing);
        if (!item || !recipient) return;
        await assignTraining(item, recipient, date);
        toast.success(date ? 'Séance attribuée et planifiée.' : 'Attribution enregistrée.');
        setAssigning(false); await refresh();
      } else if (creating) {
        const id = await createTraining(creating, title, recipient, date);
        const item: TrainingItem = { id, title: title.trim(), kind: creating, count: 0, clients: recipient ? [recipient] : [], description: '', duration: 8 };
        setCreating(null); setEditor(item);
        toast.success(recipient ? 'Création et attribution enregistrées. Ajoutez les exercices.' : 'Création enregistrée.');
      }
    } catch (e) { reportError(e); } finally { setBusy(false); }
  };
  const remove = async (item: TrainingItem) => {
    const message = clientId ? `Retirer « ${item.title} » de ce membre ? Les dates à venir seront retirées ; la bibliothèque et l’historique seront conservés.` : `Supprimer « ${item.title} » pour tous les membres concernés, avec ses séances et ses dates à venir ? L’historique sera conservé.`;
    if (!(await confirmAction(message, clientId ? 'Retirer' : 'Supprimer'))) return;
    setBusy(true);
    try { await removeTraining(item, clientId); toast.success(clientId ? 'Contenu retiré du membre.' : 'Contenu supprimé.'); await refresh(); }
    catch (e) { reportError(e); } finally { setBusy(false); }
  };
  if (editor) return <TrainingEditor key={editor.id} item={editor} onBack={() => { setEditor(null); void refresh(); }} />;
  const visible = items.filter((item) => !clientId || item.clients.includes(clientId));
  const assignedKind = items.find((item) => item.id === existing)?.kind;
  return <section className={clientId ? 'training-manager' : 'page training-manager'}>
    <h2>{!clientId && <MobileBack />}{clientId ? 'Programmes et séances du membre' : 'Programmes et séances'}</h2>
    <div className="training-actions">
      <button className="primary" onClick={() => openCreate('workout')}><Plus size={17} />Créer une séance</button>
      <button className="secondary" onClick={() => openCreate('program')}><Plus size={17} />Créer un programme</button>
      <button className="secondary" onClick={() => { setAssigning(true); setRecipient(clientId); setExisting(''); setDate(''); }}>Attribuer un contenu existant</button>
      {onImport && <button className="secondary" onClick={onImport}>Importer</button>}
    </div>
    {error && <p role="alert">{error} <button onClick={() => void refresh()}>Réessayer</button></p>}
    {loading ? <p role="status">Chargement…</p> : <div className="training-library">
      {(['program', 'workout'] as const).map((kind) => <section key={kind}><h3>{kind === 'program' ? 'Programmes' : 'Séances indépendantes'}</h3>
        {!visible.some((item) => item.kind === kind) && <p className="muted-copy">Aucun {kind === 'program' ? 'programme' : 'contenu'} pour le moment.</p>}
        {visible.filter((item) => item.kind === kind).map((item) => <article className="training-card" key={item.id}>
          <h4>{item.title}</h4><p>{item.count} {kind === 'program' ? 'séance(s)' : 'exercice(s)'} · {item.clients.length} membre(s)</p>
          <div className="training-actions"><button className="secondary" onClick={() => setEditor(item)}><Pencil size={16} />Modifier</button>
            <button className="secondary" onClick={() => { setAssigning(true); setExisting(item.id); setRecipient(clientId); setDate(''); }}>{clientId && kind === 'workout' ? 'Planifier' : 'Attribuer'}</button>
            <button className="danger-outline" disabled={busy} onClick={() => void remove(item)}><Trash2 size={16} />{clientId ? 'Retirer du membre' : 'Supprimer'}</button></div>
        </article>)}
      </section>)}
    </div>}
    <Dialog.Root open={!!creating || assigning} onOpenChange={(open) => { if (!open && !busy) { setCreating(null); setAssigning(false); } }}><Dialog.Portal><Dialog.Overlay className="modal-backdrop" /><Dialog.Content className="import-modal training-modal">
      <Dialog.Title>{assigning ? 'Attribuer au membre' : creating === 'program' ? 'Créer un programme' : 'Créer une séance'}</Dialog.Title>
      <Dialog.Description>{clientId ? 'Le membre de cette fiche est sélectionné.' : 'Choisissez le membre destinataire.'} La date d’une séance est facultative.</Dialog.Description>
      <form className="editor-form" onSubmit={submit}>
        {assigning ? <label>Contenu<select required value={existing} onChange={(e) => { setExisting(e.target.value); setDate(''); }}><option value="">Choisir…</option>{items.map((item) => <option key={item.id} value={item.id}>{item.kind === 'program' ? 'Programme' : 'Séance'} — {item.title}</option>)}</select></label> : <label>Nom<input autoFocus required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} /></label>}
        <label>Membre<select required={assigning || creating === 'workout'} disabled={!!clientId} value={recipient} onChange={(e) => setRecipient(e.target.value)}><option value="">{creating === 'program' ? 'Bibliothèque uniquement' : 'Choisir un membre…'}</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label>
        {(creating === 'workout' || (assigning && assignedKind === 'workout')) && <label>Date facultative<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /><small>Sans date : disponible dans les séances du membre. Avec date : également dans son planning.</small></label>}
        <div className="training-actions"><button type="button" className="secondary" disabled={busy} onClick={() => { setCreating(null); setAssigning(false); }}>Annuler</button><button className="primary" disabled={busy || (!assigning && !title.trim())}>{busy ? 'Enregistrement…' : assigning ? 'Attribuer' : 'Créer et ouvrir l’éditeur'}</button></div>
      </form>
    </Dialog.Content></Dialog.Portal></Dialog.Root>
  </section>;
}

export function TrainingEditor({ item, onBack }: { item: Pick<TrainingItem, 'id' | 'kind'>; onBack: () => void }) {
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [selected, setSelected] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState(8);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const load = async () => {
    setLoading(true);
    try { const data = await loadTraining(item.id, item.kind); setTitle(data.title); setDescription(data.description); setDuration(data.duration); setWorkouts(data.workouts); setSelected((id) => data.workouts.some((w) => w.id === id) ? id : data.workouts[0]?.id ?? ''); setError(false); setDirty(false); }
    catch (e) { reportError(e); setError(true); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [item.id, item.kind]);
  useEffect(() => { const before = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = ''; } }; window.addEventListener('beforeunload', before); return () => window.removeEventListener('beforeunload', before); }, [dirty]);
  const workout = workouts.find((w) => w.id === selected);
  const update = (patch: Partial<Workout>) => { setWorkouts((rows) => rows.map((w) => w.id === selected ? { ...w, ...patch } : w)); setDirty(true); };
  const save = async (event?: React.FormEvent) => {
    event?.preventDefault(); if (busy) return; setBusy(true);
    try {
      if (!title.trim() || workouts.some((w) => !w.title.trim() || w.exercises.some((e) => !e.name.trim() || !e.reps.trim() || !Number.isInteger(e.sets) || e.sets < 1 || e.rest < 0))) throw new Error('Complétez les noms, les répétitions et les séries avant d’enregistrer.');
      await saveTrainingInfo(item.id, item.kind, item.kind === 'workout' ? workouts[0]?.title ?? title : title, description, duration);
      for (const row of workouts) await saveCoachWorkout(row);
      setDirty(false); toast.success('Modifications enregistrées et visibles pour les membres.');
    } catch (e) { reportError(e); } finally { setBusy(false); }
  };
  const addWorkout = async () => {
    if (dirty) { toast.info('Enregistrez vos modifications avant d’ajouter une séance.'); return; }
    const values = await askFields('Nouvelle séance du programme', [{ name: 'title', label: 'Nom de la séance' }], 'Créer');
    if (!values) return;
    setBusy(true);
    try { const created = await createProgramWorkout(item.id, values.title.trim(), workouts.length); await load(); setSelected(created.id); toast.success('Séance créée.'); } catch (e) { reportError(e); } finally { setBusy(false); }
  };
  const removeWorkout = async () => {
    if (!workout || !(await confirmAction(`Supprimer la séance « ${workout.title} » et ses dates à venir pour tous les membres concernés ?`, 'Supprimer'))) return;
    setBusy(true);
    try { await removeTraining({ id: workout.id, title: workout.title, kind: 'workout', clients: [], count: 0, description: '', duration: 0 }); toast.success('Séance supprimée.'); await load(); } catch (e) { reportError(e); } finally { setBusy(false); }
  };
  return <section className="training-editor">
    <h2>
      <button type="button" className="text-button editor-back" aria-label="Retour à la liste" data-repflow-back
        onClick={async () => { if (!dirty || await confirmAction('Quitter sans enregistrer les modifications ?', 'Quitter')) onBack(); }}>
        <ArrowLeft size={17} /><span>Retour à la liste</span>
      </button>
      {item.kind === 'workout' ? 'Modifier la séance' : 'Modifier le programme'}
    </h2>
    {loading ? <p>Chargement…</p> : error ? <button className="secondary" onClick={() => void load()}>Réessayer</button> : <form className="editor-form" onSubmit={(e) => void save(e)}>
      <p className="muted-copy">Les modifications s’appliquent aux membres auxquels ce contenu est attribué.</p>
      {item.kind === 'program' && <><label>Nom du programme<input required value={title} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} /></label><label>Description<textarea value={description} onChange={(e) => { setDescription(e.target.value); setDirty(true); }} /></label><label>Durée en semaines<input type="number" min="1" max="104" required value={duration} onChange={(e) => { setDuration(Number(e.target.value)); setDirty(true); }} /></label><div className="training-actions">{workouts.map((w) => <button type="button" className={w.id === selected ? 'primary' : 'secondary'} key={w.id} onClick={() => setSelected(w.id)}>{w.title}</button>)}<button type="button" className="secondary" disabled={busy} onClick={() => void addWorkout()}><Plus size={16} />Ajouter une séance</button></div></>}
      {workout && <><div className="training-actions"><h3>Séance</h3>{item.kind === 'program' && <button type="button" className="danger-outline" disabled={busy} onClick={() => void removeWorkout()}>Supprimer cette séance</button>}</div><label>Nom de la séance<input required value={workout.title} onChange={(e) => update({ title: e.target.value })} /></label><label>Durée estimée (minutes)<input required type="number" min="1" value={workout.duration} onChange={(e) => update({ duration: Number(e.target.value) })} /></label>
        {workout.exercises.map((exercise, index) => <fieldset className="training-exercise" key={exercise.id}><legend>Exercice {index + 1}</legend><div className="training-actions"><button type="button" className="secondary" disabled={index === 0} aria-label="Monter l’exercice" onClick={() => { const next = [...workout.exercises]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; update({ exercises: next }); }}>↑</button><button type="button" className="secondary" disabled={index === workout.exercises.length - 1} aria-label="Descendre l’exercice" onClick={() => { const next = [...workout.exercises]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; update({ exercises: next }); }}>↓</button><button type="button" className="danger-outline" aria-label={`Supprimer ${exercise.name || 'cet exercice'}`} onClick={async () => { if (await confirmAction('Retirer cet exercice de la séance ?', 'Retirer')) update({ exercises: workout.exercises.filter((e) => e.id !== exercise.id) }); }}><X size={17} /></button></div>
          <div className="training-exercise-fields">{([{ key: 'name', label: 'Exercice', type: 'text' }, { key: 'sets', label: 'Séries', type: 'number' }, { key: 'reps', label: 'Répétitions', type: 'text' }, { key: 'load', label: 'Charge cible', type: 'text' }, { key: 'rest', label: 'Repos (secondes)', type: 'number' }, { key: 'notes', label: 'Consignes / tempo', type: 'text' }] as const).map(({ key, label, type }) => <label key={key}>{label}<input required={key !== 'load' && key !== 'notes'} type={type} min={key === 'sets' ? 1 : 0} value={exercise[key] ?? ''} onChange={(e) => update({ exercises: workout.exercises.map((line) => line.id === exercise.id ? { ...line, [key]: type === 'number' ? Number(e.target.value) : e.target.value } : line) })} /></label>)}</div>
        <RpeTarget exercise={exercise} onChange={targetRpe=>update({exercises:workout.exercises.map(line=>line.id===exercise.id?{...line,targetRpe}:line)})}/>
        </fieldset>)}
        <button className="secondary" type="button" onClick={() => update({ exercises: [...workout.exercises, { id: crypto.randomUUID(), name: '', sets: 1, reps: '10', load: '', rest: 90, muscle: '', done: 0 }] })}><Plus size={17} />Ajouter un exercice</button>
      </>}
      <button className="primary" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer les modifications'}</button>{dirty && <small role="status">Modifications non enregistrées</small>}
    </form>}
  </section>;
}
