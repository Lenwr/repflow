import { BinaryBitmap, HybridBinarizer, RGBLuminanceSource } from "@zxing/library";
import MultiFormatUPCEANReader from "@zxing/library/esm/core/oned/MultiFormatUPCEANReader";

// Decode a central strip locally. Camera images never leave the device.
export function createFoodReader() {
  const reader = new MultiFormatUPCEANReader();
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Lecture vidéo indisponible. Saisissez le code manuellement.");
  return (video: HTMLVideoElement) => {
    const { videoWidth: w, videoHeight: h } = video;
    if (!w || !h || video.readyState < 2) return;
    const strip = Math.min(h, Math.ceil(h * 0.4));
    const width = Math.min(w, 1280);
    const height = Math.round(strip * width / w);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.drawImage(video, 0, (h - strip) / 2, w, strip, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const gray = new Uint8ClampedArray(width * height);
    for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
      gray[i] = (pixels[j] + 2 * pixels[j + 1] + pixels[j + 2]) >> 2;
    }
    const source = new RGBLuminanceSource(gray, width, height);
    try {
      return reader.decode(new BinaryBitmap(new HybridBinarizer(source))).getText();
    } catch {
      // No complete barcode in this frame.
      return;
    }
  };
}
