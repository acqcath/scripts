// Task 367 (Alex: the AI answer should be "a polished produc tlike gemini"; task 366: longer searches came back off topic).
// Measured with made-up searches: Bing answers some 4+ word searches with pages about their first word only ("snake plant
// repotting tips" -> snake games, "steam deck battery life hours" -> Steam's store), the same for a plain browser from this
// address and in every form asked (cookies, form, RSS, browser TLS): that is Bing's own answer. Ours: the reranker scores
// those ~0 and the page folds them, but the AI answer (picked before the ranking), a follow-up's search and the chat app's
// search read them anyway. Now none of the three reads a result the page folds as off topic.
import { test, expect } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const sse = (o) => `data: ${JSON.stringify(o)}\n\n`;
const JUNK = ["Welcome to Steam", "Steam - Apps on Google Play", "Steam - Wikipedia"];
const GOOD = ["Tested: the actual Steam Deck battery life", "Steam Deck battery life by game"];

test("the AI answer never reads results the ranking folded as off topic", async () => {
  const real = globalThis.fetch;
  let prompt = "";
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes("ct-vision") && u.endsWith("/rank")) {
      const d = JSON.parse(init.body).docs || [];
      return new Response(JSON.stringify({ s: d.map((x) => (/battery/i.test(String(x)) ? 0.97 : 0.0001)), gpu: 20, wait: 0 }));
    }
    if (u.includes("ct-vision")) return new Response("", { status: 404 });
    if (u.startsWith("http://bas367.test/health")) return Response.json({ loaded: true });
    if (u.startsWith("http://bas367.test/v1/chat")) { if (!prompt) prompt = String(init.body); return new Response(sse({ choices: [{ delta: { content: "A Steam Deck battery lasts 3 to 8 hours." }, finish_reason: "stop" }] }) + "data: [DONE]\n\n", { headers: { "Content-Type": "text/event-stream" } }); }
    if (u.includes("wikidata.org")) return new Response(JSON.stringify({ search: [] }), { status: 200 });
    return new Response("<title>x</title>", { status: 200 });
  };
  const S = await import("../files/index.js");
  const ev0 = S.EVAL.res;
  S.EVAL.res = { rel: { fold: 0.0011 } }; // the live eval's fold line (2026-12-31)
  S._setVis("http://ct-vision:8077");
  S._setBas("http://bas367.test", "k");
  S.default.init({ id: "clean-titles", dir: fs.mkdtempSync(path.join(os.tmpdir(), "ct-367-")), fetch: globalThis.fetch });
  try {
    // Bing's order: its one-word pages first, the two about the search after them
    const titles = [...JUNK, ...GOOD];
    const r = { results: titles.map((title, i) => ({ url: `https://s${i}.example/p`, title, snippet: /battery/i.test(title) ? "Battery life 3 to 8 hours per game." : "Steam is a video game store." })), engineTimings: [{ name: "Bing", time: 150, resultCount: 5, status: "ok" }] };
    await globalThis.__ctResults(r, "steam deck battery life hours", { type: "web" });
    for (let i = 0; i < 150 && !prompt; i++) await new Promise((res) => setTimeout(res, 20));
    expect(prompt).not.toBe("");
    for (const t of GOOD) expect(prompt).toContain(t);
    for (const t of JUNK) expect(prompt).not.toContain(t); // main: all three were in the answer's results
  } finally { globalThis.fetch = real; S.EVAL.res = ev0; }
}, 15000);

test("a follow-up's or the chat app's search leaves out results folded as off topic", async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/api/search")) return Response.json({ results: [
      ...JUNK.map((title, i) => ({ url: `https://j${i}.example/`, title, snippet: "Steam is a video game store.", ctRel: 0.0002 })),
      ...GOOD.map((title, i) => ({ url: `https://g${i}.example/`, title, snippet: "Battery life 3 to 8 hours.", ctRel: 0.98 })),
      { url: "https://u.example/", title: "Unscored page", snippet: "No score." },
    ] });
    return new Response("", { status: 404 });
  };
  const S = await import("../files/index.js");
  const ev0 = S.EVAL.res;
  S.EVAL.res = { rel: { fold: 0.0011 } };
  try {
    const got = await S.owuiSearch("steam deck battery life hours");
    const ts = got.results.map((r) => r.title);
    expect(ts).toEqual([...GOOD, "Unscored page"]); // main: the three Steam pages led the list
    S.EVAL.res = null; // no eval yet = nothing is folded, so nothing is left out
    expect((await S.owuiSearch("steam deck battery life hours")).results.length).toBe(6);
  } finally { globalThis.fetch = real; S.EVAL.res = ev0; }
}, 15000);
