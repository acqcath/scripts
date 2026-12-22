// ----- server/21-llm134.js: task 135's probe for task 134 STEP 1 (GATE.md v367) -----
// Which shared llama.cpp model (ct-llm) could replace the HF 4B on the box? Two candidates, measured on the PC on the SAME
// 20 recorded box prompts task 95 kept (LLP.rec, llm-probe-1.json), with SigLIP/embed/reranker resident (only ct-vision's
// chat model is parked), llama.cpp server-cuda (>= b12801, FA on). Reference rows = task 95's own: m95.hf (the 4B on HF)
// and m95.ll (the 4B on llama.cpp). Starts only when task 95's run is not running (one GPU user at a time).
// Files (P = llm-probe-134): want.<m> ("repo pattern" per line, from here) + args.<m> (llama-server flags, from here)
// -> ready.<m> (first .gguf path, all parts downloaded) | err.<m> (setup.sh) -> go ("run m", here, chat parked)
// -> up ("run ok|fail ...", setup.sh) -> end (run, here) -> mem ("run vramMiB ramMiB" peaks, setup.sh) -> alldone2 (here).
// Task 154: while a candidate is up it also writes the samples (21b-samples.js); a measured one is loaded again for those
// alone. A run that Alex's search, a restart or the time limit ended is not one of the 3: the next run goes on where it
// stopped (prompts and samples done are kept). Task 162: then the reading test (21c-reads.js), the same way.
// `alldone2` (here): nothing left to run, setup.sh's loop ends.
// Feed: probe.m134 = {v, st, rec, ref: {hf, ll}, rows: [{m, st, err, n, tps, first, wps, s, d, pass, dec, vram, ram, img, args, file}]}.
const L134_V = 1;
let L134_URL = process.env.CT_LLM134_URL || "http://ct-llm-probe134:8080", L134_IDLE = 10 * 60000, L134_POLL = 30000, L134_BEAT = 5 * 60000, L134_MAX = 17 * 60000;
export const _l134Set = (o) => { ({ url: L134_URL = L134_URL, idle: L134_IDLE = L134_IDLE, poll: L134_POLL = L134_POLL, beat: L134_BEAT = L134_BEAT, max: L134_MAX = L134_MAX } = o || {}); }; // tests
// the candidates: GGUF sources tried in order ("repo pattern": setup.sh lists the repo's files, takes the .gguf paths holding the
// pattern, all split parts), and llama-server flags. Inkling: issue #32710 garbles output with experts of layers 6-17 on the CPU,
// so at most 6 layers' experts off the GPU. Qwen4: Unsloth's flags (per-layer token embeddings on the CPU, mmap), thinking off.
export const L134_MODELS = [
  { m: "inkling2mini", want: ["ISTA-DASLab/Inkling-2-Mini-GSQ-RCO-GGUF IQ3_S", "unsloth/Inkling-2-Mini-GGUF UD-Q3_K_XL", "unsloth/Inkling-2-Mini-GGUF UD-IQ3_XXS"], args: "-ngl 999 --n-cpu-moe 6 -fa on" },
  { m: "qwen4-35b-a3b", want: ["unsloth/Qwen4-35B-A3B-GGUF UD-IQ4_XS"], args: "-ngl 999 --n-cpu-moe 24 -fa on -ot per_layer_token_embd=CPU --reasoning off" },
];
const L134_RUNS = 3, L134_CUTS = 10; // real failures; restarts mid-run (a model that takes the machine down must end)
const L134 = { rows: {}, st: "", err: "", runs: {}, cv: 0 };
let L134_LOADED = "";
const l134Base = () => `${DIR}/llm-probe-134`;
const l134Read = (k) => { try { return fs.readFileSync(`${l134Base()}.${k}`, "utf8").trim(); } catch { return ""; } };
const l134Write = (k, v) => { try { fs.writeFileSync(`${l134Base()}.${k}`, `${v}\n`); } catch {} };
const l134Beat = () => { try { return Date.now() - fs.statSync(`${l134Base()}.beat`).mtimeMs < L134_BEAT; } catch { return false; } };
const l134Load = () => {
  if (L134_LOADED === DIR) return;
  L134_LOADED = DIR;
  Object.assign(L134, { rows: {}, st: "", err: "", runs: {}, cv: 0 });
  try { const j = JSON.parse(fs.readFileSync(`${l134Base()}.json`, "utf8")); for (const k of Object.keys(L134)) if (k in j && typeof j[k] === typeof L134[k]) L134[k] = j[k]; } catch {}
  // before v391 searches and restarts used runs up: every count starts again once, a row they failed gets its runs back
  // (not one llama.cpp itself refused, or with no GGUF)
  if (L134.cv !== 2) { L134.cv = 2; L134.runs = {}; for (const R of Object.values(L134.rows)) if (R.st === "failed" && !/^(?:fail|no GGUF|pull )/.test(R.err || "")) R.st = ""; }
  // the process that owned a run is gone: end it for setup.sh (it would wait up to an hour for it) and give the chat model back
  let cut = false;
  for (const R of Object.values(L134.rows)) if (R.run || /^(?:parking|wait llama|ll)$/.test(R.st)) { cut = true; R.run = ""; R.st = ""; R.cut = (R.cut || 0) + 1; R.err = "cut by a restart"; }
  const go = l134Read("go").split(" ")[0];
  if (go && l134Read("end") !== go) l134Write("end", go);
  if (cut) { l134Save(); vis("/chat/park", { on: 0 }, 10000).catch(() => {}); }
};
const l134Save = () => { try { fs.writeFileSync(`${l134Base()}.json.tmp`, JSON.stringify(L134)); fs.renameSync(`${l134Base()}.json.tmp`, `${l134Base()}.json`); } catch {} };
const l134Row = (m) => (L134.rows[m] = L134.rows[m] || { m, st: "", err: "", ll: [], vram: 0, ram: 0, img: "", file: "" });
// one model: park the chat model, llama.cpp up (setup.sh), the 20 prompts, down, unpark
const l134Model = async (M, rec) => {
  const R = l134Row(M.m), todo = () => R.ll.length < LLP_N || smLeft(M.m) > 0 || rdLeft(M.m) > 0, over = () => (L134.runs[M.m] || 0) >= L134_RUNS || (R.cut || 0) >= L134_CUTS;
  if (R.st === "failed" || !todo()) return;
  if (over()) { if (R.st !== "done") R.st = "failed"; l134Save(); return; }
  const was = R.st === "done";
  R.st = "wait gguf";
  for (let k = 0; !l134Read(`ready.${M.m}`); k++) {
    const e = l134Read(`err.${M.m}`);
    if (e) { R.st = "failed"; R.err = e.slice(0, 200); l134Save(); return; }
    if (k * L134_POLL > 6 * 3600000) { R.err = "no GGUF from setup.sh in 6 h"; l134Save(); return; }
    await llpSleep(L134_POLL);
  }
  R.file = l134Read(`ready.${M.m}`).split("\n")[0];
  while (todo() && !over()) {
    // setup.sh's loop must be alive before the chat model is parked (task 101: probe.m95 burnt its 3 runs on
    // "did not start in 15 min" because a sign-in had restarted the podman machine and nothing restarted the loop)
    while (!l134Beat()) { if (R.st !== "wait setup") { R.st = "wait setup"; l134Save(); } await llpSleep(L134_POLL); }
    R.st = "wait idle";
    await llpWaitIdle(L134_IDLE);
    const ls = LAST_SEARCH, id = `${L134_V}-${Date.now()}`, t0 = Date.now(), fail = (n = 1) => { L134.runs[M.m] = (L134.runs[M.m] || 0) + n; };
    let did = 0; // answers this run added
    // ct-vision ends a park by itself after 20 min: stop before that, once something was added, and park again
    const stop = () => (LAST_SEARCH !== ls ? "stopped by a search" : did && Date.now() - t0 > L134_MAX ? "time limit" : "");
    R.run = id; R.err = ""; R.st = "parking"; l134Save();
    const pk = await vis("/chat/park", { on: 1 }, 180000);
    if (!pk || pk.chat_state !== "parked") { R.err = "park failed"; R.run = ""; R.st = was ? "done" : ""; fail(); l134Save(); await vis("/chat/park", { on: 0 }, 10000); return; }
    l134Write("go", `${id} ${M.m}`);
    try {
      R.st = "wait llama";
      let up = "";
      for (let k = 0; k * 2000 < 30 * 60000 && !stop(); k++) { up = l134Read("up"); if (up.startsWith(`${id} `)) break; up = ""; await llpSleep(Math.min(2000, L134_POLL)); } // (tests: poll 20 ms)
      if (!up && stop()) { R.err = stop(); continue; }
      if (!up.startsWith(`${id} ok`)) { R.err = (up ? up.slice(id.length + 1) : "llama.cpp did not start in 30 min").slice(0, 300); fail(L134_RUNS); break; }
      R.st = "ll"; R.img = up.split(" ")[2] || "";
      while (R.ll.length < LLP_N && !R.err) {
        if ((R.err = stop())) break;
        const x = await llpLl(rec[R.ll.length], L134_URL).catch((e) => ({ why: String((e && e.name) || e).slice(0, 40) }));
        if (x.why) { R.err = `ll ${x.why}`; fail(); break; }
        R.ll.push(x); did++;
      }
      if (!R.err) { R.err = await smModel(M.m, L134_URL, stop, () => { did++; }); if (/^sample /.test(R.err)) fail(); }
      if (!R.err) { R.err = await rdModel(M.m, L134_URL, stop, () => { did++; }); if (/^read /.test(R.err)) fail(); }
    } finally {
      l134Write("end", id);
      for (let k = 0; k < 90 && (await llpHealth(`${L134_URL}/health`, 1500)); k++) await llpSleep(Math.min(2000, L134_POLL));
      await vis("/chat/park", { on: 0 }, 10000);
      const mem = l134Read("mem").split(" ");
      if (mem[0] === id) { R.vram = Math.max(R.vram || 0, Number(mem[1]) || 0); R.ram = Math.max(R.ram || 0, Number(mem[2]) || 0); }
      R.run = ""; l134Save();
    }
  }
  if (R.ll.length >= LLP_N) { R.st = "done"; if (!todo()) R.err = ""; } else R.st = "failed";
  l134Save();
  smPost().catch(() => {});
};
// nothing more will come from this model: failed, or its runs are used up
export const l134Over = (m) => { l134Load(); const R = L134.rows[m] || {}; return R.st === "failed" || (L134.runs[m] || 0) >= L134_RUNS || (R.cut || 0) >= L134_CUTS; };
const l134Rest = () => [smState(), rdState()].every((s) => s === "done" || s === "failed"); // samples and readings over
export const l134Run = async () => {
  l134Load(); llpLoad();
  if (L134.st === "done" && l134Rest()) return;
  if (LLP.rec.length < LLP_N) { L134.st = `rec ${LLP.rec.length}/${LLP_N}`; return; }
  for (const M of L134_MODELS) { if (!l134Read(`want.${M.m}`)) l134Write(`want.${M.m}`, M.want.join("\n")); if (!l134Read(`args.${M.m}`)) l134Write(`args.${M.m}`, M.args); l134Row(M.m).args = M.args; }
  let h = null; // a sign-in starts ct-vision with degoog: its chat model gets 20 min to load (the next wake is 6 h away)
  for (let k = 0; k < 40 && !((h = await llpHealth(`${VIS}/health`)) && h.chat && h.chat_state !== "loading" && h.chat_state !== "parked"); k++) { L134.st = "wait chat model"; await llpSleep(L134_POLL); }
  if (!h || !h.chat) return;
  L134.st = "samples";
  if (await smCapture()) { await smBase(String(h.chat)); smPost().catch(() => {}); }
  for (const M of L134_MODELS) { L134.st = M.m; await l134Model(M, LLP.rec); }
  L134.st = L134_MODELS.every((M) => l134Row(M.m).st === "done") ? "done" : L134_MODELS.some((M) => ["wait idle", "wait gguf", "wait setup"].includes(l134Row(M.m).st)) ? "waiting" : "failed";
  if (L134.st !== "waiting" && l134Rest()) l134Write("alldone2", new Date().toISOString());
  l134Save();
};
let L134_RUN = null, L134_NEXT = null;
export const l134Kick = () => {
  if (L134_RUN) return L134_RUN;
  // task 95's run first (one GPU user at a time), then this one: llpKick runs in the same wake just before, so LLP_RUN
  // is always set here and v367's plain return meant m134 never started (task 101)
  if (typeof LLP_RUN !== "undefined" && LLP_RUN) return (L134_NEXT = L134_NEXT || LLP_RUN.finally(() => { L134_NEXT = null; }).then(() => l134Kick()));
  L134_RUN = l134Run().catch((e) => { L134.err = String((e && e.message) || e).slice(0, 80); }).finally(() => { L134_RUN = null; });
  return L134_RUN;
};
export const l134Status = () => {
  l134Load(); llpLoad();
  const ref = { hf: llpSum(LLP.hf, false), ll: llpSum(LLP.ll, true) };
  const pass = (o) => (o.s ? Math.round((1 - o.d / o.s) * 1000) / 10 : null);
  ref.hf.pass = pass(ref.hf); ref.ll.pass = pass(ref.ll);
  const rows = L134_MODELS.map((M) => {
    const R = l134Row(M.m), s = llpSum(R.ll, true);
    return { m: M.m, st: R.st || "-", ...(R.err ? { err: R.err } : {}), ...s, pass: pass(s), ...(R.vram ? { vram: R.vram } : {}), ...(R.ram ? { ram: R.ram } : {}), ...(R.img ? { img: R.img } : {}), ...(R.file ? { file: R.file } : {}), args: M.args };
  });
  return { v: L134_V, st: L134.st || `rec ${LLP.rec.length}/${LLP_N}`, rec: LLP.rec.length, ...(L134.err ? { err: L134.err } : {}), ref, rows };
};
