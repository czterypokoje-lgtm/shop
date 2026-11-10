/*
 * Builds the ten explainer videos for the key page as HyperFrames projects.
 * Every claim on screen comes from text the shop already publishes
 * (src/lib/answers.ts, src/lib/email.ts, src/content/*). Do not add a promise
 * here that the office has not confirmed.
 *
 *   node generate.mjs   -> clips/<slug>/index.html
 *   ./render.sh         -> renders/<slug>.mp4
 */
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const shop = join(here, '..', '..');
const W = 1080;
const H = 1350;

const ASSETS = {
  'logo.webp': 'public/images/logo/autosleutel24-logo-slotenmaker-utrecht.webp',
  'key.webp': 'public/images/products/p-0a3725ae2132.webp',
  'berkan.webp': 'public/images/team/berkan-acarol-autosleutelspecialist-utrecht.webp',
  'bench.webp': 'public/images/seo/autosleutels-repareren-werkplaats-utrecht.webp',
  'tools.webp': 'public/images/diensten/autosleutel-specialist-uitrusting-utrecht-4.webp',
  'ideal.svg': 'public/images/logos/ideal.svg',
  'visa.svg': 'public/images/logos/visa.svg',
  'mastercard.svg': 'public/images/logos/mastercard.svg',
  'paypal.svg': 'public/images/logos/paypal.svg',
  'bancontact.svg': 'public/images/logos/bancontact.svg',
};

const tick = '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const cross = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';

const van = `<svg class="van" viewBox="0 0 640 300"><path d="M30 60q0-30 30-30h330q24 0 40 18l80 92h60q40 0 40 40v60H30z" fill="#ea520c"/><path d="M395 58h24l66 78H395z" fill="#dbeafe"/><rect x="60" y="70" width="290" height="20" rx="10" fill="#fff" opacity=".35"/><rect x="30" y="196" width="580" height="44" fill="#c2410c"/><circle cx="150" cy="240" r="48" fill="#0f172a"/><circle cx="150" cy="240" r="20" fill="#cbd5e1"/><circle cx="490" cy="240" r="48" fill="#0f172a"/><circle cx="490" cy="240" r="20" fill="#cbd5e1"/></svg>`;

