import { upperBound } from "./lib/packageLabel";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Apple,
  Camera,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Plus,
  ScanBarcode,
  Search,
  Settings2,
  Star,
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

import { meals, ProductCard, suggestedMeal, type Portion } from "./ProductCard";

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

function Macro({
  label,
  value,
  goal,
  unit = "g",
  bounded = false,
}: {
  label: string;
  value: number;
  goal: number;
  unit?: string;
  bounded?: boolean;
}) {
  const percent = Math.min(100, Math.round((value / Math.max(1, goal)) * 100));
  return (
    <div className="nutrition-macro">
      <div>
        <b>{label}</b>
        <span>
          {bounded ? upperBound(value) : Math.round(value)} / {goal} {unit}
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
  const [cameraReady, setCameraReady] = useState(false);
  const [scanMessage, setScanMessage] = useState("");
  const [readingProduct, setReadingProduct] = useState(false);
  const [saving, setSaving] = useState(false);
  const scanRequest = useRef(0);
  const [selectedFood, setSelectedFood] = useState<FoodSearchResult | null>(
    null,
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [meal, setMeal] = useState<MealType>("breakfast");
  const [form, setForm] = useState<Portion>({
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
  const saveEntry = async (portion: Portion = form, targetMeal: MealType = meal) => {
    if (!user || !portion.name.trim() || saving) return;
    setSaving(true);
    try {
      await addNutritionEntry(user.uid, {
        date, meal: targetMeal, name: portion.name.trim(),
        quantity: Number(portion.quantity) || 100,
        calories: Number(portion.calories) || 0,
        protein: Number(portion.protein) || 0,
        carbs: Number(portion.carbs) || 0,
        fat: Number(portion.fat) || 0,
        fatUpperBound: !!portion.fatUpperBound,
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
      setSelectedFood(null);
      setBarcode("");
      await refresh();
      setHistory(await loadNutritionHistory(user.uid));
      notify("Aliment ajouté");
    } catch (error) {
      reportError(error);
    } finally {
      setSaving(false);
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
    setSelectedFood(null);
    setForm({
      name: food.name,
      quantity: food.quantity,
      calories: food.calories,
      protein: food.protein,
      carbs: food.carbs,
      fat: food.fat,
      fatUpperBound: food.fatUpperBound,
    });
  };
  const lookupFood = async (input: { query?: string; barcode?: string }) => {
    setFoodSearching(true);
    setFoodMessage("");
    try {
      const products = await searchFoodFacts(input);
      if (input.barcode && products[0]) { chooseFood(products[0]); return; }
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
    setFoodMessage("");
    setFoodResults([]);
    setFoodQuery("");
    setBarcode(food.barcode);
  };
  const openScanner = () => {
    scanRequest.current++;
    setSelectedFood(null);
    setReadingProduct(false);

    setFoodMessage("");
    setScanMessage("Ouverture de la caméra…");
    // Fermer le dialogue évite que la vue caméra native soit composée derrière
    // la fenêtre Radix sur certains appareils Android.
    setAddOpen(false);
    setCameraReady(false);
    setScannerOpen(true);
  };
  const closeScanner = () => {
    setScannerOpen(false);
    setAddOpen(true);
  };
  useLayoutEffect(() => {
    if (!initialAction) return;
    if (initialAction === "recipes") setNutritionTab("recipes");
    else {
      setNutritionTab("journal");
      setMeal(suggestedMeal());
      openScanner();
    }
    onActionHandled?.();
  }, [initialAction]);
  useEffect(() => {
    if (!scannerOpen) return;
    let stopped = false;
    let stream: MediaStream | null = null;
    const stop = () => {
      stopped = true;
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
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error("Caméra indisponible. Saisissez le code manuellement.");
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
          audio: false,
        });
        if (stopped || !videoRef.current) return stop();
        const video = videoRef.current;
        video.srcObject = stream;
        await video.play();
        if (stopped) return;
        const reveal = () => {
          if (stopped || videoRef.current !== video) return;
          setCameraReady(true);
          setScanMessage("Centrez le code-barres, lignes verticales");
        };
        if (typeof video.requestVideoFrameCallback === "function") {
          video.requestVideoFrameCallback(reveal);
        } else {
          requestAnimationFrame(reveal);
        }
        let detector;
        try {
          if (Detector) detector = new Detector({
            formats: ["ean_13", "ean_8", "upc_a", "upc_e"],
          });
        } catch {
          // Some engines only support a subset of the requested formats.
        }
        let fallback: ReturnType<typeof import("./lib/foodBarcode").createFoodReader> | undefined;
        let misses = 0;
        while (!stopped && videoRef.current === video) {
          let value: string | undefined;
          if (detector) {
            try {
              // Some Android WebViews expose a detector that never resolves.
              const found = await Promise.race([
                detector.detect(video),
                new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 900)),
              ]);
              if (!found) detector = undefined;
              value = found?.[0]?.rawValue;
            } catch {
              detector = undefined;
            }
          }
          if (stopped) return;
          if (!value && (!detector || ++misses >= 8)) {
            detector = undefined;
            fallback ??= (await import("./lib/foodBarcode")).createFoodReader();
            if (stopped) return;
            value = fallback(video);
          }
          if (value) {
            setSelectedFood(null);
            setFoodResults([]);
            setBarcode(value);
            setScannerOpen(false);
            stop();
            setAddOpen(true);
            const request = ++scanRequest.current;
            setReadingProduct(true);
            setFoodSearching(true);
            setFoodMessage("Code détecté. Recherche du produit…");
            try {
              const products = await searchFoodFacts({ barcode: value });
              if (request !== scanRequest.current) return;
              if (products[0]) {
                chooseFood(products[0]);
              } else {
                setFoodResults([]);
                setFoodMessage(
                  "Code reconnu, mais produit introuvable. Vous pouvez saisir l’aliment manuellement.",
                );
              }
            } catch (error) {
              if (request !== scanRequest.current) return;
              const code = error instanceof Error && "code" in error ? error.code : "";
              setFoodMessage(code === "functions/unauthenticated"
                ? "Code lu. Connectez-vous pour rechercher le produit."
                : "Code lu, mais la recherche a échoué. Vérifiez votre connexion puis appuyez sur Trouver.");
            } finally {
              if (request === scanRequest.current) {
                setReadingProduct(false);
                setFoodSearching(false);
              }
            }
            return;
          }
          await new Promise<void>((resolve) => window.setTimeout(resolve, 250));
        }
      } catch (error) {
        if (stopped) return;
        setFoodMessage(
          error instanceof Error && error.name === "NotAllowedError"
            ? "Autorisez la caméra dans les réglages de Repflow ou saisissez le code manuellement."
            : "Lecture indisponible. Saisissez le code manuellement.",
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
              <Macro label="Lipides" bounded={entries.some(item => item.fatUpperBound)} value={totals.fat} goal={goals.fat} />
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
                            {Math.round(item.carbs)} · L {item.fatUpperBound ? upperBound(item.fat) : Math.round(item.fat)}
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
      <Dialog.Root open={addOpen} onOpenChange={open => {
        if (saving) return;
        if (!open) {
          scanRequest.current++;
          setSelectedFood(null);
          setReadingProduct(false);
          setFoodSearching(false);
          setFoodMessage("");
        }
        setAddOpen(open);
      }}>
        <Dialog.Portal>
          <Dialog.Overlay className="modal-backdrop" />
          {readingProduct || selectedFood ? (
            <Dialog.Content className="product-sheet" onOpenAutoFocus={e=>e.preventDefault()}>
              {readingProduct || !selectedFood ? (
                <div className="pc-top">
                  <Dialog.Title>Recherche du produit…</Dialog.Title>
                  <Dialog.Description>{barcode}</Dialog.Description>
                  <Dialog.Close aria-label="Fermer"><X/></Dialog.Close>
                </div>
              ) : (
                <ProductCard food={selectedFood} goals={goals} totals={totals} fatBounded={entries.some(item => item.fatUpperBound)}
                  profile={nutritionProfile} initialMeal={meal} date={date} busy={saving}
                  favorite={favorites.some(item=>item.name===[selectedFood.name,selectedFood.brand].filter(Boolean).join(" · "))}
                  onScan={openScanner}
                  onFavorite={portion=>toggleFavorite({...portion,id:"",user_id:user?.uid??"",date,meal})}
                  onSave={(portion,target)=>void saveEntry(portion,target)}
                />
              )}
            </Dialog.Content>
          ) : (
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
                      setForm({ ...form, [key]: Number(event.target.value), ...(key === "fat" ? {fatUpperBound:false} : {}) })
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
                disabled={saving || !form.name.trim()}
                onClick={() => void saveEntry()}
              >
                Ajouter
              </button>
            </div>
          </Dialog.Content>
          )}
        </Dialog.Portal>
      </Dialog.Root>
      {scannerOpen &&
        createPortal(
          <div className="barcode-scanner-overlay">
            <div>
              <div className="scanner-preview">
                <video ref={videoRef} muted playsInline className={cameraReady ? "ready" : ""} />
                <span className="scanner-frame" />
              </div>
              <p>{scanMessage}</p>
              <button className="secondary" data-repflow-back="" onClick={closeScanner}>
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
