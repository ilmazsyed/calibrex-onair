// The Build tab (a customer's builds: deploy, rollback, suspend, resume, health) and the
// Releases page. A build runs as small steps: this page asks for the next one until it is done;
// if the page is closed, the console's schedule carries on.

const kindPill = (pill, d) => pill(d.status, d.status === "done" ? "ok" : d.status === "failed" ? "bad" : "warn");
const KIND = { deploy: "Build", rollback: "Roll back", resume: "Resume", suspend: "Suspend" };

export async function buildTab(ctx) {
  const { id, api, $, $$, esc, pill, when, toast, fail, reload } = ctx;
  const d = await api(`/api/customers/${id}/deploys`);
  const running = d.deploys.find(x => x.status === "running");
  const h = d.health;
  const relOpts = d.releases.map(r => `<option value="${esc(r.version)}">${esc(r.version)}${r.notes ? ` · ${esc(r.notes.slice(0, 50))}` : ""}</option>`).join("");
  const verOpts = d.versions.map(v => `<option value="${v.id}">v${v.id}${v.note ? ` · ${esc(v.note.slice(0, 50))}` : ""}${v.id === d.siteVersion ? " (current)" : ""}</option>`).join("");
  const blockers = [!d.connected && "Connect the customer's Cloudflare account (the Connect page)", ...d.missing.filter(x => d.connected || !/token/i.test(x)), !d.releases.length && "Upload a release (scripts/release.mjs)"].filter(Boolean);

  $("#tab").innerHTML = `
  <div class="grid2" style="align-items:start">
    <div class="panel"><h2>The app ${pill(d.status, d.status === "live" ? "ok" : d.status === "suspended" ? "warn" : "")}</h2>
      ${d.live ? `<p><a href="${esc(d.live.url)}" target="_blank" rel="noopener">${esc(d.live.url)}</a></p><p class="muted">Release ${esc(d.live.release)}, site v${d.live.site_version} (build #${d.live.id}).</p>` : `<p class="muted">Not built yet.</p>`}
      ${h ? `<p>Health: ${h.ok ? pill("up", "ok") : pill("down", "bad")} <small class="muted">${when(h.checked_at)} · ${h.ms} ms${h.detail ? ` · ${esc(h.detail)}` : ""}</small></p>` : ""}
      <div class="row">
        ${d.status === "live" ? `<button id="suspend" class="danger" type="button"${running ? " disabled" : ""}>Suspend the app</button>` : ""}
        ${d.status === "suspended" ? `<button id="resume" class="primary" type="button"${running ? " disabled" : ""}>Resume the app</button>` : ""}
      </div>
      <p class="muted" style="font-size:13px">Suspending stops the schedules and closes the app's addresses. The app, its database and its keys stay in the customer's account; resuming builds the last live version again.</p>
    </div>
    <div class="panel"><h2>${d.live ? "Update the app" : "Build the app"}</h2>
      ${blockers.length ? `<p>${pill("not ready", "warn")}</p><ul class="errors">${blockers.map(b => `<li>${esc(b)}</li>`).join("")}</ul>` : ""}
      <form id="bf" class="grid2"><label>Release<select name="release">${relOpts || "<option value=''>No release yet</option>"}</select></label>
        <label>Site version<select name="siteVersion">${verOpts}</select></label>
        <div><button class="primary"${blockers.length || running ? " disabled" : ""}>${d.live ? "Build and update" : "Build"}</button></div></form>
      <p class="muted" style="font-size:13px">Everything runs in the customer's own account: the database, the files, the Worker, its keys and schedules, then a check that the app answers.</p>
    </div>
  </div>
  <div id="run"></div>
  <div class="panel"><h2>Builds</h2><table><thead><tr><th>#</th><th>What</th><th>Release · site</th><th>Status</th><th>Started</th><th>By</th><th></th></tr></thead><tbody>
    ${d.deploys.map(x => `<tr><td>${x.id}</td><td>${esc(KIND[x.kind] || x.kind)}</td><td>${x.release ? `${esc(x.release)} · v${x.siteVersion}` : "—"}</td><td>${kindPill(pill, x)}${x.warning ? ` ${pill("warning", "warn")}` : ""}</td><td>${when(x.startedAt)}</td><td>${esc(x.by)}</td>
      <td class="row"><button type="button" data-show="${x.id}">Log</button>${x.status === "done" && x.kind !== "suspend" && d.live && x.id !== d.live.id && !running ? `<button type="button" data-rollback="${x.id}">Roll back to this</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="7" class="muted">No builds yet.</td></tr>`}
  </tbody></table></div>`;

  const start = async (body, confirmText) => {
    if (confirmText && !confirm(confirmText)) return;
    try { const r = await api(`/api/customers/${id}/deploys`, { method: "POST", body }); follow(r.id); } catch (e) { fail(e); }
  };
  $("#bf").onsubmit = e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); start({ kind: "deploy", release: f.release, siteVersion: Number(f.siteVersion) }); };
  $("#suspend") && ($("#suspend").onclick = () => start({ kind: "suspend" }, "Suspend the app? Its addresses close until it is resumed."));
  $("#resume") && ($("#resume").onclick = () => start({ kind: "resume" }));
  $$("[data-rollback]").forEach(b => b.onclick = () => start({ kind: "rollback", to: Number(b.dataset.rollback) }, `Roll back to build #${b.dataset.rollback}'s release and site version?`));
  $$("[data-show]").forEach(b => b.onclick = async () => { const { deploy } = await api(`/api/customers/${id}/deploys/${b.dataset.show}`); draw(deploy); });

  function draw(x) {
    $("#run").innerHTML = `<div class="panel"><h2>${esc(KIND[x.kind] || x.kind)} #${x.id} ${kindPill(pill, x)}</h2>
      <ol class="steps-run">${x.steps.map((s, i) => `<li class="${i < x.step ? "done" : i === x.step && x.status === "running" ? "now" : x.status === "failed" && i === x.step ? "bad" : ""}">${esc(s)}</li>`).join("")}</ol>
      ${x.url && x.status === "done" ? `<p>The app: <a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.url)}</a></p>` : ""}
      ${x.warning ? `<p class="errors">${esc(x.warning)}</p>` : ""}
      <pre class="log">${esc(x.log || "Starting…")}</pre>
      ${x.status === "running" ? `<button id="stop" class="danger" type="button">Stop</button>` : ""}</div>`;
    $("#stop") && ($("#stop").onclick = async () => { try { await api(`/api/customers/${id}/deploys/${x.id}/stop`, { method: "POST" }); reload(); } catch (e) { fail(e); } });
    const log = $("#run .log"); log.scrollTop = log.scrollHeight;
  }
  // Asks for each step in turn while this page is open.
  async function follow(did) {
    let x = (await api(`/api/customers/${id}/deploys/${did}`)).deploy;
    draw(x);
    while (x.status === "running" && location.hash.endsWith("/build")) {
      if (x.waitMs) await new Promise(r => setTimeout(r, Math.min(x.waitMs, 6000)));
      try { x = (await api(`/api/customers/${id}/deploys/${did}/step`, { method: "POST" })).deploy; }
      catch (e) { toast(e.message, true); await new Promise(r => setTimeout(r, 3000)); continue; }
      draw(x);
    }
    if (x.status === "done") toast(`${KIND[x.kind] || "Build"} #${x.id} finished.`);
    if (x.status === "failed") toast(`${KIND[x.kind] || "Build"} #${x.id} failed: see the log.`, true);
    if (x.status !== "running" && location.hash.endsWith("/build")) setTimeout(reload, 1500);
  }
  if (running) follow(running.id);
}

