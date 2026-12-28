import { useState, type FormEvent } from "react";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { firebaseAuth, firebaseFunctions } from "./lib/firebase";

const contact = import.meta.env.VITE_SUPPORT_EMAIL?.trim() || "repflowapp@hotmail.com";
const publisher = import.meta.env.VITE_PUBLISHER_NAME?.trim() || "Jefferson ABALO";
const titles = {
  confidentialite: "Politique de confidentialité",
  cgu: "Conditions générales d’utilisation",
  assistance: "Assistance",
  donnees: "Supprimer des données sans fermer mon compte Repflow",
  suppression: "Supprimer mon compte Repflow",
};

function DeleteForm() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [done, setDone] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    if (data.get("confirmation") !== "SUPPRIMER") return;
    setBusy(true);
    setStatus("Vérification en cours…");
    let signedIn = false;
    try {
      await signInWithEmailAndPassword(
        firebaseAuth,
        String(data.get("email")).trim(),
        String(data.get("password")),
      );
      signedIn = true;
      setStatus("Suppression en cours…");
      await httpsCallable(firebaseFunctions, "deleteAccount", {
        timeout: 540000,
      })({});
      setDone(true);
      setStatus("Votre compte Repflow a été supprimé.");
    } catch {
      setStatus(
        signedIn
          ? "Suppression non confirmée. Réessayez ou contactez l’assistance."
          : "Connexion impossible. Vérifiez vos identifiants.",
      );
    } finally {
      if (signedIn) await signOut(firebaseAuth).catch(() => undefined);
      form.reset();
      setBusy(false);
    }
  }
  return (
    <>
      <p>
        Vous pouvez supprimer votre compte ici sans installer l’application.
        Utilisez vos identifiants Repflow et saisissez SUPPRIMER pour confirmer.
      </p>
      <p>
        <strong>Cette opération est irréversible.</strong> Elle supprime votre
        accès, vos profils, programmes, séances, données nutritionnelles,
        relations, publications, conversations partagées et fichiers envoyés.
        Les copies enregistrées par d’autres personnes peuvent subsister.
      </p>
      {!done && (
        <form onSubmit={submit}>
          <label>
            Adresse e-mail
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            Mot de passe
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <label>
            Confirmation
            <input
              name="confirmation"
              pattern="SUPPRIMER"
              autoComplete="off"
              required
            />
          </label>
          <button disabled={busy}>Supprimer définitivement mon compte</button>
        </form>
      )}
      <p role="status">{status}</p>
      <a href="?page=assistance">Besoin d’aide pour retrouver votre accès ?</a>
    </>
  );
}

