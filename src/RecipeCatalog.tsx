import { imageFingerprint } from "./lib/recipePhoto";
import { useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ChefHat,
  ChevronRight,
  Clock3,
  Flame,
  Heart,
  Check,
  Plus,
  Search,
  SlidersHorizontal,
  ShoppingBasket,
  TriangleAlert,
  Trash2,
  UsersRound,
  X,
} from "lucide-react";
import "./recipe-catalog.css";

type Localized = { fr?: string; en: string; ru?: string };
export type Recipe = {
  slug: string;
  country: string;
  name: Localized;
  nativeName?: string;
  summary: Localized;
  category: string;
  diets: string[];
  difficulty: string;
  baseServings: number;
  prepMinutes: number;
  cookMinutes: number;
  nutritionPerServing: {
    calories: number;
    protein: number;
    fat: number;
    carbs: number;
  };
  ingredients: Array<{
    id: string;
    name: Localized;
    quantity: number | null;
    unit: string;
    scaling: "linear" | "damped" | "fixed";
    note?: Localized | null;
  }>;
  steps: Array<{ text: Localized; minutes?: number }>;
  photo?: {
    url: string;
    author?: string;
    license?: string;
    licenseUrl?: string;
    sourceUrl?: string;
  };
  source?: { name: string; url?: string; license: string; licenseUrl?: string };
  tags?: string[];
  allergens?: string[];
  estimatedCostEuros?: number;
};

type ShoppingItem = { id: string; label: string; quantity: string; checked: boolean };
const inFrench = (value?: Localized | null) => value?.fr || value?.en || "";
// Only explicitly reviewed recipe/photo pairs are eligible for the catalogue.
async function publishedRecipes() {
  const { default: catalog } = await import("./lib/publishedRecipes.json");
  const recipes = catalog.recipes as Recipe[];
  const seen = new Set<string>();
  const previews: string[] = [];
  const check = async (recipe: Recipe) => {
    const url = recipe.photo?.url;
    if (!url?.startsWith("/images/recipes/") || !recipe.source?.url?.startsWith("https://forkue.com/recipe/")) return null;
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      return { recipe, url, fingerprint: imageFingerprint(image) };
    } catch {
      return { recipe, url, fingerprint: null };
    }
  };
  const checked = [];
  for (let i = 0; i < recipes.length; i += 6) {
    checked.push(...await Promise.all(recipes.slice(i, i + 6).map(check)));
  }
  const result: Recipe[] = [];
  for (const entry of checked) {
    if (!entry) continue;
    const keys = [
      entry.recipe.slug,
      normalizeAllergen(inFrench(entry.recipe.name)).replace(/[^a-z0-9]/g, ""),
      entry.url,
      entry.recipe.photo?.sourceUrl || entry.url,
    ];
    if (keys.some(key => seen.has(key))) continue;
    // Allow small differences from resizing or re-encoding the same image.
    const preview = entry.fingerprint && atob(entry.fingerprint);
    if (preview && previews.some(other => {
      let difference = 0;
      for (let k = 0; k < preview.length; k++) {
        difference += Math.abs(preview.charCodeAt(k) - other.charCodeAt(k));
        if (difference > 384) return false;
      }
      return true;
    })) continue;
    if (preview) previews.push(preview);
    keys.forEach(key => seen.add(key));
    result.push(entry.recipe);
  }
  return result;
}
const normalizeAllergen = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/œ/g, "oe").toLocaleLowerCase("fr");
const allergenAliases: Record<string, string[]> = {
  lait: ["lait", "lactose", "produits laitiers", "dairy", "fromage"],
  oeufs: ["oeuf", "oeufs"],
  poisson: ["poisson", "saumon", "thon", "cabillaud", "sardine"],
  crustaces: ["crustace", "crevette", "crabe", "homard"],
  soja: ["soja", "tofu", "tempeh"],
  gluten: ["gluten", "ble", "seitan"],
  arachides: ["arachide", "cacahuete"],
};
const allergenIsExcluded = (allergen: string, exclusions: string[]) => {
  const normalized = normalizeAllergen(allergen);
  const aliases = allergenAliases[normalized] ?? [normalized];
  return exclusions.some((item) => aliases.some((alias) => normalizeAllergen(item).includes(alias)));
};

