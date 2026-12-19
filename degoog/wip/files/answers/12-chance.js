// ----- answers/12-chance.js: coin flip, dice, random number (task 148): the intent only; the page draws the result -----
// Same intent pass as the weather card: exact wording only ("flip a coin", "roll 2d6", "random number between 1 and 50"),
// never a topic ("dice" the company, "random" the band). answer() stays pure: the roll is drawn once by the card
// (page/09p-chance.js, crypto random) and kept on it, so the same search never shows two results.
export const chance = (q) => {
  const s = String(q || "").trim().toLowerCase().replace(/[?!.]+$/, "").replace(/\s+/g, " ");
  let m;
  if (/^(?:(?:flip|toss) (?:a |the )?coin(?: online)?|coin (?:flip|toss)|heads or tails)$/.test(s)) return { kind: "chance", t: "coin", label: "Coin flip", src: "" };
  if ((m = /^(?:(?:roll|throw) )?(?:(\d{1,2}) ?)?d(\d{1,3})$/.exec(s)) || (m = /^(?:(?:roll|throw) (?:(?:a|an|the) |(\d{1,2}) )?(?:die|dice)|dice roll(?:er)?|die roll)$/.exec(s))) {
    const n = m[1] ? +m[1] : 1, sides = m[2] ? +m[2] : 6;
    if (n < 1 || n > 20 || sides < 2) return null;
    return { kind: "chance", t: "dice", n, sides, label: "Dice", src: `${n}d${sides}` };
  }
  if ((m = /^(?:random (?:number|integer)(?: generator)?|rng|pick a (?:random )?number)(?:(?: (?:between|from))? (-?\d{1,9}) ?(?:and|to|-|–) ?(-?\d{1,9}))?$/.exec(s))) {
    let lo = m[1] === undefined ? 1 : +m[1], hi = m[2] === undefined ? 100 : +m[2];
    if (lo > hi) [lo, hi] = [hi, lo];
    return { kind: "chance", t: "num", lo, hi, label: "Random number", src: `${lo} to ${hi}` };
  }
  return null;
};