function Legal({ page }: { page: keyof typeof titles }) {
  return (
    <div className="repflow-info">
      <style>{`
      .repflow-info{position:fixed;inset:0;overflow:auto;background:#fafbf8;color:#173d34;padding:calc(24px + env(safe-area-inset-top)) 22px calc(32px + env(safe-area-inset-bottom));line-height:1.6}
      .repflow-info article{max-width:680px;margin:auto;overflow-wrap:anywhere}
      .repflow-info h1{font-size:clamp(26px,5vw,38px);line-height:1.15;margin:32px 0}
      .repflow-info h2{font-size:20px;margin-top:24px}
      .repflow-info a,.legal a{color:inherit;text-decoration:underline}
      .repflow-info input{display:block;width:100%;margin:5px 0 16px;padding:12px;background:white;color:#173d34;border:1px solid #79988a;border-radius:10px;font-size:16px}
      .repflow-info button{background:#952b36;color:white;padding:14px;border-radius:12px}
      .repflow-info footer{border-top:1px solid #ccd9d1;margin-top:32px;padding-top:16px}
    `}</style>
      <article>
        <a href="./">← Retour à Repflow</a>
        <h1>{titles[page]}</h1>
        {page === "suppression" && <DeleteForm />}
        {page === "donnees" && (
          <>
            <p>
              Vous pouvez supprimer une entrée de votre journal alimentaire ou
              retirer un aliment de vos favoris. Votre compte reste actif.
            </p>
            <h2>Demander une suppression par e-mail</h2>
            <ol>
              <li>Écrivez à <strong>{contact}</strong> depuis l’adresse associée à votre compte Repflow.</li>
              <li>Indiquez les données à supprimer et, si nécessaire, les dates concernées. Précisez si vous souhaitez effacer tout votre journal ou uniquement certaines entrées.</li>
              <li>Envoyez le message sans mot de passe ni document médical. L’assistance pourra vous demander de confirmer votre identité avant de traiter la demande.</li>
            </ol>
            <p>
              <a className="data-request" href={`mailto:${contact}?subject=${encodeURIComponent("Repflow – Suppression de données sans fermeture du compte")}&body=${encodeURIComponent("Bonjour,\nJe souhaite conserver mon compte Repflow et supprimer les données suivantes :\n\nPériode concernée :\n")}`}>
                Préparer ma demande par e-mail
              </a>
            </p>
            <h2>Supprimer directement dans Repflow</h2>
            <p>
              Dans « Nutrition », ouvrez le jour concerné et touchez la corbeille
              à côté de l’aliment. Répétez cette action pour chaque entrée à retirer.
              Pour retirer un favori, désélectionnez son étoile.
            </p>
            <h2>Données supprimées et conservées</h2>
            <p>
              Supprimer une entrée efface l’enregistrement du repas concerné,
              y compris la quantité et les valeurs nutritionnelles associées.
              Retirer un favori supprime uniquement son inscription dans vos favoris.
              Ces deux actions sont indépendantes.
            </p>
            <p>
              Votre profil, vos identifiants, vos objectifs, vos séances,
              vos messages et les éléments non concernés restent associés à
              votre compte jusqu’à leur suppression.
            </p>
            <h2>Durée de conservation supplémentaire</h2>
            <p>
              Une fois la suppression effectuée, les entrées supprimées ne
              figurent plus dans la base active. Firestore conserve un historique
              technique des versions pendant une heure. Aucune sauvegarde
              planifiée de cette base n’est configurée. Cette durée concerne les
              entrées et favoris, pas les échanges par e-mail avec l’assistance.
            </p>
          </>
        )}
        {page === "assistance" && (
          <>
            <h2>Connexion et compte</h2>
            <p>
              Vérifiez votre adresse e-mail et votre connexion Internet. Pour
              signaler un problème, précisez votre appareil, sa version et les
              étapes suivies. Ne communiquez jamais votre mot de passe.
            </p>
            <h2>Caméra et microphone</h2>
            <p>
              Dans les réglages de votre appareil, ouvrez les autorisations de
              Repflow pour activer la caméra ou le microphone.
            </p>
            <h2>Signaler un abus</h2>
            <p>
              Utilisez « Signaler » sur la publication ou le message concerné.
              Vous pouvez aussi bloquer le membre.
            </p>
          </>
        )}
        {page === "cgu" && (
          <>
            <p>
              Repflow permet d’organiser des entraînements, de suivre son
              alimentation et d’échanger avec des coachs et des membres. Gardez
              vos identifiants confidentiels et utilisez uniquement votre
              compte.
            </p>
            <h2>Entraînement et nutrition</h2>
            <p>
              Les programmes, estimations nutritionnelles et suggestions
              automatiques sont indicatifs. Vérifiez les données importées et
              adaptez les exercices à vos capacités. Repflow ne fournit pas de
              diagnostic médical.
            </p>
            <h2>Communauté</h2>
            <p>
              Publiez uniquement des contenus que vous avez le droit de
              partager. Le harcèlement, les menaces, la haine, les contenus
              sexuels explicites, le spam et la divulgation de données privées
              sont interdits. Obtenez l’accord des personnes avant de partager
              leurs images ou messages.
            </p>
            <p>
              Les contenus signalés peuvent être retirés et les comptes
              concernés suspendus. Vous pouvez signaler un abus depuis le
              contenu concerné ou contacter l’assistance.
            </p>
            <p>
              Vous pouvez quitter le service à tout moment en supprimant votre
              compte.
            </p>
          </>
        )}
        {page === "confidentialite" && (
          <>
            <p>
              Repflow utilise votre adresse e-mail, votre identifiant et votre
              profil pour vous connecter et synchroniser votre compte.
            </p>
            <h2>Sport, nutrition et coaching</h2>
            <p>
              Les programmes, performances, objectifs et repas saisis servent à
              établir votre suivi. Les fonctions de coaching permettent de
              partager des informations avec le coach ou le client associé.
            </p>
            <h2>Communauté et appareils</h2>
            <p>
              Les membres peuvent voir votre profil public, vos publications,
              recettes et commentaires. Vos correspondants reçoivent les
              messages et pièces jointes que vous envoyez. Les signalements
              servent à la modération.
            </p>
            <p>
              La caméra sert au scan et aux appels, le micro aux appels et
              messages vocaux, et les photos aux partages et avatars. Vous
              pouvez gérer ces accès et les notifications dans les réglages de
              l’appareil.
            </p>
            <h2>Services utilisés</h2>
            <p>
              Google Firebase assure la connexion, la base de données, le
              stockage et les notifications. Firebase Analytics peut recueillir
              des identifiants et événements d’utilisation. L’appareil conserve
              aussi des préférences et des séances en cours.
            </p>
            <p>
              Lors d’un import assisté par IA, Repflow transmet à OpenAI le
              texte extrait et, le cas échéant, des exemples de corrections
              antérieures pour structurer le programme. Retirez les informations
              personnelles inutiles avant l’import.
            </p>
            <h2>Conservation et demandes</h2>
            <p>
              Les données du compte sont conservées pendant son utilisation.
              Vous pouvez modifier votre profil, demander l’accès à vos données
              ou leur rectification auprès de l’assistance et{" "}
              <a href="?page=suppression">supprimer votre compte</a>. Les copies
              réalisées par des tiers et les fichiers envoyés par vos contacts
              peuvent subsister.
            </p>
          </>
        )}
        <footer>
          <p>
            Repflow est édité par {publisher}.<br />
            <a href={"mailto:" + contact}>{contact}</a>
          </p>
          {Object.entries(titles)
            .filter(([id]) => id !== page)
            .map(([id, title]) => (
              <div key={id}>
                <a href={"?page=" + id}>{title}</a>
              </div>
            ))}
        </footer>
      </article>
    </div>
  );
}

const page = new URLSearchParams(location.search).get("page");
export const legalPage =
  page && Object.keys(titles).includes(page) ? (
    <Legal page={page as keyof typeof titles} />
  ) : null;
