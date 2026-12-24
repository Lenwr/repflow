export async function extractWorkoutText(
  file: File,
  onProgress: (message: string) => void,
) {
  const lower = file.name.toLowerCase();
  if (
    file.type === "text/plain" ||
    file.type === "text/csv" ||
    lower.endsWith(".txt") ||
    lower.endsWith(".csv")
  ) {
    onProgress("Lecture du fichier…");
    return file.text();
  }
  if (file.type === "application/pdf" || lower.endsWith(".pdf")) {
    onProgress("Lecture du PDF…");
    const { readPDF } = await import("./browserPDF");
    return readPDF(file, onProgress);
  }
  if (file.type.startsWith("image/") || /\.(jpe?g|png|webp)$/i.test(lower)) {
    const { recognize } = await import("tesseract.js");
    const result = await recognize(file, "fra+eng", {
      logger: (event) => {
        if (event.status === "recognizing text")
          onProgress(
            `Reconnaissance de l’image — ${Math.round((event.progress ?? 0) * 100)}%`,
          );
        else onProgress("Préparation de la reconnaissance…");
      },
    });
    return result.data.text.trim();
  }
  throw new Error(
    "Format non pris en charge. Utilisez PDF, JPEG, PNG, TXT ou CSV.",
  );
}
