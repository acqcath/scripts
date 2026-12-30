// ----- answers/12d-dev.js: developer tools (task 337): random values, hashes, encodings, lorem ipsum, unix time, chmod and
// cron, subnets, CSS sizes and screens, colors, resistor bands -----
// Alex 2026-12-29 ("first seven groups"): pure math, conversion and on-page tools are computed locally (nothing is asked
// of any server, nothing of the search leaves the page); the existing answer card look (label, value, detail, tap to
// copy). The code tables here are encodings (Morse, the NATO spelling alphabet, resistor color digits, screen names),
// not facts that change. A CSS color name is resolved by the browser itself (canvas), never a list in the code.
// Exact wording only: a topic ("md5 vs sha256", "binary options", "ascii art", "lorem ipsum", "chmod", "nato") gets nothing.
const dvCard = (label, value, detail, copy, extra) => ({ kind: "pattern", label, value: String(value), detail, copy: copy != null ? String(copy) : String(value), ...(extra || {}) });
const dvRest = (raw, re) => { const m = re.exec(raw); return m ? m : null; };
const dvUnq = (t) => { const m = /^(["'“‘])([\s\S]*)(["'”’])$/.exec(t); return m ? m[2] : t; };
const dvFmt = (n, d = 4) => Number(n.toFixed(d)).toLocaleString("en-US", { maximumFractionDigits: d });

// ----- Random: password, string, color, date (crypto random; a new search = a new one, like the UUID) -----
const dvRnd = (n) => { const x = new Uint32Array(1), lim = 4294967296 - (4294967296 % n); do globalThis.crypto.getRandomValues(x); while (x[0] >= lim); return x[0] % n; };
const DV_LOW = "abcdefghijklmnopqrstuvwxyz", DV_UP = DV_LOW.toUpperCase(), DV_DIG = "0123456789", DV_SYM = "!@#$%^&*-_=+?";
const dvPick = (set, n) => Array.from({ length: n }, () => set[dvRnd(set.length)]).join("");
const dvPassword = (n) => { // at least one of each kind, then shuffled
  for (;;) { const p = dvPick(DV_LOW + DV_UP + DV_DIG + DV_SYM, n); if (n < 4 || [DV_LOW, DV_UP, DV_DIG, DV_SYM].every((k) => [...p].some((c) => k.includes(c)))) return p; }
};
const dvRandom = (s) => {
  if (!globalThis.crypto || !globalThis.crypto.getRandomValues) return null;
  let m;
  if ((m = /^(?:(?:generate|create|make) (?:a |an )?(?:random |strong |secure )?password|random (?:strong |secure )?password(?: generator)?|(?:strong|secure) password generator)(?: (?:of |with )?(\d{1,3})(?: (?:characters?|chars?|letters?|long))?)?$/.exec(s)) || (m = /^(?:random |strong |secure )?(\d{1,3})[ -](?:characters?|chars?|letters?|digit) (?:random |strong |secure )?password$/.exec(s))) {
    const n = m[1] ? +m[1] : 16;
    if (n < 4 || n > 128) return null;
    const p = dvPassword(n);
    return dvCard("Random password", p, `${n} characters: letters, digits and symbols · search again for a new one`, p);
  }
  if ((m = /^(?:generate (?:a )?)?random (?:alphanumeric )?string(?: (?:of )?(\d{1,3})(?: (?:characters?|chars?|long))?)?$/.exec(s))) {
    const n = m[1] ? +m[1] : 16;
    if (n < 1 || n > 256) return null;
    const p = dvPick(DV_LOW + DV_UP + DV_DIG, n);
    return dvCard("Random string", p, `${n} letters and digits · search again for a new one`, p);
  }
  if (/^(?:generate (?:a )?)?random (?:colou?r|hex colou?r|colou?r code)(?: generator)?$/.test(s)) {
    const h = `#${dvPick("0123456789abcdef", 6)}`, c = hexColor(h);
    return { kind: "pattern", label: "Random color", value: c.hex, detail: `${c.rgb} · ${c.hsl}`, copy: c.hex, swatch: c.hex };
  }
  if ((m = /^(?:generate (?:a )?)?random date(?: generator)?(?: (?:between|from) (\d{4}) (?:and|to|-) (\d{4}))?$/.exec(s))) {
    let a = m[1] ? +m[1] : 1970, b = m[2] ? +m[2] : new Date().getFullYear();
    if (a > b) [a, b] = [b, a];
    if (a < 1 || b > 9999) return null;
    const t0 = Date.UTC(a, 0, 1), days = Math.round((Date.UTC(b, 11, 31) - t0) / 864e5) + 1;
    const d = new Date(t0 + dvRnd(days) * 864e5);
    const v = d.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
    return dvCard("Random date", v, `Between ${a} and ${b} · search again for a new one`, d.toISOString().slice(0, 10));
  }
  return null;
};

// ----- Hashes: "md5 hello", "sha256 text", "sha1 of abc" (computed here: MD5, SHA-1, SHA-256, SHA-512 on UTF-8) -----
const dvUtf8 = (t) => new TextEncoder().encode(t);
const dvHex = (a) => [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
const dvPad = (b, big) => { // Merkle–Damgård padding; big = big-endian length (SHA), else little-endian (MD5)
  const bl = big === 128 ? 128 : 64, ll = big === 128 ? 16 : 8, n = Math.ceil((b.length + 1 + ll) / bl) * bl, o = new Uint8Array(n);
  o.set(b); o[b.length] = 0x80;
  const bits = BigInt(b.length) * 8n;
  for (let i = 0; i < 8; i++) { const v = Number((bits >> BigInt(8 * i)) & 255n); if (big) o[n - 1 - i] = v; else o[n - 8 + i] = v; }
  return o;
};
const dvMd5 = (b) => {
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0);
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const p = dvPad(b, false), h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let o = 0; o < p.length; o += 64) {
    const w = Array.from({ length: 16 }, (_, i) => p[o + 4 * i] | (p[o + 4 * i + 1] << 8) | (p[o + 4 * i + 2] << 16) | (p[o + 4 * i + 3] << 24));
    let [a, bb, c, d] = h;
    for (let i = 0; i < 64; i++) {
      const r = i >> 4;
      let f, g;
      if (r === 0) { f = (bb & c) | (~bb & d); g = i; } else if (r === 1) { f = (d & bb) | (~d & c); g = (5 * i + 1) % 16; } else if (r === 2) { f = bb ^ c ^ d; g = (3 * i + 5) % 16; } else { f = c ^ (bb | ~d); g = (7 * i) % 16; }
      const t = d; d = c; c = bb;
      const x = (a + f + K[i] + w[g]) | 0, sh = S[r * 4 + (i % 4)];
      bb = (bb + ((x << sh) | (x >>> (32 - sh)))) | 0; a = t;
    }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + bb) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
  }
  return h.map((v) => dvHex([v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255])).join("");
};
const dvBE = (v) => (v >>> 0).toString(16).padStart(8, "0");
const dvRotr = (x, n) => (x >>> n) | (x << (32 - n));
const dvSha1 = (b) => {
  const p = dvPad(b, true), h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  for (let o = 0; o < p.length; o += 64) {
    const w = new Array(80);
    for (let i = 0; i < 16; i++) w[i] = (p[o + 4 * i] << 24) | (p[o + 4 * i + 1] << 16) | (p[o + 4 * i + 2] << 8) | p[o + 4 * i + 3];
    for (let i = 16; i < 80; i++) { const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]; w[i] = (x << 1) | (x >>> 31); }
    let [a, bb, c, d, e] = h;
    for (let i = 0; i < 80; i++) {
      const f = i < 20 ? (bb & c) | (~bb & d) : i < 40 ? bb ^ c ^ d : i < 60 ? (bb & c) | (bb & d) | (c & d) : bb ^ c ^ d;
      const k = i < 20 ? 0x5a827999 : i < 40 ? 0x6ed9eba1 : i < 60 ? 0x8f1bbcdc : 0xca62c1d6;
      const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) | 0;
      e = d; d = c; c = (bb << 30) | (bb >>> 2); bb = a; a = t;
    }
    [a, bb, c, d, e].forEach((v, i) => { h[i] = (h[i] + v) | 0; });
  }
  return h.map(dvBE).join("");
};
const dvPrimes = (n) => { const o = []; for (let x = 2; o.length < n; x++) if (o.every((q) => x % q)) o.push(x); return o; };
const dvSha256 = (b) => {
  const P = dvPrimes(64), frac = (x) => Math.floor((x - Math.floor(x)) * 4294967296) >>> 0;
  const K = P.map((q) => frac(Math.cbrt(q))), h = P.slice(0, 8).map((q) => frac(Math.sqrt(q)) | 0);
  const p = dvPad(b, true);
  for (let o = 0; o < p.length; o += 64) {
    const w = new Array(64);
    for (let i = 0; i < 16; i++) w[i] = (p[o + 4 * i] << 24) | (p[o + 4 * i + 1] << 16) | (p[o + 4 * i + 2] << 8) | p[o + 4 * i + 3];
    for (let i = 16; i < 64; i++) {
      const s0 = dvRotr(w[i - 15], 7) ^ dvRotr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = dvRotr(w[i - 2], 17) ^ dvRotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, bb, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (dvRotr(e, 6) ^ dvRotr(e, 11) ^ dvRotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((dvRotr(a, 2) ^ dvRotr(a, 13) ^ dvRotr(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
    }
    [a, bb, c, d, e, f, g, hh].forEach((v, i) => { h[i] = (h[i] + v) | 0; });
  }
  return h.map(dvBE).join("");
};
const dvSha512 = (b) => { // BigInt words; the constants are the first 64 bits of the fractional parts of prime roots
  const M = (1n << 64n) - 1n, P = dvPrimes(80);
  const isqrt = (n) => { let x = BigInt(Math.floor(Math.sqrt(Number(n)))); for (;;) { const y = (x + n / x) >> 1n; if (y >= x) { while (x * x > n) x--; while ((x + 1n) * (x + 1n) <= n) x++; return x; } x = y; } };
  const icbrt = (n) => { let x = BigInt(Math.floor(Math.cbrt(Number(n)))); while (x * x * x > n) x--; while ((x + 1n) ** 3n <= n) x++; for (let k = 0; k < 4; k++) { const y = (2n * x + n / (x * x)) / 3n; if (y === x) break; x = y; } while (x * x * x > n) x--; while ((x + 1n) ** 3n <= n) x++; return x; };
  const K = P.map((q) => icbrt(BigInt(q) << 192n) & M), h = P.slice(0, 8).map((q) => isqrt(BigInt(q) << 128n) & M);
  const r = (x, n) => ((x >> BigInt(n)) | (x << BigInt(64 - n))) & M;
  const p = dvPad(b, 128);
  for (let o = 0; o < p.length; o += 128) {
    const w = new Array(80);
    for (let i = 0; i < 16; i++) { let v = 0n; for (let j = 0; j < 8; j++) v = (v << 8n) | BigInt(p[o + 8 * i + j]); w[i] = v; }
    for (let i = 16; i < 80; i++) w[i] = (w[i - 16] + (r(w[i - 15], 1) ^ r(w[i - 15], 8) ^ (w[i - 15] >> 7n)) + w[i - 7] + (r(w[i - 2], 19) ^ r(w[i - 2], 61) ^ (w[i - 2] >> 6n))) & M;
    let [a, bb, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 80; i++) {
      const t1 = (hh + (r(e, 14) ^ r(e, 18) ^ r(e, 41)) + ((e & f) ^ (~e & M & g)) + K[i] + w[i]) & M;
      const t2 = ((r(a, 28) ^ r(a, 34) ^ r(a, 39)) + ((a & bb) ^ (a & c) ^ (bb & c))) & M;
      hh = g; g = f; f = e; e = (d + t1) & M; d = c; c = bb; bb = a; a = (t1 + t2) & M;
    }
    [a, bb, c, d, e, f, g, hh].forEach((v, i) => { h[i] = (h[i] + v) & M; });
  }
  return h.map((v) => v.toString(16).padStart(16, "0")).join("");
};
const DV_HASH = { md5: ["MD5", dvMd5], sha1: ["SHA-1", dvSha1], sha256: ["SHA-256", dvSha256], sha512: ["SHA-512", dvSha512] };
// "md5 hello" takes one word (or quoted text, or "of ..."); a word about hashing itself is a topic ("md5 decrypt", "sha256 python")
const DV_TOPIC = /^(?:vs|versus|or|hash(?:es|ing)?|checksums?|sum|collisions?|algorithm|decrypt(?:er|ion)?|decod(?:e|er|ing)|encrypt(?:ion)?|generator|online|tool|calculator|python|java|javascript|js|php|node|linux|windows|mac|macos|powershell|bash|cmd|terminal|command|file|files|example|meaning|function|salt|salted|crack(?:er)?|lookup|reverse|verify|check(?:er)?|length|size|bits|rainbow|table|security|secure|broken|speed|format|regex|string|text?s?)$/i;
const dvHash = (raw) => {
  let m = /^(md5|sha-?1|sha-?256|sha-?512)(?: hash| checksum| digest)?(?: (?:of|for))? ([\s\S]+)$/i.exec(raw), t;
  if (m) {
    const explicit = /^(?:md5|sha-?\d+)(?: hash| checksum| digest)?(?: of| for) /i.test(raw);
    t = m[2];
    if (/^["'“‘]/.test(t)) t = dvUnq(t);
    else if (explicit ? t.split(/\s+/).some((w) => DV_TOPIC.test(w) && !/^text$/i.test(w)) : /\s/.test(t) || (DV_TOPIC.test(t) && !/^text$/i.test(t))) return null;
  } else if ((m = /^(["'“‘][\s\S]+["'”’]|\S+) (?:to |in )?(md5|sha-?1|sha-?256|sha-?512)(?: hash)?$/i.exec(raw)) && !DV_TOPIC.test(m[1]) && !/^(?:md5|sha-?\d+)$/i.test(m[1])) t = dvUnq(m[1]), m = [m[0], m[2]];
  else return null;
  const [name, fn] = DV_HASH[m[1].toLowerCase().replace("-", "")];
  if (!t || t.length > 500) return null;
  const h = fn(dvUtf8(t));
  return dvCard(`${name} hash`, h, `${name} of “${t.length > 40 ? `${t.slice(0, 40)}…` : t}” (UTF-8)`, h);
};

// ----- Encodings: base64, URL, HTML entities, ROT13, Morse, binary / hex text, NATO alphabet, character codes -----
const dvB64e = (t) => { const b = dvUtf8(t); let s = ""; b.forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); };
const dvTxt = (bytes) => { try { const t = new TextDecoder("utf-8", { fatal: true }).decode(bytes); return /[\u0000-\u0008\u000e-\u001f\u007f]/.test(t) ? null : t; } catch { return null; } };
const dvB64d = (t) => { const c = t.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/"); if (!/^[A-Za-z0-9+/]+={0,2}$/.test(c) || c.replace(/=+$/, "").length % 4 === 1) return null; try { return dvTxt(Uint8Array.from(atob(c.padEnd(Math.ceil(c.length / 4) * 4, "=")), (x) => x.charCodeAt(0))); } catch { return null; } };
const DV_ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const dvHtmlE = (t) => t.replace(/[&<>"']/g, (c) => DV_ENT[c]).replace(/[^\x00-\x7f]/gu, (c) => `&#${c.codePointAt(0)};`);
const dvHtmlD = (t) => {
  const d = globalThis.document;
  if (d && d.createElement) { try { const x = d.createElement("textarea"); x.innerHTML = t; if (typeof x.value === "string") return x.value; } catch {} }
  const out = t.replace(/&#x([0-9a-f]{1,6});/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d{1,7});/g, (_, n) => String.fromCodePoint(+n)).replace(/&(amp|lt|gt|quot|apos);/g, (_, n) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[n]);
  return /&[a-z]+\d*;/i.test(out) ? null : out;
};
const dvRot = (t) => t.replace(/[a-z]/gi, (c) => { const b = c <= "Z" ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - b + 13) % 26) + b); });
// Morse (ITU-R M.1677-1)
const DV_MORSE = Object.fromEntries("A.- B-... C-.-. D-.. E. F..-. G--. H.... I.. J.--- K-.- L.-.. M-- N-. O--- P.--. Q--.- R.-. S... T- U..- V...- W.-- X-..- Y-.-- Z--.. 0----- 1.---- 2..--- 3...-- 4....- 5..... 6-.... 7--... 8---.. 9----. ..-.-.- ,--..-- ?..--.. '.----. !-.-.-- /-..-. (-.--. )-.--.- &.-... :---... ;-.-.-. =-...- +.-.-. --....- _..--.- \".-..-. $...-..- @.--.-.".split(" ").map((x) => [x[0], x.slice(1)]));
const DV_UNMORSE = Object.fromEntries(Object.entries(DV_MORSE).map(([k, v]) => [v, k]));
const dvMorseE = (t) => { const w = t.toUpperCase().trim().split(/\s+/).map((x) => [...x].map((c) => DV_MORSE[c]).join(" ")); return w.some((x) => x.split(" ").some((c) => !c)) ? null : w.join(" / "); };
const dvMorseD = (t) => { const w = t.trim().replace(/[·•]/g, ".").replace(/[−–—_]/g, "-").split(/\s*[/|]\s*|\s{3,}/).map((x) => x.split(/\s+/).map((c) => DV_UNMORSE[c]).join("")); return w.some((x) => /undefined/.test(x) || !x) ? null : w.join(" "); };
// The NATO / ICAO spelling alphabet
const DV_NATO = "Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-ray Yankee Zulu".split(" ");
const DV_NATO_D = "Zero One Two Three Four Five Six Seven Eight Nine".split(" ");
const dvNato = (t) => { const o = []; for (const c of t.toUpperCase()) { if (/[A-Z]/.test(c)) o.push(DV_NATO[c.charCodeAt(0) - 65]); else if (/\d/.test(c)) o.push(DV_NATO_D[+c]); else if (/\s/.test(c)) o.push("/"); else return null; } return o.join(" ").replace(/(?: \/)+ /g, " / "); };
const dvBits = (t) => [...dvUtf8(t)].map((b) => b.toString(2).padStart(8, "0")).join(" ");
const dvHexT = (t) => [...dvUtf8(t)].map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" ");
const dvFromBits = (t) => { const c = t.replace(/\s+/g, ""); return /^[01]+$/.test(c) && c.length % 8 === 0 ? dvTxt(Uint8Array.from(c.match(/.{8}/g), (x) => parseInt(x, 2))) : null; };
const dvFromHex = (t) => { const c = t.replace(/^0x/i, "").replace(/[\s:]+|0x/gi, ""); return /^[0-9a-f]+$/i.test(c) && c.length % 2 === 0 ? dvTxt(Uint8Array.from(c.match(/.{2}/g), (x) => parseInt(x, 16))) : null; };
const dvU = (c) => `U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}`;
// one word for "X in binary" ("count in binary", "numbers in binary" ask how binary works)
const DV_HOWTO = /^(?:count(?:ing)?|numbers?|letters?|text|words?|fractions?|decimals?|negative|negatives|alphabet|code|data|love|life|think(?:ing)?|write|writing|music|art|it|this|that|me|you)$/i;
const DV_TEXT = "(?:text|ascii|english|string|plain text|letters|words)";
const dvEncode = (raw) => {
  const s = raw.toLowerCase();
  let m, t;
  // base64
  if ((m = /^base ?64 (encode|decode|encoding|decoding|encoder|decoder) ([\s\S]+)$/i.exec(raw)) || (m = /^(encode|decode) ([\s\S]+?) (?:to|in|from|with|as) base ?64$/i.exec(raw))) {
    t = dvUnq(m[2]);
    if (/^de/i.test(m[1])) { const d = dvB64d(t); return d == null ? null : dvCard("Base64 decoded", d, `Base64 “${t.length > 30 ? `${t.slice(0, 30)}…` : t}” as UTF-8 text`, d); }
    const e = dvB64e(t); return dvCard("Base64", e, `“${t.length > 40 ? `${t.slice(0, 40)}…` : t}” in Base64 (UTF-8)`, e);
  }
  if ((m = /^(["'“‘]?\S[\s\S]*?) (?:to|in) base ?64$/i.exec(raw)) && !/\s/.test(dvUnq(m[1]).trim()) && !/^\d+$/.test(m[1])) { t = dvUnq(m[1]); const e = dvB64e(t); return dvCard("Base64", e, `“${t}” in Base64 (UTF-8)`, e); }
  // URL (percent) encoding
  if ((m = /^(?:url|uri|percent)[ -]?(encode|decode|escape|unescape) ([\s\S]+)$/i.exec(raw)) || (m = /^(?:url|uri)(encode|decode) ([\s\S]+)$/i.exec(raw))) {
    t = m[2];
    if (/^(?:de|un)/i.test(m[1])) { let d; try { d = decodeURIComponent(t.replace(/\+/g, " ")); } catch { return null; } return d === t ? null : dvCard("URL decoded", d, "Percent-decoding (+ as a space)", d); }
    const e = encodeURIComponent(t); return dvCard("URL encoded", e, "Percent-encoding for a URL part (encodeURIComponent)", e);
  }
  // HTML entities
  if ((m = /^html (?:entit(?:y|ies)|code|escape|char(?:acter)? code)s? (?:for|of) ([\s\S]+)$/i.exec(raw)) || (m = /^(?:html[ -]?(?:encode|escape)) ([\s\S]+)$/i.exec(raw)) || (m = /^([\s\S]) html (?:entity|code)$/i.exec(raw))) {
    t = dvUnq(m[1]);
    const one = [...t].length === 1, e = one ? (DV_ENT[t] || `&#${t.codePointAt(0)};`) : dvHtmlE(t);
    if (one && /[a-z0-9 ]/i.test(t)) return null;
    return dvCard("HTML entities", e, one ? `&#${t.codePointAt(0)}; · &#x${t.codePointAt(0).toString(16).toUpperCase()}; · ${dvU(t)}` : "Escaped for HTML", e);
  }
  // a pasted Morse message on its own: two or more letters of dots and dashes ("... --- ...")
  if (/^[.-]{1,7}(?: (?:\/ )?[.-]{1,7})+$/.test(raw) && /\./.test(raw) && /-/.test(raw)) { const d = dvMorseD(raw); if (d) return dvCard("Morse code", d, `${raw} in letters`, d); }
  if ((m = /^html[ -]?(?:decode|unescape) ([\s\S]+)$/i.exec(raw))) { const d = dvHtmlD(m[1]); return d == null || d === m[1] ? null : dvCard("HTML decoded", d, "HTML entities as text", d); }
  // ROT13
  if ((m = /^rot ?13(?: (?:encode|decode|cipher|of))? ([\s\S]+)$/i.exec(raw)) || (m = /^([\s\S]+?) (?:in|to) rot ?13$/i.exec(raw))) {
    t = dvUnq(m[1]);
    if (!/[a-z]/i.test(t) || /^(?:cipher|decoder|encoder|translator|generator|online|python)$/i.test(t)) return null;
    const r = dvRot(t); return dvCard("ROT13", r, `“${t.length > 40 ? `${t.slice(0, 40)}…` : t}” with each letter moved 13 places`, r);
  }
  // Morse
  if ((m = /^(?:morse(?: code)?|translate) ([\s\S]+?)(?: (?:to|in|into) morse(?: code)?)?$/i.exec(raw)) && (/^morse/i.test(raw) || /morse(?: code)?$/i.test(raw)) || (m = /^([\s\S]+?) (?:in|to|into) morse(?: code)?$/i.exec(raw))) {
    t = dvUnq(m[1]).trim();
    if (/^(?:code|alphabet|translator|decoder|chart|table|generator|key|audio|sound|for)\b/i.test(t) || /^(?:how|what)\b/i.test(t)) return null;
    if (/^[.\-·•−–—_/| ]+$/.test(t) && /[.\-·•−–—_]/.test(t)) { const d = dvMorseD(t); return d ? dvCard("Morse code", d, `${t} in letters`, d) : null; }
    if (t.length > 60) return null;
    const e = dvMorseE(t); return e ? dvCard("Morse code", e, `“${t.toUpperCase()}” in Morse code`, e) : null;
  }
  // NATO spelling alphabet
  if (/^(?:the )?(?:nato|icao|military|police|international radiotelephony|radio)(?: phonetic)? (?:spelling )?alphabet$|^(?:the )?phonetic alphabet(?: nato)?$/i.test(s)) {
    const v = DV_NATO.join(", ");
    return dvCard("NATO phonetic alphabet", v, "A to Z in order (ICAO spelling alphabet)", v);
  }
  if ((m = /^(?:spell )?([\s\S]+?) (?:in|to) (?:the )?(?:(?:nato|phonetic)(?: phonetic)? alphabet|phonetics?)$/i.exec(raw)) || (m = /^spell ([\s\S]+?) phonetically$/i.exec(raw)) || (m = /^(?:nato|phonetic) (?:alphabet|spelling) (?:for|of) ([\s\S]+)$/i.exec(raw))) {
    t = dvUnq(m[1]).trim();
    if (t.length > 40 || /^(?:alphabet|chart|letters|code|members?|countries|summit|meaning)$/i.test(t)) return null;
    const v = dvNato(t); return v ? dvCard("NATO spelling", v, `“${t.toUpperCase()}” letter by letter`, v) : null;
  }
  // binary / hex <-> text
  if ((m = new RegExp(`^(?:binary|bin) (?:to|in) ${DV_TEXT} ([01\\s]+)$`, "i").exec(raw)) || (m = new RegExp(`^([01\\s]{8,}) (?:binary )?(?:to|in) ${DV_TEXT}$`, "i").exec(raw))) {
    const d = dvFromBits(m[1]); return d ? dvCard("Binary to text", d, `${m[1].replace(/\s+/g, "").length / 8} bytes as UTF-8 text`, d) : null;
  }
  if ((m = new RegExp(`^hex(?:adecimal)? (?:to|in) ${DV_TEXT} ((?:0x)?[0-9a-f\\s:]+)$`, "i").exec(raw)) || (m = new RegExp(`^((?:0x)?[0-9a-f\\s:]{4,}) (?:hex(?:adecimal)? )?(?:to|in) ${DV_TEXT}$`, "i").exec(raw))) {
    const d = dvFromHex(m[1]); return d && /[a-z]/i.test(d) ? dvCard("Hex to text", d, "Hex bytes as UTF-8 text", d) : null;
  }
  if ((m = new RegExp(`^${DV_TEXT} (?:to|in) (binary|hex(?:adecimal)?) ([\\s\\S]+)$`, "i").exec(raw)) || (m = /^(["'“‘][\s\S]+["'”’]|[^\s\d][^\s]*) (?:in|to|into) (binary|hex(?:adecimal)?)$/i.exec(raw))) {
    const two = /^(?:text|ascii|english|string|plain text|letters|words) /i.test(raw);
    t = dvUnq(two ? m[2] : m[1]); const base = (two ? m[1] : m[2]).toLowerCase();
    if (!two && (DV_HOWTO.test(t) || /^\d+$/.test(t) || /^0[xbo]/i.test(t))) return null;
    if (t.length > 60) return null;
    const bin = base === "binary", v = bin ? dvBits(t) : dvHexT(t);
    return dvCard(bin ? "Text in binary" : "Text in hex", v, `“${t}” as UTF-8 bytes`, v);
  }
  // character codes: "ascii for A", "ascii code of a", "A ascii", "ascii 65", "unicode for é", "char code 97"
  if ((m = /^(?:ascii|unicode|char(?:acter)?|utf-?8)(?: (?:code|value|number|code ?point|decimal))? (?:for|of) ([\s\S])$/i.exec(raw)) || (m = /^([\s\S]) (?:ascii|unicode)(?: (?:code|value))?$/i.exec(raw)) || (m = /^(?:ascii|unicode) (?:code |value )?([^\s\d])$/i.exec(raw))) {
    const c = m[1], cp = c.codePointAt(0);
    if (/\s/.test(c)) return null;
    const u = cp < 128 ? `ASCII ${cp}` : `${dvU(c)}`;
    return dvCard(`Character code of “${c}”`, String(cp), `${u} · hex 0x${cp.toString(16).toUpperCase()} · binary ${cp.toString(2).padStart(8, "0")} · HTML &#${cp};`, cp);
  }
  if ((m = /^(?:ascii|char(?:acter)?|unicode|chr) (?:code |value |character )?(?:for |of )?(\d{1,3})$/i.exec(raw)) || (m = /^(?:ascii|unicode|chr) ?\((\d{1,3})\)$/i.exec(raw))) {
    const n = +m[1];
    if (n < 33 || n > 126) return null; // printable ASCII only ("ascii 0" is a control code)
    const c = String.fromCharCode(n);
    return dvCard(`ASCII ${n}`, c, `Decimal ${n} · hex 0x${n.toString(16).toUpperCase()} · binary ${n.toString(2).padStart(8, "0")}`, c);
  }
  return null;
};

// ----- Lorem ipsum: "lorem ipsum 3 paragraphs", "lorem ipsum 50 words" (a fixed word list, the same text every time) -----
const DV_LOREM = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum".split(" ");
const DV_LOREM0 = "Lorem ipsum dolor sit amet, consectetur adipiscing elit.";
const dvLoremText = (kind, n) => {
  let seed = 1337;
  const rnd = (k) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % k; };
  const sentence = (len) => { const w = Array.from({ length: len }, () => DV_LOREM[rnd(DV_LOREM.length)]); if (len > 7) w[3 + rnd(len - 6)] += ","; const x = w.join(" "); return `${x[0].toUpperCase()}${x.slice(1)}.`; };
  if (kind === "word") { const w = DV_LOREM0.replace(/[.,]/g, "").split(" "); while (w.length < n) w.push(DV_LOREM[rnd(DV_LOREM.length)]); const x = w.slice(0, n).join(" "); return `${x}.`; }
  if (kind === "sentence") { const o = [DV_LOREM0]; while (o.length < n) o.push(sentence(6 + rnd(10))); return o.slice(0, n).join(" "); }
  const ps = [];
  for (let i = 0; i < n; i++) { const o = i ? [] : [DV_LOREM0]; const k = 4 + rnd(4); while (o.length < k) o.push(sentence(6 + rnd(10))); ps.push(o.join(" ")); }
  return ps.join("\n\n");
};
const dvLorem = (s) => {
  let m;
  if (!(m = /^(?:generate )?lorem ipsum(?: text)?(?: generator)?(?: (\d{1,3}) (paragraphs?|words?|sentences?))?$/.exec(s)) && !(m = /^(?:generate )?(\d{1,3}) (paragraphs?|words?|sentences?) (?:of )?lorem ipsum(?: text)?$/.exec(s))) return null;
  if (!m[1] && !/generat/.test(s)) return null; // a bare "lorem ipsum" asks what it is
  const n = m[1] ? +m[1] : 1, kind = m[2] ? m[2].replace(/s$/, "") : "paragraph";
  if (n < 1 || n > (kind === "word" ? 1000 : kind === "sentence" ? 100 : 20)) return null;
  const t = dvLoremText(kind, n), words = t.split(/\s+/).length;
  const first = kind === "word" && n < 8 ? t : DV_LOREM0;
  return dvCard("Lorem ipsum", first, `${n} ${kind}${n === 1 ? "" : "s"} · ${words.toLocaleString("en-US")} words · tap to copy all`, t);
};

// ----- Unix time: "unix timestamp 1700000000", "epoch now", "1700000000000 epoch" (ms), "unix time of 2024-01-01" -----
const DV_UTC = { weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "UTC" };
const dvUnix = (s, now) => {
  let m;
  if (/^(?:(?:current|now) )?(?:unix|epoch|posix)(?: time(?:stamp)?)?(?: now| today| right now)?$/.test(s) && /now|current|today/.test(s) || /^(?:what is the )?current (?:unix|epoch) time(?:stamp)?$/.test(s) || /^(?:unix|epoch) (?:time(?:stamp)? )?(?:now|today)$/.test(s)) {
    const sec = Math.floor(now / 1000);
    return dvCard("Unix time now", String(sec), `${new Date(sec * 1000).toLocaleString("en-US", DV_UTC)} UTC · search again to update`, sec);
  }
  if ((m = /^(?:(?:unix|epoch|posix)(?: time(?:stamp)?)?|timestamp) (?:to date )?(-?\d{9,13})$/.exec(s)) || (m = /^(-?\d{9,13}) (?:(?:unix|epoch|posix)(?: time(?:stamp)?)?|timestamp)(?: to date)?$/.exec(s))) {
    const ms = m[1].replace("-", "").length >= 12, t = ms ? +m[1] : +m[1] * 1000, d = new Date(t);
    if (!Number.isFinite(d.getTime())) return null;
    const v = `${d.toLocaleString("en-US", DV_UTC)} UTC`;
    return dvCard(ms ? "Unix time (milliseconds)" : "Unix time", v, `${d.toISOString().replace(".000Z", "Z")} · your time ${d.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "medium" })}`, d.toISOString());
  }
  if ((m = /^(?:unix|epoch)(?: time(?:stamp)?)? (?:of|for) (\d{4})-(\d{2})-(\d{2})(?:[ t](\d{2}):(\d{2})(?::(\d{2}))?)?(?: utc)?$/.exec(s))) {
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    const d = new Date(t);
    if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return dvCard("Unix time", String(t / 1000), `${d.toLocaleString("en-US", DV_UTC)} UTC`, t / 1000);
  }
  return null;
};

// ----- chmod: "chmod 755", "chmod rwxr-xr-x" -----
const dvRwx = (d) => `${d & 4 ? "r" : "-"}${d & 2 ? "w" : "-"}${d & 1 ? "x" : "-"}`;
const dvSay = (d) => { const o = [d & 4 && "read", d & 2 && "write", d & 1 && "execute"].filter(Boolean); return o.length ? o.join(", ") : "nothing"; };
const dvChmod = (s) => {
  let m;
  if ((m = /^(?:chmod|permissions?|file permissions?|unix permissions?) ([0-7]?[0-7]{3})$/.exec(s)) || (m = /^([0-7]?[0-7]{3}) (?:chmod|permissions?|file permissions?)$/.exec(s))) {
    const o = m[1].padStart(4, "0"), sp = +o[0], [u, g, x] = [1, 2, 3].map((i) => +o[i]);
    let r = dvRwx(u) + dvRwx(g) + dvRwx(x);
    const fl = [];
    if (sp & 4) { r = r.slice(0, 2) + (u & 1 ? "s" : "S") + r.slice(3); fl.push("setuid"); }
    if (sp & 2) { r = r.slice(0, 5) + (g & 1 ? "s" : "S") + r.slice(6); fl.push("setgid"); }
    if (sp & 1) { r = r.slice(0, 8) + (x & 1 ? "t" : "T"); fl.push("sticky"); }
    return dvCard(`chmod ${m[1]}`, r, `Owner ${dvSay(u)} · group ${dvSay(g)} · others ${dvSay(x)}${fl.length ? ` · ${fl.join(", ")}` : ""}`, r);
  }
  if ((m = /^(?:chmod |permissions? )?(-?)([r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-])$/.exec(s)) && /[rwx]/.test(m[2]) && (/^chmod|^perm/.test(s) || m[1])) {
    const p = m[2], d = (i) => (p[i] === "r" ? 4 : 0) + (p[i + 1] === "w" ? 2 : 0) + (/[xst]/.test(p[i + 2]) ? 1 : 0);
    const sp = (/[sS]/.test(p[2]) ? 4 : 0) + (/[sS]/.test(p[5]) ? 2 : 0) + (/[tT]/.test(p[8]) ? 1 : 0);
    const v = `${sp || ""}${d(0)}${d(3)}${d(6)}`;
    return dvCard(`chmod ${p}`, v, `Owner ${dvSay(d(0))} · group ${dvSay(d(3))} · others ${dvSay(d(6))}`, v);
  }
  return null;
};

// ----- cron: "cron 0 5 * * 1", "*/15 * * * *" (5 fields; what it means and the next run in your time) -----
const DV_MON = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const DV_DOW = "sun mon tue wed thu fri sat".split(" ");
const DV_DAYN = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" ");
const DV_MONN = "January February March April May June July August September October November December".split(" ");
const dvField = (f, lo, hi, names) => { // the set of values, or null when it isn't a cron field
  const out = new Set(), val = (x) => { const i = names ? names.indexOf(x) : -1; const v = i >= 0 ? i + (names === DV_MON ? 1 : 0) : /^\d+$/.test(x) ? +x : NaN; return names === DV_DOW && v === 7 ? 0 : v; };
  for (const part of f.split(",")) {
    const m = /^(\*|[a-z0-9]+(?:-[a-z0-9]+)?)(?:\/(\d+))?$/.exec(part);
    if (!m) return null;
    const step = m[2] ? +m[2] : 1;
    let a, b;
    if (m[1] === "*") { a = lo; b = hi; } else if (m[1].includes("-")) { [a, b] = m[1].split("-").map(val); } else { a = val(m[1]); b = m[2] ? hi : a; }
    if (names === DV_DOW && m[1].endsWith("-7")) b = 6;
    if (!step || [a, b].some((v) => !Number.isInteger(v) || v < lo || v > (names === DV_DOW ? 7 : hi)) || a > b) return null;
    for (let v = a; v <= b; v += step) out.add(v);
  }
  return out;
};
const dvList = (a) => (a.length <= 2 ? a.join(" and ") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`);
const dvCronSay = (f, F) => {
  const p2 = (n) => String(n).padStart(2, "0"), [mi, hr, dom, mon, dow] = F;
  const st = (x, unit) => { const m = /^\*\/(\d+)$/.exec(x); return m ? `every ${m[1]} ${unit}s` : null; };
  let time;
  if (mi.size === 1 && hr.size <= 4 && f[1] !== "*") time = `At ${[...hr].map((h) => `${p2(h)}:${p2([...mi][0])}`).join(", ")}`;
  else if (f[0] === "*" && f[1] === "*") time = "Every minute";
  else {
    const m = st(f[0], "minute") || (f[0] === "*" ? "every minute" : `at minute ${dvList([...mi])}`);
    const h = f[1] === "*" ? "" : st(f[1], "hour") ? ` past ${st(f[1], "hour")}` : ` past hour ${dvList([...hr])}`;
    time = `${m[0].toUpperCase()}${m.slice(1)}${h}`;
  }
  const parts = [];
  if (f[2] !== "*") parts.push(`on day ${dvList([...dom])} of the month`);
  if (f[4] !== "*") parts.push(`${f[2] !== "*" ? "or " : ""}on ${dvList([...dow].map((d) => DV_DAYN[d]))}`);
  if (f[3] !== "*") parts.push(`in ${dvList([...mon].map((x) => DV_MONN[x - 1]))}`);
  return `${time}${parts.length ? ` ${parts.join(" ")}` : ""}`;
};
const dvCron = (s, now) => {
  const m = /^(?:cron(?:tab)?(?: expression| schedule)?:? )?((?:\S+ ){4}\S+)(?: cron(?:tab)?(?: expression)?)?$/.exec(s);
  if (!m || !/^cron|cron(?:tab)?(?: expression)?$/.test(s) && !/[*/]/.test(m[1])) return null;
  const f = m[1].split(" ");
  const F = [dvField(f[0], 0, 59), dvField(f[1], 0, 23), dvField(f[2], 1, 31), dvField(f[3], 1, 12, DV_MON), dvField(f[4], 0, 6, DV_DOW)];
  if (F.some((x) => !x)) return null;
  // next run (cron: when both day fields are set, either one matches)
  const both = f[2] !== "*" && f[4] !== "*";
  let next = null;
  const d = new Date(now); d.setSeconds(0, 0); d.setMinutes(d.getMinutes() + 1);
  for (let i = 0; i < 366 * 5 && !next; i++) {
    const day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
    const dm = F[2].has(day.getDate()), dw = F[4].has(day.getDay());
    if (!F[3].has(day.getMonth() + 1) || !(both ? dm || dw : dm && dw)) continue;
    for (const h of [...F[1]].sort((a, b) => a - b)) { for (const mi of [...F[0]].sort((a, b) => a - b)) { const t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, mi); if (t >= d) { next = t; break; } } if (next) break; }
  }
  const v = dvCronSay(f, F);
  return dvCard("Cron schedule", v, next ? `Next: ${next.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })} (your time) · ${m[1]}` : m[1], m[1]);
};

// ----- Subnets: "10.0.0.0/8", "cidr 192.168.1.0/24", "subnet mask 255.255.255.0", "/24 subnet mask" -----
const dvIp = (n) => [24, 16, 8, 0].map((k) => (n >>> k) & 255).join(".");
const dvMaskOf = (p) => (p ? (0xffffffff << (32 - p)) >>> 0 : 0);
const dvSubnetBody = (p) => { const all = 2 ** (32 - p), hosts = p >= 31 ? all : all - 2; return `${all.toLocaleString("en-US")} address${all === 1 ? "" : "es"}${p < 31 ? ` (${hosts.toLocaleString("en-US")} hosts)` : ""}`; };
const dvSubnet = (s) => {
  let m;
  if ((m = /^(?:(?:cidr|subnet|ip range|network)(?: calculator)? )?(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})(?: (?:cidr|subnet|range|network))?$/.exec(s))) {
    const ip = ipv4(m[1]), p = +m[2];
    if (!ip || p > 32) return null;
    const a = ip.reduce((x, y) => x * 256 + y, 0) >>> 0, mask = dvMaskOf(p), net = (a & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0;
    const kind = ipKind(dvIp(net).split(".").map(Number));
    return dvCard(`Subnet ${dvIp(net)}/${p}`, `${dvIp(net)} – ${dvIp(bc)}`, `Mask ${dvIp(mask)} · ${dvSubnetBody(p)}${kind !== "Public address" ? ` · ${kind}` : ""}${net !== a ? ` · ${m[1]} is in it` : ""}`, `${dvIp(net)}/${p}`);
  }
  if ((m = /^(?:subnet|net)?mask (?:for |of )?(?:\/(\d{1,2})|(\d{1,3}(?:\.\d{1,3}){3}))$|^(?:\/(\d{1,2})|(\d{1,3}(?:\.\d{1,3}){3})) (?:subnet|net)mask$|^(?:subnet mask|netmask) (?:for |of )?(?:\/(\d{1,2})|(\d{1,3}(?:\.\d{1,3}){3}))$|^(?:\/(\d{1,2})|(\d{1,3}(?:\.\d{1,3}){3})) subnet(?: mask)?$|^cidr (?:for |of )?(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s))) {
    const pre = m[1] || m[3] || m[5] || m[7], dot = m[2] || m[4] || m[6] || m[8] || m[9];
    let p;
    if (pre != null) { p = +pre; if (p > 32) return null; }
    else {
      const ip = ipv4(dot); if (!ip) return null;
      const n = ip.reduce((x, y) => x * 256 + y, 0) >>> 0, inv = (~n) >>> 0;
      if ((inv & (inv + 1)) !== 0) return null; // not a mask: ones then zeros
      p = 32 - Math.log2(inv + 1);
    }
    const mask = dvMaskOf(p);
    return dvCard("Subnet mask", `/${p} = ${dvIp(mask)}`, `${dvSubnetBody(p)} · wildcard ${dvIp((~mask) >>> 0)}`, pre != null ? dvIp(mask) : `/${p}`);
  }
  return null;
};

// ----- CSS sizes and screens: "16px in em", "1920x1080 aspect ratio", "ppi of 27 inch 4k" -----
const DV_CSS = { px: 1, pt: 4 / 3, pc: 16, in: 96, em: 16, rem: 16, cm: 96 / 2.54, mm: 96 / 25.4 }; // CSS units in px (CSS Values: 1in = 96px = 72pt; em at a 16 px base)
const dvCssUnit = (s) => {
  const m = /^(\d+(?:\.\d+)?|\.\d+) ?(px|pt|em|rem)(?: (?:to|in|into|as) (px|pt|em|rem))(?: (?:at|with|base|for) (?:a )?(\d+(?:\.\d+)?) ?px(?: base)?(?: font(?:[- ]size)?)?)?$/.exec(s);
  if (!m || m[2] === m[3]) return null;
  const base = m[4] ? +m[4] : 16, u = { ...DV_CSS, em: base, rem: base };
  const v = (+m[1] * u[m[2]]) / u[m[3]];
  const val = `${dvFmt(v)}${m[3]}`;
  const why = [m[2], m[3]].some((x) => x === "em" || x === "rem") ? `at a ${base} px base font size` : "1 pt = 4/3 px (CSS: 96 px = 72 pt = 1 inch)";
  return dvCard("CSS units", val, `${m[1]}${m[2]} = ${val} · ${why}`, val);
};
const DV_RES = { "4k": [3840, 2160], uhd: [3840, 2160], "2160p": [3840, 2160], "1080p": [1920, 1080], fhd: [1920, 1080], "full hd": [1920, 1080], "1440p": [2560, 1440], qhd: [2560, 1440], "2k": [2560, 1440], "720p": [1280, 720], hd: [1280, 720], "5k": [5120, 2880], "8k": [7680, 4320] };
const DV_RW = `(\\d{3,5}) ?(?:x|×|by|\\*) ?(\\d{3,5})|(${Object.keys(DV_RES).join("|")})`;
const dvRes = (m, i) => (m[i] ? [+m[i], +m[i + 1]] : DV_RES[m[i + 2]]);
const dvScreen = (s) => {
  let m;
  if ((m = new RegExp(`^(?:aspect ratio|ratio) (?:of |for )?(?:(\\d{2,5}) ?(?:x|×|by|:) ?(\\d{2,5}))$|^(\\d{2,5}) ?(?:x|×|by) ?(\\d{2,5}) (?:aspect )?ratio$`).exec(s))) {
    const w = +(m[1] || m[3]), h = +(m[2] || m[4]);
    if (!w || !h) return null;
    const g = mcGcd(w, h), a = w / g, b = h / g, r = w / h;
    const v = a > 64 || b > 64 ? `${dvFmt(r, 2)}:1` : `${a}:${b}`;
    return dvCard("Aspect ratio", v, `${w.toLocaleString("en-US")} × ${h.toLocaleString("en-US")}${v.endsWith(":1") && b !== 1 ? ` = ${a}:${b}` : ` = ${dvFmt(r, 3)}:1`} · ${(w * h).toLocaleString("en-US")} pixels`, v);
  }
  if ((m = new RegExp(`^(?:ppi|dpi|pixel density|pixels per inch) (?:of |for )?(?:an? )?(\\d{1,3}(?:\\.\\d)?) ?(?:inch(?:es)?|in|"|”|″)(?: monitor| screen| display| tv)? (?:${DV_RW})(?: monitor| screen| display| tv)?$`).exec(s)) || (m = new RegExp(`^(\\d{1,3}(?:\\.\\d)?) ?(?:inch(?:es)?|in|"|”|″) (?:${DV_RW})(?: monitor| screen| display| tv)? (?:ppi|dpi|pixel density)$`).exec(s))) {
    const d = +m[1], r = dvRes(m, 2);
    if (!d || !r) return null;
    const ppi = Math.hypot(r[0], r[1]) / d;
    return dvCard("Pixel density", `${dvFmt(ppi, 0)} PPI`, `${r[0]} × ${r[1]} on a ${d}″ diagonal · ${dvFmt(ppi, 2)} pixels per inch · dot pitch ${dvFmt(25.4 / ppi, 3)} mm`, Math.round(ppi));
  }
  return null;
};

// ----- Colors: "rgb(255,0,0)", "hsl(100 10% 10%)", "color red", "#f00 to cmyk" -----
const dvHexOf = (r, g, b) => `#${[r, g, b].map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
const dvHsl2rgb = (h, s, l) => { s /= 100; l /= 100; const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return [f(0), f(8), f(4)].map((x) => x * 255); };
const dvHsv2rgb = (h, s, v) => { s /= 100; v /= 100; const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)].map((x) => x * 255); };
const dvAll = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), R = r / 255, G = g / 255, B = b / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  let h = 0;
  if (d) h = mx === R ? ((G - B) / d) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h = Math.round((h * 60 + 360) % 360);
  const l = (mx + mn) / 2, sl = d ? d / (1 - Math.abs(2 * l - 1)) : 0, sv = mx ? d / mx : 0, k = 1 - mx;
  const cm = (x) => (k === 1 ? 0 : Math.round(((1 - x - k) / (1 - k)) * 100));
  return { hex, rgb: `rgb(${r}, ${g}, ${b})`, hsl: `hsl(${h}, ${Math.round(sl * 100)}%, ${Math.round(l * 100)}%)`, hsv: `hsv(${h}, ${Math.round(sv * 100)}%, ${Math.round(mx * 100)}%)`, cmyk: `cmyk(${cm(R)}%, ${cm(G)}%, ${cm(B)}%, ${Math.round(k * 100)}%)` };
};
// a CSS color name, as the browser itself reads it (no list in the code; nothing outside a browser)
const dvNamed = (name) => {
  if (!/^[a-z]{3,20}$/.test(name)) return null;
  try {
    const c = globalThis.document.createElement("canvas").getContext("2d");
    c.fillStyle = "#010203"; c.fillStyle = name;
    const v = String(c.fillStyle);
    return /^#[0-9a-f]{6}$/i.test(v) && v !== "#010203" ? v.toUpperCase() : null;
  } catch { return null; }
};
const DV_NUM = "(-?\\d+(?:\\.\\d+)?)";
const dvColorIn = (t, loose) => { // -> "#RRGGBB" or null (a hex without "#" only after "color"/"hex": "100 to rgb" is a number)
  let m;
  const sep = "\\s*[, ]\\s*";
  if ((m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t)) && (/^#/.test(t) || loose)) return hexColor(`#${m[1]}`).hex;
  if ((m = new RegExp(`^rgba?\\(\\s*${DV_NUM}${sep}${DV_NUM}${sep}${DV_NUM}(?:\\s*[,/]\\s*[\\d.]+%?)?\\s*\\)$`, "i").exec(t))) { const v = [m[1], m[2], m[3]].map(Number); return v.every((x) => x >= 0 && x <= 255) ? dvHexOf(...v) : null; }
  if ((m = new RegExp(`^(hsla?|hsv|hsb)\\(\\s*${DV_NUM}(?:deg)?${sep}${DV_NUM}%?${sep}${DV_NUM}%?(?:\\s*[,/]\\s*[\\d.]+%?)?\\s*\\)$`, "i").exec(t))) {
    const h = ((+m[2] % 360) + 360) % 360, a = +m[3], b = +m[4];
    if (a > 100 || b > 100 || a < 0 || b < 0) return null;
    return dvHexOf(...(/^hsl/i.test(m[1]) ? dvHsl2rgb(h, a, b) : dvHsv2rgb(h, a, b)));
  }
  if ((m = new RegExp(`^cmyk\\(\\s*${DV_NUM}%?${sep}${DV_NUM}%?${sep}${DV_NUM}%?${sep}${DV_NUM}%?\\s*\\)$`, "i").exec(t))) { const [c, mm, y, k] = [m[1], m[2], m[3], m[4]].map((x) => +x / 100); if ([c, mm, y, k].some((x) => x < 0 || x > 1)) return null; return dvHexOf(...[c, mm, y].map((x) => 255 * (1 - x) * (1 - k))); }
  return null;
};
const dvColor = (raw) => {
  const s = raw.toLowerCase().replace(/\s+/g, " ");
  let m, hex = null, to = null, named = "";
  if ((m = /^(?:convert )?(.+?) (?:to|in|into|as) (hex|rgb|hsl|hsv|hsb|cmyk)(?: code| value)?$/.exec(s))) { to = m[2] === "hsb" ? "hsv" : m[2]; hex = dvColorIn(m[1].replace(/^(?:colou?r|hex) /, ""), /^(?:colou?r|hex) /.test(m[1])); if (!hex && /^(?:colou?r )?[a-z]{3,20}$/.test(m[1])) { named = m[1].replace(/^colou?r /, ""); hex = dvNamed(named); } }
  else if ((m = /^(?:colou?r )?((?:rgba?|hsla?|hsv|hsb|cmyk)\(.+\))$/.exec(s))) hex = dvColorIn(m[1]);
  else if ((m = /^(?:colou?r|css colou?r) ([a-z]{3,20})$|^([a-z]{3,20}) (?:hex(?: code| colou?r| value)?|colou?r code|rgb(?: code| value)?)$|^(?:hex|rgb|colou?r) (?:code|value) (?:for|of) ([a-z]{3,20})$/.exec(s))) { named = m[1] || m[2] || m[3]; hex = dvNamed(named); if (/rgb/.test(s)) to = "rgb"; }
  if (!hex) return null;
  const c = dvAll(hex), v = c[to || "hex"];
  const rest = ["hex", "rgb", "hsl", "hsv", "cmyk"].filter((k) => k !== (to || "hex")).map((k) => c[k]);
  return { kind: "pattern", label: named ? `Color · ${named}` : "Color", value: v, detail: rest.join(" · "), copy: v, swatch: hex };
};

// ----- Resistor color bands: "resistor color code brown black red" (IEC 60062 band code) -----
const DV_BAND = { black: 0, brown: 1, red: 2, orange: 3, yellow: 4, green: 5, blue: 6, violet: 7, purple: 7, grey: 8, gray: 8, white: 9 };
const DV_MULT = { ...Object.fromEntries(Object.entries(DV_BAND).map(([k, v]) => [k, 10 ** v])), gold: 0.1, silver: 0.01 };
const DV_TOL = { brown: "±1%", red: "±2%", green: "±0.5%", blue: "±0.25%", violet: "±0.1%", purple: "±0.1%", grey: "±0.05%", gray: "±0.05%", gold: "±5%", silver: "±10%" };
const dvOhm = (r) => { const [d, u] = r >= 1e9 ? [1e9, "GΩ"] : r >= 1e6 ? [1e6, "MΩ"] : r >= 1e3 ? [1e3, "kΩ"] : [1, "Ω"]; return `${dvFmt(r / d, 3)} ${u}`; };
const dvResistor = (s) => {
  const m = /^(?:resistor )?(?:colou?r )?(?:code |bands? )?((?:[a-z]+ ){2,4}[a-z]+)(?: resistor(?: colou?r code| value)?)?$/.exec(s);
  if (!m || !/resistor/.test(s)) return null;
  const b = m[1].split(" ").filter((x) => !/^(?:resistor|colou?r|code|bands?)$/.test(x));
  if (b.length < 3 || b.length > 5 || b.some((x) => !(x in DV_MULT) && !(x in DV_TOL))) return null;
  const nd = b.length === 5 ? 3 : 2, digs = b.slice(0, nd);
  if (digs.some((x) => !(x in DV_BAND)) || !(b[nd] in DV_MULT) || (b.length > 3 && !(b[b.length - 1] in DV_TOL))) return null;
  const r = +digs.map((x) => DV_BAND[x]).join("") * DV_MULT[b[nd]], tol = b.length > 3 ? DV_TOL[b[b.length - 1]] : "±20%";
  const v = `${dvOhm(r)} ${tol}`;
  const show = (x) => `${x[0].toUpperCase()}${x.slice(1)}`;
  return dvCard("Resistor", v, `${digs.map((x) => `${show(x)} ${DV_BAND[x]}`).join(" · ")} · ${show(b[nd])} ×${DV_MULT[b[nd]].toLocaleString("en-US")}${b.length > 3 ? ` · ${show(b[b.length - 1])} ${tol}` : " · no tolerance band"}`, `${r} ohm ${tol}`);
};

export const devTools = (q, now = Date.now()) => {
  const raw = String(q || "").trim().replace(/[ \t]+/g, " ");
  if (!raw || raw.length > 600) return null;
  const s = raw.toLowerCase().replace(/[?!]+$/, "").replace(/\s+/g, " ");
  const c = dvRandom(s) || dvHash(raw) || dvColor(raw) || dvEncode(raw) || dvLorem(s) || dvUnix(s, now) || dvChmod(s) || dvCron(s, now) || dvSubnet(s) || dvCssUnit(s) || dvScreen(s) || dvResistor(s);
  // a detail of several facts is the card's facts line (page/09c: items that don't fit are dropped whole, never cut)
  if (c && c.detail && c.detail.includes(" · ")) { c.parts = c.detail.split(" · "); delete c.detail; }
  return c;
};
