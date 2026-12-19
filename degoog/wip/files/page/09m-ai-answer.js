// ----- page/09m-ai-answer.js: the streamed AI answer box, follow-up, the answer boxes' taps -----
// ===== The AI answer box (v282, NEXT task 42; SNIPPETS.md Round 2 rule 8 + Round 4 4.5/4.6; GATE.md v282) =====
// Like Gemini's overview, or better (Alex 2026-12-10): roomy (16 px text on 26 px lines, paragraph space, padding), a
// few short paragraphs, "- " bullets or numbered steps, no label, no "Hide AI", no sources shown ("just have sources":
// the server checks every sentence against the results before it is sent). Its size comes from the search words
// (core aiSize: Short 2 / Medium 5 / Steps 8 lines), reserved at first paint with loading lines, so text arriving never
// moves the results; text past it = "Show more" (your tap); a shorter answer closes the rest once it is complete (no
// blank space, v222). Text streams in: the server sends each checked sentence as the model writes it (long poll
// /aiw) and the page lays the new words in one by one (22 ms apart: ~45 words/s, Gemini's pace). Under it the
// follow-up field: the question answers in place, from the same results. Never fails visibly: no text in the slot's
// 30 s or no model = "Couldn't write an answer yet." with Load again, and it tries again by itself every 15 s (4 times).
const AIW_LH = 26;
const AWC = new Map(); // per search words: the finished answer text (a switch back and forth draws it at once)
const aiwBlocks = (t) => {
  const out = [];
  for (const raw of String(t || "").split(/\n+/)) {
    const l = raw.trim();
    if (!l) continue;
    const m = /^(\d{1,2})[.)]\s+(.*)$/.exec(l), u = /^[-•*]\s+(.*)$/.exec(l);
    const k = m ? "ol" : u ? "ul" : "p", x = m ? m[2] : u ? u[1] : l;
    const last = out[out.length - 1];
    if (k !== "p" && last && last.k === k) last.items.push(x); else out.push({ k, items: [x] });
  }
  return out;
};
// Draws t; words past the first `old` fade in one after another
const aiwDraw = (el, t, old = 0) => {
  let c = 0;
  const words = (s, into) => {
    for (const part of s.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) { into.append(" "); continue; }
      if (c++ < old) { into.append(part); continue; }
      const w = mk("span", "ct-aiw-new", part);
      w.style.animationDelay = `${Math.min(c - old - 1, 120) * 22}ms`;
      into.append(w);
    }
  };
  const nodes = aiwBlocks(t).map((b) => {
    if (b.k === "p") { const p = mk("p", "ct-aiw-p"); words(b.items[0], p); return p; }
    const l = mk(b.k, `ct-aiw-${b.k}`);
    for (const it of b.items) { const li = mk("li", ""); words(it, li); l.append(li); }
    return l;
  });
  el.replaceChildren(...nodes);
  return c;
};
const aiwWords = (t) => (String(t || "").match(/\S+/g) || []).length;
const aiwFit = (w) => {
  const tx = w.querySelector(".ct-aiw-text"), more = w.querySelector(".ct-aiw-more");
  if (!tx || !more) return;
  const max = Number(w.dataset.lines || 5) * AIW_LH;
  const over = tx.scrollHeight > max + 2;
  more.hidden = !over && !w.classList.contains("ct-aiw-open");
  tx.classList.toggle("ct-aiw-clip", over && !w.classList.contains("ct-aiw-open")); // the last line fades out under Show more
};
const aiwBox = (lines) => {
  const w = mk("div", "ct-aiw");
  w.dataset.lines = String(lines);
  w.style.setProperty("--ct-aiw-lines", String(lines));
  const tx = mk("div", "ct-aiw-text");
  tx.setAttribute("aria-live", "polite");
  tx.append(...waitLines(lines));
  const more = mk("button", "ct-aiw-more", "Show more");
  more.append(mk("span", "ct-chev", "⌄"));
  more.type = "button"; more.hidden = true;
  const fu = mk("div", "ct-aiw-fu");
  const ask = mk("form", "ct-aiw-ask");
  const inp = mk("input", "ct-aiw-in");
  inp.type = "text"; inp.placeholder = "Ask a follow-up"; inp.setAttribute("aria-label", "Ask a follow-up"); inp.autocomplete = "off"; inp.maxLength = 300;
  const go = mk("button", "ct-aiw-go", "↑");
  go.type = "submit"; go.setAttribute("aria-label", "Ask");
  ask.append(inp, go);
  // Show more lies over the faded last line (it takes no room: text arriving never moves the results), then sits under
  // the text once opened
  const body = mk("div", "ct-aiw-body");
  body.append(tx, more);
  w.append(body, fu, ask);
  return w;
};
// Long poll of /aiw for body b, drawing into el; then(text) when done, fail() when there is no answer
const aiwAsk = (w, el, b, then, fail) => {
  const key = searchId(), t0 = Date.now();
  let n = 0, words = 0;
  const live = () => w.isConnected && searchId() === key;
  const step = () => bridge("aiw", {}, JSON.stringify({ ...b, n })).then((j) => {
    if (!live()) return;
    if (!j) return Date.now() - t0 < SLOT_MS ? setTimeout(step, 700) : fail();
    if (typeof j.t === "string" && j.t.length > n) {
      if (!n) { el.classList.remove("ct-aiw-wait"); if (el.classList.contains("ct-aiw-text")) spdMark("box"); }
      const was = words; words = aiwDraw(el, j.t, was); n = j.t.length; aiwFit(w);
    }
    if (j.x && !n) return fail();
    if (j.d) return then(j.t || "");
    if (!n && Date.now() - t0 > SLOT_MS) return fail();
    step();
  }, () => (live() && Date.now() - t0 < SLOT_MS ? setTimeout(step, 1000) : live() && fail()));
  step();
};
const aiwFail = (w, tx, retry) => {
  const why = AI_ON.model === false ? "Couldn't write an answer yet: the AI model is still loading." : "Couldn't write an answer yet.";
  const again = mk("button", "ct-aiw-again", "Load again");
  again.type = "button";
  again.onclick = retry;
  const p = mk("p", "ct-aiw-p ct-aiw-err", `${why} `);
  p.append(again);
  tx.replaceChildren(p);
  w.classList.add("ct-aiw-failed");
  spdMark("box");
};
// go = false: only reserve the box at its final size (the AI spot before the results are in); a later call starts it
const aiwOn = (box, go = true) => {
  const q = curQ(), k = q.trim().toLowerCase(), sz = CT.aiSize(q);
  let w = [...box.children].find((c) => c.classList.contains("ct-aiw")); // (not :scope: happy-dom misses it)
  box.classList.add("ct-aiw-on");
  if (w && w._k === k) { if (go && w._go) w._go(); return; } // already showing (or writing) this search's answer
  if (w) w.remove();
  w = aiwBox(sz.lines); w._k = k; w.dataset.size = sz.k;
  box.append(w);
  seen(w);
  const tx = w.querySelector(".ct-aiw-text");
  const done = (t) => {
    w.classList.add("ct-aiw-done");
    if (t) AWC.set(k, t);
    // the answer is whole: the slot closes to what it holds (never taller than its size without your tap)
    const max = Number(w.dataset.lines) * AIW_LH;
    tx.style.minHeight = `${Math.min(max, Math.max(AIW_LH, tx.scrollHeight))}px`;
    w.classList.add("ct-aiw-fit");
    aiwFit(w);
  };
  if (AWC.has(k)) { aiwDraw(tx, AWC.get(k), 1e9); spdMark("box"); done(AWC.get(k)); return; }
  let tries = 0;
  w._go = () => { w._go = null; run(); };
  const run = () => {
    w.classList.remove("ct-aiw-failed");
    tx.replaceChildren(...waitLines(sz.lines)); tx.classList.add("ct-aiw-wait");
    aiwAsk(w, tx, { q, r: topRes(6) }, done, () => {
      aiwFail(w, tx, () => { tries = 0; run(); });
      if (tries++ < 4) setTimeout(() => { if (w.isConnected && w.classList.contains("ct-aiw-failed") && searchId() === w._key) run(); }, 15000);
    });
  };
  w._key = searchId();
  if (go) w._go(); else tx.classList.add("ct-aiw-wait");
};
// Follow-up: your question and its answer under the main one (the box grows: your action), same results as context
const aiwFollow = (w, f) => {
  const box = w.closest(".ct-ans, .ct-ai"), q = curQ(), tx = w.querySelector(".ct-aiw-text"), fu = w.querySelector(".ct-aiw-fu");
  if (!box || !f || !fu) return;
  const h = [...fu.querySelectorAll(".ct-aiw-turn")].map((x) => [x._q, x._a]).filter((x) => x[1]);
  const turn = mk("div", "ct-aiw-turn");
  turn._q = f;
  const a = mk("div", "ct-aiw-a ct-aiw-wait");
  a.append(...waitLines(2));
  turn.append(mk("div", "ct-aiw-q", f), a);
  fu.append(turn);
  w.classList.add("ct-aiw-open"); aiwFit(w);
  aiwAsk(w, a, { q, r: topRes(6), f, h, base: AWC.get(w._k) || (tx ? tx.textContent : "") }, (t) => { turn._a = t; }, () => { a.replaceChildren(mk("p", "ct-aiw-p ct-aiw-err", "Couldn't answer that yet. Ask again in a moment.")); });
};
document.addEventListener("submit", (e) => {
  const f = e.target && e.target.closest && e.target.closest(".ct-aiw-ask");
  if (!f) return;
  e.preventDefault();
  const inp = f.querySelector(".ct-aiw-in"), v = inp ? inp.value.trim() : "";
  if (!v) return;
  inp.value = "";
  aiwFollow(f.closest(".ct-aiw"), v);
});
onClick("*", (e, t) => { // every tap: the answer boxes' own controls, else ends a long-press / swipe
  const mo = t.closest(".ct-aiw-more");
  if (mo) { const w = mo.closest(".ct-aiw"); if (w) { w.classList.toggle("ct-aiw-open"); { const op = w.classList.contains("ct-aiw-open"); mo.replaceChildren(op ? "Show less" : "Show more", mk("span", op ? "ct-chev ct-chev-up" : "ct-chev", "⌄")); } aiwFit(w); } return; }
  if (t && t.closest(".ct-aiw")) return; // the answer box's own taps (follow-up field, Load again) do nothing else
  const b = t && t.closest(".ct-snip-ai");
  if (b) { const box = b.closest(".ct-ans"); if (box) { box._tapped = true; setLines(box, 0); snipAI(box, !box.classList.contains("ct-snip-aion")); } return; }
  const cp = t && t.closest(".ct-tb-copy");
  if (cp) { e.preventDefault(); try { navigator.clipboard.writeText(cp.dataset.cmd || ""); } catch {} cp.textContent = "Copied"; setTimeout(() => { cp.textContent = "Copy"; }, 1500); return; }
  if (t && t.closest("a")) return;
  if (lpDone || swDone) { lpDone = swDone = false; return; }
  const fv = t && t.closest('#at-a-glance > .ct-ans:not(.ct-snip-aion) .ct-tb-f, #at-a-glance > .ct-ans:not(.ct-snip-aion) .ct-tb-ol > li');
  if (fv && fv.dataset.u && litUp(litUrls(fv.dataset.u))) return;
  if (fv && litUp(litFind(fv.matches("li") ? (fv.querySelector("b") || fv).textContent : (fv.querySelector("b") || {}).textContent, fv.matches("li")))) return;
  // v188: a tap anywhere on the card's text opens what didn't fit, in place (AI answer, facts, steps...); again closes
  const tx = t && t.closest(".ct-ans:not(.ct-snip-load) .ct-snip");
  if (tx && tx.closest(".ct-snip-more, .ct-snip-open")) { const box = tx.closest(".ct-ans"); box.classList.toggle("ct-snip-open"); snipFit(tx); }
});
