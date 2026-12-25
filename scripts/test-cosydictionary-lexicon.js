#!/usr/bin/env node
/**
 * Validates the generated COSYdictionary lexical snapshots and the merge helper.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { SCHEMA, buildLexicon } = require('./lib/cosydictionary-lexicon.cjs');
const { findRoot, loadIndex, resolve } = require('./lib/cosydictionary-resolver.cjs');
const { DATASETS, LANGUAGES } = require('./lib/form-datasets.cjs');

const ROOT = path.resolve(__dirname, '..');
let failures = 0;
const ok = (condition, message) => {
    if (condition) console.log(`ok   ${message}`);
    else { failures += 1; console.error(`FAIL ${message}`); }
};

function read(lang) {
    return JSON.parse(fs.readFileSync(path.join(ROOT, `shared/data/cosydictionary-lexicon-${lang}.json`), 'utf8'));
}

const drillFields = ['grammar_rule', 'common_mistake', 'noun_parallel', 'prepositions', 'pattern', 'is_phrasal', 'case'];
const snapshots = Object.fromEntries(LANGUAGES.map((lang) => [lang, read(lang)]));

for (const lang of LANGUAGES) {
    const snapshot = snapshots[lang];
    ok(snapshot.schema === SCHEMA, `${lang}: snapshot schema`);
    ok(snapshot.language === lang, `${lang}: snapshot language`);
    ok(snapshot.entries && Object.keys(snapshot.entries).length > 0, `${lang}: snapshot has entries`);
    const badId = Object.keys(snapshot.entries).filter((id) => !id.startsWith(`${lang}:`));
    ok(badId.length === 0, `${lang}: every key is a ${lang} entry id`);
    const badFields = Object.values(snapshot.entries).filter((entry) => drillFields.some((field) => entry[field] !== undefined));
    ok(badFields.length === 0, `${lang}: no drill-only fields leaked into the snapshot`);
    const badDefs = Object.values(snapshot.entries).filter((entry) => entry.definitions && (!Array.isArray(entry.definitions) || !entry.definitions.length));
    ok(badDefs.length === 0, `${lang}: definitions are non-empty arrays when present`);
}

ok(snapshots.fr.entries['fr:aimer:verb']?.definitions?.[0].includes('Ressentir'), 'fr: aimer carries the COSYdictionary definition');
ok(snapshots.fr.entries['fr:avoir-besoin-de:phrase']?.word === 'avoir besoin de', 'fr: phrase uses the real COSYdictionary entry');
ok(snapshots.en.entries['en:break:verb']?.transcription === '/breɪk/', 'en: break carries the COSYdictionary transcription');
ok(snapshots.el.entries['el:anthropos:noun']?.gender === 'masculine', 'el: noun carries the COSYdictionary gender');
ok(snapshots.ru.entries['ru:dom:noun']?.gender === 'masculine', 'ru: noun carries the COSYdictionary gender');

const helperSource = fs.readFileSync(path.join(ROOT, 'shared/js/cosydictionary-lexicon.js'), 'utf8');
const context = {
    console,
    URL,
    fetch: async () => ({ ok: false, json: async () => ({ entries: {} }) }),
    document: { currentScript: { src: 'https://example.test/shared/js/cosydictionary-lexicon.js' } },
    location: { href: 'https://example.test/tools/fr/regime/' }
};
context.globalThis = context;
context.window = context;
vm.createContext(context);
vm.runInContext(helperSource, context);

const merged = context.COSYDictionaryLexicon.merge(
    { definition: 'local', examples: ['Local example.'], grammar_rule: 'keep me', prepositions: ['de'] },
    { id: 'fr:aimer:verb', definitions: ['Canonical definition.'], examples: ['Canonical example.'], level: 'A1', transcription: '/e.me/' }
);
ok(merged.definition === 'Canonical definition.', 'merge: canonical definition wins');
ok(merged.examples.includes('Canonical example.') && merged.examples.includes('Local example.'), 'merge: examples are combined');
ok(merged.grammar_rule === 'keep me' && merged.prepositions[0] === 'de', 'merge: drill fields survive');
ok(merged.lexicalSource === 'cosydictionary' && merged.lexicalId === 'fr:aimer:verb', 'merge: provenance is recorded');
const localized = context.COSYDictionaryLexicon.merge({ gender: 'Αρσενικό', plural: 'άνθρωποι', transitivity: 'Intransitive' }, { id: 'el:anthropos:noun', gender: 'masculine', plural: 'anthropoi', transitivity: 'intransitive' });
ok(localized.gender === 'Αρσενικό' && localized.lexicalGender === 'masculine', 'merge: localized gender labels stay local');
ok(localized.transitivity === 'Intransitive' && localized.lexicalTransitivity === 'intransitive', 'merge: localized transitivity labels stay local');

function drillEntry(lang, key) {
    for (const dataset of DATASETS.filter((item) => item.lang === lang)) {
        const db = JSON.parse(fs.readFileSync(path.join(ROOT, dataset.file), 'utf8'));
        if (db[key]) return { dataset, entry: db[key] };
    }
    return null;
}

function resolvesTo(lang, key, type, expectedId) {
    const found = drillEntry(lang, key);
    if (!found) return false;
    const resolved = resolve(index, lang, key, found.entry, found.dataset.type);
    return resolved ? resolved.id === expectedId : expectedId === null;
}

let root = null;
try { root = findRoot(); } catch (error) { /* CI may not check out COSYdictionary */ }
let index = null;
if (root) index = loadIndex(root);

if (root) {
    const rebuilt = buildLexicon({ cosydictionaryRoot: root }).entries;
    for (const lang of LANGUAGES) {
        ok(JSON.stringify(rebuilt[lang]) === JSON.stringify(snapshots[lang].entries), `${lang}: snapshot is current with COSYdictionary`);
    }
    ok(resolvesTo('el', 'η ανάγκη', 'nouns', 'el:anagki:noun'), 'resolver: Greek article is ignored');
    ok(resolvesTo('el', 'πιστεύω σε', 'verbs', 'el:pisteyo:verb'), 'resolver: Greek preposition is ignored');
    ok(resolvesTo('el', 'πάω', 'conjugate', 'el:pigaino:verb'), 'resolver: declared COSYdictionary id wins over spelling');
    ok(resolvesTo('fr', 'se laver', 'verbs', 'fr:se-laver:verb'), 'resolver: French reflexive maps to its own entry');
    ok(resolvesTo('fr', "s'obliger", 'verbs', 'fr:s-obliger:verb'), 'resolver: French elided reflexive maps to its own entry');
    ok(resolvesTo('fr', 'se fier', 'verbs', 'fr:se-fier:verb'), 'resolver: a reflexive verb maps to its own entry');
    ok(resolvesTo('it', 'ricordarsi di', 'verbs', 'it:ricordare:verb'), 'resolver: Italian reflexive maps to its base verb');
    ok(resolvesTo('en', 'call off', 'verbs', 'en:call-off:phrasal_verb'), 'resolver: a phrasal verb maps to its phrasal entry');
} else {
    console.log('skip snapshot freshness: COSYdictionary checkout not found');
}

if (failures) {
    console.error(`FAILURES: ${failures}`);
    process.exit(1);
}
console.log('ALL COSYDICTIONARY LEXICON CHECKS PASSED');
