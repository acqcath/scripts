// ----- page/09a-ai-spot.js: the top spot's AI summary box (aiWanted, aiBox, aiPass) and shared answer state -----
// ===== Answer card, local answers (core answers.js: math, units, cooking, tip/percent, dates, patterns) =====
// Worked out from the search words alone, so it's drawn in the same pass that clears the panel area for a new
// search: in place before the results, nothing reserved, nothing late. While it's there, every other panel in the
// area (AI summary, math-slot...) is hidden by CSS (one answer per search; patterns and sums come first).
let ansFor = null, ansVal = null, aiVal = false;
// A course number, bare digits allowed here (the server knows whether that course exists)
const cmuQ = (q) => { const m = /^(\d{2})-?(\d{3})\b/.exec(String(q || "").trim()); return m ? CT.cmuCourse(q, new Set([`${m[1]}-${m[2]}`])) : null; };
const TYPE_WORDS = /\b(?:pdf|paper|reddit|docs|documentation|recipe|github|lab|lecture|slides|video|videos|youtube|wiki|wikipedia)\b/i;
const aiWanted = (q) => {
  if (!AI_ON.on || !q || q.startsWith("!")) return false;
  // Every Web search gets the spot at the top (v140, the user: something is always there, the AI answer when nothing
  // else fills it: the glance card, an answer or a featured snippet take its place, in the same pass)
  return !bangFor(q);
};
// The AI spot (task 132): our own streamed AI answer box (.ct-aiw, the same one a search with no card gets: /aiw
// long poll, sentences checked against the results, no citations or source marks, Show more, follow-up field),
// reserved at its final size (core aiSize) in the pass that clears the area, before the results; it starts asking
// once the results are on the page (the model answers from them). ai-summary's own panel (switched off by safeoff.js;
// if switched on again) is never shown: no 12 s wait for it, no hiding when it errs, no 1.5 s hug of its text.
// (M4's shaped answers, steps / table / timeline / chart in the older fixed spot, were cut in task 244.)
// v222 (task 29, Alex: "why does the snippet format allow blank space"; SPEC.md Size and loading): the top box is as
// tall as what it holds and no taller. Only while an answer is still coming does it keep a slot.
const SLOT_LINES = 4;
const setLines = (box, n) => { if (n) { box.dataset.lines = String(n); box.style.setProperty("--ct-lines", String(n)); } else { delete box.dataset.lines; box.style.removeProperty("--ct-lines"); } };
const waitLines = (n) => Array.from({ length: n }, () => mk("span", "ct-ai-line"));
// "painted" = on the screen at least one frame: from then on nothing but your tap may make it taller
const seen = (el) => requestAnimationFrame(() => requestAnimationFrame(() => { el.dataset.seen = "1"; }));
// The top results as the model sees them (title, snippet, address): the AI answer, its follow-ups, recipe and product asks
const topRes = (n) => [...document.querySelectorAll("#results-list .result-item")].filter((el) => el.style.display !== "none" && !el.classList.contains("ct-grouped")).slice(0, n).map(info).filter(Boolean)
  .map((r) => ({ t: r.title, s: r.snippet, u: r.href, h: r.h }));
const aiBox = () => {
  const box = mk("div", "ct-ai");
  box.dataset.mode = "aiw";
  box.setAttribute("role", "region"); box.setAttribute("aria-label", "AI answer"); seen(box); // its heading is the answer box's own (aiwHead, task 220)
  return box;
};
const aiPass = (g, key) => {
  // ai-summary's panel, if it is still switched on: never drawn (our box has the spot)
  for (const p of g.querySelectorAll(".glance-ai")) { const w = [...g.children].find((c) => c.contains(p)) || p; w.style.display = "none"; w.dataset.ctHid = "1"; }
  if (!aiVal) return;
  const res = drawnFor === key || !!document.querySelector("#results-list .result-item");
  let box = [...g.children].find((c) => c.classList.contains("ct-ai"));
  if (!box) { g.style.display = ""; box = aiBox(); g.prepend(box); }
  aiwOn(box, res && !!document.querySelector("#results-list .result-item"));
};
