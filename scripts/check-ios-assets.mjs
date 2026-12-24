import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = "ios/App/App/public";
let nativeReader = false;
for (const path of readdirSync(root, { recursive: true })) {
  if (!/\.m?js$/i.test(path)) continue;
  const code = readFileSync(join(root, path), "utf8");
  if (/pdf\.worker/i.test(path) || /pdfjs-dist|AES128Cipher|AES256Cipher|ARCFourCipher|AESBaseCipher/.test(code)) {
    throw new Error("Unexpected PDF.js code in iOS assets: " + path);
  }
  if (code.includes("WorkoutPDF")) nativeReader = true;
}
if (!nativeReader) throw new Error("Missing native PDF reader in iOS build");
console.log("iOS assets checked: native PDF bridge present, no PDF.js worker detected.");
