import { resolve, relative, join, dirname } from "node:path";
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { defineConfig } from "vite";
import { renderSiteFiles, htmlTokens, fillTokens } from "./src/site/render.js";

// The site this build shows: site.config.json for local work. Calibrex OnAir builds each
// customer's app from the same core with their own configuration (src/site/render.js).
const localSite = () => JSON.parse(readFileSync(resolve(import.meta.dirname, "site.config.json"), "utf8"));

// Serves /site.js, /site.css, /manifest.webmanifest and the drawn logo in development, writes
// them into the build, and fills the __SITE_…__ tokens in every HTML page.
function siteFiles() {
  let outDir;
  const render = () => renderSiteFiles(localSite());
  return {
    name: "site-files",
    configResolved(config) { outDir = resolve(config.root, config.build.outDir); },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url || "").split("?")[0].replace(/^\//, "");
        const { files } = render();
        if (!(path in files)) return next();
        const type = path.endsWith(".css") ? "text/css" : path.endsWith(".js") ? "text/javascript" : path.endsWith(".svg") ? "image/svg+xml" : "application/json";
        res.setHeader("Content-Type", type + "; charset=utf-8");
        res.end(files[path]);
      });
    },
    transformIndexHtml(html) { return fillTokens(html, htmlTokens(render().site)); },
    writeBundle() {
      const { files } = render();
      for (const [path, content] of Object.entries(files)) {
        const target = join(outDir, path);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, content);
      }
    }
  };
}

// Fill the service worker's precache list with this build's files, so an installed app
// opens offline. Admin pages are left out.
function precacheServiceWorker() {
  let outDir;
  return {
    name: "precache",
    apply: "build",
    configResolved(config) { outDir = resolve(config.root, config.build.outDir); },
    closeBundle() {
      const walk = dir => readdirSync(dir).flatMap(name => {
        const path = join(dir, name);
        return statSync(path).isDirectory() ? walk(path) : [path];
      });
      const files = walk(outDir).map(f => "/" + relative(outDir, f).split("\\").join("/"))
        .filter(f => !/^\/(sw\.js|_headers|og-image[\w-]*\.jpg|admin|tv\.html|producer|pcr|studio|prompter|guest|onair)/.test(f) && !/\/(admin|tv|producer|pcr|studio|prompter|guest|onair|studiodesk|rtc|crshell|control|uilang)-/.test(f))
        .map(f => (f === "/index.html" ? "/" : f))
        .sort();
      const hash = createHash("sha256");
      for (const f of files) hash.update(f === "/" ? readFileSync(join(outDir, "index.html")) : readFileSync(join(outDir, f)));
      const swPath = join(outDir, "sw.js");
      const sw = readFileSync(swPath, "utf8")
        .replace('const BUILD = "__BUILD_ID__";', `const BUILD = "${hash.digest("hex").slice(0, 12)}";`)
        .replace("const PRECACHE = __PRECACHE__;", `const PRECACHE = ${JSON.stringify(files)};`);
      if (sw.includes("__PRECACHE__;") || sw.includes('"__BUILD_ID__"')) throw new Error("sw.js placeholders were not filled");
      writeFileSync(swPath, sw);
    }
  };
}

export default defineConfig({
  plugins: [siteFiles(), precacheServiceWorker()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        admin: resolve(import.meta.dirname, "admin.html"),
        tv: resolve(import.meta.dirname, "tv.html"),
        producer: resolve(import.meta.dirname, "producer.html"),
        pcr: resolve(import.meta.dirname, "pcr.html"),
        studio: resolve(import.meta.dirname, "studio.html"),
        guest: resolve(import.meta.dirname, "guest.html"),
        onair: resolve(import.meta.dirname, "onair.html"),
        prompter: resolve(import.meta.dirname, "prompter.html"),
        avodesk: resolve(import.meta.dirname, "avodesk.html"),
        breaking: resolve(import.meta.dirname, "breaking.html"),
        livefeed: resolve(import.meta.dirname, "livefeed.html"),
        progdesk: resolve(import.meta.dirname, "progdesk.html"),
        adsdesk: resolve(import.meta.dirname, "adsdesk.html"),
        library: resolve(import.meta.dirname, "library.html"),
        explainer: resolve(import.meta.dirname, "explainer.html"),
        newsprint: resolve(import.meta.dirname, "newsprint.html"),
        magdesk: resolve(import.meta.dirname, "magdesk.html"),
        epaper: resolve(import.meta.dirname, "epaper.html"),
        charter: resolve(import.meta.dirname, "charter.html"),
        headlines: resolve(import.meta.dirname, "headlines.html"),
        liverundown: resolve(import.meta.dirname, "liverundown.html"),
        oapdesk: resolve(import.meta.dirname, "oapdesk.html"),
        avorec: resolve(import.meta.dirname, "avorec.html")
      }
    }
  }
});
