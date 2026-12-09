/**
 * Guards against systematic generation mistakes in the conjugation data (all copies: verbs.json,
 * by-group shards, groups, shared/data, lexicon). Found and fixed so far:
 *  - Italian -iare verbs with doubled "ii" (studii, studiiamo, che io mangii ...)
 *  - Greek forms with two accent marks (σκέφτόμαστε, ακούγόμουν ...)
 *  - a Russian typo with three identical letters (поообещал)
 */
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };

const walkFiles = (dir, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', 'docs'].includes(e.name)) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(f, out); else if (e.name.endsWith('.json')) out.push(f);
  }
  return out;
};
const ACC = new Set('άέήίόύώΐΰ');
const STRESSED_I = new Set(['inviare', 'sciare', 'spiare', 'avviare', 'obliare']);   // tu invii, che io invii, che loro inviino

// collect { file, lemma, tense, form } for every conjugation table in a JSON file
function collect(x, file, out, lemma) {
  if (Array.isArray(x)) { x.forEach(i => collect(i, file, out, lemma)); return; }
  if (!x || typeof x !== 'object') return;
  const lem = typeof x.lemma === 'string' ? x.lemma : lemma;
  for (const [k, v] of Object.entries(x)) {
    if (k === 'tenses' && v && typeof v === 'object' && !Array.isArray(v)) {
      for (const [tn, forms] of Object.entries(v)) if (Array.isArray(forms)) forms.forEach(f => typeof f === 'string' && out.push({ file, lemma: lem, tense: tn, form: f }));
    } else {
      collect(v, file, out, (v && typeof v === 'object' && !Array.isArray(v) && v.tenses) ? k : lem);
    }
  }
}

