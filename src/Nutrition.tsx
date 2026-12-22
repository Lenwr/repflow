import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Apple,
  Camera,
  ChefHat,
  CircleCheck,
  ChevronLeft,
  ChevronRight,
  Plus,
  ScanBarcode,
  Search,
  Settings2,
  Star,
  Target,
  TriangleAlert,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import { firebaseAuth } from "./lib/firebase";
import {
  addNutritionEntry,
  defaultNutritionGoals,
  deleteNutritionEntry,
  deleteFavoriteFood,
  loadFavoriteFoods,
  loadNutritionDay,
  loadNutritionGoals,
  loadNutritionHistory,
  loadNutritionProfile,
  saveNutritionGoals,
  saveFavoriteFood,
  searchFoodFacts,
  type FoodSearchResult,
  type FavoriteFood,
  type MealType,
  type NutritionEntry,
  type NutritionGoals,
  type NutritionProfile,
} from "./lib/nutrition";
import { reportError, notify } from "./lib/feedback";
import { RecipeCatalog, type Recipe } from "./RecipeCatalog";
import { CommunityRecipes } from "./CommunityRecipes";
import type { CommunityRecipe } from "./lib/communityRecipes";
import "./nutrition.css";

const meals: Array<{ id: MealType; label: string }> = [
  { id: "breakfast", label: "Petit-déjeuner" },
  { id: "lunch", label: "Déjeuner" },
  { id: "dinner", label: "Dîner" },
  { id: "snack", label: "Collations" },
];
const mealIdeas = [
  {
    name: "Poulet, riz et légumes",
    calories: 610,
    protein: 48,
    carbs: 70,
    fat: 14,
    diets: ["omnivore"],
  },
  {
    name: "Saumon, pommes de terre et haricots verts",
    calories: 640,
    protein: 42,
    carbs: 58,
    fat: 24,
    diets: ["omnivore", "pescatarian"],
  },
  {
    name: "Omelette, pain complet et salade",
    calories: 480,
    protein: 31,
    carbs: 38,
    fat: 22,
    diets: ["omnivore", "vegetarian"],
  },
  {
    name: "Bowl tofu, quinoa et légumes",
    calories: 560,
    protein: 29,
    carbs: 72,
    fat: 18,
    diets: ["omnivore", "vegetarian", "vegan", "pescatarian"],
  },
  {
    name: "Curry de lentilles et riz",
    calories: 590,
    protein: 25,
    carbs: 96,
    fat: 12,
    diets: ["omnivore", "vegetarian", "vegan", "pescatarian"],
  },
  {
    name: "Skyr, flocons d’avoine et fruits",
    calories: 390,
    protein: 29,
    carbs: 54,
    fat: 7,
    diets: ["omnivore", "vegetarian", "pescatarian"],
  },
  {
    name: "Tartines houmous, avocat et crudités",
    calories: 430,
    protein: 14,
    carbs: 50,
    fat: 20,
    diets: ["omnivore", "vegetarian", "vegan", "pescatarian"],
  },
] as const;
const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const shiftDate = (value: string, days: number) => {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + days);
  return dateKey(date);
};

const goalLabels: Record<NutritionProfile["goal"], string> = {
  loss: "Perte de poids",
  maintain: "Maintien",
  muscle_gain: "Prise de muscle",
  gain: "Prise de masse (poids)",
};

