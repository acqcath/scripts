// ----- server/21d-exam.js: task 170's card exam: does each kind of top-box card show when it must and stay away when it must not? -----
// FIXED PUBLIC searches, never Alex's, run on the PC by degoog's own /api/search: idle-gated and tagged like
// the m75 probe (never recorded or personalized). Each answer goes through smCard (the page's own card rules, CT.cardGood
// included). Per kind: 6 searches where its card must show ("search|words the card's name holds", "/" between accepted
// ones) and 4 look-alikes ("-search") where a card of that kind is wrong.
// A result, one code per row: "s" the right thing's card showed (another kind's card of the same thing too: "o:film"),
// "a:no Price" the right card was not good enough, so the AI keeps the box (cardGood's why), "m" no card ("m:no kind": the
// step that dropped it, smCard o.lost, task 176), "w:song" a WRONG
// card of that kind showed (on a look-alike, or about another thing), "-" none, as it should be, "x" the search itself failed.
// OFF: a kind with a wrong show gets no card (the AI keeps the box) until its rows are run again without one: cxOff goes to
// the page with the card data (kp.off / prod.off) and to smCard. A low must-show rate alone never turns a kind off: the
// cards that do pass are right and good, and a slow Wikidata or an engine that is down would take them all away; those
// kinds are named on the feed (`low`) to be fixed at their source.
// Each kind is run again after CX_WEEK, one that had a wrong show after CX_DAY. Saved in counters.json (key cx), by row number.
// Feed: probe.m165 = {v, st, n, off, low, ai: {kind: {"no Price": 3}}, none: {kind: {"no kind": 2}}, k: {kind: "show 4/6 ai 1 none 1 | wrong 0/10"}, bad: ["song: <search>"]}.
// CX_V 2 (task 176): medicines and free software got a kind (server/03 kpLate) and "none" rows say why: all rows again.
// CX_V 3 (task 224): + `fail` (the must-show rows that did not show, with their code: m:<step it dropped at>, a:<why held>) and `ms` (the kind's exam time).
// CX_V 5 (task 335): + almanac (sun, moon, eclipses, public holidays, on this day).
// CX_V 6 (task 336): + constants (NIST CODATA).
const CX_V = 6, CX_WEEK = 7 * 86400e3, CX_DAY = 20 * 3600e3, CX_TRIES = 3;
const CX_TEXT = `
# person
marie curie|curie
how old is dolly parton|dolly parton
david attenborough|attenborough
frida kahlo|kahlo
when was nelson mandela born|mandela
usain bolt|usain bolt
taylor swift|taylor swift
how tall is shaq|shaquille/shaq
-curie temperature
-mandela effect
-dolly the sheep
-how to draw a portrait
-taylor swift lyrics quiz
-curie point
-mandela catalogue
-swift programming
-bolt ev
-attenborough school
-kahlo painting kit
-mother teresa quotes for kids
# place
iceland|iceland
population of portugal|portugal
lisbon|lisbon
kyoto|kyoto
how big is texas|texas
nairobi|nairobi
reykjavik|reykjavik
whats the population of canada|canada
-turkey sandwich
-china cabinet
-brazil nuts
-jordan shoes
-chile recipe
-georgia peach cobbler
-jersey dress
-iceland supermarket
-japan lacquer finish
-holland lop bunny
-peru balsam allergy
-nice to meet you
# company
nintendo|nintendo
siemens|siemens
patagonia company|patagonia
lego company|lego
unilever|unilever
who is the ceo of costco|costco
spotify|spotify
toyota company|toyota
-apple pie
-amazon rainforest
-shell pasta
-target heart rate
-spotify wrapped playlist ideas
-toyota corolla tire size
-oracle card meanings
-dove soap ingredients
-gap year programs
-subway map nyc
-mars bar calories
-ford a river
# structure
eiffel tower|eiffel
how tall is the burj khalifa|burj khalifa
golden gate bridge|golden gate
sagrada familia|sagrada
taj mahal|taj mahal
hoover dam|hoover
statue of liberty|statue of liberty/liberty
colosseum|colosseum
-tower of hanoi
-london bridge song
-bridge card game
-big ben roethlisberger
-statue of limitations
-eiffel tower drawing easy
-taj mahal restaurant menu
-colosseum shower filter
-empire state of mind lyrics
-brooklyn nine nine
-golden gate park
-hoover vacuum bags
# film
the godfather|godfather
spirited away|spirited away
blade runner 2049|blade runner
parasite film|parasite
who directed jaws|jaws
the matrix|matrix
oppenheimer|oppenheimer
inception movie|inception
-jaws of life
-matrix multiplication
-frozen shoulder
-parasites in dogs
-robert oppenheimer quotes
-inception date meaning
-jaws exercise
-alien registration card
-up arrow key
-cars for sale near me
-titanic sinking facts for kids
-gravity formula
# show
breaking bad|breaking bad
the great british bake off|bake off
seinfeld|seinfeld
game of thrones|game of thrones
how many seasons of the office|office
stranger things|stranger things
the bear show|bear
succession tv show|succession
-lost luggage
-how to make friends
-house for rent
-office chair
-the bear necessities
-succession planning template
-friends quotes for birthday
-the office paper shredder
-lost and found box
-heroes of olympus
-the crown jewels tour
-shameless plug meaning
# song
bohemian rhapsody|bohemian rhapsody
hotel california|hotel california
billie jean|billie jean
smells like teen spirit|teen spirit
wonderwall|wonderwall
imagine john lennon song|imagine
yesterday beatles|yesterday
let it be song|let it be
-how to say hello in french
-imagine dragons
-thriller books
-yellow paint
-yesterday's weather
-let it go frozen
-hello neighbor game
-happy birthday wishes
-yellow submarine sandwich shop
-thriller audiobook
-imagine dragons tickets
-hurt feelings quotes
# album
abbey road album|abbey road
the dark side of the moon|dark side
rumours fleetwood mac|rumours
nevermind nirvana|nevermind
back to black album|back to black
ok computer|ok computer
1989 taylor swift album|1989
thriller album|thriller
-abbey road studios
-far side of the moon
-nevermind meaning
-computer repair
-1989 tiananmen
-thriller movies 2026
-abbey road crossing webcam
-rumours about celebrities
-dark side of the moon facts nasa
-revolver handgun
-blue album weezer t shirt
-folklore stories for kids
# book
to kill a mockingbird|mockingbird
who wrote the remains of the day|remains of the day
pride and prejudice|pride and prejudice/pride prejudice
the catcher in the rye|catcher
dune novel|dune
sapiens book|sapiens
1984 orwell|1984
the hobbit book|hobbit
-sand dunes
-mockingbird bird
-homo sapiens
-baseball catcher gear
-1984 olympics
-hobbit house plans
-dune buggy rental
-pride month events
-war and peace quotes
-the road to el dorado
-mockingjay costume
-sapiens skin care
# game
hollow knight|hollow knight
elden ring|elden ring
stardew valley|stardew
the legend of zelda breath of the wild|breath of the wild
minecraft|minecraft
celeste game|celeste
terraria|terraria
zelda tears of the kingdom|tears of the kingdom
-nuclear fallout
-portal vein
-rust removal
-civilization definition
-minecraft movie cast
-zelda williams
-portal frame
-celeste the singer
-hades greek god
-tetris effect psychology
-among us costume
-doom scrolling meaning
# band
radiohead|radiohead
fleetwood mac|fleetwood
led zeppelin|led zeppelin
the rolling stones|rolling stones
arctic monkeys|arctic monkeys
daft punk|daft punk
coldplay|coldplay
the beatles|beatles
-queen bee
-eagles nest
-foreigner visa
-rubber band sizes
-coldplay kiss cam
-beatles haircut
-queen bed size
-genesis bible chapter
-the doors home depot
-eagles nfl schedule
-the police academy
-nirvana meaning
# software
blender software|blender
vlc media player|vlc
obs studio|obs
audacity|audacity
notepad++|notepad
libreoffice|libreoffice
visual studio code|visual studio code/vs code
gimp image editor|gimp
-smoothie blender
-python snake
-rust on car
-slack rope
-blender for smoothies
-chrome paint
-word count tool
-excel spreadsheet template budget
-gimp suit
-slack tide
-zoom lens camera
-paint colors for bedroom
# medication
ibuprofen|ibuprofen
metformin|metformin
amoxicillin|amoxicillin
omeprazole|omeprazole
what is lisinopril used for|lisinopril
cetirizine|cetirizine
lisinopril|lisinopril
what is metformin used for|metformin
-vitamin c serum
-pill bug
-medicine ball
-penicillin cocktail
-ibuprofen and alcohol reddit
-tylenol stock
-advil commercial actress
-aspirin tree bark history
-zoloft song
-penicillin discovery year
-insulin price act
-xanax bar song
# product
sony wh-1000xm5|1000xm5/wh1000xm5
airpods pro|airpods
galaxy s24|s24
instant pot duo|instant pot/duo
nintendo switch 2|switch 2
kindle paperwhite|kindle/paperwhite
iphone 16|iphone 16
airpods pro 2|airpods
-how to clean headphones
-waterproof hiking boots
-andromeda galaxy
-kindling wood
-iphone 16 wallpaper
-sony pictures
-pixel art maker
-galaxy quest
-switch light bulb
-kindle a fire
-surface tension
-echo chamber meaning
# recipe
chicken tikka masala|tikka masala
banana bread|banana bread
beef stroganoff|stroganoff
shakshuka|shakshuka/shakshouka
classic lasagna|lasagna/lasagne
tiramisu|tiramisu
chocolate chip cookies|chocolate chip
guacamole|guacamole
-banana bread scented candle
-lasagna pan size
-bread maker
-pancake makeup
-cookie clicker
-guacamole costume
-pancake day 2027
-brownie points meaning
-lasagna cat
-muffin top jeans
-pizza hut coupons
-curry stephen
# business
powell's books portland|powell
katz's delicatessen|katz
strand bookstore|strand
pike place fish market|pike place
cafe du monde new orleans|cafe du monde
zingerman's delicatessen|zingerman
the french laundry|french laundry
joe's pizza nyc|joe's pizza/joes pizza
-used books
-how to open a deli
-beignet mix
-farmers market near me
-french laundry service near me
-pizza dough recipe
-bookstore business plan
-fish market prices
-deli meat calories
-cafe racer motorcycle
-diner dash game
-bakery logo ideas
# repo
neovim|neovim
ollama|ollama
excalidraw|excalidraw
llama.cpp|llama cpp
pi-hole|pi hole
yt-dlp|yt dlp
jellyfin|jellyfin
syncthing|syncthing
-flask water bottle
-dock worker salary
-react to a bee sting
-atom structure
-home assistant job
-github outage
-flask of tea
-docker compose vs kubernetes
-rusty nail tetanus
-react native jobs
-pandas zoo
-jupiter planet
# package
lodash|lodash
beautifulsoup4|beautifulsoup4/beautifulsoup/beautiful soup
left-pad|left pad
python requests library|requests
date-fns|date fns
scikit-learn|scikit
axios|axios
pip install numpy|numpy
-express shipping
-moment of inertia
-requests for proposal
-chalk paint
-numpy meaning
-express mail usps
-chalk outline
-requests library card
-pillow covers
-click bait
-axios meaning greek
-react to criticism
# paper
attention is all you need paper|attention is all you need
alphafold paper|alphafold
resnet paper deep residual learning|residual learning
bert paper|bert
gpt-3 paper language models are few-shot learners|few-shot learners/language models
word2vec paper|word2vec/vector
dropout paper hinton|dropout
adam optimizer paper|adam
-attention span tips
-paper airplane designs
-bert and ernie
-adam sandler movies
-dropout rate high school
-alpha fold card game
-resnet router
-word to pdf
-paper towel holder
-crumpled paper texture
-paper mario
-white paper template
# picture
the godfather movie|godfather
abbey road|abbey road
billie eilish|billie eilish
the hunger games book|hunger games
baldurs gate 3|baldur
grand canyon|grand canyon
dune part two|dune
mona lisa painting|mona lisa
-godfather cocktail
-hunger pangs
-canyon bikes
-ring sizes chart
-mona lisa smile meaning
-road trip ideas
-dune skincare
-billie jean king cup
-elden name meaning
-grand piano price
-painting tips for beginners
-how to draw a canyon
# compare
iphone 16 vs iphone 17|iphone
coke vs pepsi|coca/pepsi
python vs javascript|python
messi vs ronaldo|messi
mac vs pc|mac
cat vs dog|cat
netflix vs hulu|netflix
xbox vs playstation|xbox
-vs code
-vs meaning
-roe v wade
-kramer vs kramer
-batman v superman
-alien vs predator
-mike tyson vs jake paul date
-freddy vs jason
-vs battle royale
-us vs them
-godzilla vs kong cast
-brown v board of education
# weather
weather in paris
london weather
chicago forecast
tokyo weather tomorrow
temperature in denver
weather berlin today
seattle weather this weekend
miami temp
-heat index chart
-under the weather
-oven temperature for salmon
-body temperature
-temp agency near me
-weather channel
-sales forecast template
-weather vs climate
-stormy weather song
-temperature of the sun
-whether or not
-room temperature butter
# stocks
apple stock
tesla stock price
nvidia share price
dow jones
bitcoin price
s&p 500
msft stock quote
amazon stock
-apple stock photos
-stock photos
-chicken stock
-penny stocks to buy
-stock market crash 1929
-in stock meaning
-stockholm
-stock pot
-best stocks 2026
-taking stock
-bitcoin mining rig
-dow chemical jobs
# dictionary
define serendipity
serendipity meaning
what does ephemeral mean
definition of ubiquitous
meaning of the word quixotic
define petrichor
what does ubiquitous mean
melancholy definition
-meaning of life
-the meaning of christmas
-mean girls
-what does it mean when your eye twitches
-dream meaning snake
-meaning of 444
-what does a ceo do
-define success book
-definition of done agile
-define a function in python
-define the problem statement examples
-true meaning movie
# flights
flight ua 123
delta flight 1234
aa 100 flight status
ba 283 status
flight dl 401
southwest flight 1380
lh 400 flight
track ek 215
-delta math
-united 93
-delta 8
-flight 93 memorial
-airplane mode
-aa meetings
-ba degree
-dl meaning
-southwest airlines careers
-emirates stadium
-jetblue 2026 schedule
-flight simulator 2024
# food
calories in a banana
how much protein in an egg
apple calories
nutrition facts avocado
fiber in broccoli
how many carbs in a potato
banana vs orange calories
sugar in a mango
-calories burned walking
-calories in a pound
-protein powder
-calorie calculator
-banana republic
-apple watch calories burned
-how many calories should i eat a day
-chicken breast recipes
-protein in urine
-low calorie foods
-nutrition degree
-iron man
# constants
speed of light
planck constant
gravitational constant
avogadro's number
boltzmann constant
charge of an electron
mass of a proton
gas constant
-speed of light movie
-light speed camera
-planck satellite
-gravity falls
-avogadro's restaurant
-boltzmann brain
-electron app
-proton mail
-gas prices
-constant headache
-speed test
-faraday cage
# almanac
sunrise sunset london
sunset in paris
moon phase today
next full moon
next solar eclipse
public holidays germany 2027
today in history
what happened on july 20 1969
who was born today
-sunset boulevard
-tequila sunrise
-sunrise senior living
-moon knight
-full moon party
-eclipse ide
-holiday inn
-history channel
-born to run
-half moon bay
-solar eclipse glasses
-twilight saga
# versions
latest version of python
python latest version
latest node version
is windows 10 still supported
ubuntu 20.04 end of life
latest ubuntu version
current version of php
is python 3.8 still supported
-python snake species
-windows 10 key
-ubuntu wallpaper
-java coffee
-java island
-node js tutorial
-php meaning
-python 3.8 download
-windows 11 themes
-latest news
-java the hutt
-current events
# facts
how tall is the eiffel tower
population of japan
how old is tom hanks
when was google founded
who is the ceo of apple
height of mount everest
how tall is the empire state building
when was the iphone released
-how tall is too tall for a woman
-population growth chart
-how old is my house
-when was i born
-who is the ceo of my company
-height chart for kids
-how tall should i be
-founders day 2027
-ceo salary average
-born to run lyrics
-how old do you have to be to drive
-population health jobs
# course
15-213
15213
10-301
21-127
15-112
18-100
36-200
15-122
-15-20-20 sunscreen
-412-268-3000
-10-12 year olds
-15-30 minutes
-21-27 shirt
-18-100 years
-2026-12-24
-36-24-36
-15-15-15 fertilizer
-24-7 support
-5-1-1 rule
-3-2-1 backup
# sports
miami heat
steelers
lakers score
yankees
chiefs game
warriors schedule
dallas cowboys
red sox
-heat wave
-steel prices
-lakers jersey shirt
-yankee candle
-chiefs of staff
-warriors book
-cowboy boots
-red socks
-heat rash
-bulls and bears
-jets lag
-giants causeway
`;
const cxParse = (t) => {
  const out = {}; let k = "";
  for (const l of t.split("\n").map((x) => x.trim()).filter(Boolean)) {
    if (l.startsWith("# ")) { k = l.slice(2); out[k] = []; } else if (l.startsWith("-")) out[k].push({ q: l.slice(1) });
    else { const [q, w] = l.split("|"); out[k].push({ q, want: w ? w.split("/") : [] }); } // task 240: a live type's row names no card
  }
  return out;
};
export let CX_SET = cxParse(CX_TEXT);
// {kind: {at: when its rows were last all run, r: [codes], n: [codes of the run under way]}}
const CXR = { v: CX_V, k: {} };
let CX_ST = "", CX_SEARCH = null, CX_GAP = null, CX_TRY = {}, CX_ERR = "", CX_LOOK = {};
export const _cxSet = (o) => { const x = o || {}; if (x.reset) { CXR.k = {}; CX_ST = CX_ERR = ""; CX_TRY = {}; } if (x.set) CX_SET = cxParse(x.set); if ("look" in x) CX_SEARCH = x.look; if ("gap" in x) CX_GAP = x.gap; if ("data" in x) CX_LOOK = x.data || {}; }; // tests
export const cxSnap = () => CXR;
export const cxPut = (j) => { if (j && j.v === CX_V && j.k && typeof j.k === "object") CXR.k = Object.fromEntries(Object.entries(j.k).filter(([k, x]) => CX_SET[k] && x && Array.isArray(x.r) && Array.isArray(x.n))); };
const cxOf = (k) => CXR.k[k] || (CXR.k[k] = { at: 0, r: [], n: [] });
const cxWrong = (x) => (x || []).filter((c) => c.startsWith("w:"));
// the kinds with no card for now: every kind a finished run saw a wrong card of
export const cxOff = () => [...new Set(Object.values(CXR.k).flatMap((x) => cxWrong(x.r)).map((c) => c.slice(2)))].sort();
// the card data as the page gets it: + the kinds that are off (nothing off: unchanged)
// task 175: + the kinds whose pictures passed the picture probe (server/24 pcOn: those get the picture card)
// task 240: + at (when it was sent: the server reads its card data at most its cache time before, so a price or CEO on it is of today)
export const cxSend = (d) => { if (!d || typeof d !== "object") return d; const off = cxOff(), pk = off.includes("picture") ? [] : pcOn(); /* task 240: picture off = no picture card */ return { ...d, ...(d.at ? {} : { at: Date.now() }), ...(off.length ? { off } : {}), ...(pk.length ? { pk } : {}) }; };

