import { useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  BookOpen,
  Camera,
  ChefHat,
  Clock3,
  Flag,
  Flame,
  Heart,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  UsersRound,
  X,
} from "lucide-react";
import { firebaseAuth } from "./lib/firebase";
import {
  addRecipeFavorite,
  createCommunityRecipe,
  deleteCommunityRecipe,
  loadCommunityRecipes,
  loadMyRecipes,
  loadRecipeFavoriteIds,
  removeRecipeFavorite,
  reportCommunityRecipe,
  updateCommunityRecipe,
  type CommunityRecipe,
  type CommunityRecipeInput,
} from "./lib/communityRecipes";
import { confirmAction, notify, reportError } from "./lib/feedback";
import "./community-recipes.css";

const blank: CommunityRecipeInput = {
  title: "",
  description: "",
  category: "Plat",
  tags: [],
  servings: 2,
  prep_minutes: 10,
  cook_minutes: 20,
  calories: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
  nutrition_source: "declared",
  ingredients: [{ name: "", quantity: "" }],
  steps: [""],
  image_url: "",
  visibility: "private",
};
type RecipeTab = "community" | "mine" | "favorites";
export function CommunityRecipes({
  onAdd, tab, setTab,
}: {
  tab: RecipeTab;
  setTab: (tab: RecipeTab) => void;
  onAdd: (recipe: CommunityRecipe) => Promise<void>;
}) {
  const user = firebaseAuth.currentUser;
  const [publicRecipes, setPublicRecipes] = useState<CommunityRecipe[]>([]);
  const [mine, setMine] = useState<CommunityRecipe[]>([]);
  const [favorites, setFavorites] = useState<Map<string, string>>(new Map());
  const [query, setQuery] = useState("");
  useEffect(() => { setQuery(""); }, [tab]);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<CommunityRecipe | null>(null);
  const [form, setForm] = useState<CommunityRecipeInput>(blank);
  const [image, setImage] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    if (!user) return;
    const [community, own, favs] = await Promise.allSettled([
      loadCommunityRecipes(),
      loadMyRecipes(user.uid),
      loadRecipeFavoriteIds(user.uid),
    ]);
    if (firebaseAuth.currentUser?.uid !== user.uid) return;
    if (community.status === "fulfilled") setPublicRecipes(community.value);
    if (own.status === "fulfilled") setMine(own.value);
    if (favs.status === "fulfilled") setFavorites(favs.value);
    for (const result of [community, own, favs]) {
      if (result.status === "rejected") throw result.reason;
    }
  };
  useEffect(() => {
    void refresh().catch(reportError);
  }, [user?.uid]);
  const source =
    tab === "mine"
      ? mine
      : tab === "favorites"
        ? Array.from(new Map([...publicRecipes, ...mine].map(r => [r.id, r])).values()).filter(r => favorites.has(r.id))
        : publicRecipes;
  const shown = useMemo(() => {
    const q = query.toLocaleLowerCase("fr").trim();
    return source.filter(
      (r) =>
        !q ||
        [
          r.title,
          r.description,
          r.category,
          ...r.tags,
          ...r.ingredients.map((i) => i.name),
        ]
          .join(" ")
          .toLocaleLowerCase("fr")
          .includes(q),
    );
  }, [source, query]);
  const resetEditor = () => {
    setCreateOpen(false);
    setEditingId(null);
    setForm(blank);
    setImage(null);
  };
  const edit = (recipe: CommunityRecipe) => {
    setSelected(null);
    setEditingId(recipe.id);
    setForm({
      title: recipe.title,
      description: recipe.description,
      category: recipe.category,
      tags: recipe.tags ?? [],
      servings: recipe.servings,
      prep_minutes: recipe.prep_minutes,
      cook_minutes: recipe.cook_minutes,
      calories: recipe.calories,
      protein: recipe.protein,
      carbs: recipe.carbs,
      fat: recipe.fat,
      nutrition_source: recipe.nutrition_source,
      ingredients: recipe.ingredients,
      steps: recipe.steps,
      image_url: recipe.image_url,
      image_key: recipe.image_key || "",
      visibility: recipe.visibility,
    });
    setImage(null);
    setCreateOpen(true);
  };
  const save = async () => {
    if (
      !user ||
      !form.title.trim() ||
      !form.ingredients.some((i) => i.name.trim()) ||
      !form.steps.some(Boolean)
    )
      return;
    setBusy(true);
    const wasEditing = Boolean(editingId);
    try {
      const cleaned = {
        ...form,
        title: form.title.trim(),
        ingredients: form.ingredients.filter((i) => i.name.trim()),
        steps: form.steps.filter(Boolean),
      };
      if (editingId)
        await updateCommunityRecipe(user.uid, editingId, cleaned, image);
      else
        await createCommunityRecipe(
          user.uid,
          user.displayName || "Membre Repflow",
          cleaned,
          image,
        );
      resetEditor();
      await refresh();
      setTab("mine");
      notify(
        wasEditing
          ? "Recette modifiée"
          : form.visibility === "public"
            ? "Recette publiée"
            : "Recette privée enregistrée",
      );
    } catch (e) {
      reportError(e);
    } finally {
      setBusy(false);
    }
  };
  const toggleFavorite = async (recipe: CommunityRecipe) => {
    if (!user) return;
    try {
      const id = favorites.get(recipe.id);
      if (id) {
        await removeRecipeFavorite(id);
        setFavorites((v) => {
          const n = new Map(v);
          n.delete(recipe.id);
          return n;
        });
      } else {
        const newId = await addRecipeFavorite(user.uid, recipe.id);
        setFavorites((v) => new Map(v).set(recipe.id, newId));
      }
    } catch (e) {
      reportError(e);
    }
  };
  const remove = async (recipe: CommunityRecipe) => {
    if (!(await confirmAction(`Supprimer « ${recipe.title} » ?`, `Supprimer`)))
      return;
    await deleteCommunityRecipe(recipe.id);
    setSelected(null);
    await refresh();
    notify("Recette supprimée");
  };
  const report = async (recipe: CommunityRecipe) => {
    if (!user) return;
    const reason = window.prompt("Pourquoi signalez-vous cette recette ?");
    if (!reason?.trim()) return;
    try {
      await reportCommunityRecipe(user.uid, recipe, reason.trim());
      setSelected(null);
      notify("Signalement envoyé. Merci.");
    } catch (e) {
      reportError(e);
    }
  };
  return (
    <section className="community-recipes">
      <div className="community-recipes-head">
        <div>
          <span className="eyebrow">RECETTES DES MEMBRES</span>
          <h2>La cuisine de la communauté</h2>
          <p>Publiez vos plats ou conservez-les uniquement pour vous.</p>
        </div>
        <button
          className="primary"
          onClick={() => {
            setEditingId(null);
            setForm(blank);
            setImage(null);
            setCreateOpen(true);
          }}
        >
          <Plus />
          Créer
        </button>
      </div>
      <div className="community-tabs">
        <button
          className={tab === "community" ? "active" : ""}
          onClick={() => setTab("community")}
        >
          <UsersRound />
          Communauté
        </button>
        <button
          className={tab === "mine" ? "active" : ""}
          onClick={() => setTab("mine")}
        >
          <ChefHat />
          Mes recettes
        </button>
        <button
          className={tab === "favorites" ? "active" : ""}
          onClick={() => setTab("favorites")}
        >
          <Heart />
          Favoris
        </button>
      </div>
      <div className="community-search">
        <Search />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Rechercher dans les recettes des membres"
        />
      </div>
      {shown.length ? (
        <div className="community-recipe-grid">
          {shown.map((recipe) => (
            <article key={recipe.id}>
              {recipe.image_url ? (
                <img src={recipe.image_url} alt={recipe.title} onError={event => { event.currentTarget.hidden = true; }} />
              ) : (
                <span className="community-recipe-placeholder">
                  <ChefHat />
                </span>
              )}
              <button
                className={`community-heart ${favorites.has(recipe.id) ? "active" : ""}`}
                onClick={() => void toggleFavorite(recipe)}
              >
                <Heart fill="currentColor" />
              </button>
              <div>
                <small>
                  {recipe.category} · par {recipe.author_name}
                </small>
                <h3>{recipe.title}</h3>
                <p>{recipe.description}</p>
                <footer>
                  <span>
                    <Flame />
                    {recipe.calories} kcal
                  </span>
                  <span>
                    <Clock3 />
                    {recipe.prep_minutes + recipe.cook_minutes} min
                  </span>
                </footer>
                <button
                  className="secondary wide"
                  onClick={() => setSelected(recipe)}
                >
                  Voir la recette
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="community-empty">
          <BookOpen />
          <b>
            {tab === "mine"
              ? "Vous n’avez pas encore créé de recette."
              : tab === "favorites"
                ? "Aucun favori communautaire affiché. Retrouvez vos favoris du catalogue ci-dessous."
                : "Aucune recette publiée pour le moment."}
          </b>
          {tab === "mine" && (
            <button className="primary" onClick={() => { setEditingId(null); setForm(blank); setImage(null); setCreateOpen(true); }}>
              Créer ma première recette
            </button>
          )}
        </div>
      )}
      <Dialog.Root open={createOpen} onOpenChange={(open) => open ? setCreateOpen(true) : resetEditor()}>
        <Dialog.Portal>
          <Dialog.Overlay className="modal-backdrop" />
          <Dialog.Content className="community-recipe-editor">
            <div className="modal-head">
              <Dialog.Title>{editingId ? "Modifier la recette" : "Créer une recette"}</Dialog.Title>
              <Dialog.Close>
                <X />
              </Dialog.Close>
            </div>
            <p>
              Les valeurs saisies seront indiquées comme déclarées par l’auteur.
            </p>
            <label>
              Nom du plat
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex. Bowl poulet protéiné"
              />
            </label>
            <label>
              Description
              <textarea
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Présentez votre recette…"
              />
            </label>
            <div className="community-form-grid">
              <label>
                Catégorie
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm({ ...form, category: e.target.value })
                  }
                >
                  {[
                    "Petit-déjeuner",
                    "Plat",
                    "Salade",
                    "Soupe",
                    "Collation",
                    "Dessert",
                    "Boisson",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Portions
                <input
                  type="number"
                  min="1"
                  max="30"
                  value={form.servings}
                  onChange={(e) =>
                    setForm({ ...form, servings: Number(e.target.value) })
                  }
                />
              </label>
              <label>
                Préparation (min)
                <input
                  type="number"
                  min="0"
                  value={form.prep_minutes}
                  onChange={(e) =>
                    setForm({ ...form, prep_minutes: Number(e.target.value) })
                  }
                />
              </label>
              <label>
                Cuisson (min)
                <input
                  type="number"
                  min="0"
                  value={form.cook_minutes}
                  onChange={(e) =>
                    setForm({ ...form, cook_minutes: Number(e.target.value) })
                  }
                />
              </label>
            </div>
            <h3>Nutrition par portion</h3>
            <div className="community-form-grid nutrition">
              {(
                [
                  ["calories", "Calories"],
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
                    value={form[key]}
                    onChange={(e) =>
                      setForm({ ...form, [key]: Number(e.target.value) })
                    }
                  />
                </label>
              ))}
            </div>
            <h3>Ingrédients</h3>
            {form.ingredients.map((item, index) => (
              <div className="community-repeat-row" key={index}>
                <input
                  value={item.quantity}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      ingredients: form.ingredients.map((v, i) =>
                        i === index ? { ...v, quantity: e.target.value } : v,
                      ),
                    })
                  }
                  placeholder="Quantité"
                />
                <input
                  value={item.name}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      ingredients: form.ingredients.map((v, i) =>
                        i === index ? { ...v, name: e.target.value } : v,
                      ),
                    })
                  }
                  placeholder="Ingrédient"
                />
                <button
                  onClick={() =>
                    setForm({
                      ...form,
                      ingredients: form.ingredients.filter(
                        (_, i) => i !== index,
                      ),
                    })
                  }
                >
                  <Trash2 />
                </button>
              </div>
            ))}
            <button
              className="text-button add-line"
              onClick={() =>
                setForm({
                  ...form,
                  ingredients: [
                    ...form.ingredients,
                    { name: "", quantity: "" },
                  ],
                })
              }
            >
              <Plus />
              Ajouter un ingrédient
            </button>
            <h3>Étapes</h3>
            {form.steps.map((step, index) => (
              <div className="community-repeat-row step" key={index}>
                <b>{index + 1}</b>
                <textarea
                  value={step}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      steps: form.steps.map((v, i) =>
                        i === index ? e.target.value : v,
                      ),
                    })
                  }
                  placeholder="Décrivez cette étape…"
                />
                <button
                  onClick={() =>
                    setForm({
                      ...form,
                      steps: form.steps.filter((_, i) => i !== index),
                    })
                  }
                >
                  <Trash2 />
                </button>
              </div>
            ))}
            <button
              className="text-button add-line"
              onClick={() => setForm({ ...form, steps: [...form.steps, ""] })}
            >
              <Plus />
              Ajouter une étape
            </button>
            <label className="community-photo">
              <Camera />
              Photo du plat {form.visibility === "public" && "(obligatoire pour publier)"}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setImage(e.target.files?.[0] || null)}
              />
              <span>{image?.name || (form.image_url ? "Remplacer la photo" : "Choisir une photo de ce plat (moins de 5 Mo)")}</span>
            </label>
            <label>
              Visibilité
              <select
                value={form.visibility}
                onChange={(e) =>
                  setForm({
                    ...form,
                    visibility: e.target.value as "private" | "public",
                  })
                }
              >
                <option value="private">Privée — moi uniquement</option>
                <option value="public">Publique — communauté Repflow</option>
              </select>
            </label>
            <div className="privacy-note">
              <Lock />
              Les recettes sont privées par défaut. Vous choisissez
              explicitement de les publier.
            </div>
            <div className="modal-actions">
              <Dialog.Close asChild>
                <button className="secondary">Annuler</button>
              </Dialog.Close>
              <button
                className="primary"
                disabled={busy || !form.title.trim() || (form.visibility === "public" && !image && !form.image_url)}
                onClick={() => void save()}
              >
                {busy
                  ? "Enregistrement…"
                  : editingId
                    ? "Enregistrer les modifications"
                    : form.visibility === "public"
                    ? "Publier"
                    : "Enregistrer"}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <Dialog.Root
        open={Boolean(selected)}
        onOpenChange={(open) => !open && setSelected(null)}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="modal-backdrop" />
          {selected && (
            <Dialog.Content className="community-recipe-detail">
              <button
                className="detail-close"
                onClick={() => setSelected(null)}
              >
                <X />
              </button>
              {selected.image_url && <img src={selected.image_url} alt="" />}
              <span className="eyebrow">
                {selected.category} ·{" "}
                {selected.visibility === "public"
                  ? `PAR ${selected.author_name.toUpperCase()}`
                  : "RECETTE PRIVÉE"}
              </span>
              <Dialog.Title>{selected.title}</Dialog.Title>
              <p>{selected.description}</p>
              <div className="community-macros">
                <span>
                  {selected.calories}
                  <small>kcal</small>
                </span>
                <span>
                  {selected.protein}g<small>protéines</small>
                </span>
                <span>
                  {selected.carbs}g<small>glucides</small>
                </span>
                <span>
                  {selected.fat}g<small>lipides</small>
                </span>
              </div>
              <h3>Ingrédients · {selected.servings} portions</h3>
              <ul>
                {selected.ingredients.map((i, index) => (
                  <li key={index}>
                    <b>{i.quantity}</b>
                    {i.name}
                  </li>
                ))}
              </ul>
              <h3>Préparation</h3>
              <ol>
                {selected.steps.map((step, index) => (
                  <li key={index}>
                    <span>{index + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
              <small className="declared-values">
                Valeurs nutritionnelles déclarées par l’auteur.
              </small>
              <button
                className="primary wide"
                onClick={() =>
                  void onAdd(selected).then(() => setSelected(null))
                }
              >
                <Plus />
                Ajouter une portion au journal
              </button>
              {selected.author_id === user?.uid && (
                <div className="owner-recipe-actions">
                  <button className="secondary" onClick={() => edit(selected)}><Pencil />Modifier</button>
                  <button className="danger" onClick={() => void remove(selected)}><Trash2 />Supprimer</button>
                </div>
              )}
              {selected.author_id !== user?.uid && <button className="report-content" onClick={() => void report(selected)}><Flag />Signaler cette recette</button>}
            </Dialog.Content>
          )}
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
