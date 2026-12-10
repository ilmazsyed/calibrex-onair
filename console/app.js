// The OnAir console's pages: sign-in, customers, and each customer's overview (checklist and
// settings), site wizard with the live preview, Connect, keys, builds and log.
import "./console.css";

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const S = { me: null, opts: null, rec: null, config: null, dirty: false, step: "identity", previewReady: false };

async function api(path, { method = "GET", body } = {}) {
  const r = await fetch(path, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin" });
  let d = {}; try { d = await r.json(); } catch { /* empty */ }
  if (r.status === 401 && path !== "/api/login") { S.me = null; route(); }
  if (!r.ok) throw Object.assign(new Error(d.error || `Error ${r.status}`), { data: d, status: r.status });
  return d;
}
let toastT;
function toast(msg, bad = false) { const t = $("#toast"); t.textContent = msg; t.className = bad ? "bad" : ""; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3500); }
const fail = e => toast(e.message, true);
const when = s => s ? new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
const pill = (text, kind = "") => `<span class="pill ${kind}">${esc(text)}</span>`;

/* ---------- Sign-in and first-run ---------- */
async function boot() {
  const st = await api("/api/status").catch(() => ({}));
  if (st.setup) return setupPage(st);
  try { S.me = (await api("/api/me")).staff; } catch { S.me = null; }
  if (!S.me) return loginPage();
  S.opts ??= await api("/api/options");
  $("#topNav").innerHTML = `<a href="#/">Customers</a><a href="#/releases">Releases</a>${S.me.role === "owner" ? `<a href="#/staff">Staff</a>` : ""}<span class="muted">${esc(S.me.name)}</span><button id="logout" type="button">Sign out</button>`;
  $("#logout").onclick = async () => { await api("/api/logout", { method: "POST" }); location.hash = "#/"; location.reload(); };
  route();
}
function setupPage(st) {
  $("#main").innerHTML = `<div class="panel" style="max-width:520px;margin:40px auto"><h1>Set up the console</h1><p class="muted">Create the first owner account. You need the setup token (the console Worker's SETUP_TOKEN secret).${st.vault ? "" : " <b>The VAULT_KEY secret is not set yet: keys cannot be stored until it is.</b>"}</p>
    <form id="f" class="grid2" style="grid-template-columns:1fr"><label>Setup token<input name="token" type="password" required></label><label>Your name<input name="name" required></label><label>E-mail<input name="email" type="email" required></label><label>Password (12 or more characters)<input name="password" type="password" minlength="12" required></label><button class="primary">Create the owner account</button></form></div>`;
  $("#f").onsubmit = async e => { e.preventDefault(); try { await api("/api/setup", { method: "POST", body: Object.fromEntries(new FormData(e.target)) }); boot(); } catch (x) { fail(x); } };
}
function loginPage() {
  $("#topNav").innerHTML = "";
  $("#main").innerHTML = `<div class="panel" style="max-width:420px;margin:60px auto"><h1>Sign in</h1><form id="f" class="grid2" style="grid-template-columns:1fr"><label>E-mail<input name="email" type="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button class="primary">Sign in</button></form></div>`;
  $("#f").onsubmit = async e => { e.preventDefault(); try { await api("/api/login", { method: "POST", body: Object.fromEntries(new FormData(e.target)) }); boot(); } catch (x) { fail(x); } };
}

