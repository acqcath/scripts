// ----- server/16-actw.js: which word autocomplete adds after a name, per card kind (task 24, step 1: counts only) -----
// SNIPPETS "Claude's picks" (Actions): one fixed action per kind, picked from data: the word autocomplete most often
// adds after names of that kind. This collects that data (GATE v223) from a FIXED PUBLIC list of well-known names, 24
// per kind: never anything Alex searched, and no wait on their searches. Nothing is shown yet. Each name is asked once
// (Bing/DuckDuckGo suggestions, server/07), ACTW_GAP apart, only while degoog is idle, from evalSchedule's existing
// wakes; the place and the counts are saved (server/16-probe ctrSave). Status `actw` per kind:
// "n<names with an added word> word=<names where it is the first one added>/<names where it is added at all>".
export const ACTW_NAMES = {
  person: "marie curie,albert einstein,taylor swift,abraham lincoln,serena williams,leonardo da vinci,tom hanks,ada lovelace,lionel messi,frida kahlo,isaac newton,beyonce,keanu reeves,nelson mandela,agatha christie,elon musk,david bowie,cleopatra,michael jordan,jane goodall,hayao miyazaki,rosa parks,stephen hawking,dolly parton",
  place: "kyoto,iceland,paris,mount everest,banff,great barrier reef,santorini,machu picchu,tokyo,yellowstone,venice,bali,grand canyon,reykjavik,lisbon,sahara desert,niagara falls,amsterdam,patagonia region,hawaii,prague,lake como,new orleans,petra jordan",
  company: "nintendo,spacex,ikea,patagonia,costco,spotify,toyota,lego,netflix,nvidia,aldi,adobe,sony,starbucks,airbnb,boeing,duolingo,valve,dyson,rolex,pixar,shopify,samsung,trader joe's",
  structure: "eiffel tower,burj khalifa,colosseum,golden gate bridge,sydney opera house,taj mahal,big ben,empire state building,hoover dam,statue of liberty,sagrada familia,leaning tower of pisa,brooklyn bridge,buckingham palace,louvre,space needle,tower bridge,cn tower,parthenon,stonehenge,notre dame cathedral,gateway arch,millau viaduct,neuschwanstein castle",
  film: "inception,oppenheimer,parasite,the godfather,interstellar,spirited away,barbie,titanic,pulp fiction,the dark knight,la la land,jaws,coco,dune part two,the matrix,alien,whiplash,forrest gump,get out,toy story,casablanca,mad max fury road,everything everywhere all at once,the shawshank redemption",
  show: "breaking bad,the office,stranger things,succession,the bear,game of thrones,severance,friends,the wire,ted lasso,black mirror,seinfeld,the sopranos,arcane,andor,better call saul,fleabag,the last of us,shogun,peaky blinders,parks and recreation,the crown,dark netflix,avatar the last airbender",
  song: "bohemian rhapsody,blinding lights,mr brightside,hotel california,bad guy,imagine john lennon,rolling in the deep,smells like teen spirit,shape of you,dancing queen,hey jude,anti hero,creep radiohead,take on me,wonderwall,as it was,billie jean,sweet caroline,africa toto,flowers miley cyrus,zombie cranberries,levitating,yellow coldplay,numb linkin park",
  album: "abbey road,thriller michael jackson,the dark side of the moon,nevermind nirvana,ok computer,rumours fleetwood mac,to pimp a butterfly,21 adele,folklore taylor swift,born to die,pet sounds,back to black,the miseducation of lauryn hill,discovery daft punk,in rainbows,kid a,blonde frank ocean,sour olivia rodrigo,random access memories,illmatic,jagged little pill,london calling,igor tyler the creator,the college dropout",
  book: "the great gatsby,pride and prejudice,dune frank herbert,1984 orwell,to kill a mockingbird,the hobbit,atomic habits,project hail mary,the catcher in the rye,beloved toni morrison,frankenstein,sapiens,the alchemist,fahrenheit 451,jane eyre,brave new world,moby dick,the name of the wind,crime and punishment,normal people,educated tara westover,the midnight library,lord of the flies,fourth wing",
  game: "hollow knight,elden ring,stardew valley,minecraft,hades,the witcher 3,celeste,portal 2,baldur's gate 3,terraria,breath of the wild,disco elysium,cyberpunk 2077,among us,factorio,outer wilds,red dead redemption 2,balatro,skyrim,undertale,cuphead,silksong,satisfactory,animal crossing new horizons",
  band: "radiohead,the beatles,queen band,arctic monkeys,fleetwood mac,daft punk,nirvana,coldplay,pink floyd,the strokes,paramore,gorillaz,metallica,abba,linkin park,the killers,oasis,tame impala,the cure,green day,u2,twenty one pilots,the rolling stones,muse",
  language: "python,rust programming,javascript,golang,kotlin,swift programming,typescript,ruby,haskell,elixir,zig language,lua,julia language,scala,php,clojure,c++,c#,java,dart language,erlang,ocaml,fortran,nim language",
  animal: "axolotl,red panda,capybara,blue whale,octopus,snow leopard,platypus,sea otter,giant panda,narwhal,okapi,komodo dragon,pangolin,quokka,emperor penguin,honey badger,fennec fox,manta ray,tardigrade,sloth,orca,praying mantis,peregrine falcon,wombat",
  medication: "ibuprofen,metformin,sertraline,amoxicillin,lisinopril,atorvastatin,omeprazole,levothyroxine,gabapentin,prednisone,acetaminophen,cetirizine,fluoxetine,amlodipine,losartan,melatonin,azithromycin,tramadol,trazodone,pantoprazole,montelukast,bupropion,naproxen,loratadine",
  product: "sony wh-1000xm5,kindle paperwhite,dyson v15,nintendo switch oled,airpods pro,iphone 15,logitech mx master 3s,instant pot duo,garmin forerunner 265,steam deck,roomba j7,gopro hero 12,macbook air m3,anker 737,canon eos r50,breville barista express,ninja air fryer,samsung t7 shield,apple watch se,pixel 9,meta quest 3,lodge cast iron skillet,rode nt-usb mini,fitbit charge 6",
  recipe: "chicken tikka masala,banana bread,pad thai,beef stew,carbonara,french toast,guacamole,tiramisu,pancakes,butter chicken,hummus,ratatouille,pho,chocolate chip cookies,risotto,shakshuka,pulled pork,miso soup,focaccia,chili con carne,apple crumble,falafel,ramen,key lime pie",
  business: "trader joe's,home depot,olive garden,planet fitness,chipotle,walgreens,ikea store,cheesecake factory,whole foods,in-n-out burger,sephora,autozone,texas roadhouse,costco warehouse,petsmart,waffle house,ups store,best buy,shake shack,tractor supply,wingstop,rei store,jiffy lube,panera bread",
  app: "duolingo,spotify app,whatsapp,notion,discord,obsidian,signal app,instagram,capcut,strava,shazam,telegram,zoom,slack,tiktok,canva,anki,headspace,google maps,snapchat,pinterest,cash app,libby,procreate",
  software: "obs studio,vlc,blender,gimp,audacity,7-zip,docker,git,ffmpeg,notepad++,handbrake,libreoffice,visual studio code,nodejs,postgresql,tailscale,home assistant,jellyfin,krita,inkscape,rufus,qbittorrent,powertoys,wireshark",
};
const ACTW_ALL = Object.entries(ACTW_NAMES).flatMap(([k, v]) => v.split(",").map((n) => [k, n]));
export const ACTW = { i: 0, k: {} };
let ACTW_GAP = 5000, ACTW_RUN = null;
export const _actwSet = (o) => { ACTW_GAP = o.gap; };
// the words each suggestion adds right after the name, in suggestion order, once each
export const actWords = (name, list) => {
  const head = `${norm(name)} `, own = new Set(head.split(" ")), out = [];
  for (const s of list || []) {
    const x = norm(s);
    if (!x.startsWith(head)) continue;
    const w = x.slice(head.length).split(" ")[0];
    if (w.length > 1 && !/^\d+$/.test(w) && !/^(the|an|of|in|on|and|or|to|for|is|by|at|vs|with|from)$/.test(w) && !own.has(w) && !out.includes(w)) out.push(w);
  }
  return out;
};
export const actwAdd = (kind, words) => {
  if (!words.length) return;
  const e = ACTW.k[kind] || (ACTW.k[kind] = { n: 0, top: {}, any: {} });
  e.n++;
  e.top[words[0]] = (e.top[words[0]] || 0) + 1;
  for (const w of words) e.any[w] = (e.any[w] || 0) + 1;
};
const actwLoop = async (ask) => {
  let empty = 0;
  while (ACTW.i < ACTW_ALL.length) {
    while (!prIdle()) await prSleep(15000);
    const [kind, name] = ACTW_ALL[ACTW.i];
    let list = [];
    try { list = await ask(name); } catch {}
    // 3 empty answers in a row = the suggestion services are unreachable: ask those names again at the next wake
    if (!list.length && ++empty >= 3) { ACTW.i -= 2; break; }
    if (list.length) empty = 0;
    actwAdd(kind, actWords(name, list));
    ACTW.i++;
    ctrSave();
    await prSleep(ACTW_GAP);
  }
  ctrSave();
};
export const actwKick = (ask = suggestions) => ACTW_RUN || (ACTW_RUN = actwLoop(ask).catch(() => {}).finally(() => { ACTW_RUN = null; }));
export const actwStatus = () => {
  const out = { at: `${ACTW.i}/${ACTW_ALL.length}` };
  for (const [k, e] of Object.entries(ACTW.k)) out[k] = `n${e.n} ${Object.entries(e.any).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w, c]) => `${w}=${e.top[w] || 0}/${c}`).join(" ")}`;
  return out;
};
