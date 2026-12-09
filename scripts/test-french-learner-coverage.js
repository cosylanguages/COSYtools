/** Guards the French learner-facing additions: common nouns, regimes, passé simple and gérondif. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const readJson = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const nouns = readJson('tools/fr/genre/data/nouns.json');
const regimes = readJson('tools/fr/regime/data/verbs.json');
const verbs = readJson('tools/fr/conjugeur/data/verbs.json');
const html = fs.readFileSync(path.join(root, 'tools/fr/conjugeur/index.html'), 'utf8');
const engine = fs.readFileSync(path.join(root, 'tools/fr/conjugeur/js/engine.js'), 'utf8');

for (const noun of ['œil', 'cheveu', 'monsieur', 'madame', 'élève', 'parents', 'pied', 'oreille', 'classe', 'langue', 'bijou', 'genou']) {
  assert.ok(nouns[noun], `missing common noun: ${noun}`);
}
assert.equal(nouns['œil'].plural, 'yeux');
assert.equal(nouns['cheveu'].plural, 'cheveux');
assert.equal(nouns['monsieur'].plural, 'messieurs');
assert.equal(nouns['madame'].plural, 'mesdames');
assert.equal(nouns['élève'].gender, 'Masculin / Féminin');

for (const verb of ['partir', 'arriver', 'écrire', 'croire', 'hésiter', 'éviter', 'oser', 'conseiller', 'empêcher', 'enseigner', 'montrer', 'expliquer', "s'agir", 'agir', 'sortir', 'entrer', 'descendre', 'monter', 'tomber', 'naître', "s'approcher"]) {
  assert.ok(regimes[verb], `missing regime entry: ${verb}`);
}
assert.ok(regimes['partir'].prepositions.includes('de'));
assert.ok(regimes['conseiller'].prepositions.includes('de'));

const expected = {
  parler: ['je parlai', 'nous parlâmes', 'ils/elles parlèrent'],
  être: ['je fus', 'nous fûmes', 'ils/elles furent'],
  avoir: ["j'eus", 'nous eûmes', 'ils/elles eurent'],
  aller: ["j'allai", 'nous allâmes', 'ils/elles allèrent'],
  faire: ['je fis', 'nous fîmes', 'ils/elles firent'],
  venir: ['je vins', 'nous vînmes', 'ils/elles vinrent'],
  falloir: ['il fallut'],
  "s'appeler": ["je m'appelai", "ils/elles s'appelèrent"],
  'se souvenir': ['je me souvins', 'nous nous souvînmes']
};
for (const [verb, forms] of Object.entries(expected)) {
  const actual = verbs[verb]?.tenses?.indicatif_passe_simple;
  assert.ok(Array.isArray(actual), `missing passé simple: ${verb}`);
  for (const form of forms) assert.ok(actual.includes(form), `${verb} passé simple missing ${form}`);
}
const regularVerbs = Object.entries(verbs).filter(([, entry]) => !entry.defective);
const withPasseSimple = regularVerbs.filter(([, entry]) => Array.isArray(entry.tenses?.indicatif_passe_simple) && entry.tenses.indicatif_passe_simple.length).length;
assert.equal(withPasseSimple, regularVerbs.length, `passé simple coverage incomplete: ${withPasseSimple}/${regularVerbs.length}`);
assert.equal(verbs['frire'].defective, true, 'frire is marked defective');
assert.equal(verbs['forclore'].defective, true, 'forclore is marked defective');
assert.equal(verbs['frire'].tenses.indicatif_present.length, 3, 'frire only has singular present forms');
assert.equal(verbs['forclore'].tenses.part[1], 'forclos', 'forclore keeps its past participle');

const phraseMap = readJson('tools/fr/conjugeur/data/phrase-map.json');
const unresolvedPhrases = Object.entries(phraseMap.entries).filter(([id, entry]) => !id.endsWith(':verb') || !entry.word || !verbs[entry.base]);
assert.equal(unresolvedPhrases.length, 0, `phrase map has unresolved entries: ${unresolvedPhrases.slice(0, 3).map(([id]) => id).join(', ')}`);

assert.match(html, /id="tense-ps"/);
assert.match(html, /id="tense-ger"/);
assert.match(engine, /indicatif_passe_simple/);
assert.match(engine, /const gerund = `en \$\{presentParticiple\}`/);

console.log(`French learner coverage passed: ${Object.keys(nouns).length} nouns, ${Object.keys(regimes).length} regimes, ${withPasseSimple} verbs with passé simple.`);
