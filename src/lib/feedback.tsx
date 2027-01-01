import { toast } from 'react-toastify';
import { accountError } from './accountError';

export const notify = (message: string) => { toast(message); };
export function reportError(error: unknown) {
  const code = (error as { code?: string })?.code;
  const name = (error as { name?: string })?.name;
  toast.error(name === 'NotAllowedError' || name === 'PermissionDeniedError'
    ? 'Vérifiez les autorisations de la caméra et du micro pour Repflow.'
    : code === 'permission-denied'
    ? 'Accès refusé par votre profil ou votre relation coach-client. Reconnectez-vous puis réessayez.'
    : name === "FirebaseError" || code?.startsWith("auth/") || (error instanceof Error && /firebase/i.test(error.message))
    ? accountError(error, "Impossible de terminer cette action. Réessayez dans un instant.")
    : error instanceof Error ? error.message : 'Impossible de terminer cette action. Réessayez.');
}

type Field = { name: string; label: string; value?: string; type?: string; optional?: boolean };
export function askFields(title: string, fields: Field[], action = 'Enregistrer'): Promise<Record<string, string> | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: Record<string, string> | null) => { if (!settled) { settled = true; resolve(value); } };
    const id = toast(({ closeToast }) => <form className="feedback-form" onSubmit={(event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
      if (fields.some((field) => !field.optional && !data[field.name]?.trim())) return;
      finish(data); closeToast();
    }}>
      <b>{title}</b>
      {fields.map((field, index) => <label key={field.name}>{field.label}<input autoFocus={index === 0} name={field.name} type={field.type ?? 'text'} defaultValue={field.value ?? ''} required={!field.optional} maxLength={field.type === 'date' ? undefined : 200} /></label>)}
      <div className="training-actions"><button type="button" className="secondary" onClick={() => { finish(null); toast.dismiss(id); }}>Annuler</button><button type="submit" className="primary">{action}</button></div>
    </form>, { autoClose: false, closeOnClick: false, draggable: false, role: 'dialog', onClose: () => finish(null) });
  });
}

export function confirmAction(message: string, action = 'Confirmer'): Promise<boolean> {
  return askFields(message, [], action).then(Boolean);
}
