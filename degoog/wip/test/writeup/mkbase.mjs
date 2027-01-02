// builds baseline.json from four saved bench files: bun mkbase.mjs <dir with F_normal_without.json ...> "<judge lines>"
import fs from "fs"; import { createRequire } from "module";
const req = createRequire(import.meta.url); const { TASKS } = req("./tasks.cjs"), { count, RULES } = req("./count.cjs");
const out = { note: "12 made-up write-up asks x3 tries, counts per rule (held, of): what a later version (the fine-tuning trial, a new prompt) has to beat. without = short-answers prompt only; with = plus write.txt.", date: "2027-01-02" };
for (const e of ["normal", "think"]) for (const a of ["without", "with"]) {
  const res = JSON.parse(fs.readFileSync(`${process.argv[2]}/F_${e}_${a}.json`, "utf8")), m = {};
  for (const x of res.filter((x) => x.id)) { const c = count(TASKS.find((t) => t.id === x.id), x.txt); for (const k of RULES) if (c[k] !== null) { (m[k] ||= [0, 0])[1]++; if (c[k]) m[k][0]++; } }
  const ord = res.filter((x) => x.ord);
  out[e + "_" + a] = { rules: m, ordinary: [ord.filter((x) => x.ok).length, ord.length], words: res.filter((x) => x.id).reduce((s, x) => s + x.w, 0) };
}
out.judge = JSON.parse(process.argv[3]);
fs.writeFileSync(import.meta.dir + "/baseline.json", JSON.stringify(out, null, 1) + "\n");