/* ---------- Routes ---------- */
function route() {
  if (!S.me) return loginPage();
  if (S.dirty && !confirm("Leave without saving the site?")) return;
  S.dirty = false;
  const h = location.hash.replace(/^#\/?/, "").split("/");
  if (h[0] === "staff") return staffPage();
  if (h[0] === "releases") return import("./build.js").then(m => m.releasesPage({ api, $, $$, esc, pill, when, toast, fail }));
  if (h[0] === "c" && h[1]) return customerPage(h[1], h[2] || "overview");
  return customersPage();
}
addEventListener("hashchange", route);
addEventListener("beforeunload", e => { if (S.dirty) { e.preventDefault(); e.returnValue = ""; } });

/* ---------- Customers ---------- */
async function customersPage() {
  const { customers } = await api("/api/customers");
  const health = c => c.healthy == null ? pill("not built") : c.healthy ? pill("up", "ok") : pill("down", "bad");
  $("#main").innerHTML = `<div class="row" style="justify-content:space-between"><div><h1>Customers</h1><p class="muted">Each customer's app runs in their own Cloudflare account.</p></div></div>
    <div class="panel"><table><thead><tr><th>Customer</th><th>Status</th><th>Cloudflare</th><th>Last build</th><th>Health</th></tr></thead><tbody>
    ${customers.map(c => `<tr><td><a href="#/c/${c.id}"><b>${esc(c.name)}</b></a><br><small class="muted">${esc(c.settings.domain || (c.subdomain ? `${c.settings.workerName}.${c.subdomain}.workers.dev` : c.id))}</small></td><td>${pill(c.status, c.status === "live" ? "ok" : c.status === "suspended" ? "warn" : "")}</td><td>${c.connected ? pill("connected", "ok") : pill("not connected")}</td><td>${c.lastDeploy ? `${pill(c.lastDeploy.status, c.lastDeploy.status === "done" ? "ok" : c.lastDeploy.status === "failed" ? "bad" : "warn")} <small class="muted">${esc(c.lastDeploy.kind)} · ${when(c.lastDeploy.at)}</small>` : "—"}</td><td>${health(c)}</td></tr>`).join("") || `<tr><td colspan="5" class="muted">No customers yet.</td></tr>`}
    </tbody></table></div>
    <div class="panel"><h2>New customer</h2><form id="nc" class="grid2"><label>Customer (the newsroom's name)<input name="name" required maxlength="80"></label><label>Starting style<select name="style">${Object.entries(S.opts.styles).map(([k, s]) => `<option value="${k}">${esc(s.label)}</option>`).join("")}</select></label><label>Contact name<input name="contactName"></label><label>Contact e-mail<input name="contactEmail" type="email"></label><div><button class="primary">Add the customer</button></div></form></div>`;
  $("#nc").onsubmit = async e => { e.preventDefault(); try { const r = await api("/api/customers", { method: "POST", body: Object.fromEntries(new FormData(e.target)) }); location.hash = `#/c/${r.id}/site`; } catch (x) { fail(x); } };
}

async function staffPage() {
  const { staff } = await api("/api/staff");
  $("#main").innerHTML = `<h1>Staff</h1><div class="panel"><table><thead><tr><th>Name</th><th>E-mail</th><th>Role</th><th>Last sign-in</th></tr></thead><tbody>${staff.map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.email)}</td><td>${pill(s.role)}</td><td>${when(s.last_login)}</td></tr>`).join("")}</tbody></table></div>
    <div class="panel"><h2>Add staff</h2><form id="f" class="grid2"><label>Name<input name="name" required></label><label>E-mail<input name="email" type="email" required></label><label>Password (12 or more characters; they change it later)<input name="password" type="password" minlength="12" required></label><label>Role<select name="role"><option value="operator">Operator</option><option value="owner">Owner (can add staff)</option></select></label><div><button class="primary">Add</button></div></form></div>`;
  $("#f").onsubmit = async e => { e.preventDefault(); try { await api("/api/staff", { method: "POST", body: Object.fromEntries(new FormData(e.target)) }); toast("Added."); staffPage(); } catch (x) { fail(x); } };
}

/* ---------- One customer ---------- */
const TABS = [["overview", "Overview"], ["site", "Site"], ["connect", "Connect"], ["keys", "Keys"], ["build", "Build"], ["log", "Log"]];
async function customerPage(id, tab) {
  try { S.rec = await api(`/api/customers/${id}`); } catch (e) { $("#main").innerHTML = `<p class="pad">${esc(e.message)}</p>`; return; }
  const c = S.rec.customer;
  $("#main").innerHTML = `<div class="row" style="justify-content:space-between"><div><a href="#/">← Customers</a><h1>${esc(c.name)} ${pill(c.status, c.status === "live" ? "ok" : c.status === "suspended" ? "warn" : "")}</h1></div></div>
    <nav class="tabs">${TABS.map(([k, n]) => `<a href="#/c/${id}/${k}" class="${tab === k ? "on" : ""}">${n}</a>`).join("")}</nav><div id="tab"></div>`;
  ({ overview, site: siteTab, connect, keys, build: buildTab, log })[tab]?.(id);
}

function overview(id) {
  const r = S.rec, c = r.customer, s = c.settings || {}, cl = r.checklist;
  const mark = row => row.done ? `<span class="mark" style="color:var(--ok)">✔</span>` : `<span class="mark" style="color:var(--warn)">○</span>`;
  $("#tab").innerHTML = `<div class="grid2" style="align-items:start"><div class="panel"><h2>Checklist ${cl.ready ? pill("ready to build", "ok") : pill("not ready", "warn")}</h2>
      ${cl.rows.map(row => `<div class="check-row">${mark(row)}<div><b>${esc(row.label)}</b><div class="how">${esc(row.detail)}</div></div><div>${pill(row.who === "customer" ? "customer" : "Calibrex")}</div></div>`).join("")}</div>
    <div class="panel"><h2>Customer and deployment</h2><form id="f" class="grid2">
      <label>Customer name<input name="name" value="${esc(c.name)}"></label><label>Contact name<input name="contactName" value="${esc(c.contact_name)}"></label>
      <label>Contact e-mail<input name="contactEmail" value="${esc(c.contact_email)}"></label>
      ${Object.entries(S.opts.settings).map(([k, label]) => `<label>${esc(label)}<input name="s.${k}" value="${esc(s[k] || "")}"></label>`).join("")}
      <label style="grid-column:1/-1">Notes<textarea name="notes" style="min-height:70px;font-family:inherit">${esc(c.notes)}</textarea></label>
      <div><button class="primary">Save</button></div></form></div></div>`;
  $("#f").onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target)), settings = {};
    for (const [k, v] of Object.entries(f)) if (k.startsWith("s.")) { settings[k.slice(2)] = v; delete f[k]; }
    try { await api(`/api/customers/${id}`, { method: "PUT", body: { ...f, settings } }); toast("Saved."); customerPage(id, "overview"); } catch (x) { fail(x); }
  };
}

/* ---------- The site wizard, with the live preview ---------- */
const getAt = (o, path) => path.split(".").reduce((x, k) => x?.[k], o);
function setAt(o, path, v) { const ks = path.split("."); let x = o; for (const k of ks.slice(0, -1)) x = x[k] = (x[k] && typeof x[k] === "object") ? x[k] : {}; x[ks.at(-1)] = v; }
const STEPS = [["identity", "Name"], ["languages", "Languages"], ["look", "Look"], ["onair", "On air"], ["desks", "Desks"], ["region", "Region"], ["features", "Features"], ["contact", "Contact"], ["pictures", "Pictures"], ["json", "Advanced"]];

function siteTab(id) {
  S.config = structuredClone(S.rec.config || {});
  S.dirty = false; S.previewReady = false;
  $("#tab").innerHTML = `<div class="wizard"><div><div class="panel"><div class="steps">${STEPS.map(([k, n]) => `<button type="button" data-step="${k}" class="${S.step === k ? "on" : ""}">${n}</button>`).join("")}</div><div id="step"></div></div>
      <div class="panel"><div class="row"><input id="note" placeholder="What changed (for the history)" style="flex:1"><button class="primary" id="save" type="button">Save the site</button></div><ul class="errors" id="errs"></ul><p class="muted" id="warns"></p>
      <details><summary>History (${S.rec.versions.length})</summary>${S.rec.versions.map(v => `<div class="row" style="justify-content:space-between;padding:4px 0"><span><b>v${v.id}</b> ${esc(v.note || "")}</span><span class="muted">${when(v.created_at)} <button type="button" data-load="${v.id}">Load</button></span></div>`).join("")}</details></div></div>
    <div class="preview"><div class="pv-tabs"><button type="button" data-pview="site">Website</button><button type="button" data-pview="tv">Live TV</button></div><iframe id="pv" src="/preview.html" title="Live preview"></iframe></div></div>`;
  $$("[data-step]").forEach(b => b.onclick = () => { S.step = b.dataset.step; S.pview = null; $$("[data-step]").forEach(x => x.classList.toggle("on", x === b)); drawStep(); preview(); });
  $$("[data-pview]").forEach(b => b.onclick = () => { S.pview = b.dataset.pview; preview(); });
  $("#save").onclick = () => saveSite(id);
  $$("[data-load]").forEach(b => b.onclick = async () => { const { version } = await api(`/api/customers/${id}/site/${b.dataset.load}`); S.config = version.config; S.dirty = true; drawStep(); preview(); toast(`Loaded v${version.id}. Save to make it current.`); });
  drawStep();
}
addEventListener("message", e => { if (e.origin === location.origin && e.data?.type === "preview-ready") { S.previewReady = true; preview(); } });

let pvT;
function preview() {
  clearTimeout(pvT);
  pvT = setTimeout(async () => {
    if (!S.previewReady || !$("#pv")) return;
    try {
      const r = await api("/api/preview", { method: "POST", body: { config: S.config } });
      $("#errs").innerHTML = r.errors.map(x => `<li>${esc(x)}</li>`).join("");
      $("#warns").textContent = r.warnings.join(" ");
      if (r.errors.length) return;
      const uploads = Object.fromEntries((S.rec.uploads || []).map(u => [u.slot, `/api/customers/${S.rec.customer.id}/uploads/${u.slot}?h=${u.sha256.slice(0, 8)}`]));
      // The "On air" step shows the TV channel; the tabs above the preview choose either view.
      const view = S.pview || (S.step === "onair" ? "tv" : "site");
      $$("[data-pview]").forEach(b => b.classList.toggle("on", b.dataset.pview === view));
      $("#pv").contentWindow.postMessage({ type: "site", view, config: S.config, css: r.css, uploads }, location.origin);
    } catch (e) { fail(e); }
  }, 250);
}
function changed() { S.dirty = true; preview(); }

const langs = () => S.config.languages?.enabled || ["en"];
const field = (path, label, attrs = "") => `<label>${esc(label)}<input data-path="${path}" value="${esc(getAt(S.config, path) ?? "")}" ${attrs}></label>`;
const perLang = (key, label) => `<h3>${esc(label)}</h3><div class="grid2">${langs().map(l => field(`${key}.${l}`, S.opts.languages[l]?.name || l, `lang="${l}"`)).join("")}</div>`;
const choice = (path, list, names = {}) => `<div class="choices">${list.map(v => `<button type="button" data-choice="${path}" data-v="${v}" class="${(getAt(S.config, path) ?? list[0]) === v ? "on" : ""}">${names[v] || v}</button>`).join("")}</div>`;

function drawStep() {
  const C = S.config, O = S.opts, st = S.step;
  let h = "";
  if (st === "identity") h = `${perLang("name", "Name")}${perLang("short", "Short name (the TV bug, the app icon)")}${perLang("tagline", "Tagline")}${perLang("description", "Description (search engines)")}
    <div class="grid2">${field("owner", "Owner (legal name)")}${field("editor", "Editor")}</div>`;
  if (st === "languages") h = `<h3>Languages the site publishes in</h3>${Object.entries(O.languages).map(([k, l]) => `<label class="check"><input type="checkbox" data-lang="${k}" ${langs().includes(k) ? "checked" : ""}> ${esc(l.name)} (${esc(l.native)})</label>`).join("")}
    <h3>Main language (the bare address, the TV and the e-paper)</h3><select data-path="languages.default">${langs().map(l => `<option value="${l}" ${C.languages?.default === l ? "selected" : ""}>${esc(O.languages[l].name)}</option>`).join("")}</select>`;
  if (st === "look") h = `<h3>Starting palettes</h3><div class="swatches">${Object.entries(O.palettes).map(([k, p]) => `<button type="button" class="swatch" data-palette="${k}"><i style="background:${p.primary}"></i><i style="background:${p.secondary}"></i><i style="background:${p.accent}"></i>${esc(p.name)}</button>`).join("")}</div>
    <h3>Colours</h3><div class="grid3">${[["primary", "Brand"], ["secondary", "Second"], ["accent", "Accent"], ["ink", "Text"], ["bg", "Background"]].map(([k, n]) => `<label>${n}<input type="color" data-path="palette.${k}" value="${esc(C.palette?.[k] || "#000000")}"></label>`).join("")}</div>
    <h3>Fonts</h3><div class="grid3">${["headline", "body", "display"].map(k => `<label>${k[0].toUpperCase() + k.slice(1)}<input list="f-${k}" data-path="fonts.${k}" value="${esc(C.fonts?.[k] || "")}"><datalist id="f-${k}">${O.fonts[k].map(f => `<option value="${esc(f)}">`).join("")}</datalist></label>`).join("")}</div>
    ${langs().filter(l => O.fonts[l]).map(l => `<div class="grid2">${["headline", "body"].map(k => `<label>${esc(O.languages[l].name)} ${k}<input list="f-${l}-${k}" data-path="fonts.scripts.${l}.${k}" value="${esc(C.fonts?.scripts?.[l]?.[k] || "")}"><datalist id="f-${l}-${k}">${O.fonts[l][k].map(f => `<option value="${esc(f)}">`).join("")}</datalist></label>`).join("")}</div>`).join("")}
    <h3>Home page</h3>${choice("layout.home", O.layouts.home)}<h3>Header</h3>${choice("layout.header", O.layouts.header)}<h3>Cards</h3>${choice("layout.cards", O.layouts.cards)}<h3>Spacing</h3>${choice("layout.density", O.layouts.density)}
    <h3>Colour fill</h3><p class="muted">Solid brand colour, or a gradient from the brand colour into the second colour (bands, buttons, on-air tags).</p>${choice("layout.fill", O.layouts.fill)}
    <h3>Readers first see</h3><p class="muted">The site's starting theme. Readers can still switch between light and dark.</p>${choice("layout.theme", O.themes)}
    <h3>Corners</h3><label>Radius: <b id="rv">${Number(C.layout?.radius ?? 16)}</b> px<input type="range" min="0" max="32" data-path="layout.radius" data-num value="${Number(C.layout?.radius ?? 16)}"></label>`;
  if (st === "onair") h = `<p class="muted">How the TV channel's graphics look over the picture.</p><h3>Channel theme</h3><p class="muted">What kind of channel it is: the theme sets the moving studio background, the scene changes and the mood of the built-in music. See it in the Live TV preview.</p>${choice("onair.genre", O.layouts.genre || ["daily"], O.genreNames || {})}<h3>Jacket (logo, LIVE, clock, straps)</h3>${choice("onair.jacket", O.layouts.jacket)}<h3>Ticker</h3>${choice("onair.ticker", O.layouts.ticker)}<h3>Studio background</h3>${choice("onair.background", O.layouts.background)}`;
  if (st === "desks") h = `<p class="muted">The newsroom's sections. The slug is the address (/desk/slug); names per language. A desk may have its own colour for its section on the site (multi-colour); "Brand" uses the brand colour.</p><div class="desk-row muted" style="grid-template-columns:110px repeat(${langs().length},1fr) 96px 36px"><b>Slug</b>${langs().map(l => `<b>${esc(O.languages[l].name)}</b>`).join("")}<b>Colour</b></div>
    ${(C.desks || []).map((d, i) => `<div class="desk-row" style="grid-template-columns:110px repeat(${langs().length},1fr) 96px 36px">${field(`desks.${i}.slug`, "")}${langs().map(l => field(`desks.${i}.name.${l}`, "")).join("")}<span class="desk-colour">${d.color ? `<input type="color" data-path="desks.${i}.color" value="${esc(d.color)}" title="The desk's colour"><button type="button" data-deskbrand="${i}" title="Use the brand colour">↺</button>` : `<button type="button" data-deskcolour="${i}">Brand</button>`}</span><button type="button" data-deldesk="${i}" title="Remove">✕</button></div>`).join("")}
    <button type="button" id="adddesk">Add a desk</button>`;
  if (st === "region") h = `<div class="grid2">${field("region.country", "Country (two letters, e.g. NG)", 'maxlength="2"')}${field("region.timezone", "Time zone (e.g. Africa/Lagos)")}${field("region.city", "Home city")}</div><p class="muted">The region decides the story map, the weather places, the market board and how wire stories are filed. More (places, politics words, the exchange) in Advanced.</p>`;
  if (st === "features") h = ["publishing", "tv"].map(g => `<h3>${g === "tv" ? "Television" : "Publishing"}</h3>${Object.entries(O.features).filter(([, f]) => f.group === g).map(([k, f]) => `<label class="check"><input type="checkbox" data-feature="${k}" ${C.features?.[k] || f.always ? "checked" : ""} ${f.always ? "disabled" : ""}> ${esc(f.label)}${f.needs ? ` <small class="muted">(needs ${f.needs.join(", ")})</small>` : ""}</label>`).join("")}`).join("");
  if (st === "contact") h = `<h3>Contact</h3><div class="grid2">${["email", "phone", "address"].map(k => field(`contact.${k}`, k)).join("")}</div><h3>Social</h3><div class="grid2">${["x", "youtube", "facebook", "instagram", "newsletter"].map(k => field(`social.${k}`, k === "newsletter" ? "Newsletter (subscribe link)" : k)).join("")}</div><p class="muted">Legal pages and the editorial charter are in Advanced.</p>`;
  if (st === "pictures") h = `<p class="muted">The customer's own pictures, whole: never a crop of a logo. Without one, the app draws it from the name and colours.</p><div class="uploads">${Object.entries(O.uploads).map(([slot, label]) => { const u = (S.rec.uploads || []).find(x => x.slot === slot); return `<div class="upload"><b>${esc(label)}</b>${u ? `<img src="/api/customers/${S.rec.customer.id}/uploads/${slot}?h=${u.sha256.slice(0, 8)}" alt=""><button type="button" class="danger" data-rmup="${slot}">Remove</button>` : `<p class="muted">Drawn from the name.</p>`}<input type="file" accept="image/png,image/webp,image/jpeg,image/svg+xml" data-up="${slot}"></div>`; }).join("")}</div>`;
  if (st === "json") h = `<p class="muted">The whole site configuration. Everything the wizard sets, and the rest (legal pages, charter, places, the market).</p><textarea id="json" style="min-height:460px">${esc(JSON.stringify(C, null, 2))}</textarea><button type="button" id="applyjson">Apply</button>`;
  $("#step").innerHTML = h;
  bindStep();
}
function bindStep() {
  $$("#step [data-path]").forEach(el => el.oninput = () => {
    const v = el.dataset.num != null ? Number(el.value) : el.value;
    setAt(S.config, el.dataset.path, v);
    if (el.dataset.path === "layout.radius") $("#rv").textContent = v;
    changed();
  });
  $$("#step [data-choice]").forEach(b => b.onclick = () => { setAt(S.config, b.dataset.choice, b.dataset.v); $$(`#step [data-choice="${b.dataset.choice}"]`).forEach(x => x.classList.toggle("on", x === b)); changed(); });
  $$("#step [data-palette]").forEach(b => b.onclick = () => { const { name, ...p } = S.opts.palettes[b.dataset.palette]; S.config.palette = { ...S.config.palette, ...p }; drawStep(); changed(); });
  $$("#step [data-lang]").forEach(b => b.onchange = () => {
    const on = new Set(langs()); b.checked ? on.add(b.dataset.lang) : on.delete(b.dataset.lang);
    if (!on.size) { b.checked = true; return; }
    S.config.languages = { ...S.config.languages, enabled: Object.keys(S.opts.languages).filter(l => on.has(l)) };
    if (!on.has(S.config.languages.default)) S.config.languages.default = S.config.languages.enabled[0];
    drawStep(); changed();
  });
  $$("#step [data-feature]").forEach(b => b.onchange = () => { S.config.features = { ...S.config.features, [b.dataset.feature]: b.checked }; changed(); });
  $$("#step [data-deldesk]").forEach(b => b.onclick = () => { S.config.desks.splice(Number(b.dataset.deldesk), 1); drawStep(); changed(); });
  $$("#step [data-deskcolour]").forEach(b => b.onclick = () => { S.config.desks[+b.dataset.deskcolour].color = S.config.palette?.accent || "#1F4FD1"; drawStep(); changed(); });
  $$("#step [data-deskbrand]").forEach(b => b.onclick = () => { delete S.config.desks[+b.dataset.deskbrand].color; drawStep(); changed(); });
  $("#adddesk") && ($("#adddesk").onclick = () => { (S.config.desks ||= []).push({ slug: "new-desk", name: Object.fromEntries(langs().map(l => [l, ""])) }); drawStep(); changed(); });
  $("#applyjson") && ($("#applyjson").onclick = () => { try { S.config = JSON.parse($("#json").value); changed(); toast("Applied. Save to keep it."); } catch (e) { toast(`Not valid JSON: ${e.message}`, true); } });
  $$("#step [data-up]").forEach(inp => inp.onchange = () => upload(inp.dataset.up, inp.files[0]));
  $$("#step [data-rmup]").forEach(b => b.onclick = async () => { if (!confirm("Remove this picture?")) return; await api(`/api/customers/${S.rec.customer.id}/uploads/${b.dataset.rmup}`, { method: "DELETE" }).catch(fail); reloadKeepingStep(); });
}
async function reloadKeepingStep() { S.dirty = false; S.rec = await api(`/api/customers/${S.rec.customer.id}`); siteTab(S.rec.customer.id); }
async function upload(slot, file) {
  if (!file) return;
  if (S.dirty && !confirm("Uploading saves a new version from the last saved site; unsaved changes here will be lost. Go on?")) return;
  if (file.size > 1e6) return toast("The picture must be under 1 MB.", true);
  const data = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(",")[1]); fr.readAsDataURL(file); });
  const dim = await new Promise(r => { const im = new Image(); im.onload = () => r([im.naturalWidth, im.naturalHeight]); im.onerror = () => r([0, 0]); im.src = URL.createObjectURL(file); });
  try { await api(`/api/customers/${S.rec.customer.id}/uploads/${slot}`, { method: "PUT", body: { type: file.type, data, width: dim[0], height: dim[1] } }); toast("Uploaded."); reloadKeepingStep(); } catch (e) { fail(e); }
}
async function saveSite(id) {
  try {
    const r = await api(`/api/customers/${id}/site`, { method: "PUT", body: { config: S.config, note: $("#note").value } });
    S.dirty = false; toast(`Saved as v${r.version}.`);
    S.rec = await api(`/api/customers/${id}`); siteTab(id);
  } catch (e) { $("#errs").innerHTML = (e.data?.errors || [e.message]).map(x => `<li>${esc(x)}</li>`).join(""); toast("Not saved: see the problems.", true); }
}

