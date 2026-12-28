import type { FoodSearchResult } from "./nutrition";

// The photographed label differs from the older catalogue entry. Leave later
// reformulations alone if the catalogue's nutrient signature changes.
export function applyPackageLabel(food: FoodSearchResult): FoodSearchResult {
  const n = food.per100g;
  if (
    food.barcode !== "3564700425923" ||
    n.calories !== 47 ||
    n.protein !== 7.3 ||
    n.carbs !== 4.4 ||
    n.fiber !== 0 ||
    n.fat !== 0
  )
    return food;
  return {
    ...food,
    labelLimits: { fiber: 0.5, fat: 0.5 },
    per100g: {
      calories: 54,
      protein: 6.8,
      carbs: 5.4,
      sugars: 5.4,
      saturatedFat: 0.2,
      salt: 0.1,
      fat: 0.5,
      fiber: 0.5,
    },
  };
}

export function upperBound(value: number) {
  // Avoid rounding a strict upper bound down, especially for small portions.
  return "< " + value.toLocaleString("fr-FR", { maximumFractionDigits: 6 });
}
