import { useEffect, useState } from "react";
import { Check, ChevronLeft, ArrowRight } from "lucide-react";
import {
  doc,
  getDoc,
  writeBatch,
  serverTimestamp,
  deleteField,
} from "firebase/firestore";
import { firestore } from "./lib/firebase";
import {
  calculateNutritionGoals,
  defaultNutritionProfile,
  type NutritionProfile,
} from "./lib/nutrition";
import "./personal-setup.css";

const goals = {
  loss: "Perdre du poids",
  maintain: "Maintenir mon poids",
  muscle_gain: "Prendre du muscle",
  gain: "Prendre de la masse",
  performance: "Améliorer mes performances",
};
const activities = {
  sedentary: "Peu actif",
  light: "Légèrement actif",
  moderate: "Actif",
  active: "Très actif",
  very_active: "Activité physique intense",
};
const diets = {
  omnivore: "Omnivore",
  vegetarian: "Végétarienne",
  vegan: "Végane",
  pescatarian: "Pescétarienne",
};
const sports = [
  "Musculation",
  "Calisthenics",
  "Street lifting",
  "Entraînement à domicile",
  "Cardio",
  "Mobilité",
];
const titles = [
  "Votre profil physique",
  "Votre objectif",
  "Votre niveau",
  "Votre entraînement",
  "Votre alimentation",
  "Votre bilan",
];
const coachTitles = [
  "Vos spécialités",
  "Votre accompagnement",
  "Votre profil coach",
];
type Training = {
  level: string;
  sports: string[];
  sessions: number;
  coaching: string;
};
const blank: Training = { level: "", sports: [], sessions: 3, coaching: "" };
type Data = { nutrition: NutritionProfile; training: Training; step: number };
type Props = { uid: string; coach: boolean; onClose: () => void };