const categoryLabels: Record<string, string> = {
  all: "Toutes",
  main: "Plats",
  soup: "Soupes",
  salad: "Salades",
  breakfast: "Petit-déjeuner",
  snack: "Collations",
  dessert: "Desserts",
  side: "Accompagnements",
  sauce: "Sauces",
  drink: "Boissons",
};
const difficultyLabels: Record<string, string> = {
  easy: "Facile",
  medium: "Intermédiaire",
  hard: "Difficile",
};
const unitLabels: Record<string, string> = {
  piece: "pièce",
  tsp: "c. à café",
  tbsp: "c. à soupe",
  toTaste: "selon le goût",
  pinch: "pincée",
  clove: "gousse",
  sprig: "brin",
  slice: "tranche",
  g: "g",
  kg: "kg",
  ml: "ml",
  l: "l",
};
const dietLabels: Record<string, string> = {
  "high-protein": "Riche en protéines",
  vegetarian: "Végétarien",
  vegan: "Végane",
  pescatarian: "Pescétarien",
  "gluten-free": "Sans gluten",
};
const scaleQuantity = (
  quantity: number | null,
  scaling: string,
  ratio: number,
) => {
  if (quantity == null) return null;
  const factor =
    scaling === "fixed" ? 1 : scaling === "damped" ? Math.sqrt(ratio) : ratio;
  const value = quantity * factor;
  return value >= 10 ? Math.round(value) : Math.round(value * 100) / 100;
};

