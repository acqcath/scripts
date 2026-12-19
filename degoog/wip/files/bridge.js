// clean-titles bridge client (task 141, audit M22): ONE copy of "ask the plugin's bridge, decode its html" for every
// caller outside degoog's page. The installer puts it in the plugin folder, so the PC job runs it in place
// (`docker exec <c> bun /app/data/plugins/clean-titles/bridge.js flags prompt=1`: no write/copy/delete round trips,
// was ct-flags.js and ct-status.js) and live-test's ct-live.js / the self-check require() it.
//   bun bridge.js <route> [query string]   -> stdout: the route's answer (its JSON), or {"ok":false,"err","why"}
// No " or \ in arguments: Windows PowerShell mangles those, so callers URL-encode (why=<encoded text>).
const PORT = process.env.DEGOOG_PORT || 4444;
// degoog may escape quotes too: every entity it can produce
const decode = (h) => String(h).replace(/&quot;|&#34;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
// s: http status (0 = no answer), html: the decoded answer or null, j: it parsed (null if not JSON), tx: the raw reply
async function call(route, qs = "", ms = 15000) {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/api/command`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: `!cleantitles bridge ${route} ${qs}`.trimEnd() }), signal: AbortSignal.timeout(ms) });
    const tx = await r.text();
    let o = null; try { o = JSON.parse(tx); } catch {}
    const html = o && typeof o.html === "string" ? decode(o.html) : null;
    let j = null; if (html !== null) { try { j = JSON.parse(html); } catch {} }
    return { s: r.status, html, j, tx };
  } catch (e) { return { s: 0, html: null, j: null, tx: String(e && e.message || e) }; }
}
module.exports = { call, decode };
if (require.main === module) {
  (async () => {
    const [route = "status", qs = ""] = process.argv.slice(2);
    const a = await call(route, qs);
    process.stdout.write(a.html !== null ? a.html : JSON.stringify({ ok: false, err: `http ${a.s}: ${a.tx.slice(0, 200)}`, why: `http ${a.s}` }));
  })();
}
