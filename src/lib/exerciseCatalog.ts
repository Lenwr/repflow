export type CatalogExercise = {
  id: string;
  name: string;
  englishName?: string;
  aliases?: string[];
  sourceId?: string;
  equipment: string | null;
  equipmentDetails?: string[];
  primaryMuscles: string[];
  secondaryMuscles: string[];
  instructions: string[];
  images: string[];
  difficulty?: string;
  trackingType?: string;
  source?: string;
};

export const normalizeName = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export function findCatalogExercise<T extends CatalogExercise>(
  items: T[],
  name: string,
) {
  const key = normalizeName(name);
  if (!key) return undefined;
  const direct = items.find(
    (v) =>
      normalizeName(v.name) === key ||
      (v.englishName && normalizeName(v.englishName) === key),
  );
  if (direct) return direct;
  const candidates = items.filter((v) =>
    v.aliases?.some((a) => normalizeName(a) === key),
  );
  return candidates.length === 1 ? candidates[0] : undefined;
}
