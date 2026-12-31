// ----- page/09r-timers.js: timer, stopwatch, countdown and metronome card (task 333) -----
// ===== Alex 2026-12-29: build, in the existing answer card look: the chance card's frame (head like the weather card,
// one value row with its pill buttons at the right, one line under it). Everything runs on this page: no server, no
// AI. The timer beeps at the end (Web Audio, started by the Start tap so the browser allows the sound), the metronome
// clicks on each beat (beat 1 higher). The card never changes size: only the text inside changes. A card that left the
// page stops its clock and its sound. =====
let tmAudio = null;
const tmCtx = () => { // one AudioContext, made on a tap; none in a browser without Web Audio
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { tmAudio = tmAudio || new AC(); if (tmAudio.state === "suspended") tmAudio.resume(); } catch { tmAudio = null; }
  return tmAudio;
};
const tmBeep = (ac, at, hz, len, vol = 0.3) => {
  try {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = hz; o.connect(g); g.connect(ac.destination);
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + len);
    o.start(at); o.stop(at + len + 0.02);
  } catch {}
};
const tmHm = (ms) => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const tmWatch = (ms) => { const t = Math.floor(ms / 100), d = t % 10, s = Math.floor(t / 10); return `${CT.tmClock(s)}.${d}`; };
const tmBtn = (cls, text, label) => { const b = mk("button", `ct-ch-again ${cls}`, text); b.type = "button"; if (label) b.setAttribute("aria-label", label); return b; };
// A tick writes only what changed, into the text node itself (a characterData change: the page's DOM-change passes,
// which watch added/removed nodes, don't run again for every tick)
const tmSet = (el, t) => { if (!el) return; const n = el.firstChild; if (n && n.nodeType === 3 && !n.nextSibling) { if (n.data !== t) n.data = t; } else if (el.textContent !== t) el.textContent = t; };
// What the card shows now (value, line under it, button text) from its state
const tmDraw = (box) => {
  const a = box._tm, now = Date.now(), v = box.querySelector(".ct-ch-v"), d = box.querySelector(".ct-ch-d"), go = box.querySelector(".ct-tm-go");
  if (a.t === "timer") {
    const left = a.run ? a.end - now : a.left;
    tmSet(v, CT.tmClock(Math.max(0, left) / 1000));
    // task 349: the state sits in the head's corner (nothing before the first Start: 5:00 says it), no line under the clock
    tmSet(box.querySelector(".ct-wx-src"), a.done ? "Time's up" : a.run ? `Ends at ${tmHm(a.end)}` : a.left < a.sec * 1000 ? "Paused" : "");
    tmSet(go, a.run ? "Pause" : a.done || a.left === a.sec * 1000 ? "Start" : "Resume");
  } else if (a.t === "watch") {
    tmSet(v, tmWatch(a.run ? a.acc + now - a.t0 : a.acc));
    tmSet(go, a.run ? "Stop" : a.acc ? "Resume" : "Start");
  } else if (a.t === "count") {
    const left = a.at - now;
    tmSet(v, left > 0 ? CT.cdLeft(left) : "0:00:00");
    if (left <= 0) tmSet(d, `${a.detail.split(" · ")[0]} · it's here`);
  } else if (a.t === "metro") {
    tmSet(v, `${a.bpm} BPM`);
    tmSet(d, [0, 1, 2, 3].map((i) => (a.run && i === a.beat ? "●" : "○")).join(" "));
    tmSet(go, a.run ? "Stop" : "Start");
  }
};
// One clock per card while something runs; it ends itself once the card left the page
const tmTick = (box) => {
  if (box._tmI) return;
  box._tmI = setInterval(() => {
    const a = box._tm;
    if (!box.isConnected) { clearInterval(box._tmI); box._tmI = 0; a.run = false; return; }
    if (a.t === "timer" && a.run && a.end <= Date.now()) {
      a.run = false; a.done = true; a.left = 0;
      const ac = tmAudio;
      if (ac) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) tmBeep(ac, ac.currentTime + i * 0.6 + j * 0.18, 880, 0.12);
    }
    if (a.t === "metro" && a.run && tmAudio) { // schedule the clicks ~0.1 s ahead (Web Audio time: steady at any tab load)
      const ac = tmAudio, gap = 60 / a.bpm;
      while (a.next < ac.currentTime + 0.1) { const b = a.n++ % 4; tmBeep(ac, a.next, b ? 1000 : 1500, 0.05, b ? 0.25 : 0.4); const at = a.next; setTimeout(() => { if (a.run) { a.beat = b; tmDraw(box); } }, Math.max(0, (at - ac.currentTime) * 1000)); a.next += gap; }
    }
    tmDraw(box);
    if (!a.run && a.t !== "count") { clearInterval(box._tmI); box._tmI = 0; }
  }, tmEvery(box));
};
const tmEvery = (box) => (box._tm.t === "metro" ? 25 : box._tm.t === "count" ? 250 : 50);
const tmBody = (box, label, a) => {
  const st = { ...a, run: false, done: false, left: (a.sec || 0) * 1000, acc: 0, beat: 0, n: 0 };
  box._tm = st;
  label.classList.add("ct-wx-head");
  label.querySelector(".ct-ans-l").textContent = a.label;
  label.append(mk("span", "ct-wx-src", a.src || ""));
  const row = mk("div", "ct-ch-row"), v = mk("span", "ct-ch-v", a.value);
  v.setAttribute("aria-live", a.t === "count" || a.t === "watch" ? "off" : "polite");
  v.setAttribute("role", "timer");
  row.append(v);
  if (a.t !== "count") {
    const bs = mk("span", "ct-tm-bs");
    if (a.t === "metro") bs.append(tmBtn("ct-tm-dn", "−", "Slower"), tmBtn("ct-tm-up", "+", "Faster"));
    bs.append(tmBtn("ct-tm-go", "Start"));
    if (a.t !== "metro") bs.append(tmBtn("ct-tm-re", "Reset"));
    row.append(bs);
  }
  box.append(row);
  // the stopwatch and timer have no line under them (like the coin; the timer's state is in the corner, task 349)
  if (a.t !== "watch" && a.t !== "timer") box.append(mk("div", "ct-ch-d", a.detail || ""));
  tmDraw(box);
  if (a.t === "count") tmTick(box);
};
const tmOf = (e, b) => { const box = b.closest(".ct-ans[data-kind=timer]"); if (!box || !box._tm) return null; e.preventDefault(); e.stopPropagation(); return box; };
onClick(".ct-tm-go", (e, b) => {
  const box = tmOf(e, b); if (!box) return;
  const a = box._tm, now = Date.now();
  if (a.t === "timer") {
    if (a.run) { a.run = false; a.left = Math.max(0, a.end - now); }
    else { tmCtx(); if (a.done) { a.done = false; a.left = a.sec * 1000; } a.run = true; a.end = now + a.left; tmTick(box); }
  } else if (a.t === "watch") {
    if (a.run) { a.run = false; a.acc += now - a.t0; } else { a.run = true; a.t0 = now; tmTick(box); }
  } else if (a.t === "metro") {
    if (a.run) { a.run = false; a.beat = 0; }
    else { const ac = tmCtx(); a.run = true; a.n = 0; a.beat = 0; a.next = ac ? ac.currentTime + 0.05 : 0; tmTick(box); }
  }
  tmDraw(box);
}, true);
onClick(".ct-tm-re", (e, b) => {
  const box = tmOf(e, b); if (!box) return;
  const a = box._tm;
  a.run = false; a.done = false; a.left = (a.sec || 0) * 1000; a.acc = 0;
  tmDraw(box);
}, true);
onClick(".ct-tm-up, .ct-tm-dn", (e, b) => {
  const box = tmOf(e, b); if (!box) return;
  const a = box._tm;
  a.bpm = Math.min(300, Math.max(20, a.bpm + (b.classList.contains("ct-tm-up") ? 1 : -1)));
  tmDraw(box);
}, true);
