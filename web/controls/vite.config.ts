import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// Builds ../controls.js and ../controls.css, which are committed so that showing a deck never needs Node.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": resolve(import.meta.dirname, "./src") } },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir: "..",
    emptyOutDir: false,
    target: "es2023",
    lib: {
      entry: "src/index.tsx",
      formats: ["es"],
      fileName: () => "controls.js",
      cssFileName: "controls",
    },
  },
})
