// ----- answers/14-timers.js: timer, stopwatch, countdown and metronome (task 333): the intent only; the page runs them -----
// Alex 2026-12-29 ("first seven groups"; on-page tools are computed locally, the existing answer card look). Exact
// wording only, like the chance card: "timer 5 minutes", "stopwatch", "countdown to jan 1", "metronome 120"; a topic
// ("timer switch", "countdown tv show", "metronome app") gets nothing. answer() stays pure: the page (page/09r-timers.js)
// keeps the running state on the card, nothing goes to the server.
const TM_UNIT = { h: 3600, hr: 3600, hrs: 3600, hour: 3600, hours: 3600, m: 60, min: 60, mins: 60, minute: 60, minutes: 60, s: 1, sec: 1, secs: 1, second: 1, seconds: 1 };
const TM_PART = /(\d{1,3}(?:\.\d+)?|an?|half an?) ?(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)(?![a-z])/g;
// "5 minutes", "1 hour 30 minutes", "1h30m", "90 sec", "an hour", "half an hour" -> seconds (null when anything else is there)
export const tmDur = (s) => {
  const t = String(s || "").trim().replace(/\band\b|,/g, " ").replace(/\s+/g, " ");
  if (!t) return null;
  let sec = 0, rest = t.replace(TM_PART, (_, n, u) => { sec += (/^half/.test(n) ? 0.5 : /^an?$/.test(n) ? 1 : +n) * TM_UNIT[u]; return " "; });
  if (rest.trim() || !sec) return null;
  sec = Math.round(sec);
  return sec >= 1 && sec <= 100 * 3600 ? sec : null;
};
export const tmClock = (sec) => { // 300 -> "5:00", 5400 -> "1:30:00"
  sec = Math.max(0, Math.ceil(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60, p = (x) => String(x).padStart(2, "0");
  return h ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
};
export const tmSay = (sec) => [[3600, "hour"], [60, "minute"], [1, "second"]].reduce((o, [u, w]) => { const n = Math.floor(sec / u); sec -= n * u; if (n) o.push(`${n} ${w}${n === 1 ? "" : "s"}`); return o; }, []).join(" ");
// a countdown's value: "17 days 06:12:09", under a day "6:12:09"
export const cdLeft = (ms) => {
  const sec = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(sec / 86400), r = sec % 86400;
  const h = Math.floor(r / 3600), m = Math.floor((r % 3600) / 60), s = r % 60, p = (x) => String(x).padStart(2, "0");
  return d ? `${d.toLocaleString("en-US")} ${d === 1 ? "day" : "days"} ${p(h)}:${p(m)}:${p(s)}` : `${h}:${p(m)}:${p(s)}`;
};
// Task 349: the countdown's line names only what its head doesn't: the weekday (and the month and day when the head is a
// name, "Countdown to Christmas"); the year only when the day is more than a year away
const cdDay = (p, left) => p.d.toLocaleDateString("en-US", { weekday: "long", ...(p.name ? { month: "long", day: "numeric" } : {}), ...(left > 366 * 864e5 ? { year: "numeric" } : {}) });
export const timers = (q, nowMs = Date.now()) => {
  const s = String(q || "").trim().toLowerCase().replace(/[?!.]+$/, "").replace(/\s+/g, " ");
  let m, sec;
  if (/^(?:(?:online|start|start a|open)(?: an?)? )?stop ?watch(?: online)?$/.test(s)) return { kind: "timer", t: "watch", label: "Stopwatch", src: "", value: "0:00.0" };
  // timer: "timer", "timer 5 minutes", "set a timer for 10 min", "5 minute timer", "countdown 90 seconds"
  if (/^(?:(?:online|set an?|start an?|set|start) )?(?:countdown )?timer(?: online)?$/.test(s)) sec = 300;
  else if ((m = /^(?:(?:set|start)(?: an?)? )?(?:countdown )?(?:timer|countdown)(?: for)? (.+)$/.exec(s)) || (m = /^(?:set (?:an? )?)?(.+?) (?:countdown )?timer$/.exec(s))) sec = tmDur(m[1].replace(/^(\d+)-/, "$1 "));
  if (sec) return { kind: "timer", t: "timer", sec, label: "Timer", src: "", value: tmClock(sec), say: tmSay(sec) };
  // countdown to a day: "countdown to jan 1", "countdown to christmas", "new year countdown" (local midnight of that day)
  if ((m = /^(?:countdown|count down|time left|how long) (?:to|until|till|til) (.+)$/.exec(s)) || (m = /^(.+?) count ?down$/.exec(s))) {
    const now = new Date(nowMs), p = parseDay(m[1].replace(/^the /, ""), now);
    if (!p || isNaN(p.d)) return null;
    if (!p.y && p.d.getTime() <= nowMs) p.d = p.f ? p.f(now.getFullYear() + 1) : new Date(p.d.getFullYear() + 1, p.d.getMonth(), p.d.getDate());
    const at = new Date(p.d.getFullYear(), p.d.getMonth(), p.d.getDate()).getTime();
    if (at <= nowMs) return null;
    return { kind: "timer", t: "count", at, label: `Countdown to ${p.name || p.d.toLocaleDateString("en-US", { month: "long", day: "numeric" })}`, src: "", value: cdLeft(at - nowMs), detail: `${cdDay(p, at - nowMs)} · 12:00 AM your time` };
  }
  // metronome: "metronome", "metronome 120", "metronome 90 bpm", "120 bpm metronome" (20 to 300 beats a minute)
  if ((m = /^(?:online )?metronome(?: online)?(?:(?: at)? (\d{2,3})(?: ?bpm)?)?$/.exec(s)) || (m = /^(\d{2,3}) ?bpm metronome$/.exec(s))) {
    const bpm = m[1] ? +m[1] : 100;
    if (bpm < 20 || bpm > 300) return null;
    return { kind: "timer", t: "metro", bpm, label: "Metronome", src: "4/4", value: `${bpm} BPM` };
  }
  return null;
};
