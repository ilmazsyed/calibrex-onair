// The OnAir console's pages (console/), built apart from the core app: they never go into a
// customer's app. `npm run console:build` writes dist-console/, which console/wrangler.toml serves.
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  root: resolve(import.meta.dirname, "console"),
  publicDir: resolve(import.meta.dirname, "console/public"),
  build: {
    outDir: resolve(import.meta.dirname, "dist-console"),
    emptyOutDir: true,
    rollupOptions: { input: { index: resolve(import.meta.dirname, "console/index.html"), console: resolve(import.meta.dirname, "console/console/index.html"), preview: resolve(import.meta.dirname, "console/preview.html") } }
  },
  server: { fs: { allow: [import.meta.dirname] } }
});
