import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" = percorsi relativi: funziona su GitHub Pages sia in /nomerepo/ sia su dominio proprio
export default defineConfig({
  plugins: [react()],
  base: '/',
  // in sviluppo le chiamate /api vanno al Worker locale (npm run dev:api in un altro terminale)
  server: { proxy: { "/api": "http://127.0.0.1:8787" } },
});
