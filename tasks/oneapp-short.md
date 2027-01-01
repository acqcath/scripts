title: add: the chat app's AI answers short and plain, the way he reads
area: chatapp
min: 40
after: oneapp-wall
---
The 35B writes long: in a blind test by someone else it used 2.8 times the words of the model people picked, and a lower temperature did not shorten it. Alex skims: he wants the answer first, short, plain words, no filler. Write one system prompt for both entries (Qwen, Qwen Thinking), as short as it can be and at most 600 letters, and prove it: 24 made-up everyday questions (facts, how-to, comparing two things, school explanations, small code), each entry with and without it. Kept only if answers are at least a third shorter and nothing needed is lost (facts the answer must hold are listed per question beforehand), and the 40 questions below (now 155 of 160 right over four rounds) score no lower. Safety warnings and steps are never what gets cut. It goes in through $chatSeed, into rows that still have no system prompt; his own edits stay. Nothing personal in it: the repo is public.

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
Done when: length and facts kept with and without it are in the result, and the winner is in the app, or nothing changed because it did not pass.