export function RecipeCatalog({
  favoritesOnly, toggleFavorites,
  remaining,
  preferredDiet,
  exclusions,
  onAdd,
}: {
  favoritesOnly: boolean;
  toggleFavorites: () => void;
  remaining: number;
  preferredDiet?: string;
  exclusions?: string;
  onAdd: (recipe: Recipe) => Promise<void>;
}) {
  const [loadingRecipes, setLoadingRecipes] = useState(true);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [libraryOpen, setLibraryOpen] = useState(true);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [diet, setDiet] = useState(
    preferredDiet && preferredDiet !== "omnivore" ? preferredDiet : "all",
  );
  const [maxCalories, setMaxCalories] = useState(0);
  useEffect(() => {
    if (!favoritesOnly) return;
    setLibraryOpen(true);
    setQuery("");
    setCategory("all");
    setMaxCalories(0);
    setVisible(18);
  }, [favoritesOnly]);
  const [shoppingOpen, setShoppingOpen] = useState(false);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("repflow-shopping-list") ?? "[]");
    } catch {
      return [];
    }
  });
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("repflow-recipe-favorites") ?? "[]");
    } catch {
      return [];
    }
  });
  const [visible, setVisible] = useState(18);
  const [selected, setSelected] = useState<Recipe | null>(null);
  const [servings, setServings] = useState(2);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    publishedRecipes().then(rows => { if (active) setRecipes(rows); })
      .catch(() => { if (active) setRecipes([]); })
      .finally(() => { if (active) setLoadingRecipes(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (selected) setServings(selected.baseServings);
  }, [selected]);
  useEffect(() => {
    localStorage.setItem("repflow-recipe-favorites", JSON.stringify(favorites));
  }, [favorites]);
  useEffect(() => {
    localStorage.setItem("repflow-shopping-list", JSON.stringify(shoppingItems));
  }, [shoppingItems]);
  const toggleFavorite = (slug: string) => {
    setFavorites((current) =>
      current.includes(slug)
        ? current.filter((item) => item !== slug)
        : [...current, slug],
    );
  };
  const addRecipeToShopping = (recipe: Recipe) => {
    const ratio = servings / recipe.baseServings;
    const additions = recipe.ingredients.map((ingredient, index) => {
      const quantity = scaleQuantity(ingredient.quantity, ingredient.scaling, ratio);
      return {
        id: `${recipe.slug}-${ingredient.id}-${index}`,
        label: inFrench(ingredient.name),
        quantity: quantity == null ? "Selon le goût" : `${quantity} ${unitLabels[ingredient.unit] ?? ingredient.unit}`,
        checked: false,
      };
    });
    setShoppingItems((current) => {
      const retained = current.filter((item) => !item.id.startsWith(`${recipe.slug}-`));
      return [...retained, ...additions];
    });
    setShoppingOpen(true);
    setSelected(null);
  };
  const excludedTerms = useMemo(
    () =>
      (exclusions ?? "")
        .toLocaleLowerCase("fr")
        .split(/[,;]/)
        .map((value) => value.trim())
        .filter((value) => value.length > 2),
    [exclusions],
  );
  const profileAllergensFor = (recipe: Recipe) =>
    (recipe.allergens ?? []).filter((allergen) =>
      allergenIsExcluded(allergen, excludedTerms),
    );
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("fr");
    const blocked = excludedTerms;
    return recipes
      .filter((recipe) => {
        const haystack = [
          inFrench(recipe.name),
          recipe.name.en,
          recipe.nativeName,
          recipe.country,
          ...(recipe.tags ?? []),
          ...(recipe.allergens ?? []),
          ...recipe.ingredients.map((i) => inFrench(i.name)),
        ]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase("fr");
        return (
          (!needle || haystack.includes(needle)) &&
          (!favoritesOnly || favorites.includes(recipe.slug)) &&
          (category === "all" || recipe.category === category) &&
          (diet === "all" || recipe.diets.includes(diet)) &&
          (!maxCalories ||
            recipe.nutritionPerServing.calories <= maxCalories) &&
          !blocked.some((word) => haystack.includes(word)) &&
          !(recipe.allergens ?? []).some((allergen) => allergenIsExcluded(allergen, blocked))
        );
      })
      .sort(
        (a, b) =>
          Math.abs(a.nutritionPerServing.calories - Math.max(250, remaining)) -
          Math.abs(b.nutritionPerServing.calories - Math.max(250, remaining)),
      );
  }, [recipes, query, category, diet, maxCalories, remaining, excludedTerms, favoritesOnly, favorites]);
  const add = async (recipe: Recipe) => {
    setBusy(true);
    try {
      await onAdd(recipe);
      setSelected(null);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className={`recipe-library ${libraryOpen ? "open" : "compact"}`}>
      <div className="recipe-library-head">
        <div>
          <span className="eyebrow">
            FORKUE · {loadingRecipes ? "…" : recipes.length} RECETTES
          </span>
          <h2>
            {favoritesOnly ? "Favoris du catalogue" : libraryOpen ? "Choisir une recette" : "Besoin d’inspiration ?"}
          </h2>
          <p>Recettes de <a href="https://forkue.com/" target="_blank" rel="noreferrer">Forkue</a> adaptées en français · valeurs nutritionnelles par portion.</p>
        </div>
        <button className="recipe-shopping-button" onClick={() => setShoppingOpen((value) => !value)}>
          <ShoppingBasket />
          <span>{shoppingItems.filter((item) => !item.checked).length}</span>
        </button>
      </div>
      {shoppingOpen && (
        <div className="recipe-shopping-panel">
          <header>
            <div><b>Ma liste de courses</b><small>{shoppingItems.length} article{shoppingItems.length > 1 ? "s" : ""}</small></div>
            {shoppingItems.length > 0 && <button onClick={() => setShoppingItems([])}><Trash2 /> Vider</button>}
          </header>
          {shoppingItems.length === 0 ? (
            <p>Ajoute les ingrédients d’une recette depuis sa fiche.</p>
          ) : (
            <ul>
              {shoppingItems.map((item) => (
                <li className={item.checked ? "checked" : ""} key={item.id}>
                  <button onClick={() => setShoppingItems((items) => items.map((entry) => entry.id === item.id ? { ...entry, checked: !entry.checked } : entry))}>
                    {item.checked ? <Check /> : null}
                  </button>
                  <span><b>{item.label}</b><small>{item.quantity}</small></span>
                  <button aria-label="Supprimer" onClick={() => setShoppingItems((items) => items.filter((entry) => entry.id !== item.id))}><X /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {!libraryOpen && (
        <button
          className="primary wide recipe-open"
          onClick={() => setLibraryOpen(true)}
        >
          <ChefHat />
          Explorer les {loadingRecipes ? "…" : recipes.length} recettes
          <ChevronRight />
        </button>
      )}
      {libraryOpen && (
        <>
          <div className="recipe-search">
            <Search />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisible(18);
              }}
              placeholder="Rechercher un plat ou un ingrédient"
            />
          </div>
          <div className="recipe-filters">
            <SlidersHorizontal />
            <button
              className={favoritesOnly ? "selected recipe-favorites-filter" : "recipe-favorites-filter"}
              onClick={() => {
                toggleFavorites();
                setVisible(18);
              }}
            >
              <Heart fill={favoritesOnly ? "currentColor" : "none"} />
              {favoritesOnly ? "Toutes les recettes" : "Mes favoris"} ({favorites.length})
            </button>
            {Object.entries(categoryLabels).map(([value, label]) => (
              <button
                key={value}
                className={category === value ? "selected" : ""}
                onClick={() => {
                  setCategory(value);
                  setVisible(18);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="recipe-select-filters">
            <select value={diet} onChange={(e) => setDiet(e.target.value)}>
              <option value="all">Tous les régimes</option>
              {Object.entries(dietLabels).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <select
              value={maxCalories}
              onChange={(e) => setMaxCalories(Number(e.target.value))}
            >
              <option value="0">Toutes les calories</option>
              <option value="350">Moins de 350 kcal</option>
              <option value="500">Moins de 500 kcal</option>
              <option value="700">Moins de 700 kcal</option>
            </select>
            <span>{filtered.length} recettes</span>
          </div>
          {exclusions?.trim() && (
            <div className="recipe-allergy-filter-note">
              <TriangleAlert />
              Les recettes contenant « {exclusions} » sont masquées automatiquement.
            </div>
          )}
          {!recipes.length ? (
            <div className="recipe-loading">{loadingRecipes ? "Chargement des recettes…" : "Aucune recette illustrée disponible."}</div>
          ) : (
            <div className="recipe-grid">
              {favoritesOnly && !filtered.length && <p>{favorites.length ? "Aucun favori ne correspond aux filtres et exclusions." : "Aucune recette du catalogue en favori."}</p>}
              {filtered.slice(0, visible).map((recipe) => (
                <button
                  className="recipe-card"
                  key={recipe.slug}
                  onClick={() => setSelected(recipe)}
                >
                  <img src={recipe.photo?.url} alt={inFrench(recipe.name)} loading="lazy" onError={event => { event.currentTarget.hidden = true; }} />
                  <div>
                    {recipe.allergens?.length ? (
                      <span className={`recipe-allergen-badge ${profileAllergensFor(recipe).length ? "danger" : "information"}`}>
                        <TriangleAlert /> {profileAllergensFor(recipe).length ? "À éviter" : "Ingrédients"} · {recipe.allergens.slice(0, 2).join(" · ")}
                      </span>
                    ) : null}
                    <small>
                      {categoryLabels[recipe.category] ?? recipe.category} ·{" "}
                      {recipe.country}
                    </small>
                    <b>{recipe.nativeName || recipe.name.en}</b>
                    <footer>
                      <span>
                        <Flame />
                        {recipe.nutritionPerServing.calories} kcal
                      </span>
                      <span>
                        <Clock3 />
                        {recipe.prepMinutes + recipe.cookMinutes} min
                      </span>
                    </footer>
                  </div>
                  <ChevronRight />
                </button>
              ))}
            </div>
          )}
          {visible < filtered.length && (
            <button
              className="secondary recipe-more"
              onClick={() => setVisible((v) => v + 18)}
            >
              Afficher plus
            </button>
          )}
          <button
            className="text-button recipe-close-library"
            onClick={() => setLibraryOpen(false)}
          >
            Réduire la bibliothèque
          </button>
          <small className="recipe-license">
            Catalogue personnel Repflow Food. Valeurs nutritionnelles
            estimées par portion selon les ingrédients indiqués.
          </small>
        </>
      )}
      <Dialog.Root
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelected(null)}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="modal-backdrop" />
          {selected && (
            <Dialog.Content className="recipe-detail" aria-describedby={undefined}>
              <div className="recipe-detail-hero">
                <img src={selected.photo?.url} alt={inFrench(selected.name)} onError={event => { event.currentTarget.hidden = true; }} />
                <button className="recipe-detail-close" onClick={() => setSelected(null)} aria-label="Fermer">
                  <X />
                </button>
                <button
                  className={`recipe-detail-favorite ${favorites.includes(selected.slug) ? "selected" : ""}`}
                  onClick={() => toggleFavorite(selected.slug)}
                  aria-label={favorites.includes(selected.slug) ? "Retirer des favoris" : "Ajouter aux favoris"}
                >
                  <Heart fill={favorites.includes(selected.slug) ? "currentColor" : "none"} />
                </button>
                <div>
                  <span>
                    {categoryLabels[selected.category]} ·{" "}
                    {difficultyLabels[selected.difficulty]}
                  </span>
                  <Dialog.Title>
                    {selected.nativeName || selected.name.en}
                  </Dialog.Title>
                </div>
              </div>
              <div className="recipe-detail-body">
                <p className="recipe-language-note">
                  Recette adaptée de <a href={selected.source?.url} target="_blank" rel="noreferrer">Forkue</a> · Quantités ajustables selon le nombre de portions.
                </p>
                {profileAllergensFor(selected).length ? (
                  <div className="recipe-allergen-alert danger" role="alert">
                    <TriangleAlert />
                    <div><b>Cette recette ne correspond pas à ton profil</b><span>À éviter : {profileAllergensFor(selected).join(", ")}.</span></div>
                  </div>
                ) : selected.allergens?.length ? (
                  <div className="recipe-allergen-alert information">
                    <TriangleAlert />
                    <div><b>Information sur les ingrédients</b><span>Cette recette contient : {selected.allergens.join(", ")}. Ces éléments ne figurent pas dans tes exclusions.</span></div>
                  </div>
                ) : (
                  <div className="recipe-allergen-clear"><b>Aucun allergène déclaré</b><span>Vérifie toujours l’étiquette des ingrédients utilisés.</span></div>
                )}
                <div className="recipe-nutrition">
                  <span>
                    <Flame />
                    <b>{selected.nutritionPerServing.calories}</b>
                    <small>kcal/portion</small>
                  </span>
                  <span>
                    <b>{selected.nutritionPerServing.protein} g</b>
                    <small>Protéines</small>
                  </span>
                  <span>
                    <b>{selected.nutritionPerServing.carbs} g</b>
                    <small>Glucides</small>
                  </span>
                  <span>
                    <b>{selected.nutritionPerServing.fat} g</b>
                    <small>Lipides</small>
                  </span>
                </div>
                <div className="serving-picker">
                  <UsersRound />
                  <b>Portions</b>
                  <button
                    onClick={() => setServings((v) => Math.max(1, v - 1))}
                  >
                    −
                  </button>
                  <strong>{servings}</strong>
                  <button
                    onClick={() => setServings((v) => Math.min(20, v + 1))}
                  >
                    +
                  </button>
                </div>
                <h3>Ingrédients</h3>
                <ul className="recipe-ingredients">
                  {selected.ingredients.map((ingredient, index) => {
                    const quantity = scaleQuantity(
                      ingredient.quantity,
                      ingredient.scaling,
                      servings / selected.baseServings,
                    );
                    return (
                      <li key={`${ingredient.id}-${index}`}>
                        <b>
                          {quantity == null
                            ? ""
                            : `${quantity} ${unitLabels[ingredient.unit] ?? ingredient.unit}`}
                        </b>
                        <span>
                          {inFrench(ingredient.name)}
                          {inFrench(ingredient.note)
                            ? ` — ${inFrench(ingredient.note)}`
                            : ""}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <h3>Préparation</h3>
                <ol className="recipe-steps">
                  {selected.steps.map((step, index) => (
                    <li key={index}>
                      <span>{index + 1}</span>
                      <p>
                        {inFrench(step.text)}
                        {step.minutes ? (
                          <small>
                            <Clock3 />
                            {step.minutes} min
                          </small>
                        ) : null}
                      </p>
                    </li>
                  ))}
                </ol>
                <button
                  className="secondary wide recipe-shopping-add"
                  onClick={() => addRecipeToShopping(selected)}
                >
                  <ShoppingBasket />
                  Ajouter les ingrédients à ma liste
                </button>
                <button
                  className="primary wide"
                  disabled={busy}
                  onClick={() => void add(selected)}
                >
                  <Plus />
                  {busy ? "Ajout…" : "Ajouter 1 portion au journal"}
                </button>
                <small className="recipe-source">
                  {selected.source?.url ? <a href={selected.source.url} target="_blank" rel="noreferrer">{selected.source.name}</a> : selected.source?.name}
                  {" · "}{selected.source?.licenseUrl ? <a href={selected.source.licenseUrl} target="_blank" rel="noreferrer">{selected.source.license}</a> : selected.source?.license}
                  {" · Photo de "}{selected.photo?.sourceUrl ? <a href={selected.photo.sourceUrl} target="_blank" rel="noreferrer">{selected.photo.author}</a> : selected.photo?.author}
                  {" "}{selected.photo?.licenseUrl ? <a href={selected.photo.licenseUrl} target="_blank" rel="noreferrer">{selected.photo.license}</a> : selected.photo?.license}
                </small>
              </div>
            </Dialog.Content>
          )}
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
