// Sign in on the control room itself (admin.html and every desk screen). An app installed on an
// iPhone or iPad keeps its own sign-in, apart from Safari's, so the newsroom signs in right here
// instead of being sent to the website first.
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export const signInHtml = (name, note = "") => `<form class="cr-signin" style="max-width:380px;margin:40px auto;padding:26px;border-radius:16px;background:var(--panel,#fff);color:inherit;box-shadow:0 12px 40px rgb(0 0 0 / .12);display:grid;gap:12px">
  <h2 style="margin:0">Sign in to the control room</h2>
  <p style="margin:0;opacity:.75;font-size:14px">${esc(name)} newsroom: editors and administrators.${note ? ` ${esc(note)}` : ""}</p>
  <label style="display:grid;gap:4px;font-size:14px">Email<input name="email" type="email" autocomplete="username" required style="padding:12px;border-radius:10px;border:1px solid #ccd;font-size:16px"></label>
  <label style="display:grid;gap:4px;font-size:14px">Password<input name="password" type="password" autocomplete="current-password" required style="padding:12px;border-radius:10px;border:1px solid #ccd;font-size:16px"></label>
  <button style="padding:13px;border:0;border-radius:10px;background:#c62828;color:#fff;font-weight:700;font-size:16px;cursor:pointer">Sign in</button>
  <p class="cr-signin-msg" role="alert" style="margin:0;min-height:1.2em;color:#b3261e;font-size:14px"></p>
</form>`;

// Wire the form inside `root`: on success the page reloads, signed in.
export function wireSignIn(root) {
  const f = root.querySelector(".cr-signin"); if (!f) return;
  f.addEventListener("submit", async e => {
    e.preventDefault();
    const msg = f.querySelector(".cr-signin-msg"), btn = f.querySelector("button"), v = Object.fromEntries(new FormData(f));
    btn.disabled = true; msg.textContent = "";
    try {
      const r = await fetch("/api/auth/login", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: v.email, password: v.password }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Could not sign in.");
      if (!["admin", "editor"].includes(d.user?.role)) throw new Error("This account has no access to the control room.");
      location.reload();
    } catch (x) { msg.textContent = x.message; btn.disabled = false; }
  });
}
