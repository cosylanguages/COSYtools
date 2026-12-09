const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const nounsPath = path.join(root, 'tools', 'ru', 'rod-padezhi', 'data', 'nouns.json');
const nouns = JSON.parse(fs.readFileSync(nounsPath, 'utf8'));

const stripAccents = (s) => s.replace(/[\u0300-\u036f]/g, '');
const normalizeYo = (s) => stripAccents(s).toLowerCase().replace(/ё/g, 'е');
const vowelCount = (s) => (s.toLowerCase().match(/[аеёиоуыэюя]/g) || []).length;

const CASES = ['nom_sing', 'gen_sing', 'dat_sing', 'acc_sing', 'ins_sing', 'pre_sing',
    'nom_plur', 'gen_plur', 'dat_plur', 'acc_plur', 'ins_plur', 'pre_plur'];
const SINGULAR = CASES.slice(0, 6);
const PLURAL = CASES.slice(6);
const GENDERS = new Set(['Мужской', 'Женский', 'Средний', 'Не имеет', 'Мужской / Женский', 'Мужской (Мн.ч.)']);

const seen = new Map();
let pluralOnly = 0;

for (const [lemma, data] of Object.entries(nouns)) {
    assert(data.gender && GENDERS.has(data.gender), `${lemma}: unexpected gender "${data.gender}"`);
    assert(data.level, `${lemma}: missing level`);
    assert(data.definition && data.definition.trim(), `${lemma}: missing definition`);
    assert(data.cases && typeof data.cases === 'object', `${lemma}: missing cases`);
    assert(!data.needs_review, `${lemma}: still marked needs_review`);

    for (const field of ['definition', 'usage_hint', 'grammar_rule']) {
        const text = data[field] || '';
        assert(!/\b(?!(?:I{1,3}|IV|V|VI{1,3}|IX|X)\b)[A-Za-z]{2,}\b/.test(text), `${lemma}: non-Russian text in ${field}: ${text}`);
    }

    for (const slot of CASES) {
        assert(typeof data.cases[slot] === 'string' && data.cases[slot].trim(), `${lemma}: missing case ${slot}`);
        const form = data.cases[slot];
        if (form === '—') continue;
        assert(!/\u0301\u0301/.test(form) && !/ё\u0301/.test(form), `${lemma}: doubled accent in ${slot}: ${form}`);
        if (vowelCount(form) > 1) {
            assert(form.includes('\u0301') || form.toLowerCase().includes('ё'),
                `${lemma}: ${slot} has no stress mark: ${form}`);
        }
    }

    const nom = normalizeYo(data.cases.nom_sing);
    if (nom !== '—') {
        assert(nom === normalizeYo(lemma), `${lemma}: nom_sing "${data.cases.nom_sing}" does not match the lemma`);
        assert(!seen.has(nom), `${lemma}: duplicate nominative singular, also used by ${seen.get(nom)}`);
        seen.set(nom, lemma);
    }

    if (data.pluralOnly) {
        pluralOnly++;
        assert(SINGULAR.every((slot) => data.cases[slot] === '—'), `${lemma}: plural-only noun must not have singular forms`);
        assert(PLURAL.every((slot) => data.cases[slot] !== '—'), `${lemma}: plural-only noun is missing a plural form`);
    } else {
        assert(CASES.every((slot) => data.cases[slot] !== '—'), `${lemma}: non-plural-only noun has an empty case`);
    }
}

console.log(`Russian noun validation passed! Total nouns: ${Object.keys(nouns).length} (plural-only: ${pluralOnly})`);
