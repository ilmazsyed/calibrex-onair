// fetch, straight to the host: for Cloudflare's asset upload, which carries its own short-lived
// upload pass and must not go through a proxy that adds the account token to every request.
import https from "node:https";

export async function direct(url, init = {}) {
  const req = new Request(url, init), body = init.body ? Buffer.from(await req.arrayBuffer()) : null;
  const headers = Object.fromEntries(req.headers);
  if (body) headers["content-length"] = String(body.length);
  return new Promise((ok, fail) => {
    const r = https.request(url, { method: req.method, headers, agent: new https.Agent(), timeout: 30000 }, res => {
      const chunks = []; res.on("data", c => chunks.push(c));
      res.on("end", () => ok(new Response(Buffer.concat(chunks), { status: res.statusCode, headers: Object.entries(res.headers).filter(([, v]) => typeof v === "string") })));
    });
    r.on("timeout", () => r.destroy(new Error("timed out"))); r.on("error", fail);
    if (body) r.write(body);
    r.end();
  });
}

