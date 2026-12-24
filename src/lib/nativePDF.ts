import { registerPlugin } from "@capacitor/core";

const reader = registerPlugin<{
  read(options: { base64: string }): Promise<{ text: string }>;
}>("WorkoutPDF");

export async function readPDF(file: File) {
  const base64 = await new Promise<string>((resolve, reject) => {
    const input = new FileReader();
    input.onerror = () => reject(input.error);
    input.onload = () => resolve(String(input.result).split(",")[1]);
    input.readAsDataURL(file);
  });
  return (await reader.read({ base64 })).text;
}
