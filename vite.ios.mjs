import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "./browserPDF": fileURLToPath(new URL("./src/lib/nativePDF.ts", import.meta.url)) },
  },
});
