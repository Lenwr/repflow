import { normalizeName, type CatalogExercise } from "./exerciseCatalog";
import { movementSteps, localizeVideoName } from "./movementGuide";

export type VideoExercise = CatalogExercise & {
  author: string;
  gifUrl?: string;
  originalName?: string;
  animationName?: string;
};

export async function loadVideoCatalog(
  signal: AbortSignal,
): Promise<VideoExercise[]> {
  const response = await fetch("/data/verified-exercises.json?format=gif-v1", { signal });
  if (!response.ok) throw new Error("Catalogue d’exercices indisponible");
  const items: VideoExercise[] = await response.json();
  const videos = items;
  // Alejor-Dev/ejercicios-dataset (ExerciseDB v1) is for non-commercial research only.
  for (const video of videos) {
    video.originalName = video.name;
    video.name = localizeVideoName(video.name);
    video.instructions = movementSteps(video.name);
  }
  const { default: index } = await import("./exerciseAnimations.json");
  const names: Record<string, string> = (
    await import("./exerciseNames.fr.json")
  ).default;
  const suffix: Record<string, string> = {
    barbell: "à la barre",
    dumbbell: "aux haltères",
    cable: "à la poulie",
    band: "avec élastique",
    "resistance band": "avec élastique",
    "ez barbell": "à la barre EZ",
    "smith machine": "à la barre guidée",
    "leverage machine": "à la machine",
    kettlebell: "avec kettlebell",
    weighted: "avec lest",
    "medicine ball": "avec ballon lesté",
  };
  const links: Record<string, string> = index.links;
  const base =
    "https://raw.githubusercontent.com/Alejor-Dev/ejercicios-dataset/main/videos/";
  const linked = new Set<string>();
  for (const video of videos) {
    const file = links[video.id];
    if (!file) continue;
    video.gifUrl = base + file;
    linked.add(file);
  }
  for (const [
    file,
    name,
    equipment,
    target,
    secondaryMuscles,
  ] of index.data as [string, string, string, string, string[]][]) {
    const label = names[file];
    const detail = suffix[equipment];
    const title =
      detail && !label.includes(detail.replace(/^(aux |avec )/, ""))
        ? label + " " + detail
        : label;
    if (linked.has(file)) {
      const match = videos.find((v) => links[v.id] === file)!;
      match.sourceId = "exdb-" + file.slice(0, -4);
      match.animationName = name;
      match.primaryMuscles = [target];
      match.secondaryMuscles = secondaryMuscles;
      continue;
    }
    videos.push({
      id: "exdb-" + file.slice(0, -4),
      name: title,
      englishName: name,
      equipment,
      primaryMuscles: [target],
      secondaryMuscles,
      images: [],
      instructions: movementSteps(title),
      author: "ExerciseDB",
      gifUrl: base + file,
    });
  }
  // Keep the original guides available for saved workouts without a linked GIF.
  return [...videos.filter(item => item.gifUrl), ...videos.filter(item => !item.gifUrl)];
}

export function findExerciseVideo(items: VideoExercise[], name: string) {
  const key = normalizeName(name);
  return items.find((item) =>
    [item.name, item.englishName, item.originalName, item.animationName].some(
      (label) => label && normalizeName(label) === key,
    ),
  );
}
