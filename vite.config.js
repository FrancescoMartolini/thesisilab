import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" = percorsi relativi: funziona su GitHub Pages sia in /nomerepo/ sia su dominio proprio
export default defineConfig({
  plugins: [react()],
  base: '/',
  // Build per il Worker su thesisilab.com: JS e CSS in /_app/ così non si scontrano con /assets/ del sito su GitHub Pages
  build: { assetsDir: process.env.WORKER_BUILD ? "_app" : "assets" },
  // in sviluppo le chiamate /api vanno al Worker locale (npm run dev:api in un altro terminale)
  server: { proxy: { "/api": "http://127.0.0.1:8787" } },
});
