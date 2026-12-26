// v243 (task 40): Images thumbnails fetched and kept on the PC; degoog's proxy serves them from disk
import { fwd } from "./winenv.js";
import { test, expect } from "bun:test";
import fs from "fs";
import os from "os";
import path from "path";
import vm from "vm";
const S = await import("../files/index.js");

const sign = (u) => `/api/proxy/image?url=${encodeURIComponent(u)}&sig=x`;
const setup = (slow = 0) => {
  const seen = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-th-"));
  S.default.init({ id: "clean-titles", dir, fetch: async (u) => {
    // an earlier file's typo-suggestion lookups (meta.test: duckduckgo /ac, bing osjson) can land here late: not pictures
    if (!/\/ac\/\?q=|osjson/.test(String(u))) seen.push(u);
    if (slow) await new Promise((r) => setTimeout(r, slow));
    if (/bad/.test(u)) return new Response("nope", { status: 404 });
    return new Response(new Uint8Array([0xff, 0xd8, 0xff, seen.length]), { status: 200, headers: { "content-type": "image/jpeg" } });
  } });
  S._thReset();
  // audit SB24: thumbnails need a public address; the test hosts resolve to one, "*.inside.test" to the home network
  S._setLookup(async (h) => [{ address: /inside/.test(h) ? "192.168.1.5" : "93.184.216.34" }]);
  return { seen, dir };
};

test("thumbnails: an Images answer starts the first screen's downloads at once; the proxy then serves them from disk, one outside fetch each", async () => {
  const { seen, dir } = setup(30);
  const rs = Array.from({ length: 30 }, (_, i) => ({ url: `https://site${i}.example/p`, thumbnail: sign(`https://tse${i % 3}.mm.bing.net/th?id=OIP.${i}`) }));
  rs.push({ url: "https://x.example", thumbnail: sign("http://127.0.0.1/secret.jpg") }, { url: "https://y.example", thumbnail: sign("https://localhost/a.jpg") });
  expect(S.thWarm({ results: rs }, { type: "web" })).toBe(0); // other tabs: nothing
  expect(S.thWarm({ results: rs }, { type: "images" })).toBe(S.TH_WARM);
  expect(S.thWarm({ results: rs }, { searchType: "images" })).toBe(S.TH_WARM); // task 68: degoog sends searchType
  expect(S.thWarm({ results: rs }, { searchType: "web" })).toBe(0);
  // asked while on its way: waits for the same download
  const a = await S.thServe("https://tse0.mm.bing.net/th?id=OIP.0");
  expect(a.type).toBe("image/jpeg");
  expect(seen.length).toBe(S.TH_WARM);
  await new Promise((r) => setTimeout(r, 80));
  const b = await S.thServe("https://tse0.mm.bing.net/th?id=OIP.0"); // kept: from disk
  expect([...b.data]).toEqual([...a.data]);
  expect(fs.readdirSync(`${dir}/thumbs`).filter((f) => f.endsWith(".jpg")).length).toBe(S.TH_WARM);
  // past the first screen: fetched when asked, then kept
  expect(await S.thServe("https://tse2.mm.bing.net/th?id=OIP.29")).toBeTruthy();
  expect(seen.length).toBe(S.TH_WARM + 1);
  // never a local address, never a picture no Images answer named (degoog's own path)
  expect(await S.thServe("http://127.0.0.1/secret.jpg")).toBe(null);
  expect(await S.thServe("https://elsewhere.example/a.jpg")).toBe(null);
  expect(seen.some((u) => /127\.0\.0\.1|localhost|elsewhere/.test(u))).toBe(false);
  const st = S.spdStatus().th;
  expect(st.hit).toBe(1); expect(st.wait).toBe(1); expect(st.miss).toBe(1);
  expect(st.up[0]).toBeGreaterThanOrEqual(25); // outside fetch time = the before
  expect(st.disk[0]).toBeLessThan(25); // from disk = the after
});

test("thumbnails: a failed download is not kept and leaves degoog's own fetch to try", async () => {
  const { seen } = setup();
  S.thWarm({ results: [{ thumbnail: sign("https://bad.example/x.jpg") }] }, { type: "images" });
  expect(await S.thServe("https://bad.example/x.jpg")).toBe(null);
  expect(S.spdStatus().th.fail).toBeGreaterThanOrEqual(1);
  expect(seen.length).toBeGreaterThanOrEqual(1);
});

