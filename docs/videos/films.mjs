/*
 * Videos 3, 1, 2, 4 and 6 as animated films: real photos, drawn parts and
 * motion pinned to the spoken word. Video 5 has its own file (sleutelcode.mjs).
 *
 * The script (voice-over and on-screen lines) is read from advies.mjs, so the
 * spoken text has one source. A changed line is spoken and timed again here.
 *
 *   node films.mjs [slug]   -> clips-v2/<slug>-16x9|9x16/, srt/<slug>.srt
 *   ./render-v2.sh [slug]   -> renders-v2/
 *
 * Never contradict: a kenteken is not a sleutelcode; frezen alone is not a
 * working key. No speed promises, reviews or struck-through prices.
 */
import { ElevenLabsClient } from '@elevenlabs/elevenlabs-js';
import { cpSync, existsSync, mkdirSync, openAsBlob, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VIDEOS } from './advies.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const shop = join(here, '..', '..');
if (existsSync(join(shop, '.env.local'))) process.loadEnvFile(join(shop, '.env.local'));
/* One voice for the whole series: Jerry. Same settings as advies.mjs. */
const VOICE = process.env.ELEVENLABS_VOICE_ID || 'gdTrLNuwWUaxC0z5n1j7';
const TAIL = 2.8; /* seconds of end card after the last spoken word */

const prod = (id) => `public/images/products/${id}.webp`;
const seo = (name) => `public/images/seo/${name}.webp`;
const ASSETS = {
  'logo.webp': 'public/images/logo/autosleutel24-logo-slotenmaker-utrecht.webp',
  'logo-wit.webp': 'public/images/logo/autosleutel24-logo-footer-wit-utrecht.webp',
  'flip.webp': prod('p-0a3725ae2132'), /* flip key, 3 buttons */
  'fixed.webp': prod('p-c667de32f809'), /* fixed-blade key, 3 buttons */
  'smart.webp': prod('p-9d9cee1f49d5'), /* smart key */
  'smart2.webp': prod('p-c1b4c9c216ce'), /* smart key, 2 buttons */
  'card.webp': prod('p-a01b9836d932'), /* card-style smart key */
  'shell.webp': prod('p-df1b6316315e'), /* empty flip shell */
  'pcb.webp': prod('p-2ae297e343ad'), /* circuit board */
  'pcb4.webp': prod('p-10c75d92c77f'), /* circuit board, 4 buttons */
  'chip.webp': prod('p-2ae3ff55674d'), /* transponder chip */
  'chip2.webp': prod('p-da63bb933d2d'),
  'blade.webp': prod('p-82b2b99de1c8'),
  'machine.webp': seo('slotenmaker_voorraad_utrecht_sleutels'),
  'door.webp': seo('reserve_autosleutel_transponder_programmeren_utrecht'),
  'dash.webp': seo('smart-key-keyless-programmeren-autosleutel24-utrecht'),
  'van.webp': seo('autosleutel_programmeren_op_locatie_utrecht_amsterdam'),
  'press.webp': seo('autosleutel_bijmaken_utrecht_car_keys'),
  'bench.webp': seo('autosleutels-repareren-werkplaats-utrecht'),
  'tools.webp': 'public/images/diensten/autosleutel-specialist-uitrusting-utrecht-4.webp',
};
const presenter = existsSync(join(here, 'presenter.jpg'));

const ffprobe = join(here, '.tools', 'bin', 'ffprobe');
const r2 = (n) => Math.round(n * 100) / 100;
const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const tick = '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const cross = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const vanSvg = '<svg viewBox="0 0 640 300"><path d="M30 60q0-30 30-30h330q24 0 40 18l80 92h60q40 0 40 40v60H30z" fill="#b93c20"/><path d="M395 58h24l66 78H395z" fill="#dbeafe"/><rect x="30" y="196" width="580" height="44" fill="#9a3119"/><circle cx="150" cy="240" r="48" fill="#0f172a"/><circle cx="150" cy="240" r="20" fill="#cbd5e1"/><circle cx="490" cy="240" r="48" fill="#0f172a"/><circle cx="490" cy="240" r="20" fill="#cbd5e1"/></svg>';

/* ---- animation plumbing: every call appends one GSAP line ---- */
let js = '';
const fx = (sel, from, to, t) => { js += `tl.fromTo(${JSON.stringify(sel)},${JSON.stringify(from)},${JSON.stringify(to)},${r2(t)});`; };
const to = (sel, vars, t) => { js += `tl.to(${JSON.stringify(sel)},${JSON.stringify(vars)},${r2(t)});`; };
const pop = (sel, t) => fx(sel, { opacity: 0, y: 40, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: 'back.out(1.5)' }, t);
const slide = (sel, t, dx = -90, dy = 0) => fx(sel, { opacity: 0, x: dx, y: dy }, { opacity: 1, x: 0, y: 0, duration: 0.55, ease: 'power3.out' }, t);