/* ---------- Connect ---------- */
function connect(id) {
  const r = S.rec, conn = r.connection;
  const mark = c => c.ok === true ? `<span class="mark" style="color:var(--ok)">✔</span>` : c.ok === "warn" ? `<span class="mark" style="color:var(--warn)">!</span>` : `<span class="mark" style="color:var(--bad)">✕</span>`;
  $("#tab").innerHTML = `<div class="grid2" style="align-items:start"><div class="panel"><h2>The customer's Cloudflare account</h2>
    <ol class="how" style="white-space:normal;padding-left:18px"><li>The customer signs up at dash.cloudflare.com (the free plan is enough) and opens Workers & Pages once to choose a workers.dev address.</li>
      <li>They copy the <b>Account ID</b> (the account's home page, right-hand side).</li>
      <li>They create an API token: My Profile → API Tokens → Create Token → Custom token, with these permissions, for their account only:<ul>${r.permissions.map(p => `<li>${esc(p[0])} › ${esc(p[1])} › <b>${esc(p[2])}</b> <span class="muted">(${esc(p[3])})</span></li>`).join("")}</ul></li>
      <li>They send both to Calibrex (the token by a private channel). You enter them here; the token is stored encrypted and never shown again.</li></ol>
    <form id="f" class="grid2" style="grid-template-columns:1fr"><label>Account ID<input name="accountId" value="${esc(conn?.account_id || "")}" pattern="[0-9a-f]{32}" required></label>
      <label>API token ${r.hasToken ? pill(`stored ${r.secrets.__cloudflare}`, "ok") : ""}<input name="token" type="password" autocomplete="off" placeholder="${r.hasToken ? "Leave empty to keep the stored token" : "Paste the token"}"></label>
      <div class="row"><button class="primary">Save and check</button>${r.hasToken ? `<button type="button" id="recheck">Check again</button><button type="button" class="danger" id="rmtoken">Remove the token</button>` : ""}</div></form></div>
    <div class="panel"><h2>Checks ${conn?.verified_at ? `<small class="muted">${when(conn.verified_at)}</small>` : ""}</h2><div id="checks">${(conn?.checks || []).map(c => `<div class="check-row">${mark(c)}<div><b>${esc(c.label)}</b><div class="how">${esc(c.detail)}</div></div><div></div></div>`).join("") || `<p class="muted">Not checked yet.</p>`}</div></div></div>`;
  $("#f").onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); if (!f.token) delete f.token;
    try { const x = await api(`/api/customers/${id}/connect`, { method: "PUT", body: f }); toast(x.ok ? "Connected: every check passed." : "Saved, but some checks failed.", !x.ok); customerPage(id, "connect"); } catch (x) { fail(x); } };
  $("#recheck") && ($("#recheck").onclick = async () => { try { const x = await api(`/api/customers/${id}/connect`, { method: "POST" }); toast(x.ok ? "Every check passed." : "Some checks failed.", !x.ok); customerPage(id, "connect"); } catch (x) { fail(x); } });
  $("#rmtoken") && ($("#rmtoken").onclick = async () => { if (!confirm("Remove the stored token? Builds stop until a new one is entered.")) return; await api(`/api/customers/${id}/connect`, { method: "DELETE" }).catch(fail); customerPage(id, "connect"); });
}

