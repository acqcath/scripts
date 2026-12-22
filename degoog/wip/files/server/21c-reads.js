// ----- server/21c-reads.js: task 162's reading test: can the bigger model read a search? (GATE.md v393) -----
// Each candidate of 21-llm134.js, while it is up, reads RD_SET: FIXED PUBLIC searches, never Alex's, each with its right
// reading beside it. It answers one line, "SEARCH | KIND | MEANING". Nothing here touches the search path.
// Then every RD_EVERY-th search again at the front of the queue: a box answer is being written, it is cancelled (one slot:
// that is the only pause llama.cpp has), the search is read, the answer is asked again. g = pause -> full reading,
// b = pause -> the answer is back where it was (what the person reading it waits).
// Kept in llm-probe-134.reads.json (raw answers, one by one: a restart costs nothing; scored when shown, so a corrected key
// needs no new run). Feed: probe.m162 = {v, st, n, rows: [{m, n, meant, search, broke, fixed, kind, shape, by, tok, ms, front, back}]};
// broke = right searches it changed (the kill number). The misses' text goes with the samples: `python3 samples.py --reads`.
const RD_V = 1, RD_EVERY = 7, RD_MORE = 40;
// search | right search ("=": as typed; "/" between accepted ones) | accepted kinds | words of which the meaning holds one
const RD_TEXT = `
# joined
howtotieatie|how to tie a tie|howto|tie
weathertomorrow|weather tomorrow|local/fact|weather/forecast
bestbuyhours|best buy hours|local/site/fact|hour/open
usedcarsnearme|used cars near me|local/buy|car/vehicle
icecreamrecipe|ice cream recipe|howto|ice cream
speedof light|speed of light|fact|light
capitalof australia|capital of australia|fact|capital
newyorktimes crossword|new york times crossword|site/topic|crossword/puzzle
howmany ounces in a cup|how many ounces in a cup|fact|ounce/convert/conversion
runningshoes for flat feet|running shoes for flat feet|buy/opinion|shoe
harrypotter books in order|harry potter books in order|fact/topic|harry potter/order
coffeetable with storage|coffee table with storage|buy|table
googledocs templates|google docs templates|site/topic/buy|template
tennisracket for beginners|tennis racket for beginners|buy/opinion|racket/racquet
wheredoes vanilla come from|where does vanilla come from|fact/topic|vanilla
boilingpoint of water|boiling point of water|fact|boil/temperature
lordoftherings cast|lord of the rings cast/the lord of the rings cast|fact/topic|cast/actor
cheapflights to denver|cheap flights to denver|buy/site|flight/airfare
# informal
how 2 boil eggs|how to boil eggs|howto|egg
y do cats sleep so much|why do cats sleep so much|fact/topic|cat
wut is a mortgage|what is a mortgage|fact/topic|mortgage/loan
where 2 watch the olympics|where to watch the olympics|fact/howto/site/local|olympic
r bananas good for u|are bananas good for you|fact/opinion|banana
whats the diff between jam n jelly|whats the difference between jam and jelly/what is the difference between jam and jelly/whats the diff between jam and jelly|compare/fact|jam/jelly
best pizza nr me|best pizza near me|local/opinion|pizza
thx giving side dishes|thanksgiving side dishes|howto/opinion/topic|side/dish/thanksgiving
bday gift ideas 4 dad|birthday gift ideas for dad/bday gift ideas for dad|buy/opinion|gift/present
how 2 get gum outta hair|how to get gum out of hair|howto|gum
tmrw sunrise time|tomorrow sunrise time/tomorrows sunrise time|fact/local|sunrise
how many ppl live in canada|how many people live in canada|fact|population/people
is it gonna rain 2day|is it going to rain today/is it gonna rain today|local/fact|rain/weather/forecast
luv quotes 4 wedding cards|love quotes for wedding cards|topic/opinion/howto|quote
# sound
fizishun near me|physician near me|local|physician/doctor
newmonia symptoms|pneumonia symptoms|fact/topic|pneumonia/lung
kernel sanders|colonel sanders|topic/fact|kfc/founder/chicken
shampane glasses|champagne glasses|buy/topic|champagne/glass/flute
nife sharpening|knife sharpening|howto/local/buy/topic|knife/knives/sharpen
sikology degree|psychology degree|topic/fact/site|psychology
kwinoa salad recipe|quinoa salad recipe|howto|quinoa/salad
fyord cruise norway|fjord cruise norway|buy/topic|cruise/fjord
bolonese sauce|bolognese sauce|howto/topic|sauce/bolognese
camoflage jacket|camouflage jacket|buy|jacket/camo
nyoki recipe|gnocchi recipe|howto|gnocchi/dumpling
worchester sauce substitute|worcestershire sauce substitute/worcester sauce substitute|howto/fact|substitut/replace/instead/alternative
expresso machine|espresso machine|buy/topic|espresso/coffee
joojitsu classes|jiu jitsu classes/jujitsu classes/ju jitsu classes/jiujitsu classes|local/buy/topic|jitsu/martial/class
orderves ideas|hors doeuvres ideas/hors doeuvre ideas/hors d oeuvres ideas|howto/opinion/topic|appetizer/hors/starter/finger food
rackoon in attic|raccoon in attic/racoon in attic|howto|raccoon/animal/remov
fosset leaking|faucet leaking|howto|faucet/tap/leak
chiwawa puppies|chihuahua puppies|buy/topic/local|chihuahua/dog/pupp
asai bowl|acai bowl|howto/topic/local|acai/bowl
# plural
how many foots in a mile|how many feet in a mile|fact|feet/mile/conver
do gooses mate for life|do geese mate for life|fact|geese/goose/mate
best knifes for cooking|best knives for cooking|opinion/buy|knives/knife
how to catch mouses in the house|how to catch mice in the house|howto|mice/mouse/rodent
wolfs in yellowstone|wolves in yellowstone|topic/fact|wolves/wolf
how many tooths do sharks have|how many teeth do sharks have|fact|teeth/tooth
facts about sheeps|facts about sheep|topic/fact|sheep
leafs turning yellow on tomato plant|leaves turning yellow on tomato plant|fact/howto/topic|yellow/tomato
how to store bread loafs|how to store bread loaves/how to store loaves of bread|howto|bread/loaves/loaf
famous peoples from chicago|famous people from chicago|topic/fact|chicago/people
shelfs for garage|shelves for garage|buy|shel/storage
# misspelled
how to recieve a fax|how to receive a fax|howto|fax
accomodation in rome|accommodation in rome/accommodations in rome|buy/local|stay/hotel/lodging/accommodation
definately synonym|definitely synonym/definitely synonyms|fact|word/synonym/definitely
goverment shutdown history|government shutdown history|topic/fact|shutdown
calender 2027 printable|calendar 2027 printable|topic/site/buy|calendar
restraunts in boston|restaurants in boston|local/opinion|restaurant/eat/dining
neccessary documents for passport|necessary documents for passport|fact/howto|passport/document
seperate egg whites|separate egg whites|howto|egg
tire pressure guage|tire pressure gauge|buy/topic|gauge/pressure
vaccum cleaner reviews|vacuum cleaner reviews|opinion/buy|vacuum
diabeties diet|diabetes diet|topic/howto/fact|diabet/diet/eat
zuchini bread|zucchini bread|howto/topic|zucchini/bread
brocolli soup|broccoli soup|howto/topic|broccoli/soup
heimlich manuver|heimlich maneuver/heimlich manoeuvre|howto/topic/fact|chok/heimlich
pharoah tutankhamun|pharaoh tutankhamun|topic/fact|tut/king/egypt
massachusets capital|massachusetts capital|fact|capital/boston
einstien theory of relativity|einstein theory of relativity/einsteins theory of relativity|topic/fact|relativity/physics
shakespear sonnets|shakespeare sonnets/shakespeares sonnets|topic|sonnet/poem
mount everst height|mount everest height|fact|height/tall/elevation
leonardo davinci paintings|leonardo da vinci paintings|topic/fact|painting/art
mediteranean diet|mediterranean diet|topic/howto/fact|diet/eating
cincinatti zoo|cincinnati zoo|local/site/topic|zoo
tommorow never dies cast|tomorrow never dies cast|fact/topic|cast/actor/bond
wierd al yankovic|weird al yankovic|topic|parod/music/singer/comed/artist
mortage calculator|mortgage calculator|site/howto/fact|mortgage/loan/payment
air frier recipes|air fryer recipes|howto|recipe/air fryer
refridgerator not cooling|refrigerator not cooling|howto|fridge/refrigerator/cool
sqaure root of 144|square root of 144|fact|root/144/math/12
teh great gatsby summary|the great gatsby summary|topic/fact|gatsby/book/novel/plot
labtop under 500|laptop under 500|buy|laptop
headphnes noise cancelling|headphones noise cancelling/headphones noise canceling|buy|headphone
yotube|youtube|site|video/youtube
# brand misspelled
addidas sneakers|adidas sneakers|buy|adidas/sneaker/shoe
nikey shoes|nike shoes|buy|nike/shoe
samsang tv|samsung tv|buy|samsung/tv/television
ikia desk|ikea desk|buy|desk/ikea
wallmart pharmacy hours|walmart pharmacy hours|local/fact/site|hour/open/pharmacy
toyta corolla|toyota corolla|buy/topic|car/toyota/corolla
macdonalds menu|mcdonalds menu|site/local/topic|menu/food/mcdonald
netflicks|netflix|site|stream/netflix/movie
starbuks near me|starbucks near me|local|starbucks/coffee
# right: odd names
lyft promo code|=|buy/site|lyft/ride/discount/promo
flickr|=|site|photo
tumblr|=|site|blog/social/tumblr
fiverr|=|site|freelanc/fiverr
krispy kreme menu|=|site/local/topic|donut/doughnut/menu
froot loops|=|topic/buy|cereal
dunkin hours|=|local/fact/site|hour/open
hulu|=|site|stream/hulu
gimp download|=|site/howto/buy|image/gimp/software/editor
figma|=|site/topic|design
chick fil a|=|site/local/topic|chicken/restaurant/fast food
svelte tutorial|=|howto/topic|svelte/framework/web/javascript
kubernetes|=|topic|container/orchestrat
ngrok|=|site/topic|tunnel/expos/local
nginx config example|=|howto/topic|nginx/server/config
imgur|=|site|image/photo
weezer|=|topic|band/rock/music
led zeppelin albums|=|topic/fact|album/discograph
def leppard|=|topic|band/rock
mortal kombat characters|=|topic/fact|character/fighter
netgear router login|=|site/howto|router/login/log in
ludacris songs|=|topic|song/rapper/music
boyz ii men|=|topic|group/r&b/band/music
inglourious basterds cast|=|fact/topic|cast/actor
the pursuit of happyness|=|topic|film/movie
pet sematary|=|topic|king/novel/film/movie/horror
phish tour|=|buy/topic/fact|tour/concert/band
korn|=|topic|band/metal/music
# right: several meanings
mercury|=|topic|planet/element/metal
jaguar|=|topic/site/buy|animal/cat/car
apple|=|site/topic|company/fruit/tech
java|=|topic/site|programming/island/coffee/language
python|=|topic/site|programming/snake/language
saturn|=|topic|planet/car
delta|=|site/topic|airline/river/greek
dove|=|topic/site/buy|bird/soap/chocolate/brand
puma|=|site/topic/buy|brand/animal/shoe/cat/cougar/sport
mustang|=|topic/buy|horse/car/ford
turkey|=|topic|country/bird
crane|=|topic|bird/machine/equipment
prince|=|topic|singer/musician/royal/music
phoenix|=|topic/local|city/bird/arizona
target|=|site/local|store/retail/shop
bass|=|topic|fish/guitar/instrument/sound
oasis|=|topic|band/desert
# right: how to
how to change a tire|=|howto|tire/wheel
how to fold a fitted sheet|=|howto|sheet
how to unclog a drain|=|howto|drain/clog
how to use a bidet|=|howto|bidet
how to make pho|=|howto|pho/soup/noodle
how to say thank you in japanese|=|howto/fact|japanese/thank
how to screen record on iphone|=|howto|record/screen
remove red wine stain|=|howto|stain/wine
fix squeaky door|=|howto|door/squeak
excel vlookup two columns|=|howto|vlookup/excel/lookup
git undo last commit|=|howto|commit/git
how to grow basil indoors|=|howto|basil
# right: shopping
standing desk|=|buy/topic|desk
usb c hub|=|buy/topic|hub/adapter/port
queen mattress sale|=|buy|mattress
mens rain jacket|=|buy|jacket/rain
cast iron skillet|=|buy/topic|skillet/pan/cookware
gaming chair under 200|=|buy|chair
dyson v15|=|buy/topic|vacuum/dyson
ps5 controller|=|buy/topic|controller/playstation
merino wool socks|=|buy/topic|sock
lego star wars sets|=|buy/topic|lego
# right: opinions, compare
best tyres for winter driving|=|opinion/buy|tyre/tire
is a phd worth it|=|opinion|phd/doctora/worth
best sci fi books|=|opinion/buy/topic|book/sci
are smart watches worth it|=|opinion|watch/worth
ps5 vs xbox series x|=|compare|console/compar/playstation/ps5
android or iphone|=|compare/opinion|phone/compar/android
aluminium foil vs parchment paper|=|compare|foil/parchment
tea vs coffee caffeine|=|compare/fact|caffeine
# right: facts, topics, places
do dogs dream|=|fact|dream/dog
how far is the moon|=|fact|distance/moon/far
why is the sky blue|=|fact/topic|sky/blue
time in tokyo|=|fact/local|time
who painted the starry night|=|fact|paint/artist/gogh
colour theory|=|topic/fact|colo
quokka|=|topic|animal/marsupial
gyro near me|=|local|gyro/greek/restaurant
there will be blood|=|topic|film/movie
to kill a mockingbird|=|topic|novel/book/film
cats movie|=|topic|film/movie/musical
indices or indexes|=|fact/compare|plural/word/index/grammar
who vs whom|=|compare/fact|grammar/pronoun/usage/use
usps tracking|=|site|package/track/mail
gmail|=|site|mail
public library hours|=|local/fact|library
urgent care open now|=|local|care/clinic
nato members|=|fact/topic|countr/member/nato
bengal cat|=|topic/buy|cat/breed
la la land soundtrack|=|topic/buy|music/soundtrack/song
`;
const rdParse = (text) => {
  const out = []; let c = "";
  for (const l of text.trim().split("\n")) {
    if (l.startsWith("#")) { c = l.slice(1).trim(); continue; }
    const [q, right, kind, mean] = l.split("|");
    out.push({ q, c, ok: right === "=", right: right === "=" ? [q] : right.split("/"), kind: kind.split("/"), mean: mean.split("/") });
  }
  return out;
};
export const RD_SET = rdParse(RD_TEXT), RD_KINDS = ["fact", "howto", "buy", "opinion", "compare", "topic", "site", "local"];
let RD_USE = RD_SET;
export const _rdSet = (set) => { RD_USE = set || RD_SET; }; // tests
export const RD_SYS = `You read what a person typed into a web search box. Answer with exactly one line of three parts, nothing else:
SEARCH | KIND | MEANING
SEARCH: the search with its clear mistakes fixed, or the word same when it has none. A mistake is a misspelled word, words run together, a word written by its sound, chat shorthand, or a wrong plural. Brand, app, band, film and game names often look misspelled and are right: keep them. Never add, drop or reorder words, never swap a word for a better one; capitals, punctuation and British or American spelling are not mistakes.
KIND: one word: fact (a question with an answer), howto (steps, a fix or a recipe), buy (a product to buy), opinion (what is best or worth it), compare (two things side by side), topic (learn about a person, thing or work), site (go to a website or use an online service), local (a place, hours or weather near them).
MEANING: what they want, under 10 words. A name with several well-known meanings: the two likeliest.
Examples:
Typed: plummer nearby
plumber nearby | local | a plumber close to them
Typed: etsy
same | site | the Etsy marketplace
Typed: bestway to cook rice
best way to cook rice | howto | how to cook rice well`;
const RD_N = 60;
export const rdMsgs = (q) => [{ role: "system", content: RD_SYS }, { role: "user", content: `Typed: ${q}` }];

