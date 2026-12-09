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
const DECLENSIONS = new Set(['1-е', '2-е', '3-е', 'разносклоняемое', 'несклоняемое', 'только мн. ч.']);
const DECLENSION_LABEL = {
    '1-е': '1-е склонение',
    '2-е': '2-е склонение',
    '3-е': '3-е склонение',
    'разносклоняемое': 'Разносклоняемое',
    'несклоняемое': 'Несклоняемое',
    'только мн. ч.': 'Только множественное число',
};
const PATTERNS = new Set([
    'стандартное', 'беглая гласная', 'наращение -ер-', 'супплетив',
    'особое мн. ч.', 'разносклоняемое', 'несклоняемое', 'только мн. ч.', 'составное',
]);

const seen = new Map();
let pluralOnly = 0;

for (const [lemma, data] of Object.entries(nouns)) {
    assert(data.gender && GENDERS.has(data.gender), `${lemma}: unexpected gender "${data.gender}"`);
    assert(data.level, `${lemma}: missing level`);
    assert(data.definition && data.definition.trim(), `${lemma}: missing definition`);
    assert(data.cases && typeof data.cases === 'object', `${lemma}: missing cases`);
    assert(!data.needs_review, `${lemma}: still marked needs_review`);
    assert(data.animacy === 'Одушевлённое' || data.animacy === 'Неодушевлённое',
        `${lemma}: unexpected animacy "${data.animacy}"`);
    assert(Array.isArray(data.antonyms), `${lemma}: antonyms must be an array`);
    assert(data.antonyms.every((a) => typeof a === 'string' && a.trim()), `${lemma}: invalid antonym`);
    assert(DECLENSIONS.has(data.declension), `${lemma}: unexpected declension "${data.declension}"`);
    assert(data.group === DECLENSION_LABEL[data.declension], `${lemma}: group "${data.group}" does not match declension "${data.declension}"`);
    assert(PATTERNS.has(data.pattern), `${lemma}: unexpected pattern "${data.pattern}"`);
    assert(typeof data.regular === 'boolean', `${lemma}: missing boolean regular flag`);
    assert(typeof data.irregular === 'boolean' && data.irregular === !data.regular,
        `${lemma}: irregular flag must be the opposite of regular`);
    const standardPatterns = new Set(['стандартное', 'составное']);
    assert(data.regular === standardPatterns.has(data.pattern),
        `${lemma}: regular flag does not match pattern "${data.pattern}"`);
    if (data.pluralOnly) {
        assert(data.declension === 'только мн. ч.' && data.pattern === 'только мн. ч.',
            `${lemma}: plural-only noun must be labelled "только мн. ч."`);
    }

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

    const accPlur = normalizeYo(data.cases.acc_plur);
    const nomPlur = normalizeYo(data.cases.nom_plur);
    const genPlur = normalizeYo(data.cases.gen_plur);
    if (accPlur !== '—' && nomPlur !== '—' && genPlur !== '—') {
        assert(accPlur === nomPlur || accPlur === genPlur,
            `${lemma}: accusative plural matches neither nominative nor genitive plural`);
        const inferred = accPlur === genPlur && accPlur !== nomPlur ? 'Одушевлённое' : 'Неодушевлённое';
        assert(data.animacy === inferred,
            `${lemma}: animacy "${data.animacy}" does not match the case table (${inferred})`);
    }

    const nom = normalizeYo(data.cases.nom_sing);
    if (nom !== '—') {
        assert(nom === normalizeYo(lemma), `${lemma}: nom_sing "${data.cases.nom_sing}" does not match the lemma`);
        assert(!seen.has(nom), `${lemma}: duplicate nominative singular, also used by ${seen.get(nom)}`);
        seen.set(nom, lemma);
    }

    if (data.pluralOnly) {
        pluralOnly++;
        assert(!data.singularOnly, `${lemma}: cannot be both plural-only and singular-only`);
        assert(SINGULAR.every((slot) => data.cases[slot] === '—'), `${lemma}: plural-only noun must not have singular forms`);
        assert(PLURAL.every((slot) => data.cases[slot] !== '—'), `${lemma}: plural-only noun is missing a plural form`);
    } else if (data.singularOnly) {
        assert(data.declension !== 'только мн. ч.', `${lemma}: singular-only noun cannot use the plural-only declension`);
        assert(SINGULAR.every((slot) => data.cases[slot] !== '—'), `${lemma}: singular-only noun is missing a singular form`);
        assert(PLURAL.every((slot) => data.cases[slot] === '—'), `${lemma}: singular-only noun must not have plural forms`);
    } else {
        assert(CASES.every((slot) => data.cases[slot] !== '—'), `${lemma}: non-plural-only noun has an empty case`);
    }
}

console.log(`Russian noun validation passed! Total nouns: ${Object.keys(nouns).length} (plural-only: ${pluralOnly})`);
