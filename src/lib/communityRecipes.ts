import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type QuerySnapshot,
} from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { firestore, firebaseStorage } from "./firebase";
import { uploadedPhotoFingerprint } from "./recipePhoto";

export type CommunityIngredient = { name: string; quantity: string };
export type CommunityRecipe = {
  id: string;
  author_id: string;
  author_name: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  servings: number;
  prep_minutes: number;
  cook_minutes: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  nutrition_source: "declared" | "calculated";
  ingredients: CommunityIngredient[];
  steps: string[];
  image_url: string;
  image_key?: string;
  visibility: "private" | "public";
  created_at?: unknown;
  updated_at?: unknown;
};
export type CommunityRecipeInput = Omit<
  CommunityRecipe,
  "id" | "author_id" | "author_name" | "created_at" | "updated_at"
>;

const fromDocs = (snapshot: QuerySnapshot<DocumentData>) =>
  snapshot.docs.map(
    (item) => ({ id: item.id, ...item.data() }) as CommunityRecipe,
  );
async function publicRows() {
  return fromDocs(
    await getDocs(
      query(
        collection(firestore, "community_recipes"),
        where("visibility", "==", "public"),
      ),
    ),
  );
}
export async function loadCommunityRecipes() {
  const seen = new Set<string>();
  return (await publicRows()).filter(recipe => {
    const url = recipe.image_url?.trim().split("?")[0];
    if (!url || seen.has(url) || (recipe.image_key && seen.has(recipe.image_key))) return false;
    seen.add(url);
    if (recipe.image_key) seen.add(recipe.image_key);
    return true;
  });
}

async function checkPhoto(input: CommunityRecipeInput, image?: File | null, id?: string) {
  const key = image ? await uploadedPhotoFingerprint(image) : input.image_key || "";
  if (input.visibility === "public") {
    if (!image && !input.image_url?.trim()) throw new Error("Ajoutez une photo de ce plat avant de publier.");
    const rows = await publicRows();
    if (rows.some(row => row.id !== id && (
      (key && row.image_key === key) ||
      (!image && row.image_url?.split("?")[0] === input.image_url.split("?")[0])
    ))) throw new Error("Cette photo illustre déjà une autre recette.");
  }
  return key;
}
export async function loadMyRecipes(userId: string) {
  return fromDocs(
    await getDocs(
      query(
        collection(firestore, "community_recipes"),
        where("author_id", "==", userId),
      ),
    ),
  );
}
export async function loadRecipeFavoriteIds(userId: string) {
  const snapshot = await getDocs(
    query(
      collection(firestore, "recipe_favorites"),
      where("user_id", "==", userId),
    ),
  );
  return new Map(
    snapshot.docs.map((item) => [String(item.data().recipe_id), item.id]),
  );
}
export async function createCommunityRecipe(
  userId: string,
  authorName: string,
  input: CommunityRecipeInput,
  image?: File | null,
) {
  const created = doc(collection(firestore, "community_recipes"));
  const image_key = await checkPhoto({ ...input, image_url: "" }, image);
  let imageUrl = "";
  if (image) {
    const safe = image.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const imageRef = ref(
      firebaseStorage,
      `recipe_images/${userId}/${created.id}/${crypto.randomUUID()}-${safe}`,
    );
    await uploadBytes(imageRef, image, { contentType: image.type });
    imageUrl = await getDownloadURL(imageRef);
  }
  await setDoc(created, {
    ...input, image_key, image_url: imageUrl, author_id: userId, author_name: authorName,
    created_at: serverTimestamp(), updated_at: serverTimestamp(),
  });
  return {
    id: created.id,
    ...input,
    image_key,
    image_url: imageUrl,
    author_id: userId,
    author_name: authorName,
  } as CommunityRecipe;
}
export async function updateCommunityRecipe(
  userId: string,
  recipeId: string,
  input: CommunityRecipeInput,
  image?: File | null,
) {
  let imageUrl = input.image_url;
  const image_key = await checkPhoto(input, image, recipeId);
  if (image) {
    const safe = image.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const imageRef = ref(
      firebaseStorage,
      `recipe_images/${userId}/${recipeId}/${crypto.randomUUID()}-${safe}`,
    );
    await uploadBytes(imageRef, image, { contentType: image.type });
    imageUrl = await getDownloadURL(imageRef);
  }
  await updateDoc(doc(firestore, "community_recipes", recipeId), {
    ...input,
    image_key,
    image_url: imageUrl,
    updated_at: serverTimestamp(),
  });
}
export async function deleteCommunityRecipe(recipeId: string) {
  await deleteDoc(doc(firestore, "community_recipes", recipeId));
}
export async function reportCommunityRecipe(
  userId: string,
  recipe: CommunityRecipe,
  reason: string,
) {
  await addDoc(collection(firestore, "content_reports"), {
    reporter_id: userId,
    content_type: "recipe",
    content_id: recipe.id,
    content_author_id: recipe.author_id,
    reason,
    status: "open",
    created_at: serverTimestamp(),
  });
}
export async function addRecipeFavorite(userId: string, recipeId: string) {
  const saved = doc(collection(firestore, "recipe_favorites"));
  await setDoc(saved, {
    user_id: userId,
    recipe_id: recipeId,
    created_at: serverTimestamp(),
  });
  return saved.id;
}
export async function removeRecipeFavorite(favoriteId: string) {
  await deleteDoc(doc(firestore, "recipe_favorites", favoriteId));
}