/* ---- parts: each is markup in the 1000x860 box plus the motion that brings it in at time t ---- */
let pid = 0;
const part = (html, play) => { const c = `q${pid++}`; return { c, html: html(c), play: (s) => play(`${s} .${c}`) }; };
const at2 = (x, y, w, h) => `left:${x}px;top:${y}px${w ? `;width:${w}px` : ''}${h ? `;height:${h}px` : ''}`;
const P = {
  photo: (file, x, y, w, h, t, o = {}) => part(
    (c) => `<div class="pc ${o.fit ? 'fit' : ''} ${c}" style="${at2(x, y, w, h)}${o.rot ? `;rotate:${o.rot}deg` : ''}"><img src="assets/${file}" alt="">${o.label ? `<small>${o.label}</small>` : ''}${o.num ? `<em class="num">${o.num}</em>` : ''}</div>`,
    (q) => {
      if (o.from === 'left') slide(q, t, -160); else if (o.from === 'right') slide(q, t, 160); else if (o.from === 'up') slide(q, t, 0, 160); else pop(q, t);
      if (!o.fit) fx(`${q} img`, { scale: 1.22 }, { scale: 1.03, duration: 9, ease: 'none' }, t);
    }),
  pill: (kind, big, x, y, t, o = {}) => part(
    (c) => `<div class="pill ${kind} ${c}" style="${at2(x, y)}"><em>${kind === 'ok' ? tick : cross}</em><span>${o.small ? `<small>${o.small}</small>` : ''}${big}</span></div>`,
    (q) => { pop(q, t); if (kind === 'no') fx(q, { x: 0 }, { x: 9, duration: 0.07, yoyo: true, repeat: 5 }, t + 0.55); }),
  row: (kind, text, x, y, w, t) => part(
    (c) => `<div class="rw ${kind} ${c}" style="${at2(x, y, w)}"><em>${kind === 'ok' ? tick : cross}</em><span>${text}</span></div>`,
    (q) => { slide(q, t); fx(`${q} em`, { scale: 0 }, { scale: 1, duration: 0.4, ease: 'back.out(2.5)' }, t + 0.25); }),
  price: (label, price, x, y, w, t) => part(
    (c) => `<div class="prc ${w < 600 ? 'sm' : ''} ${c}" style="${at2(x, y, w)}"><span>${label}</span><b>${price}</b></div>`,
    (q) => { slide(q, t, 120); fx(`${q} b`, { scale: 1.7, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: 'back.out(1.8)' }, t + 0.2); }),
  step: (num, text, x, y, t) => part(
    (c) => `<div class="step ${c}" style="${at2(x, y)}"><b>${num}</b><span>${text}</span></div>`,
    (q) => { pop(q, t); fx(`${q} b`, { rotation: -180 }, { rotation: 0, duration: 0.6, ease: 'back.out(1.6)' }, t); }),
  big: (text, x, y, t, o = {}) => part(
    (c) => `<div class="bigs ${o.alt ? 'alt' : ''} ${c}" style="${at2(x, y, o.w)}">${text}</div>`,
    (q) => fx(q, { opacity: 0, scale: 1.5, rotation: o.rot ? o.rot * 2 : 0 }, { opacity: 1, scale: 1, rotation: o.rot || 0, duration: 0.4, ease: 'power4.in' }, t)),
  tag: (text, x, y, t) => part((c) => `<div class="tag ${c}" style="${at2(x, y)}">${text}</div>`, (q) => fx(q, { opacity: 0 }, { opacity: 1, duration: 0.3 }, t)),
  days: (x, y, w, t) => part(
    (c) => `<div class="cal ${c}" style="${at2(x, y, w)}">${[1, 2, 3, 4, 5].map((n) => `<div class="day${n >= 3 ? ' hit' : ''}"><span>werkdag</span><b>${n}</b></div>`).join('')}</div>`,
    (q) => { fx(`${q} .day`, { y: 60, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, stagger: 0.12, ease: 'power3.out' }, t); fx(`${q} .hit`, { scale: 1 }, { scale: 1.1, duration: 0.35, yoyo: true, repeat: 5, stagger: 0.15 }, t + 0.9); }),
  ids: (x, y, t, t1, t2) => part(
    (c) => `<div class="idrow ${c}" style="${at2(x, y)}"><div class="doc"><small>Kentekenbewijs</small><u></u><u></u><u style="width:50%"></u><em class="bd ok">${tick}</em></div><div class="doc"><small>Legitimatie</small><i></i><u></u><u style="width:50%"></u><em class="bd ok">${tick}</em></div></div>`,
    (q) => { fx(`${q} .doc`, { y: 80, opacity: 0, rotation: -6 }, { y: 0, opacity: 1, rotation: 0, duration: 0.5, stagger: 0.25, ease: 'back.out(1.4)' }, t); fx(`${q} .doc:nth-child(1) .bd`, { scale: 0 }, { scale: 1, duration: 0.4, ease: 'back.out(2.5)' }, t1); fx(`${q} .doc:nth-child(2) .bd`, { scale: 0 }, { scale: 1, duration: 0.4, ease: 'back.out(2.5)' }, t2); }),
  plate: (x, y, t) => part((c) => `<div class="plate ${c}" style="${at2(x, y)}"><span class="nl">NL</span><b>XX-123-X</b></div>`, (q) => slide(q, t, -200)),
  van: (x, y, w, t, o = {}) => part(
    (c) => `<div class="vanbox ${c}" style="${at2(x, y, w)}">${vanSvg}<i></i></div>`,
    (q) => { fx(q, { opacity: 0 }, { opacity: 1, duration: 0.3 }, t); fx(`${q} svg`, { x: o.drive ? -1100 : -60 }, { x: 0, duration: o.drive ? 1.5 : 0.6, ease: 'power2.out' }, t); }),
  waves: (x, y, t, rep = 9) => part(
    (c) => `<span class="waves ${c}" style="${at2(x, y)}"><u></u><u></u><u></u></span>`,
    (q) => fx(`${q} u`, { opacity: 0 }, { opacity: 1, duration: 0.3, stagger: 0.2, repeat: rep, yoyo: true }, t)),
  phone: (file, x, y, h, t, tFlash) => part(
    (c) => `<div class="phone ${c}" style="${at2(x, y, Math.round(h * 0.52), h)}"><div class="screen"><img class="shot" src="assets/${file}" alt=""><svg class="brk" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M8 24V8h16M76 8h16v16M92 76v16H76M24 92H8V76"/></svg><i class="flash"></i></div></div>`,
    (q) => { fx(q, { y: 140, opacity: 0, rotation: -8 }, { y: 0, opacity: 1, rotation: -3, duration: 0.7, ease: 'power3.out' }, t); fx(`${q} .brk`, { scale: 1.3, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35 }, tFlash - 0.35); fx(`${q} .flash`, { opacity: 0 }, { opacity: 0.95, duration: 0.07, yoyo: true, repeat: 1 }, tFlash); }),
  ring: (x, y, d, t) => part(
    (c) => `<i class="ring ${c}" style="${at2(x - d / 2, y - d / 2, d, d)}"></i>`,
    (q) => fx(q, { scale: 0.4, opacity: 0 }, { scale: 1.15, opacity: 1, duration: 0.8, repeat: 5, yoyo: true, ease: 'power1.inOut' }, t)),
  coin: (x, y, d, t) => part(
    (c) => `<div class="coin ${c}" style="${at2(x, y, d, d)}"><b>3V</b><span>knoopcel</span></div>`,
    (q) => fx(q, { scale: 0.5, opacity: 0, rotation: -120 }, { scale: 1, opacity: 1, rotation: 0, duration: 0.7, ease: 'back.out(1.5)' }, t)),
  seal: (glyph, x, y, d, t) => part(
    (c) => `<div class="seal ${c}" style="${at2(x, y, d, d)}"><b>${glyph}</b></div>`,
    (q) => { fx(q, { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(1.8)' }, t); fx(`${q} b`, { rotation: -12 }, { rotation: 12, duration: 0.3, yoyo: true, repeat: 9, ease: 'sine.inOut' }, t + 0.4); }),
  box: (x, y, w, t) => part(
    (c) => `<svg class="abs ${c}" style="${at2(x, y, w)}" viewBox="0 0 300 280"><path d="M20 80 150 20l130 60v130l-130 60-130-60z" fill="#d9a066"/><path d="M20 80l130 60 130-60M150 140v130" fill="none" stroke="#8a5a2b" stroke-width="8"/></svg>`,
    (q) => fx(q, { x: -700, rotation: -30, opacity: 0 }, { x: 0, rotation: 0, opacity: 1, duration: 1.1, ease: 'power2.out' }, t)),
  cutblade: (x, y, w, t) => part(
    (c) => `<svg class="abs ${c}" style="${at2(x, y, w)}" viewBox="0 0 900 300"><rect x="0" y="90" width="210" height="120" rx="6" fill="#0f172a"/><rect x="210" y="115" width="640" height="70" fill="#cbd5e1"/><path d="M850 115l40 35-40 35z" fill="#cbd5e1"/><g class="cuts" fill="#f8fafc"><path d="M300 115l30 36 30-36z"/><path d="M420 115l24 24 24-24z"/><path d="M520 115l34 42 34-42z"/><path d="M650 115l24 26 24-26z"/><path d="M750 115l30 34 30-34z"/></g><circle class="cut2" cx="300" cy="84" r="38" fill="#b93c20"/></svg>`,
    (q) => { fx(q, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.4 }, t - 0.3); fx(`${q} .cuts path`, { opacity: 0 }, { opacity: 1, duration: 0.1, stagger: 0.32 }, t); fx(`${q} .cut2`, { x: 0 }, { x: 480, duration: 1.6, ease: 'none' }, t - 0.1); }),
};

/*
 * The scenes. Each gets a(word, n) = the moment that word is spoken, T = start of the beat.
 * Returns the theme, the parts, the moments the extra on-screen lines appear, and optional extra motion.
 */
const FILMS = {
  'video-3-inleren': {
    url: 'autosleutel24.nl/advies',
    scenes: [
      (a, T) => ({ theme: 'dark', parts: [
        P.photo('flip.webp', 40, 150, 360, 430, T + 0.2, { fit: true, from: 'left' }),
        P.van(540, 250, 440, T + 0.4),
        P.pill('no', 'Auto reageert niet', 520, 110, a('niets') - 0.1),
        P.big('Leeg', 110, 90, a('leeg') - 0.1, { rot: -8 }),
        P.waves(425, 330, a('gekoppeld') - 0.3, 13),
        P.pill('ok', 'Koppelen aan jouw auto', 300, 690, a('inleren') - 0.2, { small: 'Inleren = programmeren' }),
      ], subs: [a('gekoppeld')] }),
      (a) => ({ theme: 'light', parts: [
        P.photo('pcb.webp', 40, 60, 400, 420, a('afstandsbediening') - 0.3, { fit: true, from: 'left', label: 'Afstandsbediening' }),
        P.pill('ok', 'Openen en sluiten', 60, 500, a('knoppen') - 0.1),
        P.photo('chip.webp', 540, 60, 400, 420, a('transponder') - 0.3, { fit: true, from: 'right', label: 'Transponder (chip)' }),
        P.pill('ok', 'Laat de auto starten', 540, 500, a('start') - 0.2),
        P.pill('ok', 'Deuren gaan open', 60, 660, a('deuren') - 0.1),
        P.pill('no', 'Motor slaat niet aan', 540, 660, a('motor') - 0.1),
        P.tag('Kan dus voorkomen', 60, 615, a('deuren') - 0.5),
      ] }),
      (a) => ({ theme: 'dark', parts: [
        P.coin(60, 120, 260, a('batterij') - 0.3),
        P.tag('Batterij', 110, 400, a('batterij')),
        P.pill('ok', 'Niet nodig', 50, 450, a('nee') - 0.1),
        P.photo('shell.webp', 370, 110, 270, 280, a('behuizing') - 0.3, { fit: true, label: 'Behuizing' }),
        P.pill('ok', 'Niet nodig', 370, 450, a('nee', 2) - 0.1),
        P.photo('flip.webp', 690, 110, 270, 280, a('compleet') - 0.3, { fit: true, label: 'Nieuwe sleutel of chip' }),
        P.pill('no', 'Altijd nodig', 690, 450, a('altijd') - 0.1),
        P.big('Inleren nodig?', 280, 620, a('nodig') - 0.2),
      ], subs: [a('nee') + 0.3, a('nee', 2) + 0.3, a('altijd') + 0.3] }),
      (a) => ({ theme: 'photo', bg: 'tools.webp', parts: [
        P.pill('ok', 'Soms kun je het zelf', 40, 40, a('zelf') - 0.2, { small: 'Bij een deel van de modellen' }),
        P.photo('tools.webp', 40, 200, 430, 330, a('apparatuur') - 0.5, { from: 'left', label: 'Meestal: apparatuur nodig' }),
        P.price('Monteur aan huis', '€149', 510, 220, 460, a('monteur') - 0.1),
        P.van(510, 400, 420, a('monteur') - 0.4, { drive: true }),
        P.tag('Na je bestelling', 40, 600, a('bestelling') - 0.3),
        P.pill('ok', 'Neem contact met ons op', 40, 650, a('contact') - 0.2),
        P.pill('ok', 'Wij zoeken een partner in de buurt', 40, 750, a('partner') - 0.2),
      ] }),
      (a) => ({ theme: 'light', parts: [
        P.ids(40, 70, a('aantonen') - 0.3, a('auto') - 0.1, a('jou') - 0.1),
        P.tag('Eigendom aantonen', 40, 280, a('aantonen')),
        P.photo('door.webp', 610, 60, 360, 420, a('één') - 0.3, { from: 'right', label: 'Nog één werkende sleutel' }),
        P.pill('ok', 'Vaak eenvoudiger', 610, 500, a('eenvoudiger') - 0.2),
        P.big('Niet uitstellen', 130, 650, a('uitstellen') - 0.3, { rot: -4 }),
      ] }),
    ],
  },
  'video-1-welke-sleutel': {
    url: 'autosleutel24.nl/advies',
    scenes: [
      (a, T) => ({ theme: 'dark', parts: [
        P.photo('fixed.webp', 40, 30, 440, 380, T + 0.2, { fit: true, from: 'left' }),
        P.photo('flip.webp', 520, 30, 440, 380, T + 0.4, { fit: true, from: 'right' }),
        P.photo('smart.webp', 40, 440, 440, 380, T + 0.6, { fit: true, from: 'left' }),
        P.photo('card.webp', 520, 440, 440, 380, T + 0.8, { fit: true, from: 'right' }),
        P.big('4 soorten', 330, 360, a('vier') - 0.2, { rot: -5 }),
        P.pill('ok', '30 seconden', 340, 520, a('dertig') - 0.1),
      ] }),
      (a) => ({ theme: 'light', parts: [
        P.photo('smart2.webp', 30, 130, 300, 360, a('twee') - 0.3, { fit: true, num: 2 }),
        P.photo('flip.webp', 350, 130, 300, 360, a('drie') - 0.3, { fit: true, num: 3 }),
        P.photo('pcb4.webp', 670, 130, 300, 360, a('vier') - 0.3, { fit: true, num: 4 }),
        P.tag('Tel de knoppen', 30, 70, a('knoppen') - 0.2),
        P.pill('no', '3 knoppen past niet op 2', 230, 580, a('past') - 0.2, { small: 'Ook als hij er hetzelfde uitziet' }),
      ] }),
      (a) => ({ theme: 'dark', parts: [
        P.photo('flip.webp', 30, 110, 300, 400, a('klapsleutel') - 0.4, { fit: true, label: 'Klapsleutel' }),
        P.tag('Blad klapt uit', 30, 540, a('klapsleutel')),
        P.photo('fixed.webp', 350, 110, 300, 400, a('vaste') - 0.4, { fit: true, label: 'Vaste sleutel' }),
        P.tag('Blad zit vast', 350, 540, a('vaste')),
        P.photo('smart.webp', 670, 110, 300, 400, a('smart') - 0.4, { fit: true, label: 'Smart key' }),
        P.tag('Geen blad', 670, 540, a('smart')),
        P.photo('dash.webp', 700, 610, 260, 210, a('startknop') - 0.4, { from: 'up' }),
        P.pill('ok', 'Starten met een startknop', 60, 680, a('startknop') - 0.1),
      ] }),
      (a) => ({ theme: 'light', parts: [
        P.photo('flip.webp', 40, 90, 380, 460, a('chip') - 0.5, { fit: true, from: 'left' }),
        P.ring(230, 230, 190, a('chip') - 0.1),
        P.photo('chip2.webp', 520, 60, 210, 240, a('transponder') - 0.3, { fit: true }),
        P.photo('chip.webp', 750, 60, 210, 240, a('transponder') - 0.1, { fit: true }),
        P.tag('Transponder', 520, 320, a('transponder')),
        P.pill('ok', 'Auto herkent jouw sleutel', 500, 380, a('weet') - 0.2),
        P.pill('ok', 'Deur gaat misschien open', 60, 620, a('deur') - 0.2),
        P.pill('no', 'Auto start niet', 60, 730, a('start') - 0.1),
        P.tag('Zonder de juiste chip', 60, 575, a('zonder') - 0.2),
      ] }),
      (a) => ({ theme: 'dark', parts: [
        P.photo('pcb.webp', 40, 70, 340, 420, a('frequentie') - 0.4, { fit: true, from: 'left' }),
        P.big('433 MHz', 430, 90, a('433') - 0.1),
        P.big('315 MHz', 430, 240, a('315') - 0.1, { alt: true }),
        P.tag('Bij elke sleutel in onze shop', 430, 400, a('shop') - 0.3),
        P.row('ok', 'Aantal knoppen', 430, 450, 520, a('knoppen') - 0.2),
        P.row('ok', 'Frequentie', 430, 545, 520, a('frequentie', 2) - 0.2),
        P.row('ok', 'Chiptype', 430, 640, 520, a('chiptype') - 0.2),
        P.row('ok', 'Bladtype', 430, 735, 520, a('bladtype') - 0.2),
      ], subs: [a('shop')] }),
      (a) => ({ theme: 'light', parts: [
        P.phone('flip.webp', 50, 60, 700, a('foto') - 0.6, a('foto') + 0.1),
        P.tag('Beide kanten van je sleutel', 470, 120, a('beide') - 0.1),
        P.plate(470, 190, a('kenteken') - 0.2),
        P.pill('ok', 'Wij zoeken het voor je op', 470, 380, a('zoeken') - 0.2),
        P.pill('no', 'Geen sleutelcode uit een foto', 470, 540, a('genoeg') - 0.2),
      ] }),
    ],
  },
  'video-2-sleutel-kwijt': {
    url: 'autosleutel24.nl/advies',
    scenes: [
      (a, T) => ({ theme: 'dark', parts: [
        P.seal('?', 60, 180, 380, T + 0.2),
        P.big('Sleutel kwijt', 120, 60, a('kwijt') - 0.3, { rot: -5 }),
        P.photo('flip.webp', 560, 150, 380, 440, a('tweede') - 0.4, { fit: true, from: 'right', label: 'Tweede sleutel' }),
        P.pill('ok', 'Werkt hij nog?', 560, 630, a('werkt') - 0.2),
      ], subs: [a('controleer')] }),
      (a) => ({ theme: 'light', parts: [
        P.step('Ja', 'Nog een werkende sleutel', 40, 10, a('werkende') - 0.5),
        P.photo('door.webp', 40, 90, 300, 280, a('werkende') - 0.2, { from: 'left' }),
        P.pill('ok', 'Nieuwe sleutel bijmaken', 370, 110, a('bij') - 0.3),
        P.pill('ok', 'Inleren', 370, 215, a('leren') - 0.1),
        P.pill('ok', 'Weer twee sleutels', 370, 320, a('twee') - 0.2),
        P.step('Nee', 'Geen werkende sleutel meer', 40, 440, a('géén') - 0.3),
        P.van(40, 540, 330, a('monteur') - 0.5, { drive: true }),
        P.photo('van.webp', 390, 520, 230, 290, a('plaatse') - 0.3, { from: 'up', label: 'Ter plaatse' }),
        P.price('Monteur aan huis', '€149', 640, 570, 350, a('monteur') + 0.2),
      ], subs: [a('géén')] }),
      (a) => ({ theme: 'dark', parts: [
        P.tag('Bij de hand', 40, 40, a('hand') - 0.3),
        P.row('ok', 'Kenteken', 40, 90, 480, a('kenteken') - 0.2),
        P.row('ok', 'Bouwjaar', 40, 185, 480, a('bouwjaar') - 0.2),
        P.row('ok', 'Sleutelcode of beveiligingskaart', 40, 280, 620, a('sleutelcode') - 0.2),
        P.plate(545, 70, a('kenteken')),
        P.ids(40, 480, a('aantonen') - 0.3, a('kentekenbewijs'), a('legitimatie')),
        P.tag('Eigendom aantonen', 40, 430, a('aantonen') - 0.1),
        P.pill('ok', 'Controle beschermt jouw auto', 40, 730, a('iedereen') - 0.4),
      ], subs: [a('aantonen')] }),
      (a) => ({ theme: 'light', parts: [
        P.photo('shell.webp', 40, 30, 200, 210, a('sleutelbehuizing') - 0.3, { fit: true, label: 'Behuizing' }),
        P.photo('flip.webp', 260, 30, 200, 210, a('complete') - 0.3, { fit: true, label: 'Sleutel + chip' }),
        P.tag('Goedkoopst → duurder', 490, 110, a('daarboven') - 0.3),
        P.price('Blad frezen', '€19,95', 40, 290, 920, a('negentien') - 0.2),
        P.price('Overzetten of inleren', '€29,95', 40, 445, 920, a('negenentwintig') - 0.2),
        P.price('Monteur aan huis', '€149', 40, 600, 920, a('monteur') - 0.1),
        P.pill('ok', 'Alle prijzen staan op de site', 230, 765, a('site') - 0.3),
      ] }),
      (a) => ({ theme: 'dark', parts: [
        P.photo('flip.webp', 60, 110, 340, 400, a('één') - 0.4, { fit: true, from: 'left' }),
        P.photo('fixed.webp', 480, 110, 340, 400, a('tweede', 2) - 0.2, { fit: true, from: 'right', label: 'Tweede erbij' }),
        P.pill('ok', '2 sleutels: ongemak', 60, 570, a('ongemak') - 0.3),
        P.pill('no', '1 sleutel: sleepwagen', 60, 690, a('sleepwagen') - 0.4),
      ], extra: (s) => to(`${s} .q1`, { opacity: 0.18, duration: 0.5 }, a('over', 2) - 0.2) }),
      (a) => ({ theme: 'light', parts: [
        P.days(40, 120, 920, a('drie') - 0.3),
        P.tag('Levering', 40, 60, a('levering')),
        P.photo('press.webp', 40, 420, 380, 360, a('rijden') - 0.4, { from: 'left' }),
        P.big('Niet wachten', 470, 520, a('wachten') - 0.3, { rot: -4 }),
      ] }),
    ],
  },
  'video-7-sleutel-kapot': {
    url: 'autosleutel24.nl/advies',
    scenes: [
      (a, T) => ({ theme: 'dark', parts: [
        P.photo('press.webp', 40, 90, 400, 460, T + 0.2, { from: 'left', label: 'Doet het niet meer goed' }),
        P.row('no', 'Knop reageert niet', 470, 90, 500, a('knop') - 0.2),
        P.row('no', 'Behuizing gebroken', 470, 190, 500, a('gebroken') - 0.2),
        P.row('no', 'Blad klapt niet meer uit', 470, 290, 500, a('blad') - 0.2),
        P.big('Te repareren', 500, 520, a('repareren') - 0.3, { rot: -4 }),
      ], subs: [a('repareren')] }),
      (a) => ({ theme: 'light', parts: [
        P.photo('pcb.webp', 30, 60, 300, 340, a('knoppen') - 0.3, { fit: true, label: 'Knoppen' }),
        P.photo('shell.webp', 350, 60, 300, 340, a('behuizing') - 0.3, { fit: true, label: 'Behuizing' }),
        P.photo('flip.webp', 670, 60, 300, 340, a('klapmechanisme') - 0.3, { fit: true, label: 'Klapmechanisme' }),
        P.coin(60, 460, 250, a('batterij') - 0.3),
        P.tag('Batterij', 110, 730, a('batterij')),
        P.pill('ok', 'Wij vervangen het onderdeel', 380, 500, a('vervangen') - 0.2),
        P.pill('ok', 'Eigen elektronica en chip blijven', 380, 640, a('elektronica') - 0.2),
      ], subs: [a('knoppen')] }),
      (a, T) => ({ theme: 'dark', parts: [
        P.photo('chip.webp', 40, 90, 360, 440, T + 0.3, { fit: true, from: 'left', label: 'Jouw eigen chip' }),
        P.ring(220, 290, 230, a('chip') - 0.1),
        P.pill('ok', 'Niets inleren', 470, 110, a('ingeleerd') - 0.3),
        P.van(470, 270, 480, a('auto') - 0.4),
        P.waves(420, 380, a('start') - 0.4, 9),
        P.pill('ok', 'Start met dezelfde sleutel', 470, 660, a('start') - 0.1),
      ] }),
      (a) => ({ theme: 'photo', bg: 'bench.webp', parts: [
        P.step('1', 'Opsturen of langskomen', 40, 20, a('stuurt') - 0.3),
        P.box(60, 100, 210, a('stuurt')),
        P.step('2', 'Wij repareren', 40, 340, a('repareren') - 0.3),
        P.photo('bench.webp', 600, 110, 370, 400, a('repareren') - 0.2, { from: 'right', label: 'Reparatie' }),
        P.step('3', 'Terug naar jou', 40, 450, a('terug') - 0.3),
        P.price('Reparatie', '€49', 40, 600, 920, a('negenenveertig') - 0.2),
      ], subs: [a('negenenveertig')] }),
      (a) => ({ theme: 'light', parts: [
        P.photo('flip.webp', 40, 110, 360, 440, a('enige') - 0.4, { fit: true, from: 'left', label: 'Je enige sleutel' }),
        P.pill('no', 'In de tussentijd niet rijden', 440, 180, a('rijden') - 0.3),
        P.big('Plan het goed', 440, 420, a('plan') - 0.3, { rot: -3 }),
      ] }),
      (a, T) => ({ theme: 'dark', parts: [
        P.seal('?', 60, 190, 360, T + 0.2),
        P.big('Alle sleutels kwijt', 100, 60, a('álle') - 0.3, { rot: -5 }),
        P.pill('no', 'Duurder en maatwerk', 480, 300, a('duurder') - 0.2),
        P.pill('ok', 'Neem eerst contact op', 480, 440, a('contact') - 0.2),
      ], subs: [a('duurder')] }),
    ],
  },
  'video-4-behuizing': {
    url: 'autosleutel24.nl/advies',
    scenes: [
      (a, T) => ({ theme: 'dark', parts: [
        P.photo('press.webp', 40, 90, 400, 460, T + 0.2, { from: 'left', label: 'Sleutel werkt nog prima' }),
        P.row('no', 'Behuizing gebroken', 470, 90, 500, a('gebroken') - 0.2),
        P.row('no', 'Knoppen doorgesleten', 470, 190, 500, a('doorgesleten') - 0.2),
        P.row('no', 'Rubberlaag laat los', 470, 290, 500, a('rubberlaag') - 0.2),
        P.photo('shell.webp', 520, 430, 260, 280, a('jasje') - 0.5, { fit: true, rot: 5 }),
        P.pill('ok', 'Alleen een nieuw jasje', 400, 740, a('jasje') - 0.1),
      ] }),
      (a) => ({ theme: 'light', parts: [
        P.photo('flip.webp', 30, 120, 280, 340, a('elektronica') - 0.6, { fit: true, from: 'left', label: 'Oude behuizing' }),
        P.photo('shell.webp', 690, 120, 280, 340, a('nieuwe') - 0.6, { fit: true, from: 'right', label: 'Nieuwe behuizing' }),
        P.photo('pcb.webp', 60, 500, 200, 220, a('printplaat') - 0.3, { fit: true, label: 'Printplaat' }),
        P.photo('chip.webp', 280, 500, 200, 220, a('transponder') - 0.3, { fit: true, label: 'Transponder' }),
        P.pill('ok', 'Niets inleren', 360, 760, a('ingeleerd') - 0.4),
        P.tag('Elektronica blijft dezelfde', 340, 60, a('elektronica')),
      ], extra: (s) => { to(`${s} .q2`, { x: 510, duration: 0.9, ease: 'power3.inOut' }, a('over') - 0.5); to(`${s} .q3`, { x: 500, duration: 0.9, ease: 'power3.inOut' }, a('over') - 0.3); } }),
      (a, T) => ({ theme: 'photo', bg: 'bench.webp', parts: [
        P.photo('bench.webp', 40, 60, 430, 480, T + 0.3, { from: 'left', label: 'Meestal lukt het zelf' }),
        P.row('ok', 'Kleine schroevendraaier (kruiskop/torx)', 500, 50, 480, a('torxschroevendraaier') - 0.4),
        P.row('ok', 'Plat plastic hulpstuk', 500, 215, 480, a('plastic') - 0.2),
        P.row('ok', 'Rustige tafel met licht', 500, 320, 480, a('tafel') - 0.2),
        P.phone('flip.webp', 640, 450, 390, a('foto') - 0.7, a('foto') + 0.1),
        P.pill('ok', 'Maak eerst een foto', 40, 620, a('foto') - 0.1, { small: 'Je naslagwerk' }),
      ] }),
      (a) => ({ theme: 'light', parts: [
        P.step('1', 'Blad frezen', 40, 10, a('eén') - 0.2),
        P.photo('blade.webp', 40, 90, 240, 250, a('sleutelblad') - 0.2, { fit: true, from: 'left' }),
        P.cutblade(310, 130, 330, a('gefreesd') - 0.4),
        P.pill('no', 'Ongefreesd past niet in het slot', 300, 300, a('ongefreesd') - 0.1),
        P.price('Frezen', '€19,95', 660, 120, 320, a('negentien') - 0.2),
        P.step('2', 'Transponder meenemen', 40, 440, a('twee', 2) - 0.2),
        P.photo('chip.webp', 40, 520, 250, 290, a('transponder') - 0.3, { fit: true, from: 'left', label: 'Los klein blokje' }),
        P.ring(165, 640, 200, a('blokje') - 0.2),
        P.pill('no', 'Vergeten? Auto start niet', 340, 620, a('start') - 0.3),
      ] }),
      (a) => ({ theme: 'dark', parts: [
        P.coin(60, 110, 330, a('batterij') - 0.5),
        P.pill('ok', 'Meteen nieuwe batterij', 440, 180, a('batterij') - 0.1, { small: 'Nu toch open' }),
        P.photo('bench.webp', 40, 520, 320, 290, a('zelf') - 0.3, { from: 'left' }),
        P.price('Wij zetten hem over', '€29,95', 400, 560, 560, a('negenentwintig') - 0.2),
      ] }),
    ],
  },
  'video-6-levertijd': {
    url: 'autosleutel24.nl/verzending-en-retour',
    scenes: [
      (a, T) => ({ theme: 'dark', parts: [
        P.box(330, 40, 330, T + 0.2),
        P.big('Wanneer heb ik hem?', 60, 430, a('wanneer') - 0.2, { rot: -3 }),
        P.big('Wat kost verzending?', 180, 590, a('kost') - 0.2, { rot: 3, alt: true }),
        P.pill('ok', 'Zonder kleine lettertjes', 270, 760, a('eerlijke') - 0.2),
      ] }),
      (a) => ({ theme: 'light', parts: [
        P.days(40, 60, 920, a('drie') - 0.3),
        P.pill('no', 'Niet dezelfde dag verzonden', 40, 300, a('dezelfde') - 0.3),
        P.photo('flip.webp', 40, 430, 320, 380, a('controleren') - 0.4, { fit: true, from: 'left', label: 'Eerst controleren' }),
        P.row('ok', 'Type', 400, 450, 560, a('type') - 0.2),
        P.row('ok', 'Frequentie', 400, 545, 560, a('frequentie') - 0.2),
        P.row('ok', 'Chip', 400, 640, 560, a('chip') - 0.2),
        P.pill('ok', 'Geen sleutel die niet past', 400, 745, a('voorkomt') - 0.2),
      ] }),
      (a) => ({ theme: 'dark', parts: [
        P.price('Verzending', '€4,99', 40, 60, 920, a('vier') - 0.2),
        P.price('Vanaf €49,99', 'gratis', 40, 220, 920, a('negenenveertig') - 0.2),
        P.photo('shell.webp', 40, 420, 220, 230, a('behuizing') - 0.3, { fit: true }),
        P.pill('ok', 'Behuizing + frezen', 290, 480, a('behuizing') - 0.1, { small: 'Zit er al over' }),
        P.photo('flip.webp', 40, 670, 160, 170, a('reservesleutel') - 0.3, { fit: true }),
        P.pill('ok', 'Reservesleutel + inleren', 290, 690, a('reservesleutel') - 0.1, { small: 'Zit er ook over' }),
      ] }),
      (a) => ({ theme: 'light', parts: [
        P.big('14 dagen bedenktijd', 40, 60, a('veertien') - 0.2),
        P.big('12 maanden garantie', 40, 200, a('twaalf') - 0.2, { alt: true }),
        P.photo('blade.webp', 40, 400, 240, 250, a('gefreesd') - 0.3, { fit: true, label: 'Gefreesd' }),
        P.photo('van.webp', 300, 400, 240, 250, a('ingeleerd') - 0.3, { label: 'Ingeleerd' }),
        P.pill('no', 'Maatwerk: geen retour', 40, 700, a('maatwerk') - 0.2),
      ] }),
      (a) => ({ theme: 'photo', bg: 'van.webp', parts: [
        P.pill('no', 'Auto staat stil?', 40, 60, a('stilstaat') - 0.4),
        P.van(40, 200, 520, a('monteur') - 0.5, { drive: true }),
        P.price('Monteur aan huis', '€149', 40, 520, 600, a('monteur') + 0.2),
        P.pill('ok', 'Bel of mail ons', 40, 720, a('bel') - 0.2),
      ] }),
    ],
  },
};

const css = ({ W, H, vert }) => `
:root{--ink:#0f172a;--sec:#334155;--muted:#475569;--accent:#b93c20;--ground:#f8fafc;--ok:#15803d}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden;background:var(--ink)}
#root{position:relative;width:${W}px;height:${H}px;overflow:hidden;font-family:'IBM Plex Sans',Arial,sans-serif;color:var(--ink)}
.scene{position:absolute;inset:0;background:var(--ground);overflow:hidden}
.scene.dark,.scene.photo{background:var(--ink);color:#fff}
.bg{position:absolute;inset:0}.bg img{width:100%;height:100%;object-fit:cover;filter:blur(12px) brightness(.3)}
.grid{position:absolute;inset:0;background-image:radial-gradient(circle,rgba(148,163,184,.28) 2px,transparent 2.5px);background-size:44px 44px}
.dark .grid{background-image:radial-gradient(circle,rgba(148,163,184,.14) 2px,transparent 2.5px)}
.v{position:absolute;width:1000px;height:860px;${vert ? 'left:40px;top:150px' : 'left:70px;top:120px'}}
.v > *,.abs{position:absolute}
.txt{position:absolute;${vert ? 'left:60px;right:60px;top:1070px' : 'left:1140px;right:80px;top:120px;height:860px;display:flex;flex-direction:column;justify-content:center'}}
h2{font-family:'IBM Plex Serif',Georgia,serif;font-size:${vert ? 86 : 74}px;line-height:1.1;font-weight:600}
h2 .w{display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:.12em}h2 .w i{display:inline-block;font-style:normal}
.txt p{font-size:${vert ? 46 : 40}px;line-height:1.28;margin-top:26px;padding-left:22px;border-left:6px solid var(--accent);color:var(--sec)}
.dark .txt p,.photo .txt p{color:#cbd5e1}
#brand{position:absolute;z-index:6;left:${vert ? 40 : 70}px;top:${vert ? 44 : 34}px;background:#fff;border-radius:4px;padding:10px 16px;box-shadow:0 10px 30px -12px rgba(15,23,42,.5)}
#brand img{display:block;height:${vert ? 54 : 44}px}
#bar{position:absolute;left:0;bottom:0;width:100%;height:12px;background:var(--accent);transform-origin:left center;z-index:7}
#wipe,#wipe2{position:absolute;inset:0;z-index:8;background:var(--accent)}#wipe2{background:var(--ink);z-index:9}
.capline{position:absolute;left:50px;right:50px;bottom:120px;z-index:6;display:flex;justify-content:center}
.capline span{background:rgba(15,23,42,.94);color:#fff;font-size:54px;line-height:1.2;font-weight:700;padding:18px 28px;border-radius:4px;text-align:center;border:3px solid rgba(255,255,255,.28)}
.capline b{opacity:.42}
.pc{background:#fff;border-radius:4px;overflow:hidden;box-shadow:0 34px 70px -24px rgba(15,23,42,.55)}
.pc img{width:100%;height:100%;object-fit:cover;display:block}
.pc.fit img{object-fit:contain;padding:22px 22px 58px}
.pc small{position:absolute;left:0;right:0;bottom:0;background:var(--ink);color:#fff;font-size:26px;font-weight:600;padding:10px 12px;text-align:center}
.num{position:absolute;left:14px;top:14px;width:74px;height:74px;border-radius:4px;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-style:normal;font-family:'IBM Plex Serif',Georgia,serif;font-size:52px;font-weight:600}
.pill{display:flex;align-items:center;gap:16px;background:#fff;color:var(--ink);border-radius:4px;padding:14px 24px 14px 14px;font-size:34px;font-weight:700;white-space:nowrap;box-shadow:0 24px 50px -20px rgba(15,23,42,.6)}
.pill em,.rw em{width:56px;height:56px;border-radius:4px;display:flex;flex:none;background:var(--ok);color:#fff}
.pill.no em,.rw.no em{background:var(--accent)}
.pill em svg,.rw em svg,.bd svg{width:100%;height:100%;padding:10px;fill:none;stroke:currentColor;stroke-width:3.4;stroke-linecap:round;stroke-linejoin:round}
.pill small{display:block;font-size:21px;font-weight:600;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}
.rw{display:flex;align-items:center;gap:18px;background:#fff;color:var(--ink);border-radius:4px;border-left:10px solid var(--ok);padding:14px 20px;font-size:32px;font-weight:700;line-height:1.15;box-shadow:0 24px 50px -22px rgba(15,23,42,.55)}
.rw.no{border-left-color:var(--accent)}
.prc{display:flex;align-items:center;justify-content:space-between;gap:20px;background:#fff;color:var(--ink);border-radius:4px;border-left:14px solid var(--accent);padding:22px 30px;box-shadow:0 30px 60px -24px rgba(15,23,42,.6)}
.prc span{font-size:38px;font-weight:700;line-height:1.1}
.prc b{font-family:'IBM Plex Serif',Georgia,serif;font-size:78px;font-weight:600;color:var(--accent);white-space:nowrap}
.prc.sm{padding:18px 22px;gap:14px}.prc.sm span{font-size:30px}.prc.sm b{font-size:54px}
.step{display:flex;align-items:center;gap:16px;font-family:'IBM Plex Serif',Georgia,serif;font-size:46px;font-weight:600;white-space:nowrap}
.step b{min-width:62px;height:62px;padding:0 12px;border-radius:4px;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-size:38px}
.bigs{font-family:'IBM Plex Serif',Georgia,serif;font-size:74px;line-height:1.05;font-weight:600;background:var(--accent);color:#fff;border-radius:4px;padding:16px 30px;white-space:nowrap;box-shadow:0 34px 70px -24px rgba(15,23,42,.7)}
.bigs.alt{background:#fff;color:var(--ink)}
.light .bigs.alt{background:var(--ink);color:#fff}
.tag{font-size:27px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);white-space:nowrap}
.dark .tag,.photo .tag{color:#94a3b8}
.cal{display:flex;gap:14px}
.day{flex:1;background:#fff;color:var(--ink);border:3px solid #cbd5e1;border-radius:4px;padding:24px 0;text-align:center;box-shadow:0 24px 50px -24px rgba(15,23,42,.5)}
.day span{display:block;font-size:26px;color:var(--muted)}.day b{font-family:'IBM Plex Serif',Georgia,serif;font-size:100px;line-height:1.1}
.day.hit{background:var(--accent);border-color:var(--accent);color:#fff}.day.hit span{color:#fff}
.idrow{display:flex;gap:22px}
.doc{position:relative;width:250px;height:180px;background:#fff;color:var(--ink);border:3px solid #cbd5e1;border-radius:4px;padding:18px;box-shadow:0 24px 50px -22px rgba(15,23,42,.45)}
.doc small{display:block;font-size:20px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}
.doc u{display:block;height:14px;background:#cbd5e1;border-radius:4px;margin-top:14px}
.doc i{float:left;width:58px;height:74px;background:#94a3b8;border-radius:4px;margin:12px 14px 0 0}
.bd{position:absolute;right:-22px;top:-22px;width:58px;height:58px;border-radius:50%;background:var(--ok);color:#fff;display:flex;box-shadow:0 10px 20px -6px rgba(15,23,42,.6)}
.plate{display:flex;align-items:stretch;height:120px;white-space:nowrap;border:6px solid var(--ink);border-radius:4px;background:#ffcb05;color:var(--ink);overflow:hidden;box-shadow:0 24px 50px -20px rgba(15,23,42,.5)}
.plate .nl{background:#1d4ed8;color:#fff;width:54px;display:flex;align-items:flex-end;justify-content:center;font-size:24px;font-weight:700;padding-bottom:10px}
.plate b{display:flex;align-items:center;padding:0 24px;font-size:66px;letter-spacing:2px}
.vanbox{overflow:hidden;padding-bottom:16px}.vanbox svg{display:block;width:100%}
.vanbox i{position:absolute;left:0;right:0;bottom:6px;height:8px;background:#94a3b8;border-radius:4px}
.waves{display:flex;gap:8px;align-items:center}.waves u{width:12px;height:80px;background:var(--accent);border-radius:4px}.waves u:nth-child(2){height:130px}
.phone{background:#020617;border:6px solid #475569;border-radius:54px;padding:20px;box-shadow:0 50px 90px -30px #000}
.screen{position:relative;width:100%;height:100%;background:#fff;border-radius:34px;overflow:hidden}
.shot{width:100%;height:100%;object-fit:contain;padding:18px;transform:scale(1.45)}
.brk{position:absolute;inset:0;width:100%;height:100%;fill:none;stroke:var(--accent);stroke-width:2.2}
.flash{position:absolute;inset:0;background:#fff;opacity:0}
.ring{border:9px solid var(--accent);border-radius:50%;box-shadow:0 0 0 10px rgba(185,60,32,.22)}
.coin{border-radius:50%;background:radial-gradient(circle at 35% 30%,#f1f5f9,#94a3b8);border:10px solid #64748b;color:var(--ink);display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:0 40px 70px -24px #000}
.coin b{font-family:'IBM Plex Serif',Georgia,serif;font-size:84px;line-height:1}.coin span{font-size:28px;font-weight:600;color:var(--muted)}
.seal{border-radius:50%;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 40px 80px -24px #000}
.seal b{font-family:'IBM Plex Serif',Georgia,serif;font-size:260px;line-height:1}
.outro{position:absolute;inset:0;z-index:5;background:var(--ink);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:34px;text-align:center;padding:0 80px}
.outro .olog{height:${vert ? 110 : 96}px}.outro .face{width:300px;height:300px;border-radius:50%;object-fit:cover;object-position:top;border:8px solid var(--accent)}
.outro h3{font-family:'IBM Plex Serif',Georgia,serif;font-size:${vert ? 84 : 88}px;line-height:1.1;font-weight:600}
.outro p{font-size:${vert ? 40 : 46}px;font-weight:600;color:#fff;background:var(--accent);padding:12px 26px;border-radius:4px}
`;

const stamp = (s) => { const ms = Math.round(s * 1000); const p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
const head = (text) => `<h2>${text.split(' ').map((w) => `<span class="w"><i>${w}</i></span>`).join(' ')}</h2>`;

let client;
async function build(video) {
  const film = FILMS[video.slug];
  const adir = join(here, 'audio', video.slug);
  const files = video.segs.map((_, i) => join(adir, `${i}.mp3`));
  mkdirSync(adir, { recursive: true });

  /* timing: one beat per passage, words from forced alignment */
  const beats = [];
  let clock = 0;
  for (const [i, seg] of video.segs.entries()) {
    const text = seg.vo;
    const cache = join(adir, `${i}.words.json`);
    /* The text each recording was made from sits beside it; a changed line is spoken and timed again. */
    const said = join(adir, `${i}.txt`);
    const have = existsSync(files[i]);
    if (have && !existsSync(said)) writeFileSync(said, text);
    /* No recording yet, or the line changed: speak it. */
    const stale = !have || readFileSync(said, 'utf8') !== text;
    if (stale) {
      client ??= new ElevenLabsClient();
      const audio = await client.textToSpeech.convert(VOICE, { text, modelId: 'eleven_v4', languageCode: 'nl' });
      writeFileSync(files[i], Buffer.from(await new Response(audio).arrayBuffer()));
      writeFileSync(said, text);
      console.log(`${video.slug} beat ${i}: ingesproken`);
    }
    if (stale || !existsSync(cache)) {
      client ??= new ElevenLabsClient();
      const res = await client.forcedAlignment.create({ file: await openAsBlob(files[i]), text });
      writeFileSync(cache, JSON.stringify(res.words.filter((w) => w.text.trim()).map((w) => ({ text: w.text, start: w.start, end: w.end }))));
    }
    const len = r2(Number(execFileSync(ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', files[i]]).toString()));
    const last = i === video.segs.length - 1;
    const words = JSON.parse(readFileSync(cache, 'utf8')).map((w) => ({ text: w.text, key: norm(w.text), s: r2(clock + w.start), e: r2(clock + w.end) }));
    beats.push({ t: r2(clock), d: r2(len + 0.45 + (last ? TAIL : 0)), len, words });
    clock += len + 0.45 + (last ? TAIL : 0);
  }
  const TOTAL = r2(clock);
  /* The moment the nth occurrence of a word is spoken. Fails loudly, so a script change cannot silently unpin a visual. */
  const atIn = (i) => (word, n = 1) => {
    const hit = beats[i].words.filter((w) => w.key === norm(word))[n - 1];
    if (!hit) throw new Error(`${video.slug}: woord "${word}" (${n}) niet gevonden in beat ${i}: ${beats[i].words.map((w) => w.key).join(' ')}`);
    return hit.s;
  };

  /* caption lines from the real word timings: at most ~30 characters, never across a sentence end */
  const capLines = [];
  for (const b of beats) {
    let cur = [];
    const flush = () => { if (cur.length) capLines.push(cur); cur = []; };
    for (const w of b.words) {
      if (cur.length && cur.map((x) => x.text).join(' ').length + w.text.length + 1 > 30) flush();
      cur.push(w);
      if (/[.?!:]$/.test(w.text)) flush();
    }
    flush();
  }

  const page = (F) => {
    js = '';
    let html = '';
    video.segs.forEach((seg, i) => {
      const b = beats[i];
      const s = `#s${i}`;
      pid = 0;
      const sc = film.scenes[i](atIn(i), b.t, b.d);
      const [title, ...lines] = seg.cards;
      const last = i === video.segs.length - 1;
      const outro = last ? `<div class="outro">${presenter ? '<img class="face" src="assets/presenter.jpg" alt="">' : ''}<img class="olog" src="assets/logo-wit.webp" alt=""><h3>Meer uitleg vind je op</h3><p>${film.url}</p></div>` : '';
      html += `<section class="scene clip ${sc.theme}" id="s${i}" data-start="${b.t}" data-duration="${b.d}">${sc.bg ? `<div class="bg"><img src="assets/${sc.bg}" alt=""></div>` : '<div class="grid"></div>'}<div class="v">${sc.parts.map((p) => p.html).join('')}</div><div class="txt">${head(title)}${lines.map((x) => `<p>${x}</p>`).join('')}</div>${outro}</section>`;
      html += `<audio class="clip" id="vo${i}" data-start="${b.t}" data-duration="${b.len}" src="assets/vo-${i}.mp3"></audio>`;
      fx(`${s} .v`, { scale: 1 }, { scale: 1.035, duration: b.d, ease: 'none' }, b.t);
      if (sc.bg) fx(`${s} .bg img`, { scale: 1.15 }, { scale: 1.3, duration: b.d, ease: 'none' }, b.t);
      fx(`${s} h2 .w i`, { yPercent: 115 }, { yPercent: 0, duration: 0.55, stagger: 0.06, ease: 'power4.out' }, b.t + 0.2);
      /* extra lines: at the moment the scene names, else spread over the beat */
      lines.forEach((_, k) => fx(`${s} .txt p:nth-of-type(${k + 1})`, { x: 40, opacity: 0 }, { x: 0, opacity: 1, duration: 0.45, ease: 'power3.out' }, (sc.subs && sc.subs[k]) ? sc.subs[k] - 0.15 : b.t + ((k + 1) * b.len) / (lines.length + 1.5)));
      sc.parts.forEach((p) => p.play(s));
      if (sc.extra) sc.extra(s);
      if (last) {
        const end = b.t + b.len + 0.25;
        fx(`${s} .outro`, { yPercent: 100 }, { yPercent: 0, duration: 0.6, ease: 'power4.inOut' }, end);
        fx(`${s} .outro > *`, { y: 40, opacity: 0 }, { y: 0, opacity: 1, duration: 0.45, stagger: 0.14, ease: 'power3.out' }, end + 0.45);
      }
      if (i > 0) {
        fx('#wipe', { xPercent: -101 }, { xPercent: 0, duration: 0.3, ease: 'power3.in' }, b.t - 0.32);
        fx('#wipe2', { xPercent: -101 }, { xPercent: 0, duration: 0.24, ease: 'power3.in' }, b.t - 0.22);
        to('#wipe', { xPercent: 101, duration: 0.01 }, b.t + 0.02);
        to('#wipe2', { xPercent: 101, duration: 0.38, ease: 'power3.out' }, b.t + 0.03);
      }
    });
    if (F.vert) {
      capLines.forEach((line, k) => {
        const start = line[0].s;
        const end = capLines[k + 1] && capLines[k + 1][0].s - start < 6 ? capLines[k + 1][0].s : line.at(-1).e + 0.3;
        html += `<div class="capline clip" id="c${k}" data-start="${r2(start - 0.05)}" data-duration="${r2(end - start)}"><span>${line.map((w) => `<b>${w.text}</b>`).join(' ')}</span></div>`;
        line.forEach((w, n) => to(`#c${k} b:nth-child(${n + 1})`, { opacity: 1, duration: 0.08 }, w.s - 0.03));
      });
    }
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
<div id="root" data-composition-id="main" data-start="0" data-duration="${TOTAL}" data-width="${F.W}" data-height="${F.H}">
${html}
<div id="brand"><img src="assets/logo.webp" alt="Autosleutel24"></div>
<div id="wipe"></div><div id="wipe2"></div>
<div id="bar"></div>
</div>
<script>
const tl=gsap.timeline({paused:true});
gsap.set("#wipe,#wipe2",{xPercent:-101});
tl.fromTo("#bar",{scaleX:0},{scaleX:1,duration:${TOTAL},ease:"none"},0);
${js}
window.__timelines=window.__timelines||{};
window.__timelines["main"]=tl;
tl.seek(0);
</script>
</body>
</html>
`;
  };

  mkdirSync(join(here, 'srt'), { recursive: true });
  writeFileSync(join(here, 'srt', `${video.slug}.srt`), capLines.map((l, i) => `${i + 1}\n${stamp(l[0].s)} --> ${stamp(l.at(-1).e)}\n${l.map((w) => w.text).join(' ')}\n`).join('\n'));
  for (const F of [{ tag: '16x9', W: 1920, H: 1080, vert: false }, { tag: '9x16', W: 1080, H: 1920, vert: true }]) {
    const dir = join(here, 'clips-v2', `${video.slug}-${F.tag}`);
    mkdirSync(join(dir, 'assets'), { recursive: true });
    for (const [name, src] of Object.entries(ASSETS)) cpSync(join(shop, src), join(dir, 'assets', name));
    if (presenter) cpSync(join(here, 'presenter.jpg'), join(dir, 'assets', 'presenter.jpg'));
    files.forEach((f, i) => cpSync(f, join(dir, 'assets', `vo-${i}.mp3`)));
    writeFileSync(join(dir, 'index.html'), page(F));
    writeFileSync(join(dir, 'hyperframes.json'), JSON.stringify({ paths: { assets: 'assets' } }, null, 2));
    writeFileSync(join(dir, 'meta.json'), JSON.stringify({ id: `${video.slug}-${F.tag}`, name: video.title }, null, 2));
  }
  console.log(video.slug, `${TOTAL}s`, beats.map((b) => b.t).join(' '));
}

/* Set aside by the owner: repair is explained first, and its costs line called 29,95 "inleren", which it is not. */
const SET_ASIDE = new Set(['video-2-sleutel-kwijt']);
const only = process.argv[2];
for (const video of VIDEOS) {
  if (!FILMS[video.slug] || SET_ASIDE.has(video.slug) || (only && !video.slug.includes(only))) continue;
  await build(video);
}
