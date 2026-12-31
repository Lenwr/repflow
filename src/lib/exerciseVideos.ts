import { getBlob, ref } from "firebase/storage";
import { firebaseStorage, firebaseAuth } from "./firebase";
import { Capacitor } from "@capacitor/core";
import { findCatalogExercise, type CatalogExercise } from "./exerciseCatalog";
import { frenchSteps, locations } from "./moveKitGuide";
import matches from "./movekitMatches.json";

export type VideoExercise = CatalogExercise & {
  patterns: string[];
  places: string[];
  videoUrl: string;
  legacyIds: string[];
};
type RecordMK = {
  slug: string;
  name: string;
  aliases: string[];
  equipment: string[];
  primaryMuscles: string[];
  secondaryMuscles: string[];
  movementPattern: string[];
  difficulty: string;
};

export async function readMoveKit(path: string, signal: AbortSignal) {
  if (!/^movekit\/[a-z0-9-]+\.(mp4|webp|json)$/.test(path))
    throw Error("Fichier MoveKit invalide");
  if (
    import.meta.env.VITE_MOVEKIT_PIXEL === "1" &&
    Capacitor.getPlatform() === "android"
  ) {
    const url = Capacitor.convertFileSrc(
      "file:///data/user/0/com.repflow.app/no_backup/" + path,
    );
    const response = await fetch(url, { signal });
    if (!response.ok) throw Error("Fichier MoveKit absent du Pixel");
    return response.blob();
  }
  if (
    import.meta.env.DEV &&
    ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
  ) {
    const r = await fetch("/." + path, { signal });
    if (!r.ok || r.headers.get("content-type")?.includes("text/html"))
      throw Error("Import MoveKit absent");
    return r.blob();
  }
  await firebaseAuth.authStateReady();
  signal.throwIfAborted();
  return getBlob(ref(firebaseStorage, path));
}

const labels: Record<string, string> = {
  bodyweight: "body only",
  "cable machine": "cable",
  core: "abdominals",
  back: "middle back",
  trapezius: "traps",
};
const label = (s: string) => labels[s.toLowerCase()] ?? s.toLowerCase();
const bySlug: Record<string, { name?: string; ids: string[] }> = matches;
let cached: VideoExercise[] | undefined;
export async function loadVideoCatalog(
  signal: AbortSignal,
): Promise<VideoExercise[]> {
  if (cached) return cached;
  const raw: RecordMK[] = JSON.parse(
    await (await readMoveKit("movekit/catalog.json", signal)).text(),
  );
  signal.throwIfAborted();
  cached = raw.map((x) => {
    const legacy = bySlug[x.slug];
    const equipmentDetails = x.equipment.map(label);
    return {
      id: "movekit-" + x.slug,
      source: "MoveKit",
      name: legacy?.name || x.name,
      legacyIds: legacy?.ids ?? [],
      englishName: x.name,
      aliases: x.aliases ?? [],
      equipment: equipmentDetails[0] ?? null,
      equipmentDetails,
      primaryMuscles: x.primaryMuscles.map(label),
      secondaryMuscles: x.secondaryMuscles.map(label),
      difficulty: x.difficulty,
      patterns: x.movementPattern,
      places: locations(equipmentDetails, x.slug),
      instructions: frenchSteps(x.slug, x.movementPattern[0]),
      images: ["movekit/" + x.slug + ".webp"],
      videoUrl: "movekit/" + x.slug + ".mp4",
    };
  });
  return cached;
}
export function findExerciseVideo(
  items: VideoExercise[],
  name: string,
  id?: string,
) {
  return (
    (id && items.find((v) => v.id === id || v.legacyIds.includes(id))) ||
    findCatalogExercise(items, name)
  );
}
