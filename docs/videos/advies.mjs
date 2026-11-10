/*
 * The six advice videos (docs: video-scripts.md, VIDEO-PRODUCTION-BRIEF.md) as
 * HyperFrames projects, in 16:9 and 9:16.
 *
 * The voice-over text below is the approved script, word for word. Do not edit
 * it here; change the script first. Two facts may never be contradicted:
 * a kenteken is not a sleutelcode, and frezen alone is not a working key.
 *
 *   node advies.mjs            -> clips-advies/<slug>-16x9|9x16/, srt/<slug>.srt
 *   ./render-advies.sh [slug]  -> renders-advies/
 *
 * Voice: ElevenLabs, needs ELEVENLABS_API_KEY (shell or
 * ../../.env.local). Without it the clips are built silent on the script's
 * timecodes and stamped CONCEPT, so a draft is never mistaken for the final.
 */
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const shop = join(here, '..', '..');

/* The key stays in .env.local; the SDK reads ELEVENLABS_API_KEY from the environment. */
const envFile = join(shop, '.env.local');
if (existsSync(envFile)) process.loadEnvFile(envFile);
const KEY = process.env.ELEVENLABS_API_KEY;
/* One voice for the whole series: Jerry (Dutch, warm and conversational). */
const VOICE = process.env.ELEVENLABS_VOICE_ID || 'gdTrLNuwWUaxC0z5n1j7';

const FORMATS = [
  { tag: '16x9', W: 1920, H: 1080, vert: false },
  { tag: '9x16', W: 1080, H: 1920, vert: true },
];

const ASSETS = {
  'logo.webp': 'public/images/logo/autosleutel24-logo-slotenmaker-utrecht.webp',
  'key.webp': 'public/images/products/p-0a3725ae2132.webp',
  'bench.webp': 'public/images/seo/autosleutels-repareren-werkplaats-utrecht.webp',
  'tools.webp': 'public/images/diensten/autosleutel-specialist-uitrusting-utrecht-4.webp',
};

const tick = '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const cross = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const van = `<svg class="van" viewBox="0 0 640 300"><path d="M30 60q0-30 30-30h330q24 0 40 18l80 92h60q40 0 40 40v60H30z" fill="#b93c20"/><path d="M395 58h24l66 78H395z" fill="#dbeafe"/><rect x="30" y="196" width="580" height="44" fill="#9a3119"/><circle cx="150" cy="240" r="48" fill="#0f172a"/><circle cx="150" cy="240" r="20" fill="#cbd5e1"/><circle cx="490" cy="240" r="48" fill="#0f172a"/><circle cx="490" cy="240" r="20" fill="#cbd5e1"/></svg>`;
const plate = (cls = '') => `<div class="plate ${cls}"><span class="nl">NL</span><b>XX-123-X</b></div>`;

