// Compare decoded pixels so renaming a file or changing its metadata
// does not make it a new recipe photo.
export function imageFingerprint(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 16;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Impossible de vérifier la photo.");
  context.drawImage(image, 0, 0, 16, 16);
  const pixels = context.getImageData(0, 0, 16, 16).data;
  return btoa(String.fromCharCode(...pixels.map(value => value >> 4)));
}

export async function uploadedPhotoFingerprint(file: File) {
  if (!file.type.startsWith("image/") || file.size >= 5 * 1024 * 1024)
    throw new Error("Choisissez une image de moins de 5 Mo.");
  const image = new Image();
  image.src = URL.createObjectURL(file);
  try {
    await image.decode();
    return imageFingerprint(image);
  } catch {
    throw new Error("Impossible de lire la photo de ce plat.");
  } finally {
    URL.revokeObjectURL(image.src);
  }
}
