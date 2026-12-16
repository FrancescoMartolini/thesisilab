import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Tre build dalla stessa base di codice:
 *   normale (GitHub Pages)         sito, base "/"
 *   WORKER_BUILD=1 (Cloudflare)    sito + Admin + inviti, JS/CSS in /_app/ così non si scontrano con /assets/ del sito su Pages
 *   EXPORT_BUILD=1                 pacchetto per gli inviti su un dominio esterno: solo l'invito, percorsi relativi,
 *                                  in dist/_app/export/ (l'Admin lo legge da lì e lo mette nello .zip con files.json)
 * npm run build:worker le lancia in fila (prima worker, poi export).
 */
const EXPORT = !!process.env.EXPORT_BUILD;

// file di /public che servono all'invito (immagini del template, font, musica): finiscono nel pacchetto
const EXPORT_PUBLIC = ["assets/templates", "fonts/billa-mount.woff2", "audio"];
const walk = (p) => (statSync(p).isDirectory() ? readdirSync(p).flatMap((f) => walk(join(p, f))) : [p]);

function exportManifest() {
  return {
    name: "tsl-export-manifest",
    enforce: "post",   // dopo il plugin html di Vite, che emette export.html
    generateBundle(_, bundle) {
      const html = bundle["export.html"];
      if (html) {   // nel pacchetto è la pagina principale
        delete bundle["export.html"];
        this.emitFile({ type: "asset", fileName: "index.html", source: html.source });
      }
      const files = Object.keys(bundle);
      const pub = EXPORT_PUBLIC.flatMap((p) => walk(join("public", p))).map((f) => relative("public", f).split("\\").join("/"));
      // css con url("/fonts/…") assoluti: nel pacchetto diventano relativi (il css sta in assets/)
      for (const f of Object.values(bundle)) {
        if (f.type === "asset" && f.fileName.endsWith(".css")) f.source = String(f.source).replace(/url\((["']?)\/(fonts|assets|audio)\//g, "url($1../$2/");
      }
      this.emitFile({ type: "asset", fileName: "files.json", source: JSON.stringify({ built: new Date().toISOString(), files, public: pub }, null, 1) });
    },
  };
}

export default defineConfig(EXPORT
  ? {
      plugins: [react(), exportManifest()],
      base: "./",
      publicDir: false,
      build: { outDir: "dist/_app/export", emptyOutDir: true, rollupOptions: { input: "export.html" } },
    }
  : {
      plugins: [react()],
      base: "/",
      build: { assetsDir: process.env.WORKER_BUILD ? "_app" : "assets" },
      // in sviluppo le chiamate /api vanno al Worker locale (npm run dev:api in un altro terminale)
      server: { proxy: { "/api": "http://127.0.0.1:8787" } },
    });