/* Each visual: markup plus the animation that plays from time t for d seconds. */
const V = {
  blade: () => ({
    html: `<svg class="wide" viewBox="0 0 900 300"><rect x="0" y="90" width="210" height="120" rx="6" fill="#0f172a"/><rect x="210" y="115" width="640" height="70" fill="#cbd5e1"/><path d="M850 115l40 35-40 35z" fill="#cbd5e1"/><g class="cuts" fill="#f8fafc"><path d="M300 115l30 36 30-36z"/><path d="M420 115l24 24 24-24z"/><path d="M520 115l34 42 34-42z"/><path d="M650 115l24 26 24-26z"/><path d="M750 115l30 34 30-34z"/></g><circle class="cutter" cx="300" cy="84" r="34" fill="#b93c20"/></svg>`,
    anim: (s, t) => `tl.fromTo("${s} .wide",{opacity:0},{opacity:1,duration:.3},${t});tl.fromTo("${s} .cuts path",{opacity:0},{opacity:1,duration:.1,stagger:.5},${t + 0.6});tl.fromTo("${s} .cutter",{x:0},{x:480,duration:2.5,ease:"none"},${t + 0.5});`,
  }),
  nophoto: () => ({
    html: `<svg class="tall" viewBox="0 0 420 620"><rect x="60" y="20" width="300" height="580" rx="28" fill="#0f172a"/><rect x="80" y="60" width="260" height="480" rx="4" fill="#f8fafc"/><rect x="170" y="110" width="80" height="150" rx="16" fill="#334155"/><rect x="196" y="260" width="28" height="210" fill="#94a3b8"/><g class="x" stroke="#b93c20" stroke-width="34" stroke-linecap="round"><path d="M70 150 350 470"/><path d="M350 150 70 470"/></g></svg>`,
    anim: (s, t) => `tl.fromTo("${s} .tall",{y:40,opacity:0},{y:0,opacity:1,duration:.45,ease:"power3.out"},${t});tl.fromTo("${s} .x",{opacity:0,scale:.6,transformOrigin:"50% 50%"},{opacity:1,scale:1,duration:.4,ease:"back.out(1.6)"},${t + 1.4});`,
  }),
  seccard: () => ({
    html: `<svg class="wide" viewBox="0 0 700 440"><rect x="6" y="6" width="688" height="428" rx="6" fill="#fff" stroke="#0f172a" stroke-width="8"/><rect x="50" y="56" width="300" height="26" fill="#94a3b8"/><rect x="50" y="110" width="440" height="20" fill="#cbd5e1"/><rect x="50" y="150" width="380" height="20" fill="#cbd5e1"/><rect x="50" y="250" width="600" height="130" rx="4" fill="#f8fafc" stroke="#b93c20" stroke-width="6"/><text x="350" y="342" text-anchor="middle" font-family="IBM Plex Sans,Arial" font-size="84" font-weight="700" letter-spacing="18" fill="#0f172a">XXXX</text><rect class="scratch" x="56" y="256" width="588" height="118" fill="#94a3b8"/></svg>`,
    anim: (s, t) => `tl.fromTo("${s} .wide",{y:40,opacity:0},{y:0,opacity:1,duration:.45,ease:"power3.out"},${t});tl.fromTo("${s} .scratch",{scaleX:1,transformOrigin:"100% 50%"},{scaleX:0,duration:1.6,ease:"power1.inOut"},${t + 5});`,
  }),
  dealer: () => ({
    html: `<div class="stack">${plate()}<div class="who"><div class="row ok"><em>${tick}</em><span>Dealer</span></div><div class="row no"><em>${cross}</em><span>Wij</span></div></div></div>`,
    anim: (s, t) => `tl.fromTo("${s} .plate",{y:40,opacity:0},{y:0,opacity:1,duration:.4,ease:"power3.out"},${t});tl.fromTo("${s} .who .row",{x:-40,opacity:0},{x:0,opacity:1,duration:.4,stagger:1.2,ease:"power3.out"},${t + 3});`,
  }),
  rows: (items, gap = 0.6) => ({
    html: `<div class="rows">${items.map((x) => `<div class="row ok"><em>${tick}</em><span>${x}</span></div>`).join('')}</div>`,
    anim: (s, t) => `tl.fromTo("${s} .rows .row",{x:-50,opacity:0},{x:0,opacity:1,duration:.4,stagger:${gap},ease:"power3.out"},${t + 0.4});`,
  }),
  pair: (a, a2, b, b2) => ({
    html: `<div class="pair"><div class="box"><b>${a}</b><span>${a2}</span></div><div class="box alt"><b>${b}</b><span>${b2}</span></div></div>`,
    anim: (s, t, d) => `tl.fromTo("${s} .pair .box",{y:50,opacity:0},{y:0,opacity:1,duration:.45,stagger:${Math.min(3, d / 3)},ease:"power3.out"},${t + 0.4});`,
  }),
  count: () => ({
    html: `<div class="fobs">${[2, 3, 4].map((n) => `<div class="fob"><div>${'<i></i>'.repeat(n)}</div><b>${n}</b></div>`).join('')}</div>`,
    anim: (s, t) => `tl.fromTo("${s} .fob",{y:50,opacity:0},{y:0,opacity:1,duration:.4,stagger:.7,ease:"power3.out"},${t + 0.4});`,
  }),
  prices: (items) => ({
    html: `<div class="rows">${items.map(([l, p]) => `<div class="row price"><span>${l}</span><b>${p}</b></div>`).join('')}</div>`,
    anim: (s, t, d) => `tl.fromTo("${s} .rows .row",{x:-50,opacity:0},{x:0,opacity:1,duration:.4,stagger:${Math.min(2.5, d / (items.length + 1))},ease:"power3.out"},${t + 0.6});`,
  }),
  cal: () => ({
    html: `<div class="cal">${[1, 2, 3, 4, 5].map((n) => `<div class="day${n >= 3 ? ' hit' : ''}"><span>werkdag</span><b>${n}</b></div>`).join('')}</div>`,
    anim: (s, t) => `tl.fromTo("${s} .day",{y:40,opacity:0},{y:0,opacity:1,duration:.35,stagger:.25,ease:"power3.out"},${t + 0.3});tl.fromTo("${s} .day.hit",{scale:1},{scale:1.08,duration:.4,repeat:3,yoyo:true},${t + 2});`,
  }),
  key: (label) => ({
    html: `<div class="keywrap"><img src="assets/key.webp" alt="">${label ? `<span class="ring"></span><span class="lab">${label}</span>` : ''}</div>`,
    anim: (s, t) => `tl.fromTo("${s} .keywrap img",{scale:.85,opacity:0},{scale:1,opacity:1,duration:.5,ease:"power3.out"},${t});${label ? `tl.fromTo("${s} .ring",{scale:.5,opacity:0},{scale:1.25,opacity:.9,duration:.9,repeat:2,ease:"power1.out"},${t + 0.7});tl.fromTo("${s} .lab",{opacity:0,y:20},{opacity:1,y:0,duration:.35},${t + 0.9});` : ''}`,
  }),
  photo: (file) => ({
    html: `<div class="photo"><img src="assets/${file}" alt=""></div>`,
    anim: (s, t, d) => `tl.fromTo("${s} .photo img",{scale:1},{scale:1.08,duration:${d},ease:"none"},${t});`,
  }),
  icon: (kind) => ({
    html: `<div class="seal ${kind}">${{ ok: tick, no: cross, warn: '<b>!</b>', ask: '<b>?</b>', shield: '<svg viewBox="0 0 24 24"><path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6z"/><path d="m9 12 2 2 4-4"/></svg>' }[kind]}</div>`,
    anim: (s, t) => `tl.fromTo("${s} .seal",{scale:.5,opacity:0},{scale:1,opacity:1,duration:.45,ease:"back.out(1.7)"},${t + 0.1});`,
  }),
  drive: () => ({
    html: `<div class="road">${van}<i></i></div>`,
    anim: (s, t) => `tl.fromTo("${s} .van",{x:-900},{x:0,duration:1.6,ease:"power2.out"},${t + 0.1});`,
  }),
  car: () => ({
    html: `<div class="link">${van}<span class="waves"><u></u><u></u><u></u></span><img src="assets/key.webp" alt=""></div>`,
    anim: (s, t) => `tl.fromTo("${s} .link",{opacity:0},{opacity:1,duration:.4},${t});tl.fromTo("${s} .waves u",{opacity:.1},{opacity:1,duration:.3,stagger:.2,repeat:5,yoyo:true},${t + 0.5});`,
  }),
  coin: () => ({
    html: `<div class="coin"><b>CR2032</b><span>3V</span></div>`,
    anim: (s, t) => `tl.fromTo("${s} .coin",{scale:.6,opacity:0,rotation:-20},{scale:1,opacity:1,rotation:0,duration:.5,ease:"back.out(1.5)"},${t + 0.1});`,
  }),
  id: () => ({
    html: `<div class="stack"><div class="idcard"><i></i><span></span><span></span><span></span></div>${plate('small')}</div>`,
    anim: (s, t) => `tl.fromTo("${s} .stack > *",{y:50,opacity:0},{y:0,opacity:1,duration:.45,stagger:.5,ease:"power3.out"},${t + 0.2});`,
  }),
  parcel: () => ({
    html: `<svg class="pkg" viewBox="0 0 300 280"><path d="M20 80 150 20l130 60v130l-130 60-130-60z" fill="#d9a066"/><path d="M20 80l130 60 130-60M150 140v130" fill="none" stroke="#8a5a2b" stroke-width="8"/></svg>`,
    anim: (s, t) => `tl.fromTo("${s} .pkg",{x:-500,opacity:0},{x:0,opacity:1,duration:1.2,ease:"power2.out"},${t + 0.1});`,
  }),
};

