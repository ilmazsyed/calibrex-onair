// Lets the OnAir console be installed as an app (its own icon, its own window).
if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("/console/sw.js", { scope: "/console/" }).catch(() => {}));
