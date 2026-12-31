import { upperBound } from "./lib/packageLabel";
import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Apple,
  ArrowLeft,
  Check,
  Heart,
  ScanBarcode,
  Target,
  X,
} from "lucide-react";
import type {
  FoodSearchResult,
  MealType,
  NutritionGoals,
  NutritionProfile,
} from "./lib/nutrition";
import "./ProductCard.css";

export const meals: Array<{ id: MealType; label: string }> = [
  { id: "breakfast", label: "Petit-déjeuner" },
  { id: "lunch", label: "Déjeuner" },
  { id: "dinner", label: "Dîner" },
  { id: "snack", label: "Collations" },
];
export function suggestedMeal(): MealType {
  const hour = new Date().getHours();
  return hour < 5
    ? "snack"
    : hour < 11
      ? "breakfast"
      : hour < 15
        ? "lunch"
        : hour < 18
          ? "snack"
          : "dinner";
}
const labels = {
  loss: "Perte de poids",
  maintain: "Maintien",
  gain: "Prise de masse",
  muscle_gain: "Prise de muscle",
  performance:"Performance",
};
const number = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
const fmt = (n: number) => number.format(n);
export type Portion = NutritionGoals & {
  name: string;
  quantity: number;
  fatUpperBound?: boolean;
};
function advice(
  goal: NutritionProfile["goal"] | undefined,
  portion: Portion,
  goals: NutritionGoals,
  totals: NutritionGoals,
) {
  const energy = Math.round(portion.calories);
  if (!goal)
    return "Ajustez la quantité à ce que vous mangez. Renseignez votre objectif dans Profil pour un conseil personnalisé.";
  if (goal === "muscle_gain") {
    const left = Math.round(goals.protein - totals.protein - portion.protein);
    return (
      `Cette portion apporte ${fmt(portion.protein)} g de protéines. ` +
      (goals.protein <= 0
        ? "Comparez les apports de vos portions."
        : left > 0
          ? `Avec cet ajout, il resterait ${left} g pour atteindre votre objectif du jour.`
          : "Avec cet ajout, votre objectif du jour serait atteint.")
    );
  }
  if (!goals.calories)
    return "Définissez une cible de calories dans Objectifs pour situer cette portion dans votre journée.";
  const share = Math.round((100 * portion.calories) / goals.calories);
  if (goal === "loss")
    return `Cette portion représente ${share} % de votre cible du jour. Essayez une autre quantité pour voir son effet sur votre total.`;
  if (goal === "gain")
    return `Cette portion ajoute ${energy} kcal et ${fmt(portion.protein)} g de protéines. Pour prévoir une deuxième portion, doublez la quantité et vérifiez le total.`;
  return `Avec cette portion, votre journée totaliserait ${fmt(Math.round(totals.calories + portion.calories))} kcal sur ${fmt(goals.calories)} prévues. Pensez à inclure les accompagnements.`;
}
type Props = {
  food: FoodSearchResult;
  goals: NutritionGoals;
  totals: NutritionGoals;
  fatBounded: boolean;
  profile: NutritionProfile | null;
  initialMeal: MealType;
  date: string;
  favorite: boolean;
  busy: boolean;
  onScan: () => void;
  onFavorite: (portion: Portion) => Promise<void>;
  onSave: (portion: Portion, meal: MealType) => void;
};
export function ProductCard({
  food,
  profile,
  goals,
  totals,
  fatBounded,
  date,
  initialMeal,
  favorite,
  busy,
  onScan,
  onSave,
  onFavorite,
}: Props) {
  const [choosing, setChoosing] = useState(false);
  const [meal, setMeal] = useState(initialMeal);
  const [failed, setFailed] = useState(false);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const serving = Number(
    food.servingSize?.match(/(\d+(?:[.,]\d+)?)\s*g\b/i)?.[1]?.replace(",", "."),
  );
  const [amount, setAmount] = useState(String(serving || 100));
  const quantity = Number(amount.replace(",", "."));
  const valid = Number.isFinite(quantity) && quantity > 0 && quantity <= 100000;
  const scale = (value: number) =>
    valid && Number.isFinite(value) ? Math.round(value * quantity) / 100 : 0;
  const base = food.per100g;
  const portion = {
    quantity,
    name: [food.name, food.brand].filter(Boolean).join(" · "),
    calories: scale(base.calories),
    protein: scale(base.protein),
    carbs: scale(base.carbs),
    fat:
      food.labelLimits && valid
        ? (food.labelLimits.fat * quantity) / 100
        : scale(base.fat),
    fatUpperBound: !!food.labelLimits,
  };
  const goal =
    profile && (profile.weightKg || profile.goal !== "maintain")
      ? profile.goal
      : undefined;
  const grade = food.nutriScore?.toUpperCase();
  return (
    <>
      <div className="pc-top">
        {choosing ? (
          <button
            aria-label="Retour au produit"
            data-repflow-back=""
            disabled={busy}
            onClick={() => setChoosing(false)}
          >
            <ArrowLeft />
          </button>
        ) : (
          <span>FICHE PRODUIT</span>
        )}
        {!choosing && (
          <button
            aria-label="Favori"
            aria-pressed={favorite}
            disabled={!valid || favoriteBusy}
            onClick={async () => {
              setFavoriteBusy(true);
              try {
                await onFavorite(portion);
              } finally {
                setFavoriteBusy(false);
              }
            }}
          >
            <Heart fill={favorite ? "currentColor" : "none"} />
          </button>
        )}
        <Dialog.Close
          data-repflow-back={choosing ? undefined : ""}
          disabled={busy}
          aria-label="Fermer"
        >
          <X />
        </Dialog.Close>
      </div>
      <div className="pc-product">
        {food.imageUrl && !failed ? (
          <img src={food.imageUrl} alt="" onError={() => setFailed(true)} />
        ) : (
          <span>
            <Apple />
          </span>
        )}
        <div>
          <Dialog.Title>
            {choosing ? "Ajouter au journal" : food.name}
          </Dialog.Title>
          <Dialog.Description>
            {choosing
              ? `${food.name} · ${fmt(quantity)} g · ${Math.round(portion.calories)} kcal`
              : food.brand || "Open Food Facts"}
          </Dialog.Description>
          {!choosing && /^[ABCDE]$/.test(grade) && (
            <span
              className={"nutriscore-badge nutriscore-" + grade.toLowerCase()}
            >
              Nutri-Score {grade}
            </span>
          )}
        </div>
      </div>
      {choosing ? (
        <div className="pc-meals">
          <strong>
            {new Date(date + "T12:00:00").toLocaleDateString("fr-FR", {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </strong>
          {meals.map((item) => (
            <button
              key={item.id}
              aria-pressed={meal === item.id}
              onClick={() => setMeal(item.id)}
            >
              {item.label}
              {meal === item.id && <Check />}
            </button>
          ))}
          <button
            className="pc-primary"
            disabled={busy || !valid}
            onClick={() => onSave(portion, meal)}
          >
            {busy ? "Ajout en cours…" : "Confirmer l’ajout"}
          </button>
        </div>
      ) : (
        <>
          <div className="pc-projection">Objectifs du jour après ajout</div>
          <div className="pc-values">
            {(
              [
                ["calories", "kcal", "#60ce82"],
                ["protein", "Protéines (g)", "#ff815f"],
                ["carbs", "Glucides (g)", "#9982f6"],
                ["fat", "Lipides (g)", "#f5b52d"],
              ] as const
            ).map(([key, label, color]) => {
              const target = goals[key];
              const consumed = totals[key];
              const amount = portion[key];
              const bounded = key === "fat" && !!food.labelLimits;
              const approximate = bounded || (key === "fat" && fatBounded);
              const before =
                target > 0 ? Math.min(100, (100 * consumed) / target) : 0;
              const projected =
                target > 0 && valid
                  ? (100 * (consumed + amount)) / target
                  : null;
              const added =
                projected === null
                  ? 0
                  : Math.max(0, Math.min(100, projected) - before);
              const value = bounded
                ? upperBound(amount)
                : fmt(key === "calories" ? Math.round(amount) : amount);
              const percent =
                projected === null
                  ? "—"
                  : (approximate
                      ? upperBound(Math.ceil(projected * 10) / 10)
                      : fmt(Math.round(projected * 10) / 10)) + " %";
              return (
                <span key={key}>
                  <b>
                    <svg viewBox="0 0 64 64" aria-hidden="true">
                      <circle cx="32" cy="32" r="29" stroke="#e6ede8" />
                      <circle
                        cx="32"
                        cy="32"
                        r="29"
                        stroke="#173d34"
                        pathLength="100"
                        strokeDasharray={before + " 100"}
                      />
                      <circle
                        cx="32"
                        cy="32"
                        r="29"
                        stroke={color}
                        pathLength="100"
                        strokeDashoffset={-before}
                        strokeDasharray={added + " 100"}
                      />
                    </svg>
                    {valid ? value : "—"}
                  </b>
                  {label}
                  <strong>{percent}</strong>
                </span>
              );
            })}
          </div>
          <div className="pc-legend">
            <span>Déjà pris</span>
            <span>Cette portion</span>
            <span>Restant</span>
          </div>
          <div className="pc-fiber">
            <span>Fibres alimentaires</span>
            <strong>
              {valid && Number.isFinite(base.fiber)
                ? (food.labelLimits
                    ? upperBound((food.labelLimits.fiber * quantity) / 100)
                    : fmt(scale(base.fiber))) + " g"
                : "—"}
            </strong>
          </div>

          <div className="pc-portion">
            <button
              aria-pressed={quantity === 100}
              onClick={() => setAmount("100")}
            >
              100 g
            </button>
            {serving > 0 && serving !== 100 && (
              <button
                aria-pressed={quantity === serving}
                onClick={() => setAmount(String(serving))}
              >
                1 portion · {fmt(serving)} g
              </button>
            )}
            <label>
              <input
                aria-label="Quantité en grammes"
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  if (/^\d*([.,]\d{0,2})?$/.test(e.target.value))
                    setAmount(e.target.value);
                }}
                onFocus={(e) => e.target.select()}
              />
              g
            </label>
          </div>
          <div className="pc-tip" aria-live="polite">
            <b>
              <Target />
              {goal ? labels[goal] : "Conseil Repflow"}
            </b>
            {valid
              ? advice(goal, portion, goals, totals)
              : "Indiquez une quantité entre 0,01 et 100 000 g."}
          </div>
          <details>
            <summary>Détails nutritionnels</summary>
            {(
              [
                ["Sucres", base.sugars],
                ["Graisses saturées", base.saturatedFat],

                ["Sel", base.salt],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                {label}
                <b>
                  {valid && Number.isFinite(value)
                    ? fmt(scale(value)) + " g"
                    : "—"}
                </b>
              </div>
            ))}
            <small>
              Valeurs pour la portion choisie. Conseil indicatif, sans avis
              médical.
            </small>
          </details>
          <button
            className="pc-primary"
            disabled={!valid}
            onClick={() => setChoosing(true)}
          >
            Ajouter à un repas
          </button>
          <button className="pc-scan" onClick={onScan}>
            <ScanBarcode />
            Scanner un autre produit
          </button>
          <small>
            {food.labelLimits && "Valeurs de l’étiquette du pot Délisse · "}Open
            Food Facts · ODbL
          </small>
        </>
      )}
    </>
  );
}