/* Each visual returns markup and the animation that plays from time t. */
const V = {
  plate: () => ({
    html: `<div class="plate"><span class="nl">NL</span><b>${[...'XX-123-X'].map((c) => `<i>${c}</i>`).join('')}</b></div>`,
    anim: (s, t) => `tl.fromTo("${s} .plate",{y:50,opacity:0},{y:0,opacity:1,duration:.4,ease:"power3.out"},${t});tl.fromTo("${s} .plate i",{opacity:0},{opacity:1,duration:.05,stagger:.14},${t + 0.5});`,
  }),
  rows: (items) => ({
    html: `<div class="rows">${items.map((x) => `<div class="row"><em>${tick}</em><span>${x}</span></div>`).join('')}</div>`,
    anim: (s, t) => `tl.fromTo("${s} .row",{x:-50,opacity:0},{x:0,opacity:1,duration:.4,stagger:.5,ease:"power3.out"},${t + 0.2});`,
  }),
  sum: () => ({
    html: `<div class="sum"><span>Sleutel</span><b>+</b><span>Service</span><b>=</b><span class="tot">Totaal</span></div>`,
    anim: (s, t) => `tl.fromTo("${s} .sum > *",{scale:.7,opacity:0},{scale:1,opacity:1,duration:.35,stagger:.3,ease:"back.out(1.6)"},${t + 0.2});`,
  }),
  pay: () => ({
    html: `<div class="pay">${['ideal', 'visa', 'mastercard', 'paypal', 'bancontact'].map((x) => `<span><img src="assets/${x}.svg" alt=""></span>`).join('')}</div>`,
    anim: (s, t) => `tl.fromTo("${s} .pay span",{y:40,opacity:0},{y:0,opacity:1,duration:.35,stagger:.16,ease:"power3.out"},${t + 0.2});`,
  }),
  key: (label) => ({
    html: `<div class="keywrap"><img src="assets/key.webp" alt=""><span class="ring"></span>${label ? `<span class="lab">${label}</span>` : ''}</div>`,
    anim: (s, t) => `tl.fromTo("${s} .keywrap img",{scale:.8,opacity:0},{scale:1,opacity:1,duration:.5,ease:"power3.out"},${t});tl.fromTo("${s} .ring",{scale:.5,opacity:0},{scale:1.25,opacity:.9,duration:.9,repeat:2,ease:"power1.out"},${t + 0.7});${label ? `tl.fromTo("${s} .lab",{opacity:0,y:20},{opacity:1,y:0,duration:.35},${t + 0.9});` : ''}`,
  }),
  blade: () => ({
    html: `<svg class="blade" viewBox="0 0 900 300"><rect x="0" y="90" width="210" height="120" rx="20" fill="#0f172a"/><rect x="210" y="115" width="640" height="70" fill="#cbd5e1"/><path d="M850 115l40 35-40 35z" fill="#cbd5e1"/><g class="cuts" fill="#fff"><path d="M300 115l30 36 30-36z"/><path d="M420 115l24 24 24-24z"/><path d="M520 115l34 42 34-42z"/><path d="M650 115l24 26 24-26z"/><path d="M750 115l30 34 30-34z"/></g><circle class="cutter" cx="300" cy="84" r="34" fill="#ea520c"/></svg>`,
    anim: (s, t) => `tl.fromTo("${s} .blade",{opacity:0},{opacity:1,duration:.3},${t});tl.fromTo("${s} .cuts path",{opacity:0},{opacity:1,duration:.1,stagger:.5},${t + 0.6});tl.fromTo("${s} .cutter",{x:0},{x:480,duration:2.5,ease:"none"},${t + 0.5});`,
  }),
  car: () => ({
    html: `<div class="link">${van}<span class="waves"><u></u><u></u><u></u></span><img src="assets/key.webp" alt=""></div>`,
    anim: (s, t) => `tl.fromTo("${s} .link",{opacity:0},{opacity:1,duration:.4},${t});tl.fromTo("${s} .waves u",{opacity:.1},{opacity:1,duration:.3,stagger:.2,repeat:3,yoyo:true},${t + 0.5});`,
  }),
  photo: (file) => ({
    html: `<div class="photo"><img src="assets/${file}" alt=""></div>`,
    anim: (s, t, d) => `tl.fromTo("${s} .photo img",{scale:1},{scale:1.08,duration:${d},ease:"none"},${t});`,
  }),
  icon: (kind) => ({
    html: `<div class="seal ${kind}">${{ ok: tick, no: cross, warn: '<b>!</b>', phone: '<svg viewBox="0 0 24 24"><path d="M5 4h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>', chat: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>', shield: '<svg viewBox="0 0 24 24"><path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6z"/><path d="m9 12 2 2 4-4"/></svg>' }[kind]}</div>`,
    anim: (s, t) => `tl.fromTo("${s} .seal",{scale:.5,opacity:0},{scale:1,opacity:1,duration:.45,ease:"back.out(1.7)"},${t + 0.1});`,
  }),
  drive: () => ({
    html: `<div class="road">${van}<i></i></div>`,
    anim: (s, t) => `tl.fromTo("${s} .van",{x:-800},{x:0,duration:1.6,ease:"power2.out"},${t + 0.1});`,
  }),
  mail: () => ({
    html: `<svg class="mail" viewBox="0 0 520 340"><rect x="6" y="6" width="508" height="328" rx="28" fill="#fff4ef" stroke="#c2410c" stroke-width="10"/><path d="M12 30l248 170L508 30" fill="none" stroke="#c2410c" stroke-width="10"/></svg>`,
    anim: (s, t) => `tl.fromTo("${s} .mail",{y:60,opacity:0},{y:0,opacity:1,duration:.5,ease:"power3.out"},${t + 0.1});`,
  }),
  parcel: (dir) => ({
    html: `<div class="lane"><svg class="box" viewBox="0 0 300 280"><path d="M20 80 150 20l130 60v130l-130 60-130-60z" fill="#d9a066"/><path d="M20 80l130 60 130-60M150 140v130" fill="none" stroke="#8a5a2b" stroke-width="8"/></svg></div>`,
    anim: (s, t) => `tl.fromTo("${s} .box",{x:${dir === 'in' ? 520 : -520}},{x:0,duration:1.4,ease:"power2.out"},${t + 0.1});`,
  }),
  board: () => ({
    html: `<svg class="board" viewBox="0 0 760 420"><rect width="760" height="420" rx="30" fill="#14532d"/><g stroke="#4ade80" stroke-width="5" fill="none"><path d="M40 90h170v90h120"/><path d="M40 330h130v-70h210"/><path d="M720 90H560v120h-90"/></g><rect x="330" y="140" width="140" height="130" rx="10" fill="#0f172a"/><rect class="hl" x="470" y="280" width="250" height="90" rx="14" fill="#fff"/><text x="595" y="340" text-anchor="middle" font-size="52" font-weight="700" fill="#0f172a">433 MHz</text></svg>`,
    anim: (s, t) => `tl.fromTo("${s} .board",{opacity:0,scale:.9},{opacity:1,scale:1,duration:.5},${t});tl.fromTo("${s} .board .hl",{opacity:.4},{opacity:1,duration:.4,repeat:5,yoyo:true},${t + 0.8});`,
  }),
  back: () => ({
    html: `<div class="fob"><div class="fobtxt"><span>Typegoedkeuring</span><b>Nummer op de achterkant</b></div></div>`,
    anim: (s, t) => `tl.fromTo("${s} .fob",{opacity:0,rotation:-6},{opacity:1,rotation:0,duration:.5,ease:"power3.out"},${t});tl.fromTo("${s} .fobtxt",{opacity:0,scale:.9},{opacity:1,scale:1,duration:.4},${t + 0.9});`,
  }),
  coin: () => ({
    html: `<div class="coin"><b>CR2032</b><span>3V</span></div>`,
    anim: (s, t) => `tl.fromTo("${s} .coin",{scale:.6,opacity:0,rotation:-20},{scale:1,opacity:1,rotation:0,duration:.5,ease:"back.out(1.5)"},${t + 0.1});`,
  }),
  id: () => ({
    html: `<div class="idrow"><div class="idcard"><i></i><span></span><span></span><span></span></div><div class="plate small"><span class="nl">NL</span><b>XX-123-X</b></div></div>`,
    anim: (s, t) => `tl.fromTo("${s} .idrow > *",{y:50,opacity:0},{y:0,opacity:1,duration:.45,stagger:.3,ease:"power3.out"},${t + 0.1});`,
  }),
};