export async function releasesPage({ api, $, $$, esc, pill, when, toast, fail }) {
  const { releases } = await api("/api/releases");
  const mb = n => `${(n / 1e6).toFixed(1)} MB`;
  $("#main").innerHTML = `<h1>Releases</h1><p class="muted">Each release is the core every customer's app is built from, with nothing of any customer in it. Build and upload one with <code>node scripts/release.mjs --upload &lt;console address&gt;</code> (with RELEASE_TOKEN set), then choose it on a customer's Build tab.</p>
    <div class="panel"><table><thead><tr><th>Version</th><th>Files</th><th>Size</th><th>Customers on it</th><th>Uploaded</th><th>Notes</th></tr></thead><tbody>
    ${releases.map(r => `<tr><td><b>${esc(r.version)}</b> ${r.published ? "" : pill("uploading", "warn")}<br><small class="muted">commit ${esc(r.commit || "")}</small></td><td>${r.files} + ${r.modules} modules</td><td>${mb(r.size)}</td><td>${r.customers}</td><td>${when(r.created_at)}</td>
      <td><form class="row" data-notes="${esc(r.version)}"><input name="notes" value="${esc(r.notes)}" placeholder="What changed" style="flex:1"><button type="submit">Save</button></form></td></tr>`).join("") || `<tr><td colspan="6" class="muted">No releases yet.</td></tr>`}
    </tbody></table></div>`;
  $$("[data-notes]").forEach(f => f.onsubmit = async e => { e.preventDefault(); try { await api(`/api/releases/${encodeURIComponent(f.dataset.notes)}`, { method: "PUT", body: { notes: new FormData(f).get("notes") } }); toast("Saved."); } catch (x) { fail(x); } });
}
