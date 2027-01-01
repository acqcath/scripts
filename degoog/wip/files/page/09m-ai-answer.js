// ----- page/09m-ai-answer.js: the streamed AI answer box, follow-up, the answer boxes' taps -----
// ===== The AI answer box (SPEC.md AI answer) =====
// Like Gemini's overview, or better (Alex 2026-12-10): roomy (16 px text on 26 px lines, paragraph space, padding), a
// few short paragraphs, "- " bullets or numbered steps, the heading "✦ AI answer" (Alex 2026-12-23: "like
// gemini and shows instnatly its ai"; there from the loading lines on, so nothing moves), no "Hide AI", no sources shown ("just have sources":
// the server checks every sentence against the results before it is sent). Its size comes from the search words
// (core aiSize: Short 2 / Medium 5 / Steps 8 lines), reserved at first paint with loading lines, so text arriving never
// moves the results; text past it = "Show more" (your tap); a shorter answer closes the rest once it is complete (no
// blank space). Text streams in: the server sends each checked sentence as the model writes it (long poll
// /aiw) and the page lays the new words in one by one (22 ms apart: ~45 words/s, Gemini's pace). Under it the
// follow-up field: the question answers in place, from the same results. Never fails visibly: no text in the slot's
// 30 s or no model = "Couldn't write an answer yet." with Load again, and it tries again by itself every 15 s (4 times).
const AIW_LH = 26;
const AWC = new Map(); // per search words: the finished answer text (a switch back and forth draws it at once)
// (lists broken on phone): the model's lists come in many shapes; each is read as the list
// it is. A marker alone on its line ("1." / "-") takes the next line as its text, and a last one (cut mid-stream) waits
// for it; a run-on list in one line ("Do this: 1. Unplug. 2. Wait." / "You need: - flour - sugar - eggs") is split
// into its items; a lowercase line right under an item is that item's wrapped rest; a numbered item keeps its own
// number (a sentence between steps 2 and 3 doesn't restart the count at 1).
const AIW_MARK = /^(?:\d{1,2}[.)]|[-•*+])$/;
const aiwRun = (l) => {
  // numbered: markers at the line start or after . : ; ! ? ), each one more than the last, at least two
  const re = /(^|[.:;!?)]\s+)(\d{1,2})[.)]\s+(?=\S)/g, at = [];
  for (let m; (m = re.exec(l));) { const n = +m[2]; if (!at.length || n === at[at.length - 1].n + 1) at.push({ i: m.index + m[1].length, n }); }
  if (at.length >= 2) {
    const head = l.slice(0, at[0].i).trim();
    return [...(head ? [head] : []), ...at.map((a, j) => l.slice(a.i, j + 1 < at.length ? at[j + 1].i : l.length).trim())];
  }
  // bulleted: a line that starts with "- " (2+ more inside: "Name - what it is" stays one item) or "...: - " (1+ more)
  let head = "", rest = "";
  const lead = /^[-•*+]\s+(.*)$/.exec(l), colon = lead ? null : /^(.*?[:.!?])\s+[-•]\s+(?=\S)(.*)$/.exec(l);
  if (lead) rest = lead[1]; else if (colon) { head = colon[1]; rest = colon[2]; } else return [l];
  const parts = rest.split(/\s+[-•]\s+(?=\S)/);
  if (parts.length < (lead ? 3 : 2)) return [l];
  return [...(head ? [head] : []), ...parts.map((x) => `- ${x.trim()}`)];
};
const aiwBlocks = (t) => {
  const out = [], lines = [];
  for (const raw of String(t || "").split(/\n+/)) { const l = raw.replace(/(\*{1,2})(?=\S)([^*\n]*?\S)\1/g, "$2").trim(); if (l) lines.push(...aiwRun(l)); }
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (AIW_MARK.test(l)) { if (i + 1 < lines.length) lines[i + 1] = `${l} ${lines[i + 1]}`; continue; }
    const m = /^(\d{1,2})[.)]\s+(.*)$/.exec(l), u = /^[-•*+]\s+(.*)$/.exec(l);
    const k = m ? "ol" : u ? "ul" : "p", x = m ? m[2] : u ? u[1] : l;
    const last = out[out.length - 1];
    if (k === "p" && last && last.k !== "p" && /^\p{Ll}/u.test(x)) { last.items[last.items.length - 1] += ` ${x}`; continue; }
    if (k !== "p" && last && last.k === k) { last.items.push(x); if (m) last.n.push(+m[1]); } else out.push(m ? { k, items: [x], n: [+m[1]] } : { k, items: [x] });
  }
  return out;
};
// Draws t; words past the first `old` fade in one after another
const aiwDraw = (el, t, old = 0) => {
  let c = 0;
  // task 368 (SPEC.md Sourced, invisibly: the one exception): the server sends a link as [words](address), the address
  // its own code put there (a page or result the model read, by number); drawn as a link in the text's own size and
  // weight, opened the way a result is. Anything else in that shape (not http/https) and a half-written mark at the end
  // ("[words", "[words](") show their words only: the brackets are never seen.
  const linked = (s, into) => {
    const re = /\[([^\][\n]{1,80})\]\(([^)\s]*)\)/g;
    let at = 0;
    for (let m; (m = re.exec(s));) {
      words(s.slice(at, m.index), into); at = re.lastIndex;
      if (/^https?:\/\/[^\s"<>]+$/i.test(m[2])) { const l = mk("a", "ct-aiw-a"); l.href = m[2]; l.rel = "noopener"; words(m[1], l); into.append(l); } else words(m[1], into);
    }
    words(s.slice(at).replace(/\[([^\][\n]*)(?:\]\(?[^)\s]*)?$/, "$1"), into);
  };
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
  // steps are numbered after the check (task 368): a step it cut never leaves "2, 4"; a list the model starts again at 1
  // starts at 1, any other number goes on from the last step (a sentence between steps 2 and 3 doesn't restart at 1)
  let k = 0;
  const nodes = aiwBlocks(t).map((b) => {
    if (b.k === "p") { const p = mk("p", "ct-aiw-p"); linked(b.items[0], p); return p; }
    const l = mk(b.k, `ct-aiw-${b.k}`);
    b.items.forEach((it, i) => { const li = mk("li", ""); if (b.n) li.value = k = b.n[i] === 1 ? 1 : k + 1; linked(it, li); l.append(li); });
    return l;
  });
  el.replaceChildren(...nodes);
  return c;
};
// a follow-up's checked table (/aiw tb = {c: column names, r: [[row name, [cell or null]]]}), in the compare
// rows' look (SPEC.md The AI answer): 2 things = "a | fact | b" like the compare card, 3-4 = the fact first, then one
// column each. Columns share the width (never wider than the box: no sideways scroll on a phone), words wrap; a cell the
// check didn't back says "not found"
const aiwTable = (tb) => {
  const c = (tb && tb.c) || [], two = c.length === 2, g = mk("div", `ct-aiw-tb ct-cmp${two ? " ct-aiw-tb2" : ""}`);
  g.setAttribute("role", "table");
  g.style.setProperty("--ct-tb-n", String(c.length));
  const row = (k, vs, head) => {
    const r = mk("div", `ct-cmp-r${head ? " ct-aiw-tbh" : ""}`); r.setAttribute("role", "row");
    const cell = (x, cls) => { const d = mk("div", `${cls}${x == null ? " ct-aiw-nf" : ""}`, x == null ? "not found" : String(x)); d.setAttribute("role", head ? "columnheader" : cls === "ct-cmp-k" ? "rowheader" : "cell"); return d; };
    if (two) r.append(cell(vs[0], "ct-cmp-a"), cell(k, "ct-cmp-k"), cell(vs[1], "ct-cmp-b"));
    else r.append(cell(k, "ct-cmp-k"), ...vs.map((v) => cell(v, "ct-cmp-b")));
    return r;
  };
  g.append(row("", c, true), ...((tb && tb.r) || []).map(([k, vs]) => row(k, vs, false)));
  return g;
};
const aiwWords = (t) => (String(t || "").match(/\S+/g) || []).length;
const aiwFit = (w) => {
  const tx = w.querySelector(".ct-aiw-text"), more = w.querySelector(".ct-aiw-more");
  if (!tx || !more) return;
  const max = Number(w.dataset.lines || 5) * AIW_LH, open = w.classList.contains("ct-aiw-open");
  const over = tx.scrollHeight > max + 2, clip = over && !open;
  if (more.hidden !== (!over && !open)) more.hidden = !over && !open;
  tx.classList.toggle("ct-aiw-clip", clip); // the last line fades out under Show more
  if (!clip) return;
  // paragraph and list spacing puts lines off the 26 px grid, so a fixed fade left part of a
  // line under Show more: the fade ends at the top of the first line that reaches its row (no text under the control)
  let cut = max - 24;
  try {
    const top = tx.getBoundingClientRect().top, rg = document.createRange();
    for (const n of tx.querySelectorAll(".ct-aiw-p, li")) { rg.selectNodeContents(n); for (const r of rg.getClientRects()) if (r.height && r.bottom - top > max - 24 && r.top - top < cut) cut = r.top - top; }
  } catch {}
  const v = `${Math.max(0, Math.round(cut))}px`;
  if (tx.style.getPropertyValue("--ct-aiw-cut") !== v) tx.style.setProperty("--ct-aiw-cut", v);
  // one line above Show more (a short answer on a phone): that line stays readable, not faded whole (task 368 third try)
  const f = cut < 2 * AIW_LH ? "4px" : "28px";
  if (tx.style.getPropertyValue("--ct-aiw-fade") !== f) tx.style.setProperty("--ct-aiw-fade", f);
};
// the AI box says it is AI at once: "✦ AI answer" (15 px, 600, link blue, the ✦ 20 px), never a small ✦
// before the first word
const aiwHead = () => { const h = mk("div", "ct-aiw-h"); h.append(mk("span", "ct-aiw-star", "✦"), "AI answer"); return h; };
const askForm = (label) => {
  const ask = mk("form", "ct-aiw-ask");
  const inp = mk("input", "ct-aiw-in");
  inp.type = "text"; inp.placeholder = "Ask a follow-up"; inp.setAttribute("aria-label", label); inp.autocomplete = "off"; inp.maxLength = 300; inp.enterKeyHint = "send";
  const go = mk("button", "ct-aiw-go", "↑");
  go.type = "submit"; go.setAttribute("aria-label", "Ask");
  ask.append(inp, go);
  return ask;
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
  const ask = askForm("Ask a follow-up");
  // Show more lies over the faded last line (it takes no room: text arriving never moves the results), then sits under
  // the text once opened
  const body = mk("div", "ct-aiw-body");
  body.append(tx, more);
  w.append(aiwHead(), body, fu, ask);
  // a new width (phone turned, page reflowed) or a late font changes what fits: Show more and the fade follow
  if (typeof ResizeObserver === "function") { let lw = 0; new ResizeObserver(() => { if (tx.clientWidth !== lw) { lw = tx.clientWidth; aiwFit(w); } }).observe(tx); }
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
    if (j.tb && j.d) { el.classList.remove("ct-aiw-wait"); el.replaceChildren(aiwTable(j.tb)); aiwFit(w); return then(j.t || ""); }
    if (typeof j.t === "string" && j.t.length > n) {
      if (!n) { el.classList.remove("ct-aiw-wait"); if (el.classList.contains("ct-aiw-text")) spdMark("box"); }
      const was = words; words = aiwDraw(el, j.t, was); n = j.t.length; aiwFit(w);
    }
    if (j.x && !n) return fail(j.g || 0);
    if (j.d) return then(j.t || "");
    if (!n && Date.now() - t0 > SLOT_MS) return fail();
    step();
  }, () => (live() && Date.now() - t0 < SLOT_MS ? setTimeout(step, 1000) : live() && fail()));
  step();
};
// (Alex 2026-12-26: "if the big one not available then just say on degoog it aint avialble"): while a game
// runs the model is off the GPU (/aiw g: 1). One plain line in the box's own place and size: no Load again, no retries,
// no smaller model; the next search after the game closes asks again
const AIW_GAME = "AI is off while a game is running. It comes back when you close it.";
// the 35B not running at all (/aiw g: 2): one plain line too, no smaller model in its place
const AIW_OFF = "The AI isn't available right now.";
// the model wrote an answer but the check dropped every sentence (/aiw g: 3): one plain line, no Load again (the
// same words would get the same dropped text)
const AIW_NB = "The results don't back an answer.";
const aiwOffT = (g) => (g === 3 ? AIW_NB : g === 2 ? AIW_OFF : AIW_GAME);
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
    // (PC taps meant for the follow-up field landed on the box): closing the rest moves the
    // field up, so it waits while the mouse is on the box or the field has focus, and closes once both are gone
    const close = () => {
      if (!w.isConnected || w.classList.contains("ct-aiw-fit")) return;
      const inp = w.querySelector(".ct-aiw-in");
      if ((matchMedia("(hover: hover)").matches && w.matches(":hover")) || (inp && document.activeElement === inp)) return;
      w.removeEventListener("mouseleave", close); w.removeEventListener("focusout", later);
      tx.style.minHeight = `${Math.min(max, Math.max(AIW_LH, tx.scrollHeight))}px`;
      w.classList.add("ct-aiw-fit");
      aiwFit(w);
    };
    const later = () => setTimeout(close, 0);
    w.addEventListener("mouseleave", close); w.addEventListener("focusout", later);
    close();
  };
  if (AWC.has(k)) { aiwDraw(tx, AWC.get(k), 1e9); spdMark("box"); done(AWC.get(k)); return; }
  let tries = 0;
  w._go = () => { w._go = null; run(); };
  const run = () => {
    w._go = null;
    w.classList.remove("ct-aiw-failed");
    tx.replaceChildren(...waitLines(sz.lines)); tx.classList.add("ct-aiw-wait");
    aiwAsk(w, tx, { q, r: topRes(6) }, done, (g) => {
      if (g) { tx.replaceChildren(mk("p", "ct-aiw-p ct-aiw-err ct-aiw-game", aiwOffT(g))); spdMark("box"); w._go = () => { w._go = null; run(); }; return; }
      aiwFail(w, tx, () => { tries = 0; run(); });
      // switching to the AI again after a failure asks again (it used to show the old failure)
      w._go = () => { w._go = null; tries = 0; run(); };
      if (tries++ < 4) setTimeout(() => { if (w.isConnected && w.classList.contains("ct-aiw-failed") && searchId() === w._key && box.classList.contains("ct-aiw-on")) run(); }, 15000);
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
  aiwAsk(w, a, { q, r: topRes(6), f, h, base: AWC.get(w._k) || (tx ? tx.textContent : "") }, (t) => { turn._a = t; }, (g) => { a.replaceChildren(mk("p", "ct-aiw-p ct-aiw-err", g ? aiwOffT(g) : "Couldn't answer that yet. Ask again in a moment.")); });
};
// ===== the facts box's "Ask a follow-up" (SPEC.md The card, The AI answer) =====
// Alex 2026-12-23 ("yes i love d"): every facts box (text card, picture card, glance card) ends in the same field as the
// AI box, 12 px under the facts. Nothing opens on a tap and no AI text is written until something is asked; a question
// puts itself and its answer (a blue ✦ before it) under the facts over a thin line, the field under that. The facts
// never move or swap. The answer comes from the card's facts plus the top results, checked like the AI answer (server
// aiwJob with c, /aiw).
const factsAsk = (g) => {
  const w = mk("div", "ct-fa");
  const log = mk("div", "ct-fa-log");
  log.setAttribute("aria-live", "polite");
  w.append(log, askForm(g && g.name ? `Ask a follow-up about ${g.name}` : "Ask a follow-up"));
  w._c = { name: (g && g.name) || "", what: (g && g.what) || "", facts: (g && Array.isArray(g.facts) ? g.facts : []).map((f) => ({ k: f.k, v: String(f.v) })), x: (g && g.x) || "" };
  w._h = [];
  return w;
};
// asked through /aiw like the AI box's own follow-ups, so every sentence is checked against the card's facts
// and the top results before it shows (askFor used to show unchecked text the model could write "from what you know")
const factsFollow = (w, f) => {
  const log = w.querySelector(".ct-fa-log");
  if (!log) return;
  const turn = mk("div", "ct-aiw-turn ct-fa-turn");
  const a = mk("div", "ct-aiw-a ct-fa-a ct-aiw-wait");
  a.append(...waitLines(2));
  turn.append(mk("div", "ct-aiw-q", f), a);
  log.append(turn);
  const fail = (g) => { a.classList.remove("ct-aiw-wait"); a.replaceChildren(mk("p", "ct-aiw-p ct-aiw-err", g ? aiwOffT(g) : "Couldn't answer that yet. Ask again in a moment.")); };
  aiwAsk(w, a, { q: curQ(), r: topRes(6), f, h: w._h.slice(-4), c: w._c }, (t) => { if (t.trim()) w._h.push([f, t.trim()]); else fail(); }, fail);
};
document.addEventListener("submit", (e) => {
  const f = e.target && e.target.closest && e.target.closest(".ct-aiw-ask");
  if (!f) return;
  e.preventDefault();
  const inp = f.querySelector(".ct-aiw-in"), v = inp ? inp.value.trim() : "";
  if (!v) return;
  inp.value = "";
  const fa = f.closest(".ct-fa");
  if (fa) factsFollow(fa, v); else aiwFollow(f.closest(".ct-aiw"), v);
});
onClick("*", (e, t) => { // every tap: the answer boxes' own controls, else ends a long-press / swipe
  const mo = t.closest(".ct-aiw-more");
  if (mo) { const w = mo.closest(".ct-aiw"); if (w) { w.classList.toggle("ct-aiw-open"); { const op = w.classList.contains("ct-aiw-open"); mo.replaceChildren(op ? "Show less" : "Show more", mk("span", op ? "ct-chev ct-chev-up" : "ct-chev", "⌄")); } aiwFit(w); } return; }
  // a finger that lands within 16 px of ANY follow-up field (on the box's own padding, the answer, the
  // facts) is meant for it: it focuses, in the AI box, the facts box and both card shells, phone and PC
  if (t && !t.closest(".ct-aiw-in, button, a, input, .ct-aiw-more") && typeof e.clientX === "number") {
    for (const f of document.querySelectorAll(".ct-aiw-in")) {
      const r = f.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (e.clientX >= r.left - 16 && e.clientX <= r.right + 16 && e.clientY >= r.top - 16 && e.clientY <= r.bottom + 16) { f.focus(); return; }
    }
  }
  const aw = t && t.closest(".ct-aiw");
  if (aw) { // the answer box's own taps (follow-up field, Load again) do nothing else
    // a tap on the field's rim (its padding, around the ↑) or just above or below it focuses the field
    const f = aw.querySelector(".ct-aiw-in"), ask = f && f.closest(".ct-aiw-ask");
    if (f && !t.closest(".ct-aiw-in, button, a, input") && (t.closest(".ct-aiw-ask") || (t === aw && e.clientY >= ask.getBoundingClientRect().top - 12))) f.focus();
    return;
  }
  const fa = t && t.closest(".ct-fa");
  if (fa) { // the facts box's field and what was asked: no fact lights up, nothing opens
    const f = fa.querySelector(".ct-aiw-in");
    if (f && t.closest(".ct-aiw-ask") && !t.closest("input, button")) f.focus();
    return;
  }
  const cp = t && t.closest(".ct-tb-copy");
  if (cp) { e.preventDefault(); try { navigator.clipboard.writeText(cp.dataset.cmd || ""); } catch {} cp.textContent = "Copied"; setTimeout(() => { cp.textContent = "Copy"; }, 1500); return; }
  if (t && t.closest("a")) return;
  if (lpDone || swDone) { lpDone = swDone = false; return; }
  const fv = t && t.closest('#at-a-glance > .ct-ans:not(.ct-aiw-on) .ct-tb-f, #at-a-glance > .ct-ans:not(.ct-aiw-on) .ct-fc-f');
  if (fv && fv.dataset.u && litUp(litUrls(fv.dataset.u))) return;
  if (fv && litUp(litFind((fv.querySelector("b, dd") || {}).textContent))) return;
  // a tap anywhere on the card's text opens what didn't fit, in place (AI answer, facts, steps...); again closes
  const tx = t && t.closest(".ct-ans:not(.ct-snip-load) .ct-snip");
  if (tx && tx.closest(".ct-snip-more, .ct-snip-open")) { const box = tx.closest(".ct-ans"); box.classList.toggle("ct-snip-open"); snipFit(tx); }
});