const hook = (h) => ({ kind: 'title', h });
const end = (h, t) => ({ kind: 'end', h, t });
const step = (h, t, v) => ({ kind: 'step', h, t, v });

const CLIPS = [
  { slug: 'v1-hoe-werkt-het', scenes: [
    [3, hook('Zo bestelt u een autosleutel')],
    [6, step('1. Vul uw kenteken in', 'Wij controleren of de sleutel past.', V.plate())],
    [7, step('2. Kies wat u nodig heeft', 'Alleen de sleutel, of ook frezen, overzetten of een monteur.', V.rows(['Monteur aan huis', 'Frezen op sleutelcode', 'Elektronica overzetten', 'Alleen de sleutel']))],
    [5, step('U ziet meteen de totaalprijs', 'Sleutel plus service. Zo weet u waar u aan toe bent.', V.sum())],
    [5, step('3. Betaal veilig', 'Met iDEAL, creditcard, PayPal of Bancontact.', V.pay())],
    [4, end('Daarna weet u precies wat er gebeurt', 'Vragen? WhatsApp 06 11 75 12 31')],
  ] },
  { slug: 'v2-past-deze-sleutel', scenes: [
    [3, hook('Past deze sleutel op mijn auto?')],
    [6, step('Vul uw kenteken in', 'Wij zoeken uw auto op bij de RDW.', V.plate())],
    [6, step('Wij vergelijken uw auto en de sleutel', 'Zo kiest u niet op de gok.', V.rows(['Merk, model en bouwjaar', 'Sleutelbaard', 'Chip en frequentie']))],
    [6, step('Niet zeker? Dan zeggen wij dat eerlijk', 'Liever even controleren dan de verkeerde sleutel.', V.icon('shield'))],
    [4, end('Stuur een foto, wij kijken gratis mee', 'WhatsApp 06 11 75 12 31')],
  ] },
  { slug: 'v3-waarom-frezen', scenes: [
    [8, step('Een nieuwe sleutel is nog blanco', 'De baard wordt gefreesd, zodat hij in uw slot past.', V.blade())],
  ] },
  { slug: 'v4-wat-is-inleren', scenes: [
    [3, hook('Wat is inleren?')],
    [6, step('In de sleutel zit een chip', 'Dat heet een transponder.', V.key('Transponder'))],
    [6, step('Uw auto moet die chip leren kennen', 'Pas dan herkent de auto de nieuwe sleutel.', V.car())],
    [6, step('Dat gebeurt met diagnoseapparatuur', 'Professionele apparatuur die op de auto wordt aangesloten.', V.photo('tools.webp'))],
    [5, step('Zonder inleren werkt hij niet', 'De sleutel opent en start de auto dan niet.', V.icon('warn'))],
    [4, end('Wij kunnen het voor u doen', 'Kies Monteur aan huis')],
  ] },
  { slug: 'v5-monteur-aan-huis', scenes: [
    [3, hook('Wat doet de monteur bij u?')],
    [7, step('1. Wij bellen u', 'Binnen één werkdag, om een tijd af te spreken.', V.icon('phone'))],
    [7, step('2. De monteur komt naar uw auto', 'U hoeft de auto nergens heen te brengen.', V.drive())],
    [7, step('3. De sleutel wordt gefreesd', 'Ter plaatse, passend op uw slot.', V.blade())],
    [7, step('4. De sleutel wordt ingeleerd', 'Daarna herkent uw auto de nieuwe sleutel.', V.car())],
    [5, step('Houd dit bij de hand', 'Uw kenteken en een legitimatiebewijs. Zonder eigendomsbewijs werken wij niet aan een voertuig.', V.id())],
    [4, end('Vragen? Wij helpen u graag', 'WhatsApp 06 11 75 12 31')],
  ] },
  { slug: 'v6-oude-sleutel-opsturen', scenes: [
    [3, hook('Oude sleutel opsturen')],
    [4, step('U krijgt het adres per e-mail', 'Met een korte instructie.', V.mail())],
    [4, step('Stuur uw oude sleutel op', 'Wij zetten de elektronica over.', V.parcel('out'))],
    [4, step('Binnen twee werkdagen terug', 'Na ontvangst, verzekerd en met track & trace.', V.parcel('in'))],
  ] },
  { slug: 'v7-frequentie-en-chip', scenes: [
    [3, hook('Waar vind ik de frequentie?')],
    [6, step('Kijk op de printplaat', 'Daar staat de frequentie meestal op.', V.board())],
    [6, step('Of kijk op de achterkant', 'Bij het typegoedkeuringsnummer.', V.back())],
    [5, step('Hij moet kloppen met uw auto', 'Wijkt hij af? Dan werkt de afstandsbediening niet.', V.icon('warn'))],
  ] },
  { slug: 'v8-alle-sleutels-kwijt', scenes: [
    [3, hook('Alle sleutels kwijt?')],
    [6, step('Het is bijna altijd op te lossen', 'Meestal zonder de auto naar de dealer te slepen.', V.icon('shield'))],
    [7, step('De sleutel wordt via de auto aangeleerd', 'Daarvoor is de auto zelf nodig.', V.car())],
    [6, step('Kies Monteur aan huis', 'De monteur komt naar uw auto.', V.drive())],
    [4, step('Het kan meer tijd en geld kosten', 'Eerst moet de sleutelcode worden bepaald.', V.icon('warn'))],
    [4, end('Twijfelt u? Vraag het ons eerst', 'WhatsApp 06 11 75 12 31')],
  ] },
  { slug: 'v9-batterij-vervangen', scenes: [
    [5, step('Neem hetzelfde type batterij', 'Het type staat op de oude batterij gedrukt.', V.coin())],
    [5, step('Opnieuw inleren? Meestal niet', 'Bij de meeste auto\'s is dat na het vervangen niet nodig.', V.icon('ok'))],
  ] },
  { slug: 'v10-wat-als-het-niet-lukt', scenes: [
    [3, hook('Wat als het niet lukt?')],
    [6, step('Neem eerst contact op', 'Stuur ons een WhatsApp of bel ons.', V.icon('chat'))],
    [6, step('Ongeopend en niet gefreesd?', 'Dan heeft u 14 dagen bedenktijd.', V.icon('ok'))],
    [6, step('Gefreesd, geopend of inleren geprobeerd?', 'Dan kan de sleutel niet retour.', V.icon('no'))],
    [4, end('Wij laten u niet zitten', 'We zoeken samen de beste oplossing.')],
  ] },
];

