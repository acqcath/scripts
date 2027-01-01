title: find: can the 35B be fine-tuned on this PC at night: a dry run on made-up examples
area: ai
min: 180
after: engine-retest
---
Alex wants to fine-tune his AI (2027-01-01). Unsloth says Qwen4-35B-A3B trains on 8 GB VRAM plus 32 GB RAM (UD-Q4_K_XL, attention only, offload to RAM and SSD; unsloth.ai/docs/models/qwen4/train). This PC: RTX 5070 Ti 16 GB, 32 GB RAM, Windows. Find out if it really works here, before any of his data is touched.
Only between 2 and 8 AM ET, with the PC unused: the 35B has to be unloaded for it, so nothing of his may need it then; it is loaded again whatever happens. Check free disk first and stop if the downloads would leave under 100 GB. Everything goes in one folder, no admin rights, no account, no upload, telemetry off. The examples: 60 answers the 35B wrote itself and code picked for one clear habit (for example: the answer first, at most two sentences), or a public set with an open licence; about 40 steps. Never text written by Claude, in this trial or later, not by the task's own chat either: Anthropic's terms forbid training a model on it (support.claude.com/en/articles/12326764).
Measure: memory and card used, seconds per step, so hours for 500 and 2,000 examples. Then the use: which Basalt release loads such an add-on (docs/configuration/adapters.md, newer than v0.11.0), whether one trained on the normal model fits the uncensored 3-bit pack he runs, what it costs in speed, and, on 24 other questions, whether the habit shows and the 40 questions below (now 155 of 160 right over four rounds) still score the same. Also weigh it against a short instruction that asks for the same habit.
At the end the downloads and the folder are removed and the PC is as it was.

The 40 questions with their answers (Q; run it with bun), as in found/oneapp-quick:
```js
let s = 20270101; const r = (a, b) => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return a + Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * (b - a + 1)); }, pick = (a) => a[r(0, a.length - 1)];
const N = ["Mira", "Tomas", "Ines", "Kofi", "Dalia", "Ruben"], Q = [];
for (let i = 0; i < 8; i++) { const a = r(12, 60), b = r(3, 9), c = r(5, 30), n = pick(N); Q.push([`${n} has ${a} boxes with ${b} jars in each, gives away ${c} jars and then breaks a quarter of a dozen. How many jars are left?`, a * b - c - 3]); }
for (let i = 0; i < 8; i++) { const v = r(4, 9) * 10, t = r(2, 5), w = r(3, 7) * 10; Q.push([`A van drives ${t} hours at ${v} km/h, rests 45 minutes, then drives 90 minutes at ${w} km/h. How many km did it cover in all?`, v * t + 1.5 * w]); }
for (let i = 0; i < 8; i++) { const p = r(4, 18) * 10, d = pick([10, 20, 25, 30]), x = pick([5, 10]); Q.push([`A coat costs $${p}. It is cut by ${d}%, then the cut price goes up by ${x}%. What is the price now, in dollars, to two decimals?`, Number((p * (1 - d / 100) * (1 + x / 100)).toFixed(2))]); }
for (let i = 0; i < 6; i++) { const d = pick(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]), k = r(25, 140), W = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]; Q.push([`If today is ${d}, which weekday is it ${k} days from now?`, W[(W.indexOf(d) + k) % 7]]); }
for (let i = 0; i < 6; i++) { const a = [...Array(6)].map(() => r(1, 40)), k = r(2, 4); Q.push([`What does this print? const a = [${a}]; console.log(a.filter((x) => x % ${k} === 0).reduce((p, x) => p + x, 0) + a.indexOf(Math.max(...a)));`, a.filter((x) => x % k === 0).reduce((p, x) => p + x, 0) + a.indexOf(Math.max(...a))]); }
for (const w of ["strawberry", "bookkeeper", "mississippi", "parallelogram"]) { const c = pick([...new Set(w)]); Q.push([`How many times does the letter "${c}" appear in "${w}"?`, [...w].filter((x) => x === c).length]); }
```
Done when: works or not with the numbers, what would have to change to use it, and how many real examples it would take are in the result.
