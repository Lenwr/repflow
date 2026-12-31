import { applyPackageLabel } from "./packageLabel";
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from "firebase/firestore";
import { firestore } from "./firebase";
import { httpsCallable } from "firebase/functions";
import { firebaseFunctions } from "./firebase";

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";
export type NutritionEntry = {
  id: string;
  user_id: string;
  date: string;
  meal: MealType;
  name: string;
  quantity: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fatUpperBound?: boolean;
};
export type NutritionGoals = { calories: number; protein: number; carbs: number; fat: number };
export type NutritionProfile = {
  birthDate: string;
  biologicalSex: "male" | "female" | "";
  heightCm: number;
  weightKg: number;
  activityLevel: "sedentary" | "light" | "moderate" | "active" | "very_active";
  goal: "loss" | "maintain" | "muscle_gain" | "gain" | "performance";
  diet: "omnivore" | "vegetarian" | "vegan" | "pescatarian";
  exclusions: string;
};
export type FoodSearchResult = {
  barcode: string;
  name: string;
  brand: string;
  servingSize: string;
  imageUrl: string;
  nutriScore: string;
  novaGroup: number;
  labelLimits?: { fiber: number; fat: number };
  per100g: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    sugars: number;
    saturatedFat: number;
    fiber: number;
    salt: number;
  };
};
export type FavoriteFood = { fatUpperBound?: boolean; id: string; user_id: string; name: string; quantity: number; calories: number; protein: number; carbs: number; fat: number };

export const defaultNutritionGoals: NutritionGoals = { calories: 2200, protein: 150, carbs: 250, fat: 70 };
export const defaultNutritionProfile: NutritionProfile = {
  birthDate: "", biologicalSex: "", heightCm: 0, weightKg: 0,
  activityLevel: "moderate", goal: "maintain", diet: "omnivore", exclusions: "",
};

export function calculateNutritionGoals(profile: NutritionProfile): NutritionGoals | null {
  const birth = profile.birthDate ? new Date(`${profile.birthDate}T12:00:00`) : null;
  if (!birth || Number.isNaN(birth.getTime()) || !profile.biologicalSex || profile.heightCm < 100 || profile.weightKg < 30) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  if (now < new Date(now.getFullYear(), birth.getMonth(), birth.getDate())) age -= 1;
  if (age < 16 || age > 100) return null;
  const bmr = 10 * profile.weightKg + 6.25 * profile.heightCm - 5 * age + (profile.biologicalSex === "male" ? 5 : -161);
  const factors = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9 };
  const adjustment = profile.goal === "loss" ? 0.85 : profile.goal === "gain" ? 1.15 : profile.goal === "muscle_gain" ? 1.07 : 1;
  const minimum = profile.biologicalSex === "female" ? 1200 : 1500;
  const calories = Math.round(Math.max(minimum, bmr * factors[profile.activityLevel] * adjustment) / 10) * 10;
  const proteinPerKg = profile.goal === "muscle_gain" ? 2 : profile.goal === "gain" || profile.goal === "loss" ? 1.8 : 1.6;
  const protein = Math.round(profile.weightKg * proteinPerKg);
  const fat = Math.round(profile.weightKg * 0.8);
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));
  return { calories, protein, carbs, fat };
}

export async function loadNutritionDay(userId: string, date: string) {
  const snapshot = await getDocs(query(collection(firestore, "nutrition_entries"), where("user_id", "==", userId), where("date", "==", date)));
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as NutritionEntry));
}

export async function loadNutritionHistory(userId: string) {
  const snapshot = await getDocs(query(collection(firestore, "nutrition_entries"), where("user_id", "==", userId)));
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as NutritionEntry));
}

export async function addNutritionEntry(userId: string, entry: Omit<NutritionEntry, "id" | "user_id">) {
  return addDoc(collection(firestore, "nutrition_entries"), { ...entry, user_id: userId, created_at: serverTimestamp() });
}

export async function deleteNutritionEntry(userId: string, entry: NutritionEntry) {
  if (entry.user_id !== userId) throw new Error("Suppression non autorisée.");
  await deleteDoc(doc(firestore, "nutrition_entries", entry.id));
}

export async function loadNutritionGoals(userId: string): Promise<NutritionGoals> {
  const snapshot = await getDoc(doc(firestore, "nutrition_goals", userId));
  if (!snapshot.exists()) return defaultNutritionGoals;
  const data = snapshot.data();
  return {
    calories: Number(data.calories) || defaultNutritionGoals.calories,
    protein: Number(data.protein) || defaultNutritionGoals.protein,
    carbs: Number(data.carbs) || defaultNutritionGoals.carbs,
    fat: Number(data.fat) || defaultNutritionGoals.fat,
  };
}

export async function saveNutritionGoals(userId: string, goals: NutritionGoals) {
  await setDoc(doc(firestore, "nutrition_goals", userId), { ...goals, user_id: userId, updated_at: serverTimestamp() }, { merge: true });
}

export async function loadNutritionProfile(userId: string): Promise<NutritionProfile> {
  const snapshot = await getDoc(doc(firestore, "profiles", userId));
  return { ...defaultNutritionProfile, ...(snapshot.data()?.nutrition_profile ?? {}) };
}

export async function loadFavoriteFoods(userId: string) {
  const snapshot = await getDocs(query(collection(firestore, "nutrition_favorites"), where("user_id", "==", userId)));
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as FavoriteFood));
}

export async function saveFavoriteFood(userId: string, entry: NutritionEntry) {
  const favorite = await addDoc(collection(firestore, "nutrition_favorites"), {
    user_id: userId, name: entry.name, quantity: entry.quantity, calories: entry.calories,
    protein: entry.protein, carbs: entry.carbs, fat: entry.fat, fatUpperBound: !!entry.fatUpperBound, created_at: serverTimestamp(),
  });
  return { id: favorite.id, user_id: userId, name: entry.name, quantity: entry.quantity, calories: entry.calories, protein: entry.protein, carbs: entry.carbs, fat: entry.fat, fatUpperBound: !!entry.fatUpperBound } as FavoriteFood;
}

export async function deleteFavoriteFood(userId: string, favorite: FavoriteFood) {
  if (favorite.user_id !== userId) throw new Error("Suppression non autorisée.");
  await deleteDoc(doc(firestore, "nutrition_favorites", favorite.id));
}

export async function searchFoodFacts(input: { query?: string; barcode?: string }) {
  const callable = httpsCallable<typeof input, { products: FoodSearchResult[] }>(firebaseFunctions, "searchOpenFoodFacts");
  const response = await callable(input);
  return response.data.products.map(applyPackageLabel);
}