const CSS = `
:root{--ink:#0f172a;--muted:#475569;--accent:#c2410c;--orange:#ea520c;--peach:#f8e9e2;--ok:#15803d}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:#fff}
#root{position:relative;width:${W}px;height:${H}px;background:#fff;color:var(--ink);font-family:'Inter',Arial,sans-serif;overflow:hidden}
.top{position:absolute;left:0;right:0;top:0;height:124px;display:flex;align-items:center;padding:0 56px;z-index:3;background:#fff}
.top img{height:64px}
#bar{position:absolute;left:0;bottom:0;width:100%;height:14px;background:var(--accent);transform-origin:left center;z-index:4}
.scene{position:absolute;inset:0;background:#fff}
.vis{position:absolute;left:56px;right:56px;top:140px;height:690px;display:flex;align-items:center;justify-content:center}
.copy{position:absolute;left:56px;right:56px;top:850px}
h2{font-size:76px;line-height:1.1;font-weight:700;letter-spacing:-.01em}
.copy p{font-size:46px;line-height:1.3;color:var(--muted);margin-top:22px}
.title{background:var(--accent);color:#fff;display:flex;align-items:center;padding:0 72px}
.title h2{font-size:112px;line-height:1.08}
.end{background:var(--peach);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 72px;gap:34px}
.end img.face{width:320px;height:320px;border-radius:50%;object-fit:cover;object-position:top;border:8px solid var(--accent)}
.end h2{font-size:80px}
.end p{font-size:48px;font-weight:600;color:var(--accent)}
.plate{display:flex;align-items:stretch;height:210px;border:8px solid var(--ink);border-radius:26px;background:#ffcb05;overflow:hidden}
.plate .nl{background:#1d4ed8;color:#fff;width:90px;display:flex;align-items:flex-end;justify-content:center;font-size:40px;font-weight:700;padding-bottom:18px}
.plate b{display:flex;align-items:center;padding:0 46px;font-size:112px;letter-spacing:4px}
.plate i{font-style:normal}
.plate.small{height:130px;border-width:6px}.plate.small .nl{width:60px;font-size:28px;padding-bottom:10px}.plate.small b{font-size:64px;padding:0 26px}
.rows{width:100%;display:flex;flex-direction:column;gap:22px}
.row{display:flex;align-items:center;gap:24px;border:3px solid #cbd5e1;border-radius:22px;padding:24px 28px;font-size:48px;font-weight:600}
.row em{width:62px;height:62px;border-radius:50%;background:#ecfdf3;color:var(--ok);display:flex;flex:none}
.row em svg{width:100%;height:100%;padding:12px;fill:none;stroke:currentColor;stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round}
.sum{display:flex;align-items:center;gap:16px;font-size:48px;font-weight:700}
.sum span{background:#eef2f6;border-radius:20px;padding:34px 22px}
.sum .tot{background:var(--accent);color:#fff}
.pay{display:flex;flex-wrap:wrap;justify-content:center;gap:26px}
.pay span{width:290px;height:170px;border:3px solid #e2e8f0;border-radius:22px;display:flex;align-items:center;justify-content:center;padding:32px}
.pay img{max-width:100%;max-height:100%}
.keywrap{position:relative;width:560px;height:640px;display:flex;align-items:center;justify-content:center}
.keywrap img{height:640px}
.ring{position:absolute;left:50%;top:18%;width:190px;height:190px;margin-left:-95px;border:10px solid var(--orange);border-radius:50%}
.lab{position:absolute;right:-60px;top:6%;background:var(--ink);color:#fff;font-size:40px;font-weight:600;padding:12px 22px;border-radius:14px}
.blade{width:100%}
.link{display:flex;align-items:center;gap:6px;width:100%}
.link .van{width:560px;flex:none}
.link img{height:330px;flex:none}
.waves{display:flex;gap:12px;flex:1;justify-content:center}
.waves u{width:12px;height:100px;background:var(--orange);border-radius:8px}
.waves u:nth-child(2){height:150px}
.photo{width:100%;height:100%;border-radius:28px;overflow:hidden}
.photo img{width:100%;height:100%;object-fit:cover}
.seal{width:400px;height:400px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#ecfdf3;color:var(--ok)}
.seal svg{width:230px;height:230px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.seal.no,.seal.warn{background:#fff4ef;color:var(--accent)}
.seal.warn b{font-size:270px;line-height:1}
.road{position:relative;width:100%;display:flex;justify-content:center;padding-bottom:30px}
.road .van{width:820px}
.road i{position:absolute;left:0;right:0;bottom:12px;height:12px;background:#cbd5e1;border-radius:6px}
.mail{width:640px}
.lane{width:100%;display:flex;justify-content:center;overflow:hidden}
.box{width:470px}
.board{width:100%}
.fob{width:520px;height:640px;border-radius:120px;background:var(--ink);display:flex;align-items:center;justify-content:center}
.fobtxt{background:#fff;border-radius:18px;padding:26px;text-align:center;width:430px}
.fobtxt span{display:block;font-size:40px;color:var(--muted)}
.fobtxt b{font-size:42px;line-height:1.2}
.coin{width:430px;height:430px;border-radius:50%;background:#cbd5e1;border:14px solid #94a3b8;display:flex;flex-direction:column;align-items:center;justify-content:center}
.coin b{font-size:76px}
.coin span{font-size:48px;color:var(--muted)}
.idrow{display:flex;flex-direction:column;align-items:center;gap:40px}
.idcard{position:relative;width:560px;height:330px;border:6px solid var(--ink);border-radius:26px;background:#eef2f6;padding:40px 40px 40px 230px;display:flex;flex-direction:column;gap:26px;justify-content:center}
.idcard i{position:absolute;left:40px;top:60px;width:150px;height:200px;background:#94a3b8;border-radius:12px}
.idcard span{display:block;height:22px;background:#94a3b8;border-radius:10px}
`;