// ----- what is kept -----
const RD = { v: RD_V, out: {}, fr: {}, err: "" };
let RD_LOADED = "";
const rdFile = () => `${DIR}/llm-probe-134.reads.json`;
const rdLoad = () => {
  if (RD_LOADED === DIR) return;
  RD_LOADED = DIR;
  Object.assign(RD, { out: {}, fr: {}, err: "" });
  try { const j = JSON.parse(fs.readFileSync(rdFile(), "utf8")); if (j.v === RD_V) for (const k of ["out", "fr", "err"]) if (typeof j[k] === typeof RD[k]) RD[k] = j[k]; } catch {}
};
const rdSave = () => { try { fs.writeFileSync(`${rdFile()}.tmp`, JSON.stringify(RD)); fs.renameSync(`${rdFile()}.tmp`, rdFile()); } catch (e) { RD.err = `save: ${String((e && e.message) || e).slice(0, 80)}`; } };
const rdFront = () => RD_USE.filter((_, i) => i % RD_EVERY === 0);
const rdOwes = (m) => [...RD_USE.filter((r) => !(RD.out[m] || {})[r.q]).map((r) => ["out", r]), ...rdFront().filter((r) => !(RD.fr[m] || {})[r.q]).map((r) => ["fr", r])];
export const rdLeft = (m) => { rdLoad(); return rdOwes(m).length; };