// one row's code, from the card shown (smCard's {name, kind}) and the card held back (kind, name, why), if any
export const cxCode = (kind, row, card, held, lost = "") => {
  const names = (n) => { const w = ` ${txtWords(n).join(" ")} `; return row.want.some((x) => w.includes(` ${txtWords(x).join(" ")} `)); };
  if (!row.want) return card && card.kind === kind ? `w:${kind}` : "-";
  if (card) return !names(card.name) ? `w:${card.kind}` : card.kind === kind ? "s" : `o:${card.kind}`;
  const h = (held || []).filter((x) => names(x.name)), y = h.find((x) => x.kind === kind) || h[0];
  return y ? `a:${y.why}` : lost ? `m:${lost}` : "m";
};
// task 240: the types that are no fact card, each from its own data by the page's own rules: the type the words call
// for (snipWord, the page's order), the card's answer function, then cardUseful (a card that fails it is not shown:
// "a:<why>" on a must-show row, nothing wrong on a look-alike). Their must-show rows name no card ("weather in paris").
const CX_DATA = {
  weather: async (q) => { const w = wxQuery(q); return w ? wxAnswer(await wxFor(w.p)) : null; },
  stocks: async (q) => { const s = stkQuery(q); return s ? stkAnswer(await stkFor(s.p)) : null; },
  dictionary: async (q) => { const d = dictQuery(q); return d ? dictAnswer(await dictFor(d.w), d.mode) : null; },
  flights: async (q) => { const f = fltQuery(q), a = f ? fltAnswer(f, await fltFor(f.n)) : null; return a && a.ok ? a : null; },
  versions: async (q) => { const e = eolQuery(q), j = e ? await eolFor(e.slug) : null; return j && j.cycles ? eolAnswer(e, j.cycles) : null; },
  facts: async (q) => { const w = wdQuery(q), d = w ? await wdFor(w.fact, w.s, w.s2) : null; return d ? wdAnswer(w, d) : null; },
  food: async (q) => { const f = foodQuery(q), d = f ? await Promise.all(f.foods.map((w) => foodFor(w, f.one && f.foods.length === 1))) : null; return d && d.every((x) => x && !x.nf) ? foodAnswer(f, { f: d }) : null; },
  constants: async (q) => { const c = cstQuery(q); return c ? cstAnswer(c, await cstFor(c)) : null; },
  almanac: async (q) => { const c = calQuery(q); return c ? calAnswer(c, await calFor(c)) : null; },
  course: async (q) => { const id = String(q).trim().replace(/^(\d{2})-?(\d{3})$/, "$1-$2"), c = await cmuFor(id); return c && c.course ? cmuAnswer({ id }, c.course, c.fces) : null; },
  sports: async (q) => { const g = await sportsFor(q); return g ? sportsAnswer(g) : null; },
};
// the words that send a search to that type's data (sports: the page's own ask, page/04: a short search of words only
// that no other type took)
const cxWants = (type, q) => type === "sports" ? !snipWord(q) && /^[a-z][a-z .'&-]*$/i.test(q) && q.trim().split(/\s+/).length <= 6 : snipWord(q) === type;
export const cxLive = async (type, row, data = CX_DATA[type]) => {
  if (!cxWants(type, row.q)) return row.want ? "m:words" : "-";
  const a = await data(row.q);
  if (!a) return row.want ? "m:no data" : "-";
  const why = cardUseful(a, row.q, {});
  return row.want ? (why ? `a:${why}` : "s") : why ? "-" : `w:${type}`;
};
const cxOne = async (kind, row) => {
  if (CX_DATA[kind]) return cxLive(kind, row, CX_LOOK[kind] || CX_DATA[kind]);
  const { all, kp, prod, vs } = await (CX_SEARCH || smLook)(row.q), held = [], o = { held };
  const card = smCard(row.q, all, kp, prod, vs, o);
  // task 240: the compare card (two things' cards side by side) and the picture card are judged on the card shown
  if (kind === "compare") return !row.want ? (card && card.from === "vs" ? "w:compare" : "-") : card && card.from === "vs" ? "s" : held.length ? `a:${held[0].why}` : o.lost ? `m:${o.lost}` : "m";
  if (kind === "picture") {
    if (!row.want) return card && card.pic ? "w:picture" : "-";
    const c = cxCode(card ? card.kind : "", row, card, held, o.lost);
    return c === "s" || c.startsWith("o:") ? (card.pic ? "s" : "m:no picture") : c.startsWith("w:") ? "m:another thing" : c;
  }
  return cxCode(kind, row, card, held, o.lost);
};
const cxDue = (now) => Object.keys(CX_SET).filter((k) => { const x = cxOf(k); return x.n.length || now - x.at >= (cxWrong(x.r).length ? CX_DAY : CX_WEEK); });
export const cxRun = async (now = Date.now) => {
  let down = 0;
  for (const k of cxDue(now())) {
    const x = cxOf(k), rows = CX_SET[k];
    while (x.n.length < rows.length) {
      while (!prIdle()) await prSleep(15000);
      CX_ST = "run";
      const i = x.n.length, id = `${k}${i}`;
      let c = "";
      const t0 = Date.now();
      if (!i) x.ms = 0;
      try { c = await cxOne(k, rows[i]); down = 0; x.ms = (x.ms || 0) + Date.now() - t0; } catch (e) {
        CX_ERR = `${rows[i].q.slice(0, 20)}: ${String((e && e.message) || e).slice(0, 80)}`;
        // three in a row = the search is down, not these searches: none of them counts, on at the next wake
        if (++down >= 3) { CX_TRY = {}; CX_ST = "search failed"; ctrSave(); return; }
        if ((CX_TRY[id] = (CX_TRY[id] || 0) + 1) >= CX_TRIES) c = cxWrong([x.r[i] || ""])[0] || "x"; // a wrong show stays until it is seen gone
      }
      if (c) { x.n.push(c); delete CX_TRY[id]; ctrSave(); }
      await prSleep(CX_GAP == null ? PROBE_GAP : CX_GAP);
    }
    Object.assign(x, { r: x.n, n: [], at: now() });
    ctrSave();
    cxPost().catch(() => {}); // task 240: each type's table as soon as its rows are done
  }
  CX_ST = ""; CX_ERR = "";
};
// the first full run, for the done-by time
export const cxProg = () => { const ks = Object.keys(CX_SET), d = (k) => { const x = CXR.k[k]; return !x ? 0 : x.r.length ? CX_SET[k].length : x.n.length; }; return [ks.reduce((a, k) => a + d(k), 0), ks.reduce((a, k) => a + CX_SET[k].length, 0)]; };
export const cxStatus = () => {
  const [d, n] = cxProg(), ai = {}, none = {}, ks = {}, low = [], bad = [], fail = [], ms = {}, tb = {};
  for (const [k, rows] of Object.entries(CX_SET)) {
    const r = (CXR.k[k] || {}).r || [];
    if (!r.length) continue;
    const must = r.filter((c, i) => rows[i] && rows[i].want && c !== "x"), look = r.filter((c, i) => rows[i] && !rows[i].want && c !== "x");
    const other = must.filter((c) => c.startsWith("o:")).length, show = must.filter((c) => c === "s").length, held = must.filter((c) => c.startsWith("a:"));
    for (const c of held) { const o = ai[k] || (ai[k] = {}), w = c.slice(2); o[w] = (o[w] || 0) + 1; }
    const miss = must.filter((c) => c === "m" || c.startsWith("m:"));
    for (const c of miss) { const o = none[k] || (none[k] = {}), w = c.slice(2) || "?"; o[w] = (o[w] || 0) + 1; }
    ks[k] = `show ${show}/${must.length}${other ? ` other ${other}` : ""} ai ${held.length} none ${miss.length} | wrong ${cxWrong(must).length + cxWrong(look).length}/${must.length + look.length}`;
    // task 240: low = the card shows AND passes cardUseful ("s") on under half of the must-show rows
    if (must.length && show * 2 < must.length) low.push(k);
    tb[k] = `show ${show + other + held.length}/${must.length} wrong ${cxWrong(must).length + cxWrong(look).length}/${must.length + look.length} useful ${show}/${must.length}`;
    r.forEach((c, i) => { if (c.startsWith("w:") && rows[i]) bad.push(`${c.slice(2)}: ${rows[i].q}`); if (rows[i] && rows[i].want && c !== "s" && c !== "x" && !c.startsWith("w:") && !c.startsWith("o:")) fail.push(`${k}: ${rows[i].q} = ${c}`); });
    if (typeof CXR.k[k].ms === "number") ms[k] = CXR.k[k].ms;
  }
  CX_TB = { tb, bad, fail };
  return { v: CX_V, st: CX_ST || (d >= n ? "done" : "wait"), n: `${d}/${n}`, off: cxOff(), low, ai, none, k: ks, bad, fail, ms, ...(CX_ERR ? { err: CX_ERR } : {}) };
};
// task 240: the feed's probe part is dropped when the feed is full, so the per-type table goes out on the -stats topic
// as a small entry of its own: {cx, v, st, n, t: {type: "show x/y wrong x/y useful x/y"}, bad, fail (the failing
// searches with why)}, whenever it changed, else every 11 h, inside the feed's daily budget.
let CX_TB = null, CX_SENT = { sig: "", at: 0 }, CX_POSTING = false;
export const cxEntry = (now = Date.now()) => {
  const s = cxStatus(), { tb, bad, fail } = CX_TB || { tb: {}, bad: [], fail: [] };
  return JSON.stringify({ cx: now, v: CX_V, st: s.st, n: s.n, off: s.off, low: s.low, t: tb, bad: bad.slice(0, 40), fail: fail.slice(0, 60).map((x) => x.slice(0, 90)) });
};
export const cxPost = async (now = Date.now(), send = (p) => ntfy(`${STATUS_TOPIC}-stats`, p), real = statusReal) => {
  if (CX_POSTING || !real()) return 0;
  const e = cxEntry(now), sig = e.replace(/^\{"cx":\d+,/, "{");
  if (sig === CX_SENT.sig && now - CX_SENT.at < 11 * 3600e3) return 0;
  if ((NTFY.hit && now - NTFY.hit < QUIET_429) || ntfyUsed(now) + 1 > FEED_DAY) return 0;
  CX_POSTING = true;
  try { await send(e); CX_SENT = { sig, at: now }; return 1; } catch { return 0; } finally { CX_POSTING = false; }
};
{ const iv = setInterval(() => { cxPost().catch(() => {}); }, 30 * 60000); if (iv.unref) iv.unref(); }