/* seg(seconds on the script's timecode, voice-over, on-screen lines, visual) */
const seg = (d, vo, cards, v) => ({ d, vo, cards, v });

const VIDEOS = [
  { n: 5, slug: 'video-5-sleutelcode', title: 'Wat is een sleutelcode en waar vind je die?', segs: [
    seg(10, 'Een sleutelcode is de code die hoort bij het slot van jouw auto. Met die code weet een slotenmaker precies hoe het sleutelblad gefreesd moet worden — welke groeven, welke diepte.',
      ['Sleutelcode = de code van jouw slot'], V.blade()),
    seg(10, 'En meteen het belangrijkste misverstand uit de weg: die code is níet van een foto van je sleutel af te lezen. Ook niet van een hele scherpe foto. Je kunt er het type sleutel uit opmaken, maar niet de code.',
      ['Niet van een foto af te lezen'], V.nophoto()),
    seg(16, 'Waar hij dan wel staat. Bij veel auto\'s zit er bij de autopapieren een beveiligingskaart — een pasje of kaartje, meestal in het handschoenenkastje of in de map die je bij de auto kreeg. Daar staat de sleutelcode op. Vaak afgedekt met een laagje dat je eraf moet krassen. Heb je die kaart nog, bewaar hem dan apart van je sleutels.',
      ['1. Beveiligingskaart bij de autopapieren', 'Meestal in het handschoenenkastje'], V.seccard()),
    seg(16, 'Geen kaart meer? Dan kan de dealer van je merk de code opzoeken op kenteken en chassisnummer. Let op het verschil: de dealer mag dat, wij niet. Stuur je ons alleen je kenteken, dan kunnen wij daar geen sleutelcode uit halen — dat is geen onwil, we hebben simpelweg geen toegang tot dat register. Bij de dealer moet je aantonen dat de auto van jou is: kentekenbewijs en legitimatie mee.',
      ['2. Dealer: op kenteken + chassisnummer', 'De dealer mag dat opzoeken — wij niet', 'Alleen een kenteken = nog geen sleutelcode', 'Eigendom aantonen: kentekenbewijs + legitimatie'], V.dealer()),
    seg(12, 'En de derde route: je hebt helemaal geen code nodig. Kom langs bij een van onze partners — in Amsterdam, Utrecht, Den Haag, Rotterdam, Leiden, Alkmaar, Apeldoorn, Arnhem, Breda of Tilburg — dan kopiëren we je bestaande sleutel. Of stuur ons je sleutelblad op, dan kopiëren we het blad.',
      ['3. Geen code nodig: wij kopiëren je sleutel', 'Amsterdam · Utrecht · Den Haag · Rotterdam · Leiden · Alkmaar · Apeldoorn · Arnhem · Breda · Tilburg'], V.rows(['Amsterdam · Utrecht · Den Haag', 'Rotterdam · Leiden', 'Alkmaar · Apeldoorn · Arnhem', 'Breda · Tilburg'], 0.9)),
    seg(11, 'Nog één ding, want hier gaat het vaak mis. Met de code frezen wij het blad van je sleutel. Daarmee open je het portier — maar je auto start er nog niet mee. De chip in de sleutel moet eerst aan jouw auto worden ingeleerd, en dat gebeurt áltijd bij de auto zelf. Frezen en inleren zijn twee aparte stappen. Hoe dat inleren werkt, leggen we uit in een aparte video.',
      ['Frezen ≠ werkende sleutel', 'Frezen opent het portier · inleren laat hem starten'], V.pair('Frezen', 'opent het portier', 'Inleren', 'laat hem starten')),
  ] },
  { n: 3, slug: 'video-3-inleren', title: 'Autosleutel inleren of programmeren: wanneer is het nodig?', segs: [
    seg(10, 'Je hebt een nieuwe sleutel gekocht en hij doet niets. Dat is geen defect. Een nieuwe sleutel is leeg: hij moet nog aan jouw auto gekoppeld worden. Dat noemen we inleren, of programmeren.',
      ['Nieuwe sleutel doet niets?', 'Inleren = sleutel koppelen aan jouw auto'], V.car()),
    seg(16, 'In je sleutel zitten twee dingen die iets moeten weten. De afstandsbediening — de knoppen voor openen en sluiten — en de transponder, de chip die ervoor zorgt dat de auto start. Die twee worden niet altijd op dezelfde manier ingeleerd. Het komt dus voor dat je deuren wel opengaan, maar de motor niet aanslaat.',
      ['2 delen: afstandsbediening + transponder'], V.pair('Afstandsbediening', 'openen en sluiten', 'Transponder', 'de auto start')),
    seg(14, 'Heb je het nodig? Alleen batterij vervangen: nee. Alleen de behuizing vervangen en je oude printplaat en chip overzetten: ook nee, want de elektronica blijft dezelfde. Een compleet nieuwe sleutel, of een nieuwe chip: dan wel, altijd.',
      ['Batterij wisselen → niet nodig', 'Behuizing wisselen, chip overzetten → niet nodig', 'Nieuwe sleutel of nieuwe chip → altijd nodig'], V.coin()),
    seg(14, 'Hoe het gaat. Bij een deel van de modellen kun je het zelf, met een vaste handeling met je bestaande sleutels — staat dat voor jouw auto zo, dan zeggen we dat gewoon. Bij de meeste moderne auto\'s is er apparatuur nodig. Dan komt onze monteur naar je toe voor honderdnegenenveertig euro. Of neem na je bestelling contact met ons op, dan zoeken we een partner bij jou in de buurt.',
      ['Inleren: monteur aan huis €149 · of een partner in de buurt'], V.photo('tools.webp')),
    seg(10, 'Belangrijk: om een sleutel in te leren moet je kunnen aantonen dat de auto van jou is. En wie nog maar één werkende sleutel heeft, kan dat vaak eenvoudiger laten doen dan wie er geen meer heeft. Niet uitstellen dus.',
      ['Eigendom aantonen is verplicht'], V.id()),
  ] },
  { n: 1, slug: 'video-1-welke-sleutel', title: 'Welke autosleutel heb ik? Zo bepaal je het in 30 seconden', segs: [
    seg(6, 'Voordat je een autosleutel bestelt, moet je weten welke je hebt. Er zijn er vier soorten, en het kost je dertig seconden om te bepalen welke bij jou in de hand ligt.',
      ['Welke sleutel heb ik?'], V.key()),
    seg(12, 'Eerste vraag: hoeveel knoppen? Twee, drie, of vier? Tel ze echt — een sleutel met drie knoppen past niet op een auto die er twee verwacht, ook niet als hij er precies zo uitziet.',
      ['1. Hoeveel knoppen?'], V.count()),
    seg(14, 'Tweede vraag: hoe zit het blad? Klapt het blad uit als je op een knopje drukt? Dan heb je een klapsleutel. Zit het blad vast aan de behuizing? Dan is het een vaste sleutel. En heb je helemaal geen blad maar een pasje of een kastje dat je in je zak houdt? Dan heb je een smart key, en start je de auto met een startknop.',
      ['2. Klapsleutel, vaste sleutel of smart key?'], V.rows(['Klapsleutel', 'Vaste sleutel', 'Smart key'], 4)),
    seg(12, 'Derde vraag: de chip. In vrijwel elke sleutel van na het jaar 2000 zit een transponder. Die chip zorgt ervoor dat de auto weet dat jouw sleutel bij jouw auto hoort. Zonder de juiste chip opent de sleutel misschien wel de deur, maar start de auto niet.',
      ['3. Chip = transponder'], V.key('Transponder')),
    seg(12, 'En dan de frequentie: meestal 433 megahertz, soms 315. Die staat niet op de sleutel, maar wel in onze specificaties. Bij elke sleutel in onze shop vind je het aantal knoppen, de frequentie, het chiptype en het bladtype.',
      ['Frequentie: 433 of 315 MHz', 'Knoppen · frequentie · chip · blad — bij elk product'], V.rows(['Knoppen', 'Frequentie', 'Chip', 'Blad'], 0.8)),
    seg(12, 'Kom je er niet uit? Stuur ons een foto van beide kanten van je sleutel plus je kenteken. Dan zoeken we het voor je op. Een foto van je sleutel is trouwens niet genoeg om er een sleutelcode uit te halen — daarover gaat een andere video.',
      ['Twijfel? Foto + kenteken naar ons'], V.id()),
  ] },
  { n: 2, slug: 'video-2-sleutel-kwijt', title: 'Autosleutel kwijt? Dit zijn je stappen, en wat het kost', segs: [
    seg(8, 'Je sleutel is kwijt. Voordat je iets besluit: controleer eerst of je nog een tweede sleutel hebt die werkt. Dat bepaalt namelijk alles wat hierna komt.',
      ['Sleutel kwijt?', 'Eerst: heb je nog een werkende sleutel?'], V.icon('ask')),
    seg(14, 'Heb je nog een werkende sleutel? Dan is dit vooral ongemak. We maken een nieuwe sleutel bij, leren die in, en je bent weer op twee sleutels. Heb je géén werkende sleutel meer? Dan staat je auto stil en moet de nieuwe sleutel ter plaatse ingeleerd worden — daar hebben we een monteur voor die naar je toe komt.',
      ['Ja → nieuwe sleutel bijmaken', 'Nee → monteur aan huis, €149'], V.drive()),
    seg(14, 'Wat je bij de hand wil hebben: je kenteken, het bouwjaar, en als je die hebt de sleutelcode of de beveiligingskaart. En je moet kunnen aantonen dat de auto van jou is — denk aan je kentekenbewijs en je legitimatie. Dat is geen pesterij: zonder die controle zou iedereen een sleutel voor jouw auto kunnen laten maken.',
      ['Meenemen: kenteken · bouwjaar · sleutelcode of beveiligingskaart', 'Eigendom aantonen: kentekenbewijs + legitimatie'], V.id()),
    seg(14, 'Dan de kosten. Een sleutelbehuizing is het goedkoopst. Een complete sleutel met chip zit daarboven. Het blad laten frezen kost negentien vijfennegentig. Een sleutel laten overzetten of inleren kost negenentwintig vijfennegentig. En moet de monteur naar je toe komen om de sleutel ter plaatse te programmeren, dan is dat honderdnegenenveertig euro. Die prijzen staan op de site — je hoeft er niet naar te bellen.',
      ['Frezen €19,95 · Overzetten €29,95 · Monteur aan huis €149'], V.prices([['Frezen', '€19,95'], ['Overzetten', '€29,95'], ['Monteur aan huis', '€149']])),
    seg(14, 'Nog één ding over die tweede sleutel. Als je nu nog één sleutel hebt, is dit het moment om er een tweede bij te laten maken. Zolang je er twee hebt, is een verloren sleutel een ongemak. Met één sleutel over wordt het meteen een sleepwagen.',
      ['Waarom je nú een tweede sleutel wil'], V.key()),
    seg(8, 'Levering is drie tot vijf werkdagen. Dus als je nog kunt rijden: niet wachten tot je niet meer kunt rijden.',
      ['Levering 3–5 werkdagen'], V.cal()),
  ] },
  { n: 4, slug: 'video-4-behuizing', title: 'Sleutelbehuizing zelf vervangen: printplaat en chip overzetten', segs: [
    seg(10, 'Je sleutel werkt nog prima, maar de behuizing is gebroken, de knoppen zijn doorgesleten of de rubberlaag laat los. Dan hoef je geen nieuwe sleutel. Je hebt alleen een nieuw jasje nodig.',
      ['Behuizing kapot, sleutel nog goed?'], V.key()),
    seg(12, 'Het idee is simpel: de elektronica blijft dezelfde. Je haalt de printplaat en de transponder uit de oude behuizing en zet ze over in de nieuwe. Omdat de chip hetzelfde blijft, hoeft er niets ingeleerd te worden. De auto merkt er niets van.',
      ['Elektronica blijft hetzelfde → niets inleren'], V.pair('Printplaat', 'gaat mee', 'Transponder', 'gaat mee')),
    seg(16, 'Kun je dat zelf? Meestal wel. Je hebt een kleine kruiskop- of torxschroevendraaier nodig, soms een plat plastic hulpstuk om de helften los te wippen, en een rustige tafel met licht. Leg de oude behuizing open naast de nieuwe, zodat je de printplaat er precies zo in legt als hij eruit kwam. Maak een foto vóórdat je iets losmaakt — dat is je naslagwerk.',
      ['Nodig: kleine schroevendraaier (kruiskop/torx)', 'Maak eerst een foto'], V.photo('bench.webp')),
    seg(14, 'Twee dingen waar het misgaat. Eén: het sleutelblad. Dat moet in de nieuwe behuizing passen én op jouw slot gefreesd worden. Een ongefreesd blad gaat niet in het slot. Wij frezen het voor negentien vijfennegentig — stuur het dan mee in je bestelling. Twee: vergeet de transponder niet. Dat is een los klein blokje dat soms in het blad zelf of in een houdertje zit. Blijft hij in de oude behuizing achter, dan start je auto niet.',
      ['Let op 1: blad moet gefreesd worden — €19,95', 'Let op 2: vergeet de transponder niet'], V.blade()),
    seg(12, 'En nu de behuizing toch open is: zet er meteen een nieuwe batterij in. Die zit er vaak al jaren in, en je wil de sleutel niet volgend jaar weer openmaken. Wil je het niet zelf doen? Dan zetten wij hem voor je over voor negenentwintig vijfennegentig.',
      ['Nu toch open: nieuwe batterij erin', 'Laten doen? Overzetten €29,95'], V.coin()),
  ] },
  { n: 6, slug: 'video-6-levertijd', title: 'Levertijd en verzendkosten: 3–5 werkdagen, €4,99, gratis vanaf €49,99', segs: [
    seg(10, 'Twee vragen die we het vaakst krijgen: wanneer heb ik hem, en wat kost de verzending. Hier het eerlijke antwoord, zonder kleine lettertjes.',
      ['De twee vragen die we het vaakst krijgen'], V.parcel()),
    seg(12, 'Levering is drie tot vijf werkdagen. Wij verzenden niet dezelfde dag. Dat is een keuze: we controleren eerst of de sleutel die je koos klopt met het type, de frequentie en de chip van jouw auto. Dat kost een dag, en voorkomt dat je een sleutel in huis hebt die niet past.',
      ['Levering: 3–5 werkdagen', 'Wij verzenden niet dezelfde dag', 'Eerst controleren: type · frequentie · chip'], V.cal()),
    seg(12, 'Verzending kost vier euro negenennegentig. Vanaf negenenveertig euro negenennegentig verzenden we gratis. En dat is meestal makkelijker dan het klinkt: een behuizing plus het frezen van het blad zit er al over, net als een reservesleutel met inleren.',
      ['Verzending €4,99', 'Gratis vanaf €49,99'], V.prices([['Verzending', '€4,99'], ['Vanaf €49,99', 'gratis']])),
    seg(12, 'Verder: je hebt veertien dagen bedenktijd, en op onze producten zit twaalf maanden garantie. Let op één ding — een sleutel die op jouw slot gefreesd is of al op jouw auto ingeleerd is, is maatwerk en gaat niet terug. Dat zeggen we liever nu dan achteraf.',
      ['14 dagen bedenktijd · 12 maanden garantie', 'Gefreesd of ingeleerd = maatwerk, geen retour'], V.icon('shield')),
    seg(10, 'Moet het sneller dan drie tot vijf werkdagen, bijvoorbeeld omdat je auto stilstaat? Dan is de monteur aan huis de route, voor honderdnegenenveertig euro. Bel of mail ons dan, dan kijken we wat er kan.',
      ['Auto staat stil? Monteur aan huis €149'], V.drive()),
  ] },
  /* Replaces the "sleutel kwijt" video: the owner wants repair explained first (2026-11-10). Repair costs 49 euro. */
  { n: 7, slug: 'video-7-sleutel-kapot', title: 'Autosleutel kapot? Wij repareren hem voor €49', segs: [
    seg(12, 'Je sleutel doet het niet meer goed: een knop reageert niet, de behuizing is gebroken of het blad klapt niet meer uit. Dan hoef je niet meteen een nieuwe sleutel te kopen. In veel gevallen kunnen wij hem repareren.',
      ['Autosleutel kapot?', 'In veel gevallen te repareren'], V.key()),
    seg(14, 'Wat we het vaakst zien: knoppen die niet meer reageren, een gebroken of versleten behuizing, een klapmechanisme dat los zit, en een lege batterij. Dat zijn onderdelen die wij vervangen, terwijl jouw eigen elektronica en chip blijven zitten.',
      ['Wat wij repareren', 'Knoppen · behuizing · klapmechanisme · batterij'], V.rows(['Knoppen', 'Behuizing', 'Klapmechanisme', 'Batterij'], 1.5)),
    seg(10, 'En dat is het grote voordeel. Omdat jouw eigen chip in de sleutel blijft, hoeft er niets ingeleerd te worden. De auto start gewoon weer met dezelfde sleutel.',
      ['Eigen chip blijft → niets inleren'], V.car()),
    seg(12, 'Zo werkt het. Je stuurt je kapotte sleutel naar ons op, of je komt langs. Wij repareren hem en sturen hem naar je terug. Een reparatie kost negenenveertig euro.',
      ['Opsturen of langskomen', 'Reparatie €49'], V.prices([['Reparatie', '€49']])),
    seg(9, 'Let op één ding: stuur je je enige sleutel op, dan kun je in de tussentijd niet rijden. Plan het dus op een moment dat je de auto even niet nodig hebt.',
      ['Enige sleutel? Plan het goed'], V.icon('warn')),
    seg(9, 'En ben je álle sleutels kwijt? Dat is een ander verhaal: dat is duurder en vraagt maatwerk. Neem dan eerst contact met ons op.',
      ['Alle sleutels kwijt?', 'Duurder en maatwerk — neem eerst contact op'], V.icon('ask')),
  ] },
];