// ----- the asks -----
const rdWhy = (e) => ({ why: String((e && e.name) || e).slice(0, 40) });
// a box answer until it holds `want` characters, then cancelled: {got: characters} or {why}
const rdUntil = async (url, k, want, at) => {
  const { msgs, n } = aiwMsgs(llpJob(LLP.rec[k % LLP.rec.length])), ac = new AbortController();
  let got = 0;
  const x = await llpAsk(url, msgs, n, { signal: ac.signal, on: (a) => { if (!got && a.length >= want) { got = a.length; at(); ac.abort(); } } }).catch(rdWhy);
  return got ? { got } : { why: x.why || "answer ended" };
};
const rdPaused = async (url, q, k) => {
  let t0 = 0, b = 0;
  const w = await rdUntil(url, k, RD_MORE, () => { t0 = Date.now(); });
  if (w.why) return w;
  const x = await llpAsk(url, rdMsgs(q), RD_N);
  if (x.why) return x;
  const g = Date.now() - t0, y = await rdUntil(url, k, w.got, () => { b = Date.now() - t0; });
  return y.why ? { why: `back: ${y.why}` } : { g, b };
};
// a candidate that is up (called by l134Model, after the samples): same contract as smModel
export const rdModel = async (m, url, stop, did) => {
  rdLoad();
  for (const [w, r] of rdOwes(m)) {
    let x = null;
    for (let k = 0; k < 2 && !(x && !x.why); k++) {
      const s = stop(); if (s) return s;
      x = await (w === "out" ? llpAsk(url, rdMsgs(r.q), RD_N) : rdPaused(url, r.q, rdFront().indexOf(r) + k)).catch(rdWhy);
      if (x.why && !(await llpHealth(`${url}/health`))) return `read ${x.why}`;
    }
    (RD[w][m] = RD[w][m] || {})[r.q] = x.why ? { err: x.why } : w === "fr" ? x : { a: x.a.trim().slice(0, 300), g: x.g, t: x.t, ...(x.rc ? { rc: x.rc } : {}) };
    rdSave(); did();
  }
  return "";
};

