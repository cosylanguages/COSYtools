const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const verbsPath = path.join(root, 'tools', 'ru', 'spryazhenie', 'data', 'verbs.json');
const verbs = JSON.parse(fs.readFileSync(verbsPath, 'utf8'));

const stripAccents = (s) => s.replace(/[\u0300-\u036f]/g, '');
const stripPronoun = (s) => s.replace(/^(я|ты|он\/она́|он|она|оно́|оно|мы|вы|они́|они)\s+/i, '').trim();
const firstWord = (s) => stripAccents(stripPronoun(s)).split(/\s+/)[0] || '';
const bareForm = (s) => stripAccents(stripPronoun(s)).replace(/!$/, '').trim();

let totalVerbs = 0;
let perfectiveVerbs = 0;
let imperfectiveVerbs = 0;

for (const [verb, data] of Object.entries(verbs)) {
    totalVerbs++;
    assert(data.group, `Verb ${verb} missing group`);
    assert(data.level, `Verb ${verb} missing level`);
    assert(data.definition && data.definition.trim(), `Verb ${verb} missing definition`);
    assert(Array.isArray(data.antonyms), `Verb ${verb} antonyms must be an array`);
    assert(data.antonyms.every((a) => typeof a === 'string' && a.trim()), `Verb ${verb} invalid antonym`);
    assert(data.tenses, `Verb ${verb} missing tenses object`);
    assert(!data.needs_review, `Verb ${verb} still marked needs_review`);

    for (const field of ['definition', 'usage_hint', 'grammar_rule']) {
        const text = data[field] || '';
        assert(!/\b(?![IVX]+\b)[A-Za-z]{2,}\b/.test(text), `Verb ${verb} has non-Russian text in ${field}: ${text}`);
    }

    const t = data.tenses;
    assert(data.aspect === 'НСВ' || data.aspect === 'СВ', `Verb ${verb} has invalid aspect "${data.aspect}"`);
    assert(['1-е', '2-е', 'разноспрягаемое', 'особое'].includes(data.conjugation),
        `Verb ${verb} has invalid conjugation "${data.conjugation}"`);
    assert(!verb.includes(' '), `Verb ${verb} is a phrase; only the head verb belongs in the dataset`);
    assert(!data.pair || !data.pair.includes(' '), `Verb ${verb} has a phrase as its aspect pair: ${data.pair}`);
    assert(data.pair !== verb, `Verb ${verb} cannot be its own aspect pair`);
    assert(!data.pair || data.pair === '—' || !/[\u0300-\u036f]/.test(data.pair),
        `Verb ${verb} aspect pair must use the unaccented lemma key: ${data.pair}`);
    if (data.pair && data.pair !== '—' && verbs[data.pair]) {
        assert(verbs[data.pair].aspect !== data.aspect,
            `Verb ${verb} and its pair ${data.pair} must have opposite aspects`);
    }
    if (data.pair && data.pair !== '—') {
        assert(data.pair_infinitive, `Verb ${verb} missing accented pair_infinitive`);
        assert(!/[A-Za-z]{2,}/.test(data.pair_infinitive),
            `Verb ${verb} has non-Russian text in pair_infinitive: ${data.pair_infinitive}`);
    }
    assert(data.infinitive && stripAccents(data.infinitive) === verb,
        `Verb ${verb} has an invalid accented infinitive: ${data.infinitive}`);
    assert(typeof data.irregular === 'boolean', `Verb ${verb} missing boolean irregular flag`);

    const labels = {
        '1-е': '1-е спряжение',
        '2-е': '2-е спряжение',
        'разноспрягаемое': 'Разноспрягаемое',
        'особое': 'Особое спряжение',
    };
    assert(data.group === `${labels[data.conjugation]} (${data.aspect})`,
        `Verb ${verb}: group "${data.group}" does not match ${data.conjugation}/${data.aspect}`);

    const isPerfective = data.aspect === 'СВ';
    const isSpecial = data.conjugation === 'разноспрягаемое' || data.conjugation === 'особое';

    assert(Array.isArray(t.past) && t.past.length === 4, `Verb ${verb} must have 4 past forms`);
    assert(Array.isArray(t.fut) && t.fut.length === 6, `Verb ${verb} must have 6 future forms`);
    assert(Array.isArray(t.cond) && t.cond.length === 6, `Verb ${verb} must have 6 conditional forms`);
    assert(Array.isArray(t.impv) && (t.impv.length === 2 || (t.impv.length === 1 && t.impv[0] === '—')), `Verb ${verb} must have 2 imperative forms or ["—"]`);
    assert(Array.isArray(t.part) && t.part.length === 2, `Verb ${verb} must have a 2-slot participle array`);
    assert(Array.isArray(t.ger) && t.ger.length === 2, `Verb ${verb} must have a 2-slot gerund array`);

    for (const key of ['past', 'fut', 'cond']) {
        assert(t[key].every((form) => form && form.trim()), `Verb ${verb} has an empty ${key} form`);
    }

    if (isPerfective) {
        perfectiveVerbs++;
        assert(!t.pres || t.pres.length === 0, `Perfective verb ${verb} must NOT have present forms`);
        assert(!t.ger[0], `Perfective verb ${verb} must not have a present gerund`);
    } else {
        imperfectiveVerbs++;
        if (verb === 'быть') {
            assert(Array.isArray(t.pres) && t.pres.length === 0, `Verb быть must have an empty present array`);
        } else {
            assert(Array.isArray(t.pres) && t.pres.length === 6, `Imperfective verb ${verb} must have 6 present forms`);
        }
    }

    if (!isSpecial) {
        const forms = isPerfective ? t.fut : t.pres;
        const second = firstWord(forms[1]).replace(/(ся|сь)$/, '');
        if (data.conjugation === '2-е') {
            assert(second.endsWith('ишь'), `Verb ${verb}: 2-е спряжение, but 2sg is "${second}"`);
        } else {
            assert(/(ешь|ёшь)$/.test(second), `Verb ${verb}: 1-е спряжение, but 2sg is "${second}"`);
        }
    }

    for (const key of ['pres', 'past', 'fut']) {
        for (const form of t[key] || []) {
            assert(bareForm(form) !== stripAccents(verb), `Verb ${verb}: ${key} contains the infinitive instead of a finite form`);
        }
    }

    if (t.impv[0] !== '—') {
        for (const form of t.impv) {
            const clean = stripAccents(form).replace(/!$/, '').trim();
            assert(!/(ий|сй)$/.test(clean), `Verb ${verb}: malformed imperative "${form}"`);
            assert(!clean.includes('тьс'), `Verb ${verb}: malformed imperative "${form}"`);
            if (bareForm(form) === stripAccents(verb)) {
                assert(['расти', 'вырасти'].includes(verb), `Verb ${verb}: imperative repeats the infinitive`);
            }
        }
    }

    for (const form of t.part) {
        assert(!/(тьющий|тьвший|сющий|свший|зющий|звший|кющий|квший|гющий|гвший|бющий|бвший)$/.test(stripAccents(form)),
            `Verb ${verb}: malformed participle "${form}"`);
    }
}

const groupsDir = path.join(root, 'tools', 'ru', 'spryazhenie', 'data', 'by-group');
const merged = {};
for (const file of fs.readdirSync(groupsDir).filter((f) => f.endsWith('.json')).sort()) {
    Object.assign(merged, JSON.parse(fs.readFileSync(path.join(groupsDir, file), 'utf8')));
}
assert.deepStrictEqual(merged, verbs, 'by-group shards do not merge back into verbs.json');

const sharedPath = path.join(root, 'shared', 'data', 'verbs-ru.json');
assert.deepStrictEqual(JSON.parse(fs.readFileSync(sharedPath, 'utf8')), verbs,
    'shared/data/verbs-ru.json differs from the canonical tool dataset');

console.log(`Russian verb validation passed! Total verbs: ${totalVerbs} (Imperfective: ${imperfectiveVerbs}, Perfective: ${perfectiveVerbs})`);