const css = ({ W, H, vert }) => `
:root{--ink:#0f172a;--sec:#334155;--muted:#475569;--accent:#b93c20;--dark:#9a3119;--ground:#f8fafc;--ok:#15803d}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:var(--ground)}
#root{position:relative;width:${W}px;height:${H}px;background:var(--ground);color:var(--ink);font-family:'IBM Plex Sans',Arial,sans-serif;overflow:hidden}
.top{position:absolute;left:0;right:0;top:0;height:${vert ? 130 : 100}px;display:flex;align-items:center;justify-content:space-between;padding:0 ${vert ? 60 : 96}px;z-index:3;background:#fff;border-bottom:2px solid #e2e8f0}
.top img{height:${vert ? 66 : 54}px}
.draft{font-size:${vert ? 30 : 26}px;font-weight:700;color:#fff;background:var(--accent);padding:8px 16px;border-radius:4px}
#bar{position:absolute;left:0;bottom:0;width:100%;height:12px;background:var(--accent);transform-origin:left center;z-index:4}
.scene{position:absolute;inset:0;background:var(--ground)}
.vis{position:absolute;display:flex;align-items:center;justify-content:center;${vert ? 'left:60px;right:60px;top:170px;height:620px' : 'left:96px;top:150px;width:780px;height:820px'}}
.copy{position:absolute;${vert ? 'left:60px;right:60px;top:830px' : 'left:960px;right:96px;top:150px;height:820px;display:flex;flex-direction:column;justify-content:center'}}
h2{font-family:'IBM Plex Serif',Georgia,serif;font-size:${vert ? 68 : 66}px;line-height:1.12;font-weight:600}
.copy p{font-size:${vert ? 44 : 42}px;line-height:1.28;color:var(--sec);margin-top:26px;padding-left:22px;border-left:6px solid var(--accent)}
.cap{position:absolute;left:60px;right:60px;bottom:120px;z-index:5;display:flex;justify-content:center}
.cap span{background:var(--ink);color:#fff;font-size:46px;line-height:1.25;font-weight:600;padding:16px 26px;border-radius:4px;text-align:center}
.wide{width:100%}.tall{height:100%}
.stack{display:flex;flex-direction:column;align-items:center;gap:36px;width:100%}
.plate{display:flex;align-items:stretch;height:170px;border:7px solid var(--ink);border-radius:4px;background:#ffcb05;overflow:hidden}
.plate .nl{background:#1d4ed8;color:#fff;width:74px;display:flex;align-items:flex-end;justify-content:center;font-size:32px;font-weight:700;padding-bottom:14px}
.plate b{display:flex;align-items:center;padding:0 36px;font-size:92px;letter-spacing:3px}
.plate.small{height:120px}.plate.small .nl{width:56px;font-size:26px}.plate.small b{font-size:62px;padding:0 24px}
.rows,.who{width:100%;display:flex;flex-direction:column;gap:18px}
.row{display:flex;align-items:center;gap:22px;border:3px solid #cbd5e1;border-radius:4px;background:#fff;padding:20px 26px;font-size:46px;font-weight:600}
.row em{width:58px;height:58px;border-radius:4px;background:#ecfdf3;color:var(--ok);display:flex;flex:none}
.row.no em{background:#fbeae6;color:var(--accent)}
.row em svg{width:100%;height:100%;padding:10px;fill:none;stroke:currentColor;stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round}
.row.price{justify-content:space-between}.row.price b{color:var(--accent);font-size:54px}
.pair{width:100%;display:flex;flex-direction:column;gap:24px}
.box{background:#fff;border:3px solid #cbd5e1;border-left:14px solid var(--ink);border-radius:4px;padding:34px 36px}
.box.alt{border-left-color:var(--accent)}
.box b{display:block;font-size:60px}.box span{font-size:44px;color:var(--muted)}
.fobs{display:flex;gap:30px;align-items:flex-end}
.fob{display:flex;flex-direction:column;align-items:center;gap:18px}
.fob div{width:190px;background:var(--ink);border-radius:4px;padding:26px 0;display:flex;flex-direction:column;align-items:center;gap:20px}
.fob i{width:92px;height:62px;background:#94a3b8;border-radius:4px}
.fob b{font-size:74px;color:var(--accent)}
.cal{display:flex;gap:14px;width:100%}
.day{flex:1;background:#fff;border:3px solid #cbd5e1;border-radius:4px;padding:26px 0;text-align:center}
.day span{display:block;font-size:26px;color:var(--muted)}.day b{font-size:92px}
.day.hit{background:var(--accent);border-color:var(--accent);color:#fff}.day.hit span{color:#fff}
.keywrap{position:relative;height:100%;display:flex;align-items:center;justify-content:center}
.keywrap img{height:${vert ? 580 : 720}px}
.ring{position:absolute;left:50%;top:18%;width:180px;height:180px;margin-left:-90px;border:10px solid var(--accent);border-radius:50%}
.lab{position:absolute;right:-30px;top:6%;background:var(--ink);color:#fff;font-size:40px;font-weight:600;padding:10px 20px;border-radius:4px}
.photo{width:100%;height:100%;border-radius:4px;overflow:hidden}
.photo img{width:100%;height:100%;object-fit:cover}
.seal{width:380px;height:380px;border-radius:4px;display:flex;align-items:center;justify-content:center;background:#ecfdf3;color:var(--ok)}
.seal svg{width:230px;height:230px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.seal.no,.seal.warn,.seal.ask{background:#fbeae6;color:var(--accent)}
.seal b{font-size:260px;line-height:1;font-family:'IBM Plex Serif',Georgia,serif}
.road{position:relative;width:100%;display:flex;justify-content:center;padding-bottom:30px;overflow:hidden}
.road .van{width:90%}
.road i{position:absolute;left:0;right:0;bottom:12px;height:10px;background:#cbd5e1}
.link{display:flex;align-items:center;gap:6px;width:100%}
.link .van{width:56%;flex:none}.link img{height:300px;flex:none}
.waves{display:flex;gap:10px;flex:1;justify-content:center}
.waves u{width:12px;height:90px;background:var(--accent);border-radius:4px}.waves u:nth-child(2){height:140px}
.coin{width:400px;height:400px;border-radius:50%;background:#cbd5e1;border:14px solid #94a3b8;display:flex;flex-direction:column;align-items:center;justify-content:center}
.coin b{font-size:72px}.coin span{font-size:46px;color:var(--muted)}
.idcard{position:relative;width:540px;height:310px;border:6px solid var(--ink);border-radius:4px;background:#fff;padding:40px 40px 40px 220px;display:flex;flex-direction:column;gap:24px;justify-content:center}
.idcard i{position:absolute;left:40px;top:55px;width:140px;height:190px;background:#94a3b8;border-radius:4px}
.idcard span{display:block;height:20px;background:#94a3b8;border-radius:4px}
.pkg{width:420px}
`;

