// Task oneapp-writeup: blind judge (the 35B, thinking low, greedy-ish) of "one tone and one format".
// bun judge.mjs <answers.json> : (a) per task, its three answers shuffled as A/B/C: same writer, same tone, same format? 1-5
// (b) per try (0,1,2), one answer of each of the four kinds shuffled: same house style across kinds? 1-5. Prints mean scores.
import fs from "fs";
const KEY = fs.readFileSync(process.env.BASALT_KEY || "C:/Users/Alex/AppData/Local/clean-titles/basalt/key.txt", "utf8").trim();
const res = JSON.parse(fs.readFileSync(process.argv[2], "utf8")).filter((x) => x.id);
let s = 7; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; const shuf = (a) => a.map((x) => [rnd(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
const Q = (what, items) => `Below are ${items.length} pieces of writing, ${what}. Judge ONLY how alike they are as writing, not whether they are good or correct: tone (plain or flowery, formal or chatty), sentence style, and format (headings, paragraphs, lists, bold, tables, length of paragraphs).\n\n` + items.map((t, i) => `--- ${"ABCD"[i]} ---\n${t}`).join("\n\n") + `\n\nScore 1 to 5: 5 = clearly one writer with one house style, 1 = clearly different writers or styles. Reply with only the digit.`;
async function ask(p) { const r = await fetch("http://127.0.0.1:18095/v1/chat/completions", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + KEY }, body: JSON.stringify({ model: "qwen4", messages: [{ role: "user", content: p }], stream: false, reasoning_effort: "low", max_tokens: 4000, temperature: 0.3 }) }); const t = (await r.json()).choices[0].message.content || ""; return Number((t.match(/[1-5]/) || [0])[0]); }
const ids = [...new Set(res.map((x) => x.id))], kinds = { lab: "lab1", reflection: "ref1", critique: "crit1", summary: "sum1" };
const A = [], B = [];
for (const id of ids) { const v = shuf(res.filter((x) => x.id === id).map((x) => x.txt)); A.push(await ask(Q("three answers to the same task", v))); }
const by = (id, k) => res.find((x) => x.id === id && x.k === k).txt;
for (let k = 0; k < 3; k++) for (const set of [["lab1", "ref1", "crit1", "sum1"], ["lab2", "ref2", "crit2", "sum2"], ["lab3", "ref3", "crit3", "sum3"]]) B.push(await ask(Q("answers to four different tasks (a lab, a reflection, a critique, a summary)", shuf(set.map((id) => by(id, k))))));
const m = (a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2);
console.log("same-task tone+format", m(A), JSON.stringify(A), "| across kinds", m(B), JSON.stringify(B));
