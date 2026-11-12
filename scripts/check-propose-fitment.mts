/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck — a Node script, run not compiled.
// node scripts/check-propose-fitment.mts — checks for scripts/propose-fitment.mts, on hand-made products. No network.
import assert from 'node:assert/strict';

const { proposeFor, knownModels } = await import('./propose-fitment.mts');

let passed = 0;
const failures: string[] = [];
const check = (name: string, fn: () => void) => {
  try { fn(); passed += 1; } catch (e) { failures.push(`${name}: ${(e as Error).message.split('\n')[0]}`); }
};

const models = knownModels([
  { fitment: [{ make: 'Kia', model: 'Sportage' }, { make: 'Kia', model: 'Sorento' }, { make: 'Opel', model: 'Corsa C' }, { make: 'Opel', model: 'Astra' }] },
  { fitment: [{ make: 'Mercedes-Benz', model: 'Sprinter' }, { make: 'Mercedes-Benz', model: 'M-Klasse' }, { make: 'Nissan', model: 'Note' }, { make: 'Nissan', model: 'Micra K12' }] },
  { fitment: [{ make: 'Honda', model: 'Civic' }, { make: 'Peugeot', model: '307' }, { make: 'Chevrolet', model: 'Pontiac' }, { make: 'Pontiac', model: 'Firebird' }, { make: 'BMW', model: '3-serie E46' }] },
]);
const names = (p: { makes: string[]; title?: string; excerpt?: string }) => proposeFor(p, models).map((x) => `${x.make} ${x.model}${x.how === 'model+years' ? ` ${x.from}-${x.to}` : ''}`).sort();

check('known models drop a trailing generation', () => {
  assert.deepEqual(models.get('Opel')!.sort(), ['Astra', 'Corsa']);
  assert.deepEqual(models.get('Nissan')!.sort(), ['Micra', 'Note']);
  assert.deepEqual(models.get('BMW'), ['3-serie']);
});
check('a model written out is proposed, without years', () => {
  const r = proposeFor({ makes: ['Opel'], excerpt: 'Schlüsselgehäuse kompatibel für Opel z.B.: Astra, Corsa OPRC154' }, models);
  assert.deepEqual(r.map((x) => [x.model, x.from, x.to, x.how]).sort(), [['Astra', 0, 9999, 'model'], ['Corsa', 0, 9999, 'model']]);
});
check('a sister make counts when the text writes it out', () => {
  assert.deepEqual(names({ makes: ['Hyundai'], excerpt: 'kompatibel für Hyundai für z.B.: Kia Sportage, Kia Sorento' }), ['Kia Sorento', 'Kia Sportage']);
});
check('only the make in the text: nothing is proposed', () => {
  assert.deepEqual(names({ makes: ['Opel'], excerpt: '3 Tasten Schlüsselgehäuse kompatibel für Opel OPRC1' }), []);
  assert.deepEqual(names({ makes: [], excerpt: 'MIT8P Fahrzeugschlüssel Stahl, Plastikkopf' }), []);
});
check('one model and one year range: the years are the supplier\'s', () => {
  assert.deepEqual(names({ makes: ['Honda'], excerpt: 'Ausstattung: Honda Civic 2016-2019 Diese Fernbedienung' }), ['Honda Civic 2016-2019']);
});
check('two models and one range: no years, the range may belong to either', () => {
  assert.deepEqual(names({ makes: ['Kia'], excerpt: 'Kia Sportage und Sorento 2010-2015' }), ['Kia Sorento', 'Kia Sportage']);
});
check('a short or numeric model needs its make right before it', () => {
  assert.deepEqual(names({ makes: ['Peugeot'], excerpt: 'geeignet für z.B.: C1, C2 und Peugeot 307' }), ['Peugeot 307']);
  assert.deepEqual(names({ makes: ['Peugeot'], excerpt: 'Frequenz 433 MHz, Artikel 307 Stück' }), []);
});
check('an ordinary word that is also a model needs its make right before it', () => {
  assert.deepEqual(names({ makes: ['Nissan'], excerpt: 'Bitte beachten: note the frequency' }), []);
  assert.deepEqual(names({ makes: ['Nissan'], excerpt: 'kompatibel für Nissan Note NIR110' }), ['Nissan Note']);
});
check('another make listed as a "model" in the catalogue is not a model', () => {
  assert.deepEqual(names({ makes: ['Chevrolet'], excerpt: 'CHEVROLET, DAEWOO, HOLDEN, PONTIAC A KEY DWO4RT' }), []);
});
check('Mercedes series number after "Baureihe" becomes the model with its code', () => {
  assert.deepEqual(names({ makes: ['Mercedes-Benz'], excerpt: 'geeignet für Baureihe: 163 ML Bj. 1997-2005 Frequenz: 433Mhz' }), ['Mercedes-Benz M-Klasse W163']);
  assert.deepEqual(names({ makes: ['Mercedes-Benz'], excerpt: 'Frequenz: 433Mhz, Preis 163 Euro' }), [], 'a number elsewhere is not a series');
});
check('a chassis code becomes the model with its code; cutter names do not', () => {
  assert.deepEqual(names({ makes: ['BMW'], excerpt: 'Funkschlüssel für BMW E46 mit 3 Tasten' }), ['BMW 3-serie E46']);
  assert.deepEqual(names({ makes: ['BMW'], excerpt: 'Schlüssel BMW Passende Fräser: Fräser F11- F22 Passende Taster: Taster T11 - F22' }), []);
});
check('hostile input does not throw', () => {
  assert.deepEqual(proposeFor({ makes: [] }, models), []);
  assert.deepEqual(proposeFor({ makes: ['Opel'], title: null as never, excerpt: undefined }, models), []);
  assert.deepEqual(proposeFor({ makes: ['(.*)'], excerpt: 'Astra (.*) [x' }, models), []);
});

if (failures.length) {
  console.error(`FAILED ${failures.length} of ${passed + failures.length} checks:`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`OK: ${passed} checks passed`);
