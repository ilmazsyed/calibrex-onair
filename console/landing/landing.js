// Calibrex OnAir product page: header, the mock site and TV, "Try a look", case studies and the form.

// Old console bookmarks (/#/c/…) open the console, which now lives at /console/.
if (location.hash.startsWith("#/")) location.replace("/console/" + location.hash);

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Header: solid once the page scrolls; the menu on small screens.
const nav = $("#nav"), menu = $("#menu"), links = $("#links");
const onScroll = () => nav.classList.toggle("solid", scrollY > 12 || links.classList.contains("open"));
addEventListener("scroll", onScroll, { passive: true }); onScroll();
menu.addEventListener("click", () => { const open = links.classList.toggle("open"); menu.setAttribute("aria-expanded", String(open)); onScroll(); });
links.addEventListener("click", e => { if (e.target.closest("a")) { links.classList.remove("open"); menu.setAttribute("aria-expanded", "false"); onScroll(); } });
const signin = $(".signin");
document.addEventListener("click", e => { if (signin.open && !signin.contains(e.target)) signin.open = false; });

// "Try a look" works on its own copy of the hero's mock.
const hero = $("#mock"), copy = hero.cloneNode(true);
copy.id = "mockTry";
$("#tryStage").append(copy);
for (const group of $$(".chips[data-set]")) {
  group.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    for (const x of $$("button", group)) { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); }
    copy.dataset[group.dataset.set] = b.dataset.v;
  });
}

// The on-air clock and the rotating headlines.
const pad = n => String(n).padStart(2, "0");
const tickClock = () => { const d = new Date(); for (const c of $$("[data-clock]")) c.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
tickClock(); setInterval(tickClock, 1000);
const headlines = ["City council passes the new flood plan", "Markets open higher on strong exports", "Rain alert for the coast tonight", "Cup final moves to Sunday evening", "New metro line opens next month"];
let h = 0;
if (!still) setInterval(() => {
  h = (h + 1) % headlines.length;
  for (const el of $$("[data-headline]")) { el.style.opacity = "0"; setTimeout(() => { el.textContent = headlines[h]; el.style.opacity = "1"; }, 350); }
}, 4200);

// Reveal sections as they scroll into view.
const reveals = $$(".reveal");
if ("IntersectionObserver" in window && !still) {
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }, { rootMargin: "0px 0px -8% 0px", threshold: .08 });
  reveals.forEach(el => io.observe(el));
} else reveals.forEach(el => el.classList.add("in"));

// Case studies: one picture per product.
for (const c of $$("[data-case]")) {
  const img = $("[data-case-img]", c), tabs = $$('[role="tab"]', c);
  c.addEventListener("click", e => {
    const t = e.target.closest('[role="tab"]'); if (!t) return;
    for (const x of tabs) x.setAttribute("aria-selected", String(x === t));
    img.style.opacity = "0";
    const next = new Image(); next.src = t.dataset.img;
    const show = () => { img.src = t.dataset.img; img.alt = t.dataset.alt; img.style.opacity = "1"; };
    next.decode ? next.decode().then(show, show) : (next.onload = show);
  });
}

// Talk to us.
const form = $("#leadForm"), msg = $("#leadMsg");
form.addEventListener("submit", async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  msg.className = "form-msg";
  if (!String(data.name).trim()) { msg.textContent = "Please give your name."; msg.classList.add("bad"); return; }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(data.email).trim())) { msg.textContent = "Please give an e-mail address we can reply to."; msg.classList.add("bad"); return; }
  const btn = $("button[type=submit]", form);
  btn.disabled = true; msg.textContent = "Sending…";
  try {
    const r = await fetch("/api/lead", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Your note did not go through. Please try again in a minute.");
    form.reset();
    msg.textContent = "Thank you. We have your note and will reply by e-mail."; msg.classList.add("ok");
  } catch (x) {
    msg.textContent = x.message; msg.classList.add("bad");
  } finally { btn.disabled = false; }
});

for (const y of $$("[data-year]")) y.textContent = new Date().getFullYear();
