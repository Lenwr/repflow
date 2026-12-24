export async function readPDF(file: File, onProgress: (message: string) => void) {
  const [{ GlobalWorkerOptions, getDocument }, workerModule] =
    await Promise.all([
      import("pdfjs-dist"),
      import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
    ]);
  GlobalWorkerOptions.workerSrc = workerModule.default;
  const pdf = await getDocument({ data: await file.arrayBuffer() }).promise;
  const pages: string[] = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    onProgress(`Lecture du PDF — page ${pageNumber}/${pdf.numPages}`);
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const positioned = content.items
      .filter((item) => "str" in item && item.str.trim())
      .map((item) => ({
        text: "str" in item ? item.str.trim() : "",
        x: "transform" in item ? item.transform[4] : 0,
        y: "transform" in item ? item.transform[5] : 0,
      }));
    const rows: { y: number; items: typeof positioned }[] = [];
    for (const item of positioned) {
      let row = rows.find((candidate) => Math.abs(candidate.y - item.y) < 3);
      if (!row) {
        row = { y: item.y, items: [] };
        rows.push(row);
      }
      row.items.push(item);
    }
    pages.push(
      rows
        .sort((a, b) => b.y - a.y)
        .map((row) =>
          row.items
            .sort((a, b) => a.x - b.x)
            .map((item) => item.text)
            .join(" | "),
        )
        .join("\n"),
    );
  }
  const result = pages.join("\n").trim();
  if (!result) {
    onProgress("PDF scanné détecté — lancement de la reconnaissance…");
    const { recognize } = await import("tesseract.js");
    const scannedPages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      onProgress(`OCR du PDF — page ${pageNumber}/${pdf.numPages}`);
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (!context) continue;
      await page.render({ canvasContext: context, viewport }).promise;
      const recognized = await recognize(canvas, "fra+eng", {
        logger: (event) => {
          if (event.status === "recognizing text") {
            onProgress(`OCR du PDF — page ${pageNumber}/${pdf.numPages} · ${Math.round((event.progress ?? 0) * 100)}%`);
          }
        },
      });
      if (recognized.data.text.trim()) scannedPages.push(recognized.data.text.trim());
    }
    if (!scannedPages.length) throw new Error("Aucun texte détecté dans ce PDF.");
    return scannedPages.join("\n");
  }
  return result;
}