test("thumbnails: the page's first-screen time goes into spd per tab and device", () => {
  S.spdPage({ ty: "images", dev: "phone", first: 900, th: 240 });
  S.spdPage({ ty: "images", dev: "phone", first: 50, hit: 1, th: 120 });
  expect(S.spdStatus().pg["images|phone"].th).toEqual([240, 240]);
});

test("thumbnails: inline.js patches degoog's real image proxy to ask the plugin first, once", () => {
  const src = fs.readFileSync(`${__dirname}/../files/inline.js`, "utf8");
  const i = src.indexOf("// v243 (task 40): degoog's image proxy"), j = src.indexOf("// Google's order (v153)");
  const part = src.slice(i, j).replace(/\/app\/src\/server\/routes\/proxy\.ts/g, "__PF__");
  const tmp = fwd(path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ct-px-")), "proxy.ts"));
  fs.copyFileSync(`${__dirname}/fixtures/degoog-proxy.ts`, tmp);
  const logs = [];
  const run = () => vm.runInNewContext(part.replace(/__PF__/g, tmp), { fs, console: { log: (m) => logs.push(m) } });
  run(); run();
  expect(logs).toEqual(["thumbnail cache: patched", "thumbnail cache: in place"]);
  const out = fs.readFileSync(tmp, "utf8");
  const k = out.indexOf("__ctImg"), sig = out.indexOf("verifyProxyUrl(url, sig)"), up = out.indexOf("const headers: Record");
  expect(k > sig && k < up).toBe(true); // after the signature check, before degoog's own fetch
  expect(out.split("__ctImg").length).toBe(2);
});

test("thumbnails: a picture host that resolves to this machine or the home network is never fetched (audit SB24)", async () => {
  const { seen } = setup();
  expect(await S._thFetch("https://cdn.inside.test/a.jpg")).toBe(null);
  expect(seen.length).toBe(0);
  expect(await S._thFetch("https://cdn.public.test/a.jpg")).not.toBe(null);
  S._setLookup(null);
});

// task 250: a third of downloads failed with no reason on the feed; a mislabelled real picture was one of them
test("thumbnails: each failure is counted by why, and a real picture with a wrong type label is kept", async () => {
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]);
  const answer = {
    "https://a.public.test/octet.jpg": () => new Response(jpg, { status: 200, headers: { "content-type": "application/octet-stream" } }),
    "https://a.public.test/none.jpg": () => new Response(jpg, { status: 200 }),
    "https://a.public.test/gone.jpg": () => new Response("x", { status: 404 }),
    "https://a.public.test/down.jpg": () => new Response("x", { status: 503 }),
    "https://a.public.test/page.jpg": () => new Response("<html>", { status: 200, headers: { "content-type": "text/html" } }),
    "https://a.public.test/fake.jpg": () => new Response("<html>", { status: 200, headers: { "content-type": "application/octet-stream" } }),
    "https://a.public.test/empty.jpg": () => new Response(new Uint8Array(0), { status: 200, headers: { "content-type": "image/jpeg" } }),
    "https://a.public.test/slow.jpg": () => { throw new Error("timeout"); },
  };
  S.default.init({ id: "clean-titles", dir: fs.mkdtempSync(path.join(os.tmpdir(), "ct-thw-")), fetch: async (u) => (answer[u] ? answer[u]() : new Response("", { status: 404 })) });
  S._thReset();
  S._setLookup(async (h) => [{ address: /inside/.test(h) ? "192.168.1.5" : "93.184.216.34" }]);
  try {
    expect((await S._thFetch("https://a.public.test/octet.jpg")).type).toBe("image/jpeg");
    expect((await S._thFetch("https://a.public.test/none.jpg")).type).toBe("image/jpeg");
    for (const k of ["gone", "down", "page", "fake", "empty", "slow"]) expect(await S._thFetch(`https://a.public.test/${k}.jpg`)).toBe(null);
    expect(await S._thFetch("https://cdn.inside.test/a.jpg")).toBe(null);
    const th = S.spdStatus().th;
    expect(th.fail).toBe(7);
    expect(th.why).toEqual({ h4: 1, h5: 1, type: 2, size: 1, net: 1, pub: 1 });
  } finally { S._setLookup(null); }
});