const rows = [];
for (const f of walkFiles(root)) {
  const rel = path.relative(root, f);
  if (!/(verbs[^/]*\.json|by-group|\/groups\/|lexicon\.json)/.test(rel) || /shards\//.test(rel)) continue;
  try { collect(JSON.parse(fs.readFileSync(f, 'utf8')), rel, rows, null); } catch (e) {}
}
ok(rows.length > 50000, `scanned ${rows.length} conjugated forms`);

const words = s => s.split(/[\s/]+/).map(w => w.replace(/^[!?.,;:()'’]+|[!?.,;:()'’]+$/g, '')).filter(Boolean);
const italian = rows.filter(r => /\/it\//.test(r.file) || /verbs-it\.json/.test(r.file));
const bad_it = italian.filter(r => r.lemma && r.lemma.endsWith('iare') && ['pres', 'subj', 'impv'].includes(r.tense) &&
  words(r.form).some(w => /ii(amo|ate)$/.test(w) || (!STRESSED_I.has(r.lemma) && /ii(no)?$/.test(w))));
ok(bad_it.length === 0, 'Italian -iare verbs have no doubled "ii" ' + bad_it.slice(0, 3).map(r => `${r.lemma}:${r.form}`).join(', '));

const greek = rows.filter(r => /\/el\//.test(r.file) || /verbs-el\.json/.test(r.file));
const bad_el = greek.filter(r => words(r.form).some(w => [...w.normalize('NFC')].filter(c => ACC.has(c)).length >= 2));
ok(bad_el.length === 0, 'Greek forms have at most one accent mark per word ' + bad_el.slice(0, 3).map(r => `${r.lemma}:${r.form}`).join(', '));

const triple = rows.filter(r => words(r.form).some(w => /(.)\1\1/u.test(w)));
ok(triple.length === 0, 'no form contains the same letter three times in a row ' + triple.slice(0, 3).map(r => `${r.lemma}:${r.form}`).join(', '));

// spot checks of verbs learners practise
const it = JSON.parse(fs.readFileSync(path.join(root, 'tools/it/coniugatore/data/verbs.json'), 'utf8'));
ok(JSON.stringify(it['studiare'].tenses.pres) === JSON.stringify(['studio', 'studi', 'studia', 'studiamo', 'studiate', 'studiano']), 'it studiare present tense');
ok(it['inviare'].tenses.pres[1] === 'invii' && it['inviare'].tenses.pres[3] === 'inviamo', 'it inviare keeps the stressed i (tu invii) but noi inviamo');
ok(Object.values(it).every(v => v.transcription && Array.isArray(v.examples) && v.examples.length), 'all Italian verbs have IPA and an example');
ok(it['parlare'].tenses.subj_trap && it['parlare'].tenses.subj_trap[0] === 'avessi parlato', 'it parlare congiuntivo trapassato');
ok(it['andare'].tenses.subj_trap && it['andare'].tenses.subj_trap[3] === 'fossimo andati', 'it andare congiuntivo trapassato agrees in gender/number');
ok(Object.values(it).every(v => Array.isArray(v.tenses.subj_trap) && v.tenses.subj_trap.length === 6), 'all Italian verbs have congiuntivo trapassato');
ok(it['parlare'].tenses.pass_rem.join('|') === 'parlai|parlasti|parlò|parlammo|parlaste|parlarono', 'it parlare passato remoto');
ok(it['essere'].tenses.pass_rem.join('|') === 'fui|fosti|fu|fummo|foste|furono', 'it essere passato remoto');
ok(it['dire'].tenses.pass_rem.join('|') === 'dissi|dicesti|disse|dicemmo|diceste|dissero', 'it dire passato remoto');
ok(it['parlare'].tenses.trap_rem[0] === 'ebbi parlato' && it['andare'].tenses.trap_rem[3] === 'fummo andati', 'it trapassato remoto auxiliary and agreement');
ok(Object.values(it).every(v => Array.isArray(v.tenses.pass_rem) && v.tenses.pass_rem.length === 6 && Array.isArray(v.tenses.trap_rem) && v.tenses.trap_rem.length === 6), 'all Italian verbs have passato and trapassato remoto');
ok(it['sostenere'].tenses.pass_rem[0] === 'sostenni' && it['fondere'].tenses.part[0] === 'fuso', 'advanced Italian irregulars keep their stems and participles');
ok(it['dovere'].tenses.subj[4] === 'che voi dobbiate' && it['disfare'].tenses.pres[2] === 'disfà', 'Italian irregular spelling corrections stay fixed');
ok(it['tenere'].tenses.pres[0] === 'tengo' && it['tenere'].tenses.fut[0] === 'terrò', 'Italian tenere has its irregular stem');
ok(it['tenere'].family && it['tenere'].family.members.some((m) => m.verb === 'ottenere'), 'Italian tenere family links to ottenere');
ok(Object.values(it).filter(v => ['B2', 'C1', 'C2'].includes(v.level)).length >= 10, 'Italian verb data includes advanced levels');
const itNouns = JSON.parse(fs.readFileSync(path.join(root, 'tools/it/genere/data/nouns.json'), 'utf8'));
ok(Object.values(itNouns).every(v => v.transcription && Array.isArray(v.examples) && v.examples.length), 'all Italian nouns have IPA and an example');
const ru = JSON.parse(fs.readFileSync(path.join(root, 'tools/ru/spryazhenie/data/verbs.json'), 'utf8'));
ok(ru['вести'] && ru['вести'].family && ru['вести'].family.root === 'вести', 'ru вести has a verb family');
ok(ru['провести'] && ru['провести'].family_root === 'вести', 'ru провести points back to вести');
const stripStress = (value) => String(value).normalize('NFD').replace(/\p{M}/gu, '');
ok(stripStress(ru['провести'].tenses.fut[0]) === 'я проведу' && stripStress(ru['провести'].tenses.past[1]) === 'она провела', 'ru провести keeps the base pattern without duplicated prefixes');
ok(!Object.values(ru['провести'].tenses).flat().some(f => f.includes('про-про')), 'ru family forms have no duplicated prefix');
const itFamily = JSON.parse(fs.readFileSync(path.join(root, 'tools/it/coniugatore/data/verbs.json'), 'utf8'));
ok(itFamily['mettere'].family && itFamily['ammettere'].family_root === 'mettere', 'it mettere family links to ammettere');
const en = JSON.parse(fs.readFileSync(path.join(root, 'tools/en/irregular-verbs/data/verbs.json'), 'utf8'));
ok(en['do'].family && en['undo'].family_root === 'do' && en['undo'].base === 'undo', 'en do family links to undo');
const el = JSON.parse(fs.readFileSync(path.join(root, 'tools/el/klisi-rimaton/data/verbs.json'), 'utf8'));
ok(el['σκέφτομαι'].tenses.pres[3] === 'σκεφτόμαστε', 'el σκέφτομαι: σκεφτόμαστε');

const fr = JSON.parse(fs.readFileSync(path.join(root, 'tools/fr/conjugeur/data/verbs.json'), 'utf8'));
const frBadMeta = Object.entries(fr).filter(([, v]) => !v.id?.endsWith(':verb') || !v.group_id || !v.group_label);
ok(frBadMeta.length === 0, 'fr verbs carry verb ids and group metadata ' + frBadMeta.slice(0, 3).map(([w]) => w).join(', '));
const frPhrases = Object.keys(fr).filter((w) => /\s/.test(w) && !/^s'|^se /.test(w));
ok(frPhrases.length === 0, 'fr conjugation has no multi-word phrases ' + frPhrases.slice(0, 3).join(', '));
ok(fr['contredire'].tenses.indicatif_present[4] === 'vous contredisez', 'fr contredire keeps vous contredisez');
ok(fr['haïr'].tenses.indicatif_present[0] === 'je hais', 'fr haïr keeps the aspirated h (je hais)');
ok(fr['se souvenir'].tenses.imperatif[0] === 'souviens-toi !', 'fr se souvenir imperative is souviens-toi');

console.log(fails ? 'FAILURES: ' + fails : 'ALL VERB FORM CHECKS PASSED');
process.exit(fails ? 1 : 0);
