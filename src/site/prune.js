// Links to a page whose feature is off (src/site/gates.js) are taken out wherever they are drawn:
// the reader's app, the control room's screens and the desks. An element built around one (a
// block named in `blocks`) goes with it; an element marked data-feature="<key>" goes when that
// feature is off; a control-room quick link (data-jump) goes with its screen. Watched only when
// some feature is off, at most once a frame.
import { SITE, pathOn, on } from "./runtime.js";
import { FEATURES } from "./config.js";

const anyOff = () => Object.keys(FEATURES).some(k => !on(k));

export function pruneOff(root = document, blocks = "") {
  for (const a of root.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href");
    if (!href || /^(?:#|mailto:|tel:|javascript:)/.test(href) || (/^https?:/.test(href) && !href.startsWith(location.origin)) || pathOn(href)) continue;
    const block = blocks && a.closest(blocks);
    if (block) block.hidden = true; else a.remove();
  }
  // (the control room's quick links: data-jump="<view>" is admin.html#<view>)
  for (const el of root.querySelectorAll("[data-jump]")) if (!pathOn(`/admin.html#${el.dataset.jump}`)) el.remove();
  for (const el of root.querySelectorAll("[data-feature]")) if (!el.dataset.feature.split(/\s+/).some(k => on(k))) el.remove();
}

export function watchOff(blocks = "") {
  if (!SITE.features || !anyOff()) return;
  let queued = false;
  const run = () => { queued = false; pruneOff(document, blocks); };
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(run); } }).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
}
