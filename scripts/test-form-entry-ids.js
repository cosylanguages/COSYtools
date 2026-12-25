#!/usr/bin/env node
/**
 * Keeps the generated form-entry maps aligned with the tool datasets and the
 * COSYdictionary resolver. With a COSYdictionary checkout the comparison is exact; without
 * one it still checks structure and known canonical ids.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { buildMaps } = require('./lib/form-entry-map.cjs');
const { findRoot } = require('./lib/cosydictionary-resolver.cjs');
const { LANGUAGES } = require('./lib/form-datasets.cjs');

const ROOT = path.resolve(__dirname, '..');
let failures = 0;

function ok(condition, message) {
    if (condition) {
        console.log(`ok   ${message}`);
    } else {
        failures += 1;
        console.error(`FAIL ${message}`);
    }
}

function loadMap(lang) {
    const source = fs.readFileSync(path.join(ROOT, `shared/data/form-entry-ids-${lang}.js`), 'utf8');
    const context = { globalThis: {} };
    vm.runInNewContext(source, context);
    return context.globalThis.COSY_FORM_ENTRY_IDS || {};
}

let root = null;
try { root = findRoot(); } catch (error) { /* CI may not check out COSYdictionary */ }
const actual = Object.fromEntries(LANGUAGES.map((lang) => [lang, loadMap(lang)]));
const expected = root ? buildMaps({ cosydictionaryRoot: root }).maps : null;

for (const lang of LANGUAGES) {
    const map = actual[lang];
    const keys = Object.keys(map);
    ok(keys.length > 0, `${lang}: generated map is not empty`);

    if (expected) {
        const wanted = expected[lang];
        const missing = Object.keys(wanted).filter((key) => map[key] !== wanted[key]);
        ok(Object.keys(wanted).length === keys.length, `${lang}: ${Object.keys(wanted).length} entries`);
        ok(missing.length === 0, `${lang}: every dataset entry maps to its COSYdictionary id`);
    }

    const pattern = /^[a-z]{2,3}:[^#]+:[a-z_]+(?:#[a-z-]+(?::[a-z0-9-]+)?)?$/;
    const bad = keys.filter((key) => !pattern.test(map[key]));
    ok(bad.length === 0, `${lang}: every value is a canonical entry or item id`);
}

ok(actual.fr['cosy-fr-regime:verbs:avoir besoin'] === 'fr:avoir-besoin-de:phrase#collocation', 'fr: uses the real COSYdictionary phrase id');
ok(actual.en['cosy-en-verb-prep:verbs:depend'] === 'en:depend:verb#verb-preposition:on', 'en: keeps the governed preposition detail');
ok(actual.en['cosy-en-irregular-verbs:conjugate:break'] === 'en:break:verb', 'en: irregular verbs map to their base entry');
ok(actual.el['cosy-el-genos-ptoseis:cases:nom_sing:άνθρωπος'] === 'el:anthropos:noun#declension:nom-sing', 'el: declension cases map to the canonical entry');
ok(actual.ru['cosy-ru-rod-padezhi:cases:gen_sing:дом'] === 'ru:dom:noun#declension:gen-sing', 'ru: declension cases map to the canonical entry');

if (failures) {
    console.error(`FAILURES: ${failures}`);
    process.exit(1);
}
console.log(`ALL FORM ENTRY ID CHECKS PASSED${root ? '' : ' (COSYdictionary checkout not found; structural checks only)'}`);
