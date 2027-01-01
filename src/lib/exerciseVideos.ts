import { ref } from "firebase/storage";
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

function bounded<T>(signal: AbortSignal, ms: number, run: (s: AbortSignal) => Promise<T>) {
  if (signal.aborted) return Promise.reject<T>(new DOMException("Annulé", "AbortError"));
  const controller = new AbortController();
  const cancel = () => controller.abort();
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    controller.signal.onabort = () => reject(signal.aborted
      ? new DOMException("Annulé", "AbortError")
      : Error("Délai de chargement dépassé"));
    signal.addEventListener("abort", cancel);
    timer = setTimeout(cancel, ms);
  });
  return Promise.race([limit, run(controller.signal)]).finally(() => {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  });
}

let localCatalog: boolean | undefined;
export async function readMoveKit(path: string, signal: AbortSignal) {
  if (signal.aborted) throw new DOMException("Annulé", "AbortError");
  if (!/^movekit\/[a-z0-9-]+\.(mp4|webp|json)$/.test(path))
    throw Error("Fichier MoveKit invalide");
  if (
    localCatalog !== false &&
    Capacitor.getPlatform() === "android"
  ) {
    const url = Capacitor.convertFileSrc(
      "file:///data/user/0/com.repflow.app/no_backup/" + path,
    );
    try {
      return await bounded(signal, 3000, async (localSignal) => {
        const response = await fetch(url, { signal: localSignal });
        const blob = await response.blob();
        if (!response.ok || !blob.size || blob.type.includes("text/html"))
          throw Error("Fichier local absent");
        if (path === "movekit/catalog.json") {
          const items = JSON.parse(await blob.text());
          if (!Array.isArray(items) || !items.length) throw Error("Catalogue vide");
          localCatalog = true;
        }
        return blob;
      });
    } catch (error) {
      if (signal.aborted) throw error;
      if (path === "movekit/catalog.json") localCatalog = false;
    }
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
  const token = await bounded(signal, 10000, async () => {
    await firebaseAuth.authStateReady();
    if (!firebaseAuth.currentUser) throw Error("Connexion requise");
    return firebaseAuth.currentUser.getIdToken();
  });
  const bucket = ref(firebaseStorage, path).bucket;
  const project = firebaseAuth.app.options.projectId;
  const video = path.endsWith(".mp4");
  const download = (url: string, scheme: string, ms: number) =>
    bounded(signal, ms, async (s) => {
      const response = await fetch(url, {
        signal: s,
        headers: { Authorization: scheme + " " + token },
      });
      if (!response.ok) throw Error("Exercice indisponible");
      const blob = await response.blob();
      if (!blob.size || blob.type.includes("text/html")) throw Error("Fichier absent");
      if (path.endsWith(".json") && !JSON.parse(await blob.text())?.length)
        throw Error("Catalogue vide");
      return blob;
    });
  try {
    return await download(
      `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(path)}?alt=media`,
      "Firebase", video ? 18000 : 5000,
    );
  } catch (error) {
    if (signal.aborted || !project) throw error;
    return download(
      `https://europe-west1-${project}.cloudfunctions.net/exerciseFile?file=${path.slice(8)}`,
      "Bearer", video ? 30000 : 12000,
    );
  }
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
  refresh = false,
): Promise<VideoExercise[]> {
  if (cached && !refresh) return cached;
  if (refresh) localCatalog = undefined;
  const raw: RecordMK[] = JSON.parse(
    await (await readMoveKit("movekit/catalog.json", signal)).text(),
  );
  if (signal.aborted) throw new DOMException("Annulé", "AbortError");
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