/* ---------- Keys ---------- */
function keys(id) {
  const r = S.rec, need = new Set(r.keysNeeded);
  const card = ([k, v]) => `<div class="panel"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(v.label)} ${need.has(k) ? pill("needed", "warn") : pill("optional")}</h2><span>${r.secrets[k] ? pill(`stored ${r.secrets[k]}`, "ok") : pill("not set")} ${pill(v.who === "customer" ? "from the customer" : "Calibrex sets it")}</span></div>
    <p class="how">${esc(v.how)}</p><form class="row" data-key="${k}"><input name="value" type="password" autocomplete="off" placeholder="${r.secrets[k] ? "Enter a new value to replace it" : "Paste the value"}" style="flex:1"><button class="primary">Save</button>${r.secrets[k] ? `<button type="button" class="danger" data-rmkey="${k}">Remove</button>` : ""}</form></div>`;
  const all = Object.entries(S.opts.keys);
  $("#tab").innerHTML = `<p class="muted">Keys are stored encrypted, set on the app's Worker at each build, and never shown again.</p>${all.filter(([k]) => need.has(k)).map(card).join("")}<details><summary>Optional keys</summary>${all.filter(([k]) => !need.has(k)).map(card).join("")}</details>`;
  $$("[data-key]").forEach(f => f.onsubmit = async e => { e.preventDefault(); try { await api(`/api/customers/${id}/keys/${f.dataset.key}`, { method: "PUT", body: { value: new FormData(f).get("value") } }); toast("Stored."); customerPage(id, "keys"); } catch (x) { fail(x); } });
  $$("[data-rmkey]").forEach(b => b.onclick = async () => { if (!confirm("Remove this key?")) return; await api(`/api/customers/${id}/keys/${b.dataset.rmkey}`, { method: "DELETE" }).catch(fail); customerPage(id, "keys"); });
}

/* ---------- Build (Phase 4) and log ---------- */
async function buildTab(id) {
  const mod = await import("./build.js");
  mod.buildTab({ id, S, api, $, $$, esc, pill, when, toast, fail, reload: () => customerPage(id, "build") });
}
async function log(id) {
  const { audit } = await api(`/api/customers/${id}/audit`);
  $("#tab").innerHTML = `<div class="panel"><table><thead><tr><th>When</th><th>Who</th><th>What</th><th>Detail</th></tr></thead><tbody>${audit.map(a => `<tr><td>${when(a.at)}</td><td>${esc(a.who || "—")}</td><td>${esc(a.action)}</td><td><small>${esc(a.detail)}</small></td></tr>`).join("") || `<tr><td colspan="4" class="muted">Nothing yet.</td></tr>`}</tbody></table></div>`;
}

boot();