export function PersonalSetup({ uid, coach, onClose }: Props) {
  const [data, setData] = useState<Data>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    getDoc(doc(firestore, "profiles", uid))
      .then((snapshot) => {
        if (!active) return;
        const profile = snapshot.data();
        const draft = coach ? profile?.coach_setup_draft : profile?.setup_draft;
        setData({
          nutrition: {
            ...defaultNutritionProfile,
            ...profile?.nutrition_profile,
            ...draft?.nutrition,
          },
          training: {
            ...blank,
            ...(coach
              ? profile?.coach_preferences
              : profile?.training_preferences),
            ...draft?.training,
          },
          step: draft?.step ?? 0,
        });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [uid, coach, retry]);
  return (
    <main className="personal-setup">
      <div className="setup-shell">
        <header>
          <strong>RepFlow</strong>
          <span>{coach ? "Espace coach" : "Mon programme"}</span>
        </header>
        {data ? (
          <SetupForm initial={data} uid={uid} coach={coach} onClose={onClose} />
        ) : failed ? (
          <section role="alert">
            Impossible de charger votre profil.
            <button
              className="primary"
              onClick={() => {
                setFailed(false);
                setRetry((n) => n + 1);
              }}
            >
              Réessayer
            </button>
            <button className="secondary" onClick={onClose}>
              Fermer
            </button>
          </section>
        ) : (
          <p role="status">Chargement du profil…</p>
        )}
      </div>
    </main>
  );
}

export function SetupForm({
  initial,
  uid,
  coach,
  onClose,
}: Props & { initial: Data }) {
  const [n, setN] = useState(initial.nutrition);
  const [t, setT] = useState(initial.training);
  const [step, setStep] = useState(initial.step);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const titlesList = coach ? coachTitles : titles;
  const last = step === titlesList.length - 1;
  const result = calculateNutritionGoals(n);
  const patch = (values: Partial<NutritionProfile>) =>
    setN({ ...n, ...values });
  async function save(later = false) {
    if (busy) return;
    setError("");
    if (!later) {
      if (!coach && !result) {
        setStep(0);
        setError(
          "Vérifiez votre date de naissance, votre sexe, votre taille et votre poids. Le calcul est disponible de 16 à 100 ans.",
        );
        return;
      }
      if ((coach || step >= 3) && !t.sports.length) {
        setStep(coach ? 0 : 3);
        setError("Choisissez au moins une pratique.");
        return;
      }
      if (!coach && step === 2 && !t.level) {
        setError("Sélectionnez votre niveau.");
        return;
      }
      if (coach && step === 1 && !t.coaching) {
        setError("Sélectionnez un mode d’accompagnement.");
        return;
      }
    }
    setBusy(true);
    try {
      const batch = writeBatch(firestore);
      const draftKey = coach ? "coach_setup_draft" : "setup_draft";
      const done = last && !later;
      const values = done
        ? coach
          ? { coach_preferences: t }
          : { training_preferences: t, nutrition_profile: n }
        : {};
      batch.set(
        doc(firestore, "profiles", uid),
        {
          ...values,
          setup_status: done ? "complete" : later ? "later" : "started",
          [draftKey]: done
            ? deleteField()
            : {
                step: later ? step : step + 1,
                training: t,
                ...(coach ? {} : { nutrition: n }),
              },
          updated_at: serverTimestamp(),
        },
        { merge: true },
      );
      if (done && !coach && result)
        batch.set(
          doc(firestore, "nutrition_goals", uid),
          { ...result, user_id: uid, updated_at: serverTimestamp() },
          { merge: true },
        );
      await batch.commit();
      if (done || later) onClose();
      else setStep(step + 1);
    } catch {
      setError(
        "Enregistrement impossible. Vérifiez votre connexion puis réessayez.",
      );
    } finally {
      setBusy(false);
    }
  }
  const choice = (label: string, selected: boolean, action: () => void) => (
    <button
      type="button"
      className="setup-choice"
      key={label}
      aria-pressed={selected}
      onClick={() => {
        setError("");
        action();
      }}
    >
      {label}
      {selected && <Check size={18} />}
    </button>
  );
  const options = (values: Record<string, string>) =>
    Object.entries(values).map(([k, v]) => (
      <option key={k} value={k}>
        {v}
      </option>
    ));
  const disciplines = (
    <fieldset>
      <legend>
        {coach ? "Quelles disciplines encadrez-vous ?" : "Vos pratiques"}
      </legend>
      <div className="setup-sports">
        {sports.map((s) =>
          choice(s, t.sports.includes(s), () =>
            setT({
              ...t,
              sports: t.sports.includes(s)
                ? t.sports.filter((v) => v !== s)
                : [...t.sports, s],
            }),
          ),
        )}
      </div>
    </fieldset>
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="setup-progress">
        <span>
          Étape {step + 1} sur {titlesList.length}
        </span>
        <progress max={titlesList.length} value={step + 1} />
      </div>
      <h1
        key={step}
        tabIndex={-1}
        ref={(node) => {
          if (node && document.activeElement === document.body) node.focus();
        }}
      >
        {titlesList[step]}
      </h1>
      <fieldset disabled={busy} className="setup-fields" key={"fields" + step}>
        {coach ? (
          step === 0 ? (
            disciplines
          ) : step === 1 ? (
            ["En salle", "À distance", "En salle et à distance"].map((c) =>
              choice(c, c === t.coaching, () => setT({ ...t, coaching: c })),
            )
          ) : (
            <>
              <strong>{t.coaching}</strong>
              <p>{t.sports.join(" · ")}</p>
            </>
          )
        ) : (
          <>
            {step === 0 && (
              <>
                <p>
                  Ces informations servent à estimer vos besoins nutritionnels.
                </p>
                <label>
                  Date de naissance
                  <input
                    type="date"
                    required
                    value={n.birthDate}
                    onChange={(e) => patch({ birthDate: e.target.value })}
                  />
                </label>
                <label>
                  Sexe biologique
                  <select
                    required
                    value={n.biologicalSex}
                    onChange={(e) =>
                      patch({
                        biologicalSex: e.target
                          .value as NutritionProfile["biologicalSex"],
                      })
                    }
                  >
                    <option value="">Choisir</option>
                    <option value="female">Femme</option>
                    <option value="male">Homme</option>
                  </select>
                </label>
                <div className="setup-pair">
                  <label>
                    Taille (cm)
                    <input
                      type="number"
                      inputMode="decimal"
                      min="100"
                      max="250"
                      step="0.1"
                      required
                      value={n.heightCm || ""}
                      onChange={(e) =>
                        patch({ heightCm: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label>
                    Poids (kg)
                    <input
                      type="number"
                      inputMode="decimal"
                      min="30"
                      max="400"
                      step="0.1"
                      required
                      value={n.weightKg || ""}
                      onChange={(e) =>
                        patch({ weightKg: Number(e.target.value) })
                      }
                    />
                  </label>
                </div>
              </>
            )}
            {step === 1 && (
              <>
                {Object.entries(goals).map(([k, label]) =>
                  choice(label, k === n.goal, () =>
                    patch({ goal: k as NutritionProfile["goal"] }),
                  ),
                )}
                {n.goal === "performance" && (
                  <p>Le calcul utilise les calories de maintien.</p>
                )}
              </>
            )}
            {step === 2 &&
              ["Débutant", "Intermédiaire", "Avancé"].map((v) =>
                choice(v, v === t.level, () => setT({ ...t, level: v })),
              )}
            {step === 3 && (
              <>
                {disciplines}
                <label>
                  Séances par semaine
                  <select
                    value={t.sessions}
                    onChange={(e) =>
                      setT({ ...t, sessions: Number(e.target.value) })
                    }
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Activité quotidienne
                  <select
                    value={n.activityLevel}
                    onChange={(e) =>
                      patch({
                        activityLevel: e.target
                          .value as NutritionProfile["activityLevel"],
                      })
                    }
                  >
                    {options(activities)}
                  </select>
                </label>
              </>
            )}
            {step === 4 && (
              <>
                <label>
                  Alimentation
                  <select
                    value={n.diet}
                    onChange={(e) =>
                      patch({
                        diet: e.target.value as NutritionProfile["diet"],
                      })
                    }
                  >
                    {options(diets)}
                  </select>
                </label>
                <label>
                  Allergies, intolérances et aliments exclus (facultatif)
                  <input
                    value={n.exclusions}
                    placeholder="Ex. arachides, lactose"
                    maxLength={500}
                    onChange={(e) => patch({ exclusions: e.target.value })}
                  />
                </label>
              </>
            )}
            {last && result && (
              <>
                <strong>{goals[n.goal]}</strong>
                <div className="setup-totals">
                  <b>
                    {result.calories} kcal <small>/ jour</small>
                  </b>
                  <div>
                    {[
                      ["Protéines", result.protein],
                      ["Glucides", result.carbs],
                      ["Lipides", result.fat],
                    ].map(([label, v]) => (
                      <span key={label}>
                        {label}
                        <strong>{v} g</strong>
                      </span>
                    ))}
                  </div>
                </div>
                <p>
                  {t.level} · {t.sessions} séance{t.sessions > 1 ? "s" : ""} par
                  semaine
                  <br />
                  {t.sports.join(" · ")}
                </p>
                <p>
                  {activities[n.activityLevel]} · {diets[n.diet]}
                  {n.exclusions && " · " + n.exclusions}
                </p>
                <small>
                  Ces estimations remplaceront vos objectifs nutritionnels
                  actuels à la validation. Vous pourrez les modifier dans votre
                  profil.
                </small>
              </>
            )}
          </>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <footer>
        {step > 0 && (
          <button
            type="button"
            aria-label="Précédent"
            data-repflow-back
            className="secondary"
            disabled={busy}
            onClick={() => {
              setError("");
              setStep(step - 1);
            }}
          >
            <ChevronLeft size={18} />
            Précédent
          </button>
        )}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? "Enregistrement…" : last ? "Valider" : "Continuer"}
          <ArrowRight size={17} />
        </button>
      </footer>
      <button
        type="button"
        className="setup-later"
        data-repflow-back={step === 0 ? true : undefined}
        disabled={busy}
        onClick={() => void save(true)}
      >
        Compléter plus tard
      </button>
    </form>
  );
}