function getProductAdvice(
  food: FoodSearchResult,
  profile: NutritionProfile | null,
) {
  const goal = profile?.goal ?? "maintain";
  const nutrition = food.per100g;
  const nutriBase: Record<string, number> = { A: 88, B: 76, C: 62, D: 45, E: 28 };
  let score = nutriBase[food.nutriScore] ?? 56;
  const positives: string[] = [];
  const cautions: string[] = [];

  if (nutrition.protein >= 10) {
    score += goal === "gain" || goal === "muscle_gain" ? 13 : 7;
    positives.push(`${Math.round(nutrition.protein)} g de protéines/100 g`);
  } else if (goal === "gain" || goal === "muscle_gain") {
    score -= 8;
    cautions.push("Peu protéiné pour votre objectif de progression musculaire");
  }
  if (nutrition.fiber >= 3) {
    score += 7;
    positives.push("Bonne source de fibres");
  }
  if (nutrition.sugars > 15) {
    score -= 10;
    cautions.push("Teneur élevée en sucres");
  }
  if (nutrition.saturatedFat > 5) {
    score -= 8;
    cautions.push("Riche en graisses saturées");
  }
  if (nutrition.salt > 1.5) {
    score -= 8;
    cautions.push("Produit salé");
  }
  if (goal === "loss") {
    if (nutrition.calories <= 180) {
      score += 10;
      positives.push("Densité calorique modérée");
    } else if (nutrition.calories > 320) {
      score -= 14;
      cautions.push("Portion à surveiller pour votre objectif");
    }
  }
  if (goal === "gain" || goal === "muscle_gain") {
    if (nutrition.calories >= 200 && nutrition.protein >= 10) {
      score += 8;
      positives.push("Énergie et protéines intéressantes pour votre objectif");
    } else if (nutrition.calories < 100) {
      cautions.push("À compléter avec une source d’énergie");
    }
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  const tone = score >= 75 ? "positive" : score >= 52 ? "moderate" : "caution";
  const verdict =
    tone === "positive"
      ? "Bon choix pour votre objectif"
      : tone === "moderate"
        ? "Compatible, à intégrer avec équilibre"
        : "À consommer occasionnellement";
  const portionAdvice =
    goal === "loss"
      ? "Respectez la portion indiquée et associez-la à des légumes ou une source de protéines."
      : goal === "gain" || goal === "muscle_gain"
        ? "Utilisez ce produit dans un repas complet avec suffisamment de protéines et de glucides."
        : "Intégrez ce produit dans une journée variée en tenant compte de votre total calorique."
  return { goal, score, tone, verdict, portionAdvice, positives, cautions };
}

function Macro({
  label,
  value,
  goal,
  unit = "g",
}: {
  label: string;
  value: number;
  goal: number;
  unit?: string;
}) {
  const percent = Math.min(100, Math.round((value / Math.max(1, goal)) * 100));
  return (
    <div className="nutrition-macro">
      <div>
        <b>{label}</b>
        <span>
          {Math.round(value)} / {goal} {unit}
        </span>
      </div>
      <i>
        <span style={{ width: `${percent}%` }} />
      </i>
    </div>
  );
}

export function Nutrition({
  initialAction,
  onActionHandled,
}: {
  initialAction?: "scanner" | "recipes" | null;
  onActionHandled?: () => void;
}) {
  const user = firebaseAuth.currentUser;
  const [date, setDate] = useState(() => dateKey(new Date()));
  const [entries, setEntries] = useState<NutritionEntry[]>([]);
  const [history, setHistory] = useState<NutritionEntry[]>([]);
  const [favorites, setFavorites] = useState<FavoriteFood[]>([]);
  const [goals, setGoals] = useState<NutritionGoals>(defaultNutritionGoals);
  const [nutritionProfile, setNutritionProfile] =
    useState<NutritionProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [recipeTab, setRecipeTab] = useState<"community" | "mine" | "favorites">("community");
  const [nutritionTab, setNutritionTab] = useState<"journal" | "recipes">(
    "journal",
  );
  const [foodQuery, setFoodQuery] = useState("");
  const [barcode, setBarcode] = useState("");
  const [foodResults, setFoodResults] = useState<FoodSearchResult[]>([]);
  const [foodSearching, setFoodSearching] = useState(false);
  const [foodMessage, setFoodMessage] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanMessage, setScanMessage] = useState("");
  const [selectedBase, setSelectedBase] = useState<
    FoodSearchResult["per100g"] | null
  >(null);
  const [selectedFood, setSelectedFood] = useState<FoodSearchResult | null>(
    null,
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [meal, setMeal] = useState<MealType>("breakfast");
  const [form, setForm] = useState({
    name: "",
    quantity: 100,
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
  });
  const refresh = async () => {
    if (!user) return;
    setLoading(true);
    try {
      setEntries(await loadNutritionDay(user.uid, date));
    } catch (error) {
      reportError(error);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (!user) return;
    void Promise.all([
      loadNutritionGoals(user.uid),
      loadNutritionHistory(user.uid),
      loadFavoriteFoods(user.uid),
      loadNutritionProfile(user.uid),
    ])
      .then(([nextGoals, nextHistory, nextFavorites, nextProfile]) => {
        setGoals(nextGoals);
        setHistory(nextHistory);
        setFavorites(nextFavorites);
        setNutritionProfile(nextProfile);
      })
      .catch(reportError);
  }, [user?.uid]);
  useEffect(() => {
    void refresh();
  }, [date, user?.uid]);
  const totals = useMemo(
    () =>
      entries.reduce(
        (sum, item) => ({
          calories: sum.calories + item.calories,
          protein: sum.protein + item.protein,
          carbs: sum.carbs + item.carbs,
          fat: sum.fat + item.fat,
        }),
        { calories: 0, protein: 0, carbs: 0, fat: 0 },
      ),
    [entries],
  );
  const remaining = Math.round(goals.calories - totals.calories);
  const suggestedMeals = useMemo(() => {
    const diet = nutritionProfile?.diet ?? "omnivore";
    const excluded = (nutritionProfile?.exclusions ?? "").toLocaleLowerCase(
      "fr",
    );
    return mealIdeas
      .filter((idea) => (idea.diets as readonly string[]).includes(diet))
      .filter(
        (idea) =>
          !excluded ||
          !excluded
            .split(/[,;]/)
            .some(
              (word) =>
                word.trim().length > 2 &&
                idea.name.toLocaleLowerCase("fr").includes(word.trim()),
            ),
      )
      .sort(
        (a, b) =>
          Math.abs(a.calories - Math.max(300, remaining)) -
          Math.abs(b.calories - Math.max(300, remaining)),
      )
      .slice(0, 3);
  }, [nutritionProfile, remaining]);
  const addMealIdea = async (idea: (typeof mealIdeas)[number]) => {
    if (!user) return;
    const hour = new Date().getHours();
    const targetMeal: MealType =
      hour < 11
        ? "breakfast"
        : hour < 15
          ? "lunch"
          : hour < 18
            ? "snack"
            : "dinner";
    try {
      await addNutritionEntry(user.uid, {
        date,
        meal: targetMeal,
        name: idea.name,
        quantity: 1,
        calories: idea.calories,
        protein: idea.protein,
        carbs: idea.carbs,
        fat: idea.fat,
      });
      await refresh();
      setHistory(await loadNutritionHistory(user.uid));
      notify("Proposition ajoutée au journal");
    } catch (error) {
      reportError(error);
    }
  };
  const addRecipe = async (recipe: Recipe) => {
    if (!user) return;
    const hour = new Date().getHours();
    const targetMeal: MealType =
      recipe.category === "breakfast"
        ? "breakfast"
        : recipe.category === "snack" || recipe.category === "dessert"
          ? "snack"
          : hour < 15
            ? "lunch"
            : "dinner";
    const nutrition = recipe.nutritionPerServing;
    await addNutritionEntry(user.uid, {
      date,
      meal: targetMeal,
      name: recipe.nativeName || recipe.name.en,
      quantity: 1,
      calories: nutrition.calories,
      protein: nutrition.protein,
      carbs: nutrition.carbs,
      fat: nutrition.fat,
    });
    await refresh();
    setHistory(await loadNutritionHistory(user.uid));
    notify("Recette ajoutée au journal");
  };
  const addCommunityRecipe = async (recipe: CommunityRecipe) => {
    if (!user) return;
    const targetMeal: MealType =
      recipe.category === "Petit-déjeuner"
        ? "breakfast"
        : recipe.category === "Collation" || recipe.category === "Dessert"
          ? "snack"
          : new Date().getHours() < 15
            ? "lunch"
            : "dinner";
    await addNutritionEntry(user.uid, {
      date,
      meal: targetMeal,
      name: recipe.title,
      quantity: 1,
      calories: recipe.calories,
      protein: recipe.protein,
      carbs: recipe.carbs,
      fat: recipe.fat,
    });
    await refresh();
    setHistory(await loadNutritionHistory(user.uid));
    notify("Recette ajoutée au journal");
  };
  const saveEntry = async () => {
    if (!user || !form.name.trim()) return;
    try {
      await addNutritionEntry(user.uid, {
        date,
        meal,
        name: form.name.trim(),
        quantity: Number(form.quantity) || 100,
        calories: Number(form.calories) || 0,
        protein: Number(form.protein) || 0,
        carbs: Number(form.carbs) || 0,
        fat: Number(form.fat) || 0,
      });
      setAddOpen(false);
      setForm({
        name: "",
        quantity: 100,
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
      });
      setSelectedBase(null);
      setSelectedFood(null);
      setBarcode("");
      await refresh();
      setHistory(await loadNutritionHistory(user.uid));
      notify("Aliment ajouté");
    } catch (error) {
      reportError(error);
    }
  };
  const remove = async (entry: NutritionEntry) => {
    if (!user) return;
    try {
      await deleteNutritionEntry(user.uid, entry);
      setEntries((items) => items.filter((item) => item.id !== entry.id));
      setHistory((items) => items.filter((item) => item.id !== entry.id));
    } catch (error) {
      reportError(error);
    }
  };
  const persistGoals = async () => {
    if (!user) return;
    try {
      await saveNutritionGoals(user.uid, goals);
      setGoalsOpen(false);
      notify("Objectifs nutritionnels enregistrés");
    } catch (error) {
      reportError(error);
    }
  };
  const toggleFavorite = async (entry: NutritionEntry) => {
    if (!user) return;
    const existing = favorites.find((item) => item.name === entry.name);
    try {
      if (existing) {
        await deleteFavoriteFood(user.uid, existing);
        setFavorites((items) =>
          items.filter((item) => item.id !== existing.id),
        );
        notify("Retiré des favoris");
      } else {
        const saved = await saveFavoriteFood(user.uid, entry);
        setFavorites((items) => [...items, saved]);
        notify("Ajouté aux favoris");
      }
    } catch (error) {
      reportError(error);
    }
  };
  const chooseFavorite = (food: FavoriteFood) => {
    setSelectedBase(null);
    setSelectedFood(null);
    setForm({
      name: food.name,
      quantity: food.quantity,
      calories: food.calories,
      protein: food.protein,
      carbs: food.carbs,
      fat: food.fat,
    });
  };
  const lookupFood = async (input: { query?: string; barcode?: string }) => {
    setFoodSearching(true);
    setFoodMessage("");
    try {
      const products = await searchFoodFacts(input);
      setFoodResults(products);
      if (!products.length)
        setFoodMessage(
          "Aucun produit trouvé. Vous pouvez le saisir manuellement.",
        );
    } catch (error) {
      setFoodMessage(
        error instanceof Error ? error.message : "Recherche indisponible.",
      );
    } finally {
      setFoodSearching(false);
    }
  };
  const chooseFood = (food: FoodSearchResult) => {
    setSelectedFood(food);
    setSelectedBase(food.per100g);
    setForm({
      name: [food.name, food.brand].filter(Boolean).join(" · "),
      quantity: 100,
      calories: food.per100g.calories,
      protein: food.per100g.protein,
      carbs: food.per100g.carbs,
      fat: food.per100g.fat,
    });
    setFoodResults([]);
    setFoodQuery("");
    setBarcode(food.barcode);
  };
  const openScanner = () => {
    setFoodMessage("");
    setScanMessage("Ouverture de la caméra…");
    // Fermer le dialogue évite que la vue caméra native soit composée derrière
    // la fenêtre Radix sur certains appareils Android.
    setAddOpen(false);
    window.setTimeout(() => setScannerOpen(true), 180);
  };
  const closeScanner = () => {
    setScannerOpen(false);
    setAddOpen(true);
  };
  useEffect(() => {
    if (!initialAction) return;
    if (initialAction === "recipes") setNutritionTab("recipes");
    else {
      setNutritionTab("journal");
      openScanner();
    }
    onActionHandled?.();
  }, [initialAction]);
  useEffect(() => {
    if (!scannerOpen) return;
    let stopped = false;
    let stream: MediaStream | null = null;
    let timeout = 0;
    const stop = () => {
      stopped = true;
      window.clearTimeout(timeout);
      stream?.getTracks().forEach((track) => track.stop());
    };
    const run = async () => {
      try {
        const Detector = (
          window as unknown as {
            BarcodeDetector?: new (options: { formats: string[] }) => {
              detect: (
                source: HTMLVideoElement,
              ) => Promise<Array<{ rawValue: string }>>;
            };
          }
        ).BarcodeDetector;
        if (!Detector)
          throw new Error(
            "Le scan caméra n’est pas disponible sur ce téléphone. Entrez le code manuellement.",
          );
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setScanMessage("Placez le code-barres dans le cadre");
        const detector = new Detector({
          formats: ["ean_13", "ean_8", "upc_a", "upc_e"],
        });
        const detect = async () => {
          if (stopped || !videoRef.current) return;
          const found = await detector.detect(videoRef.current).catch(() => []);
          const value = found[0]?.rawValue;
          if (value) {
            setBarcode(value);
            setScannerOpen(false);
            stop();
            setAddOpen(true);
            setFoodSearching(true);
            setFoodMessage("Code détecté. Recherche du produit…");
            try {
              const products = await searchFoodFacts({ barcode: value });
              if (products[0]) {
                chooseFood(products[0]);
                setFoodMessage(
                  `Produit trouvé : ${products[0].name}. Vérifiez la portion puis appuyez sur Ajouter.`,
                );
                notify("Produit scanné et formulaire rempli");
              } else {
                setFoodResults([]);
                setFoodMessage(
                  "Code reconnu, mais produit introuvable. Vous pouvez saisir l’aliment manuellement.",
                );
              }
            } catch (error) {
              setFoodMessage(
                error instanceof Error
                  ? error.message
                  : "Le produit n’a pas pu être chargé.",
              );
            } finally {
              setFoodSearching(false);
            }
            return;
          }
          timeout = window.setTimeout(() => void detect(), 250);
        };
        void detect();
      } catch (error) {
        setFoodMessage(
          error instanceof Error ? error.message : "Caméra indisponible.",
        );
        setScannerOpen(false);
        setAddOpen(true);
        stop();
      }
    };
    void run();
    return stop;
  }, [scannerOpen]);
  const week = Array.from({ length: 7 }, (_, index) => {
    const day = shiftDate(dateKey(new Date()), index - 6);
    const items = history.filter((item) => item.date === day);
    return {
      day,
      calories: items.reduce((sum, item) => sum + item.calories, 0),
      protein: items.reduce((sum, item) => sum + item.protein, 0),
    };
  });
  const productAdvice = useMemo(
    () => (selectedFood ? getProductAdvice(selectedFood, nutritionProfile) : null),
    [selectedFood, nutritionProfile],
  );
  return (
    <div className="page nutrition-page">
      <div className="nutrition-heading">
        <div>
          <span className="eyebrow">NUTRITION</span>
          <h1>
            {nutritionTab === "journal" ? "Journal alimentaire" : "Recettes"}
          </h1>
          <p>
            {nutritionTab === "journal"
              ? "Suivez simplement votre journée, sans jugement."
              : "Trouvez un plat adapté à vos envies et à votre objectif."}
          </p>
        </div>
        <button className="secondary" onClick={() => setGoalsOpen(true)}>
          <Settings2 /> Objectifs
        </button>
      </div>
      <nav className="nutrition-tabs" aria-label="Navigation Nutrition">
        <button
          className={nutritionTab === "journal" ? "active" : ""}
          onClick={() => setNutritionTab("journal")}
        >
          <Utensils />
          Journal
        </button>
        <button
          className={nutritionTab === "recipes" ? "active" : ""}
          onClick={() => setNutritionTab("recipes")}
        >
          <ChefHat />
          Recettes
        </button>
      </nav>
      {nutritionTab === "journal" && (
        <>
          <div className="nutrition-date">
            <button
              onClick={() => setDate(shiftDate(date, -1))}
              aria-label="Jour précédent"
            >
              <ChevronLeft />
            </button>
            <div>
              <b>
                {date === dateKey(new Date())
                  ? "Aujourd’hui"
                  : new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })}
              </b>
              <small>
                {new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR")}
              </small>
            </div>
            <button
              onClick={() => setDate(shiftDate(date, 1))}
              disabled={date >= dateKey(new Date())}
              aria-label="Jour suivant"
            >
              <ChevronRight />
            </button>
          </div>
          <section className="nutrition-summary">
            <div
              className="calorie-ring"
              style={
                {
                  "--calorie-progress": `${Math.min(360, (totals.calories / goals.calories) * 360)}deg`,
                } as React.CSSProperties
              }
            >
              <div>
                <strong>{Math.round(totals.calories)}</strong>
                <small>sur {goals.calories} kcal</small>
              </div>
            </div>
            <div className="nutrition-summary-copy">
              <span className={remaining < 0 ? "over" : ""}>
                {remaining >= 0
                  ? `${remaining} kcal restantes`
                  : `${Math.abs(remaining)} kcal au-dessus`}
              </span>
              <Macro
                label="Protéines"
                value={totals.protein}
                goal={goals.protein}
              />
              <Macro label="Glucides" value={totals.carbs} goal={goals.carbs} />
              <Macro label="Lipides" value={totals.fat} goal={goals.fat} />
            </div>
          </section>
          <section className="nutrition-week-card">
            <div>
              <span className="eyebrow">7 DERNIERS JOURS</span>
              <h2>Votre régularité</h2>
            </div>
            <div className="nutrition-week-chart">
              {week.map((item) => (
                <div key={item.day}>
                  <span title={`${Math.round(item.calories)} kcal`}>
                    <i
                      style={{
                        height: `${Math.min(100, (item.calories / Math.max(1, goals.calories)) * 100)}%`,
                      }}
                    />
                  </span>
                  <b>
                    {new Date(`${item.day}T12:00:00`).toLocaleDateString(
                      "fr-FR",
                      { weekday: "narrow" },
                    )}
                  </b>
                  <small>{Math.round(item.protein)}g</small>
                </div>
              ))}
            </div>
          </section>
          <section className="meal-suggestions">
            <div className="meal-suggestions-head">
              <div>
                <span className="eyebrow">IDÉES ADAPTÉES</span>
                <h2>Que pourriez-vous manger ?</h2>
              </div>
              <span>{Math.max(0, remaining)} kcal restantes</span>
            </div>
            {!nutritionProfile?.birthDate || !nutritionProfile?.weightKg ? (
              <p className="meal-profile-hint">
                Complétez votre profil physique dans Profil pour personnaliser
                les calories et les propositions.
              </p>
            ) : (
              <p className="meal-profile-hint">
                Suggestions indicatives selon votre objectif et votre
                alimentation. Vérifiez toujours vos allergies et les quantités.
              </p>
            )}
            <div className="meal-suggestion-grid">
              {suggestedMeals.map((idea) => (
                <article key={idea.name}>
                  <span>
                    <ChefHat />
                  </span>
                  <div>
                    <b>{idea.name}</b>
                    <small>
                      {idea.calories} kcal · {idea.protein} g protéines
                    </small>
                  </div>
                  <button onClick={() => void addMealIdea(idea)}>
                    <Plus />
                    Ajouter
                  </button>
                </article>
              ))}
            </div>
          </section>
          <div className="nutrition-meals">
            {meals.map((section) => {
              const items = entries.filter((item) => item.meal === section.id);
              const kcal = items.reduce((sum, item) => sum + item.calories, 0);
              return (
                <section className="nutrition-meal" key={section.id}>
                  <header>
                    <div>
                      <Utensils />
                      <span>
                        <b>{section.label}</b>
                        <small>{Math.round(kcal)} kcal</small>
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        setMeal(section.id);
                        setAddOpen(true);
                      }}
                      aria-label={`Ajouter à ${section.label}`}
                    >
                      <Plus />
                    </button>
                  </header>
                  {loading ? (
                    <p className="nutrition-empty">Chargement…</p>
                  ) : items.length ? (
                    items.map((item) => (
                      <div className="nutrition-food" key={item.id}>
                        <span>
                          <b>{item.name}</b>
                          <small>
                            {item.quantity} g · P {Math.round(item.protein)} · G{" "}
                            {Math.round(item.carbs)} · L {Math.round(item.fat)}
                          </small>
                        </span>
                        <strong>{Math.round(item.calories)} kcal</strong>
                        <button
                          className={
                            favorites.some(
                              (favorite) => favorite.name === item.name,
                            )
                              ? "favorite active"
                              : "favorite"
                          }
                          onClick={() => void toggleFavorite(item)}
                          aria-label="Ajouter aux favoris"
                        >
                          <Star fill="currentColor" />
                        </button>
                        <button
                          onClick={() => void remove(item)}
                          aria-label={`Supprimer ${item.name}`}
                        >
                          <Trash2 />
                        </button>
                      </div>
                    ))
                  ) : (
                    <button
                      className="nutrition-empty-add"
                      onClick={() => {
                        setMeal(section.id);
                        setAddOpen(true);
                      }}
                    >
                      <Apple /> Ajouter un aliment
                    </button>
                  )}
                </section>
              );
            })}
          </div>
        </>
      )}
      {nutritionTab === "recipes" && (
        <>
          <CommunityRecipes tab={recipeTab} setTab={setRecipeTab} onAdd={addCommunityRecipe} />
          <RecipeCatalog
            favoritesOnly={recipeTab === "favorites"}
            toggleFavorites={() => setRecipeTab(recipeTab === "favorites" ? "community" : "favorites")}
            remaining={remaining}
            preferredDiet={nutritionProfile?.diet}
            exclusions={nutritionProfile?.exclusions}
            onAdd={addRecipe}
          />
        </>
      )}
      <Dialog.Root open={addOpen} onOpenChange={setAddOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="modal-backdrop" />
          <Dialog.Content className="confirm-dialog nutrition-dialog">
            <div className="modal-head">
              <Dialog.Title>Ajouter un aliment</Dialog.Title>
              <Dialog.Close>
                <X />
              </Dialog.Close>
            </div>
            {favorites.length > 0 && (
              <section className="favorite-foods">
                <small>MES FAVORIS</small>
                <div>
                  {favorites.map((favorite) => (
                    <button
                      key={favorite.id}
                      onClick={() => chooseFavorite(favorite)}
                    >
                      <Star fill="currentColor" />
                      <span>
                        <b>{favorite.name}</b>
                        <small>
                          {Math.round(favorite.calories)} kcal ·{" "}
                          {favorite.quantity} g
                        </small>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}
            <section className="food-lookup">
              <div className="food-search-line">
                <Search />
                <input
                  value={foodQuery}
                  onChange={(event) => setFoodQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && foodQuery.trim())
                      void lookupFood({ query: foodQuery });
                  }}
                  placeholder="Rechercher dans Open Food Facts"
                />
                <button
                  disabled={foodSearching || !foodQuery.trim()}
                  onClick={() => void lookupFood({ query: foodQuery })}
                >
                  {foodSearching ? "…" : "Chercher"}
                </button>
              </div>
              <div className="barcode-line">
                <ScanBarcode />
                <input
                  inputMode="numeric"
                  value={barcode}
                  onChange={(event) =>
                    setBarcode(event.target.value.replace(/\D/g, ""))
                  }
                  placeholder="Code-barres"
                />
                <button onClick={openScanner} title="Scanner avec la caméra">
                  <Camera />
                </button>
                <button
                  disabled={foodSearching || !barcode}
                  onClick={() => void lookupFood({ barcode })}
                >
                  Trouver
                </button>
              </div>
              {foodMessage && <p>{foodMessage}</p>}
              {foodResults.length > 0 && (
                <div className="food-results">
                  {foodResults.map((food, index) => (
                    <button
                      key={`${food.barcode}-${index}`}
                      onClick={() => chooseFood(food)}
                    >
                      {food.imageUrl ? (
                        <img src={food.imageUrl} alt="" />
                      ) : (
                        <span>
                          <Apple />
                        </span>
                      )}
                      <div>
                        <b>{food.name}</b>
                        <small>
                          {food.brand || "Marque non renseignée"} ·{" "}
                          {Math.round(food.per100g.calories)} kcal/100 g
                        </small>
                      </div>
                      <Plus />
                    </button>
                  ))}
                </div>
              )}
              <small className="off-attribution">
                Données alimentaires : Open Food Facts · ODbL
              </small>
            </section>
            <div className="nutrition-manual-divider">
              <span>Saisie et portion</span>
            </div>
            {selectedFood && (
              <section className="scanned-food-card">
                {selectedFood.imageUrl ? (
                  <img src={selectedFood.imageUrl} alt="" />
                ) : (
                  <span>
                    <Apple />
                  </span>
                )}
                <div>
                  <small>PRODUIT SCANNÉ</small>
                  <b>{selectedFood.name}</b>
                  <p>{selectedFood.brand || "Marque non renseignée"}</p>
                  <span className={`nutriscore-badge nutriscore-${selectedFood.nutriScore.toLowerCase() || "unknown"}`}>
                    Nutri-Score {selectedFood.nutriScore || "non renseigné"}
                  </span>
                </div>
                <strong>
                  {Math.round(form.calories)}
                  <small>kcal</small>
                </strong>
                <footer>
                  <span>
                    <b>{Math.round(form.protein * 10) / 10} g</b>Protéines
                  </span>
                  <span>
                    <b>{Math.round(form.carbs * 10) / 10} g</b>Glucides
                  </span>
                  <span>
                    <b>{Math.round(form.fat * 10) / 10} g</b>Lipides
                  </span>
                </footer>
                {productAdvice && (
                  <section className={`product-goal-advice ${productAdvice.tone}`}>
                    <header>
                      <span><Target /></span>
                      <div>
                        <small>CONSEIL POUR VOTRE OBJECTIF · {goalLabels[productAdvice.goal].toUpperCase()}</small>
                        <b>{productAdvice.verdict}</b>
                      </div>
                      <strong>{productAdvice.score}<small>/100</small></strong>
                    </header>
                    <p>{productAdvice.portionAdvice}</p>
                    <div className="product-advice-points">
                      {productAdvice.positives.slice(0, 2).map((point) => (
                        <span className="positive" key={point}><CircleCheck />{point}</span>
                      ))}
                      {productAdvice.cautions.slice(0, 2).map((point) => (
                        <span className="caution" key={point}><TriangleAlert />{point}</span>
                      ))}
                    </div>
                    <small className="product-advice-disclaimer">Conseil indicatif basé sur 100 g et sur votre profil. Il ne remplace pas un avis médical.</small>
                  </section>
                )}
              </section>
            )}
            <label>
              Repas
              <select
                value={meal}
                onChange={(event) => setMeal(event.target.value as MealType)}
              >
                {meals.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Nom de l’aliment
              <input
                value={form.name}
                onChange={(event) =>
                  setForm({ ...form, name: event.target.value })
                }
                placeholder="Ex. riz, poulet, yaourt…"
              />
            </label>
            <label>
              Quantité (g)
              <input
                type="number"
                inputMode="decimal"
                min="0"
                value={form.quantity}
                onChange={(event) => {
                  const quantity = Number(event.target.value);
                  setForm({
                    ...form,
                    quantity,
                    ...(selectedBase
                      ? {
                          calories: (selectedBase.calories * quantity) / 100,
                          protein: (selectedBase.protein * quantity) / 100,
                          carbs: (selectedBase.carbs * quantity) / 100,
                          fat: (selectedBase.fat * quantity) / 100,
                        }
                      : {}),
                  });
                }}
              />
            </label>
            <div className="nutrition-form-grid">
              {(
                [
                  ["calories", "Calories (kcal)"],
                  ["protein", "Protéines (g)"],
                  ["carbs", "Glucides (g)"],
                  ["fat", "Lipides (g)"],
                ] as const
              ).map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={form[key]}
                    onChange={(event) =>
                      setForm({ ...form, [key]: Number(event.target.value) })
                    }
                  />
                </label>
              ))}
            </div>
            <div className="modal-actions">
              <Dialog.Close asChild>
                <button className="secondary">Annuler</button>
              </Dialog.Close>
              <button
                className="primary"
                disabled={!form.name.trim()}
                onClick={() => void saveEntry()}
              >
                Ajouter
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {scannerOpen &&
        createPortal(
          <div className="barcode-scanner-overlay">
            <div>
              <video ref={videoRef} muted playsInline />
              <span className="scanner-frame" />
              <p>{scanMessage}</p>
              <button className="secondary" onClick={closeScanner}>
                <X /> Fermer
              </button>
            </div>
          </div>,
          document.body,
        )}
      <Dialog.Root open={goalsOpen} onOpenChange={setGoalsOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="modal-backdrop" />
          <Dialog.Content className="confirm-dialog nutrition-dialog">
            <Dialog.Title>Objectifs quotidiens</Dialog.Title>
            <p className="nutrition-disclaimer">
              Ce sont des repères personnels, pas une recommandation médicale.
            </p>
            <div className="nutrition-form-grid">
              {(
                [
                  ["calories", "Calories (kcal)"],
                  ["protein", "Protéines (g)"],
                  ["carbs", "Glucides (g)"],
                  ["fat", "Lipides (g)"],
                ] as const
              ).map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    type="number"
                    min="0"
                    value={goals[key]}
                    onChange={(event) =>
                      setGoals({ ...goals, [key]: Number(event.target.value) })
                    }
                  />
                </label>
              ))}
            </div>
            <div className="modal-actions">
              <Dialog.Close asChild>
                <button className="secondary">Annuler</button>
              </Dialog.Close>
              <button className="primary" onClick={() => void persistGoals()}>
                Enregistrer
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