function render(clip) {
  let t = 0;
  let html = '';
  let js = '';
  clip.scenes.forEach(([d, s], i) => {
    const id = `#s${i}`;
    const open = `<section class="scene clip ${s.kind === 'step' ? '' : s.kind}" id="s${i}" data-start="${t}" data-duration="${d}">`;
    if (s.kind === 'title') {
      html += `${open}<h2>${s.h}</h2></section>`;
      js += `tl.fromTo("${id} h2",{y:50,opacity:0},{y:0,opacity:1,duration:.5,ease:"power3.out"},${t + 0.1});`;
    } else if (s.kind === 'end') {
      html += `${open}<img class="face" src="assets/berkan.webp" alt=""><h2>${s.h}</h2><p>${s.t}</p></section>`;
      js += `tl.fromTo("${id} > *",{y:40,opacity:0},{y:0,opacity:1,duration:.45,stagger:.18,ease:"power3.out"},${t + 0.1});`;
    } else {
      html += `${open}<div class="vis">${s.v.html}</div><div class="copy"><h2>${s.h}</h2><p>${s.t}</p></div></section>`;
      js += s.v.anim(id, t, d);
      js += `tl.fromTo("${id} .copy > *",{y:34,opacity:0},{y:0,opacity:1,duration:.4,stagger:.16,ease:"power3.out"},${t + 0.1});`;
    }
    t += d;
  });
  return `<!doctype html>
<html lang="nl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=${W}, height=${H}">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>${CSS}</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${t}" data-width="${W}" data-height="${H}">
<div class="top" id="brand"><img src="assets/logo.webp" alt="Autosleutel24"></div>
${html}
<div id="bar"></div>
</div>
<script>
const tl=gsap.timeline({paused:true});
tl.fromTo("#bar",{scaleX:0},{scaleX:1,duration:${t},ease:"none"},0);
${js}
window.__timelines=window.__timelines||{};
window.__timelines["main"]=tl;
tl.seek(0);
</script>
</body>
</html>
`;
}

rmSync(join(here, 'clips'), { recursive: true, force: true });
for (const clip of CLIPS) {
  const dir = join(here, 'clips', clip.slug);
  mkdirSync(join(dir, 'assets'), { recursive: true });
  for (const [name, src] of Object.entries(ASSETS)) cpSync(join(shop, src), join(dir, 'assets', name));
  writeFileSync(join(dir, 'index.html'), render(clip));
  writeFileSync(join(dir, 'hyperframes.json'), JSON.stringify({ paths: { assets: 'assets' } }, null, 2));
  writeFileSync(join(dir, 'meta.json'), JSON.stringify({ id: clip.slug, name: clip.slug }, null, 2));
  console.log(clip.slug, clip.scenes.reduce((n, [d]) => n + d, 0) + 's');
}