// ----- the score -----
const rdNorm = (s) => String(s || "").toLowerCase().replace(/œ/g, "oe").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’‘`"“”.,?!*]/g, "").replace(/[-–/]/g, " ").replace(/\s+/g, " ").trim();
// one answer against its key: {s: search right, broke, k: kind right, m: meaning right, said} | {bad: not the asked shape}
export const rdScore = (r, a) => {
  const line = String(a || "").split("\n").find((l) => l.split("|").length >= 3);
  if (!line) return { bad: true, s: false, broke: false, k: false, m: false, said: String(a || "").replace(/\s+/g, " ").slice(0, 80) };
  const p = line.split("|").map((x) => x.trim()), s0 = rdNorm(p[0].replace(/^\W*search\s*:\s*/i, "")), said = s0 === "same" ? rdNorm(r.q) : s0;
  const s = r.right.some((x) => rdNorm(x) === said), mean = p.slice(2).join(" ").toLowerCase();
  return { s, broke: r.ok && !s, k: r.kind.includes(p[1].toLowerCase().replace(/^kind\s*:\s*/, "").replace(/[^a-z]/g, "")), m: r.mean.some((w) => mean.includes(w)), said: [said, ...p.slice(1)].join(" | ").slice(0, 160) };
};
const rdRow = (m) => {
  const o = RD.out[m] || {}, xs = RD_USE.filter((r) => o[r.q]).map((r) => ({ r, x: o[r.q], z: o[r.q].err ? null : rdScore(r, o[r.q].a) })), ys = xs.filter((y) => y.z);
  const of = (f, among = ys) => `${among.filter(f).length}/${among.length}`, by = {};
  for (const y of ys) { const b = (by[y.r.c] = by[y.r.c] || [0, 0]); b[1]++; if (y.z.s) b[0]++; }
  const q2 = (v) => { const n = v.filter((x) => x > 0); return n.length ? [quantile(n, 0.5), quantile(n, 0.9)] : null; }, fr = Object.values(RD.fr[m] || {}), ok = fr.filter((x) => !x.err);
  const err = xs.length - ys.length + fr.length - ok.length;
  return { m, n: `${xs.length}/${RD_USE.length}`, meant: of((y) => y.z.s && y.z.m), search: of((y) => y.z.s), broke: of((y) => y.z.broke, ys.filter((y) => y.r.ok)), fixed: of((y) => y.z.s, ys.filter((y) => !y.r.ok)),
    kind: of((y) => y.z.k), shape: of((y) => !y.z.bad), by: Object.fromEntries(Object.entries(by).map(([k, b]) => [k, b.join("/")])),
    tok: q2(ys.map((y) => y.x.t)), ms: q2(ys.map((y) => y.x.g)), fn: ok.length, front: q2(ok.map((x) => x.g)), back: q2(ok.map((x) => x.b)), ...(err ? { err } : {}) };
};
const rdMiss = (m) => RD_USE.filter((r) => (RD.out[m] || {})[r.q]).flatMap((r) => {
  const x = RD.out[m][r.q], z = x.err ? null : rdScore(r, x.a);
  const why = !z ? ["error"] : z.bad ? ["shape"] : [...(z.broke ? ["BROKE"] : z.s ? [] : ["search"]), ...(z.k ? [] : ["kind"]), ...(z.m ? [] : ["meaning"])];
  return why.length ? [[r.q, r.ok ? "same" : r.right[0], r.kind.join("/"), z ? z.said : x.err, why.join(" ")]] : [];
});
export const rdFull = (m) => RD_USE.length > 0 && !rdLeft(m);
// done = one candidate at least read everything, and no candidate has a run left to give
export const rdState = () => {
  rdLoad();
  if (!RD_USE.length) return "done";
  const ms = L134_MODELS.map((M) => M.m), w = ms.find((m) => !rdFull(m) && !l134Over(m));
  return w ? `wait ${w}` : ms.some(rdFull) ? "done" : "failed";
};
export const rdStatus = () => ({ v: RD_V, st: rdState(), n: RD_USE.length, right: RD_USE.filter((r) => r.ok).length, rows: L134_MODELS.map((M) => rdRow(M.m)), ...(RD.err ? { err: RD.err } : {}) });
export const rdProg = () => (["done", "failed"].includes(rdState()) ? [0, 0] : L134_MODELS.filter((M) => !l134Over(M.m)).reduce(([d, n], M) => { const all = RD_USE.length + rdFront().length; return [d + all - rdLeft(M.m), n + all]; }, [0, 0]));
// what smPost sends along with the samples: every complete model's score and its misses (public searches only)
export const rdOut = () => { rdLoad(); return L134_MODELS.filter((M) => rdFull(M.m)).map((M) => ({ ...rdRow(M.m), miss: rdMiss(M.m) })); };
