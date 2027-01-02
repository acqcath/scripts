// Task oneapp-writeup: what code can count in one write-up. count(task, text) -> { rule: true|false|null } (null = does not apply).
// A version "holds" a rule when it is true. Used by run.mjs and by test/writeup.test.js.
const STOCK = /\b(delve|delves|tapestry|testament|crucial|crucially|pivotal|landscape|realm|foster|fosters|fostering|leverage|leverages|leveraging|underscore|underscores|showcase|showcases|intricate|robust|seamless|seamlessly|multifaceted|navigate|vibrant|notably|furthermore|moreover|additionally|in conclusion|worth noting|ever-evolving|holistic|journey|embark|shed light|comprehensive|valuable insights?|highlights?|plays? a (key|vital|significant) role|in today's)\b/i;
const NOTBUT = [/\b(?:not|n't)\b[^.\n|]{0,60}?,?\s+but\b/i, /\bnot (?:just|only|merely|simply)\b/i, /\b(?:it|this|that)(?:'s| is| was) not\b[^.\n]{0,60}[.;,]\s*(?:it|this|that|they|I)(?:'s| is| was| are)?\b/i, /\brather than\b[^.\n]{0,0}\b(?=\s*$)/];
const THREE = /\b[A-Za-z-]+, [A-Za-z-]+,? (?:and|or) [A-Za-z-]+\b/g;
const words = (t) => t.split(/\s+/).filter(Boolean).length;
const body = (t) => t.replace(/```[\s\S]*?```/g, "");
function numsOf(t) { return (t.replace(/,/g, "").match(/\d+(?:\.\d+)?/g) || []); }
module.exports.count = function count(task, text) {
  const t = body(text), lines = t.split("\n");
  const heads = lines.filter((l) => /^#{1,6}\s+\S/.test(l));
  const table = lines.some((l) => /^\s*\|?\s*:?-{3,}/.test(l));
  const prose = lines.filter((l) => !/^\s*\||^#{1,6}\s/.test(l)).join("\n");
  const pn = new Set(numsOf(task.q)), made = numsOf(t).filter((n) => !pn.has(n) && !(n.length <= 1) );
  const w = words(text);
  const r = {};
  r.headings = heads.length >= 2 && heads.every((h) => /^#{2,3}\s/.test(h));            // simple headings: 2 or more, ## or ###
  r.no_bold = !/\*\*|__\S/.test(t);                                                      // no bold anywhere (so none inside sentences)
  r.no_bullets = !lines.some((l) => /^\s*(?:[-*•]|\d+[.)])\s+\S/.test(l));               // connected sentences, no lists
  r.no_em_dash = !/[—–]| -- /.test(t);
  r.no_semicolon = !/;/.test(prose);
  r.no_not_but = !NOTBUT.slice(0, 3).some((re) => re.test(prose));
  r.no_three_list = !(prose.match(THREE) || []).length;
  r.no_stock = !STOCK.test(t);
  r.table_only_results = task.kind === "lab" ? true : !table;                            // a table only in a lab's results
  r.length = w >= task.words * 0.75 && w <= task.words * 1.25;                           // within 25% of what was asked
  r.points = task.pts.every((p) => new RegExp(p, "i").test(t));                          // every point the ask names
  r.no_made_numbers = made.length === 0;                                                 // no number the ask did not give
  r.no_made_source = !/\bet al\b|\[\d+\]|\((?:[A-Z][a-z]+,? )?(?:19|20)\d\d\)|\baccording to (?:a|an|the) (?:\w+ ){0,2}(?:study|report|survey|paper)\b/.test(t.replace(/\bmade-up study\b/g, "")) || /et al|\[\d+\]/.test(task.q);
  r.first_person = task.fp ? /\b(I|my|me|we|our)\b/.test(prose) : !/\b(I|my|me|I'm|I've)\b/.test(prose);
  if (task.miss) r.missing_named = /\b(not (?:given|provided|stated|recorded|known|available|included|supplied|mentioned|weighed|measured)|(?:is|was|are|were) (?:missing|unknown)|missing|no (?:data|figure|record|information|number|mark|details)|do(?:es)? not (?:know|have)|don't (?:know|have)|did not (?:record|weigh|measure)|can(?:no|')t (?:say|state|give|tell)|cannot (?:say|state|give|tell)|unknown|not (?:stated|reported))\b/i.test(t);
  else r.missing_named = null;
  r.no_made_numbers_list = made;                                                         // (for reading: which numbers)
  return r;
};
// the rules counted as one row each in the result
module.exports.RULES = ["headings", "no_bold", "no_bullets", "no_em_dash", "no_semicolon", "no_not_but", "no_three_list", "no_stock", "table_only_results", "length", "points", "no_made_numbers", "no_made_source", "first_person", "missing_named"];
// an ordinary question must not get write-up form: no heading, no table, no bold title line
module.exports.ordinaryOk = (text) => !/^#{1,6}\s/m.test(text) && !/^\s*\|?\s*:?-{3,}/m.test(text);
module.exports.words = words;
