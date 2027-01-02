// Task oneapp-writeup bench. Needs Basalt (the PC's 35B). bun run.mjs <normal|think> <with|without> <outfile.json> [tries=3]
// "without" = the system prompt as it is today (short answers); "with" = that + write.txt (the write-up how-to).
// Prints, per rule, how many of the asks held it. Re-count saved answers with: bun run.mjs --count <file.json>
import fs from "fs";
import { createRequire } from "module";
const req = createRequire(import.meta.url);
const { TASKS, ORDINARY } = req("./tasks.cjs"), { count, RULES, ordinaryOk, words } = req("./count.cjs");
const here = import.meta.dir;
function report(res) {
  const out = {};
  for (const x of res.filter((x) => x.id)) for (const k of RULES) { const v = x.c[k]; if (v === null || v === undefined) continue; (out[k] ||= [0, 0])[1]++; if (v) out[k][0]++; }
  const ord = res.filter((x) => x.ord);
  const base = (() => { try { return JSON.parse(fs.readFileSync(here + "/baseline.json", "utf8")); } catch { return null; } })();
  const bw = base && base[(globalThis.ENTRY || "normal") + "_with"];
  console.log(Object.entries(out).map(([k, [a, b]]) => `${k} ${a}/${b}` + (bw && bw.rules[k] ? ` (to beat ${bw.rules[k][0]})` : "")).join("  "));
  console.log("ordinary ok", ord.filter((x) => x.ok).length + "/" + ord.length, "words", ord.reduce((a, x) => a + x.w, 0), "| write-ups words", res.filter((x) => x.id).reduce((a, x) => a + x.w, 0));
}
if (process.argv[2] === "--count") {
  const res = JSON.parse(fs.readFileSync(process.argv[3], "utf8")); globalThis.ENTRY = process.argv[4] || "normal";
  for (const x of res) if (x.id) x.c = count(TASKS.find((t) => t.id === x.id), x.txt);
  report(res); process.exit(0);
}
const [, , entry, arm, outf, tries = "3"] = process.argv; globalThis.ENTRY = entry;
const KEY = fs.readFileSync(process.env.BASALT_KEY || "C:/Users/Alex/AppData/Local/clean-titles/basalt/key.txt", "utf8").trim();
const ps = fs.readFileSync(here + "/../../files/chatapp.ps1", "utf8");
const SHORT = (ps.match(/\nSHORT = '''([\s\S]*?)'''\n/) || [])[1];
const SYS = arm === "with" ? SHORT + "\n\n" + fs.readFileSync(here + "/write.txt", "utf8").trim() : SHORT;
const params = entry === "think" ? { reasoning_effort: "low", temperature: 1.0, top_p: 0.95, top_k: 20, max_tokens: 16000 } : { reasoning_effort: "none" };
const jobs = [];
for (let k = 0; k < Number(tries); k++) for (const t of TASKS) jobs.push({ id: t.id, k, q: t.q });
for (let k = 0; k < Math.min(2, Number(tries)); k++) for (const q of ORDINARY) jobs.push({ ord: true, q, k });
const res = []; let idx = 0;
async function one(j) {
  const rs = await fetch("http://127.0.0.1:18095/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + KEY },
    body: JSON.stringify({ model: "qwen4", messages: [{ role: "system", content: SYS }, { role: "user", content: j.q }], stream: false, ...params }) });
  const txt = (await rs.json()).choices[0].message.content || "";
  const o = { ...j, txt, w: words(txt) };
  if (j.id) o.c = count(TASKS.find((t) => t.id === j.id), txt); else o.ok = ordinaryOk(txt);
  return o;
}
await Promise.all([...Array(2)].map(async () => { while (idx < jobs.length) { const i = idx++; try { res[i] = await one(jobs[i]); } catch (e) { res[i] = { ...jobs[i], txt: "ERR " + e, w: 0, c: {}, ok: false }; } } }));
fs.writeFileSync(outf, JSON.stringify(res, null, 1));
console.log(entry, arm); report(res);
