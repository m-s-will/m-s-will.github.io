// Bread-list API for the unlisted /brot/ page.
//
//   GET    /ticks       -> { ticks: { "<bread-id>": "YYYY-MM-DD" | "" } }
//   PUT    /ticks/:id   body { tried_on: "YYYY-MM-DD" | "" }  -> { ok: true }
//   DELETE /ticks/:id                                         -> { ok: true }
//
// Every request needs "Authorization: Bearer <passphrase>" (secret PASSPHRASE).
// Browsers may only call it from ALLOWED_ORIGINS (comma-separated var).

const ID_RE = /^[a-z0-9-]{1,80}$/;
const DATE_RE = /^(\d{4}-\d{2}-\d{2})?$/;

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    const json = (body, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
      });

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (!(await authorized(request, env))) return json({ error: "unauthorized" }, 401);

    const match = new URL(request.url).pathname.match(/^\/ticks(?:\/([^/]+))?\/?$/);
    if (!match) return json({ error: "not found" }, 404);
    const id = match[1] === undefined ? null : decodeURIComponent(match[1]);
    if (id !== null && !ID_RE.test(id)) return json({ error: "invalid id" }, 400);

    if (id === null && request.method === "GET") {
      const { results } = await env.DB.prepare("SELECT id, tried_on FROM ticks").all();
      const ticks = {};
      for (const row of results) ticks[row.id] = row.tried_on;
      return json({ ticks });
    }

    if (id !== null && request.method === "PUT") {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "invalid json" }, 400);
      }
      const triedOn = body && typeof body.tried_on === "string" ? body.tried_on : "";
      if (!DATE_RE.test(triedOn)) return json({ error: "invalid date" }, 400);
      // Keep the first known date when both phones tick the same bread.
      await env.DB.prepare(
        `INSERT INTO ticks (id, tried_on) VALUES (?1, ?2)
         ON CONFLICT (id) DO UPDATE SET
           tried_on = CASE WHEN ticks.tried_on = '' THEN excluded.tried_on ELSE ticks.tried_on END,
           updated_at = datetime('now')`
      ).bind(id, triedOn).run();
      return json({ ok: true });
    }

    if (id !== null && request.method === "DELETE") {
      await env.DB.prepare("DELETE FROM ticks WHERE id = ?1").bind(id).run();
      return json({ ok: true });
    }

    return json({ error: "method not allowed" }, 405);
  },
};

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!allowed.includes(origin)) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

// Same normalisation as the page, so phone keyboards that capitalise or add
// spaces don't lock anyone out.
function normalize(s) {
  return String(s).trim().toLowerCase().replace(/\s+/g, " ");
}

async function authorized(request, env) {
  if (!env.PASSPHRASE) return false;
  const header = request.headers.get("Authorization") || "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  const enc = new TextEncoder();
  // Hash both sides so timingSafeEqual compares equal-length buffers.
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(normalize(given))),
    crypto.subtle.digest("SHA-256", enc.encode(normalize(env.PASSPHRASE))),
  ]);
  return crypto.subtle.timingSafeEqual(a, b);
}