const ffprobe = join(here, '.tools', 'bin', 'ffprobe');
const audioLen = (file) => Number(execFileSync(ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString());

let client;
async function speak(text, file) {
  client ??= new ElevenLabsClient();
  const audio = await client.textToSpeech.convert(VOICE, { text, modelId: 'eleven_v4', languageCode: 'nl' });
  writeFileSync(file, Buffer.from(await new Response(audio).arrayBuffer()));
}

/* Splits a voice-over line into caption chunks and spreads them over the speech. */
function captions(text, start, len) {
  const chunks = [];
  let cur = '';
  /* A caption never runs across a sentence end. */
  for (const sentence of text.split(/(?<=[.?!:])\s+/)) {
    for (const w of sentence.split(/\s+/)) {
      if (cur && (cur + ' ' + w).length > 40) { chunks.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w;
    }
    if (cur) chunks.push(cur);
    cur = '';
  }
  const total = chunks.reduce((n, c) => n + c.length, 0);
  let t = start;
  return chunks.map((c) => { const d = (len * c.length) / total; const out = { t, d, c }; t += d; return out; });
}

const stamp = (s) => {
  const ms = Math.round(s * 1000);
  const p = (n, l = 2) => String(n).padStart(l, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
const r2 = (n) => Math.round(n * 100) / 100;

function page(video, F, timed, voiced) {
  let html = '';
  let js = '';
  let total = 0;
  for (const [i, s] of timed.entries()) {
    const id = `#s${i}`;
    const [h, ...rest] = s.cards;
    html += `<section class="scene clip" id="s${i}" data-start="${s.t}" data-duration="${s.d}"><div class="vis">${s.v.html}</div><div class="copy"><h2>${h}</h2>${rest.map((x) => `<p>${x}</p>`).join('')}</div></section>`;
    js += s.v.anim(id, s.t, s.d);
    js += `tl.fromTo("${id} h2",{y:34,opacity:0},{y:0,opacity:1,duration:.4,ease:"power3.out"},${r2(s.t + 0.1)});`;
    /* Later lines arrive spread over the beat, roughly when the voice reaches them. */
    rest.forEach((_, k) => { js += `tl.fromTo("${id} .copy p:nth-of-type(${k + 1})",{y:30,opacity:0},{y:0,opacity:1,duration:.4,ease:"power3.out"},${r2(s.t + ((k + 1) * s.d) / (rest.length + 1.5))});`; });
    if (voiced) html += `<audio class="clip" data-start="${s.t}" data-duration="${s.len}" src="assets/vo-${i}.mp3"></audio>`;
    if (F.vert) for (const c of s.caps) html += `<div class="cap clip" data-start="${r2(c.t)}" data-duration="${r2(c.d)}"><span>${c.c}</span></div>`;
    total = s.t + s.d;
  }
  total = r2(total);
  return `<!doctype html>
<html lang="nl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=${F.W}, height=${F.H}">
<title>${video.title}</title>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600;700&family=IBM+Plex+Serif:wght@600&display=swap" rel="stylesheet">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>${css(F)}</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="${F.W}" data-height="${F.H}">
<div class="top"><img src="assets/logo.webp" alt="Autosleutel24">${voiced ? '' : '<span class="draft">CONCEPT · nog zonder stem</span>'}</div>
${html}
<div id="bar"></div>
</div>
<script>
const tl=gsap.timeline({paused:true});
tl.fromTo("#bar",{scaleX:0},{scaleX:1,duration:${total},ease:"none"},0);
${js}
window.__timelines=window.__timelines||{};
window.__timelines["main"]=tl;
tl.seek(0);
</script>
</body>
</html>
`;
}

/* films.mjs reads the script from here, so the spoken text has one source. */
export { VIDEOS };
if (process.argv[1] === fileURLToPath(import.meta.url)) {
const only = process.argv[2];
rmSync(join(here, 'clips-advies'), { recursive: true, force: true });
mkdirSync(join(here, 'srt'), { recursive: true });
const canSpeak = Boolean(KEY && VOICE);
if (!canSpeak) console.log(`GEEN STEM: ${KEY ? '' : 'ELEVENLABS_API_KEY '}${VOICE ? '' : 'ELEVENLABS_VOICE_ID '}ontbreekt. Concept zonder geluid.`);

for (const video of VIDEOS) {
  if (only && !video.slug.includes(only)) continue;
  const adir = join(here, 'audio', video.slug);
  const files = video.segs.map((_, i) => join(adir, `${i}.mp3`));
  if (canSpeak) {
    mkdirSync(adir, { recursive: true });
    for (const [i, s] of video.segs.entries()) if (!existsSync(files[i])) await speak(s.vo, files[i]);
  }
  const voiced = files.every((f) => existsSync(f));
  let t = 0;
  const timed = video.segs.map((s, i) => {
    /* A beat is as long as its recording plus a breath. */
    /* The script's timecodes are tighter than its own 2.4 words per second, so a silent concept is paced on the word count. */
    const len = voiced ? r2(audioLen(files[i])) : r2(s.vo.split(/\s+/).length / 2.4);
    const d = r2(len + 0.45);
    const out = { ...s, t: r2(t), d, len, caps: captions(s.vo, t + 0.05, len) };
    t += d;
    return out;
  });
  writeFileSync(join(here, 'srt', `${video.slug}.srt`), timed.flatMap((s) => s.caps).map((c, i) => `${i + 1}\n${stamp(c.t)} --> ${stamp(c.t + c.d)}\n${c.c}\n`).join('\n'));
  for (const F of FORMATS) {
    const dir = join(here, 'clips-advies', `${video.slug}-${F.tag}`);
    mkdirSync(join(dir, 'assets'), { recursive: true });
    for (const [name, src] of Object.entries(ASSETS)) cpSync(join(shop, src), join(dir, 'assets', name));
    if (voiced) files.forEach((f, i) => cpSync(f, join(dir, 'assets', `vo-${i}.mp3`)));
    writeFileSync(join(dir, 'index.html'), page(video, F, timed, voiced));
    writeFileSync(join(dir, 'hyperframes.json'), JSON.stringify({ paths: { assets: 'assets' } }, null, 2));
    writeFileSync(join(dir, 'meta.json'), JSON.stringify({ id: `${video.slug}-${F.tag}`, name: video.title }, null, 2));
  }
  console.log(video.slug, `${r2(t)}s`, voiced ? 'met stem' : 'CONCEPT zonder stem');
}
}
