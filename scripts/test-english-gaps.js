#!/usr/bin/env node
/**
 * English coverage guard: full conjugation, nouns/articles, core prepositions,
 * syntax patterns and speaking scenarios added to close the learner gaps.
 */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(ROOT, relative), 'utf8'));

const catalog = readJson('catalog.json');
for (const id of ['en-irregular-verbs', 'en-verb-prep', 'en-nouns', 'en-core-prepositions', 'en-syntax', 'en-speaking-bot']) {
    assert.ok(catalog.some(tool => tool.id === id), `catalog entry ${id} is missing`);
}

// Full conjugation engine
const source = fs.readFileSync(path.join(ROOT, 'tools/en/irregular-verbs/js/engine.js'), 'utf8');
const context = { console, window: {}, document: { addEventListener() {} } };
vm.createContext(context);
vm.runInContext(source + '\nthis.EnglishIrregularVerbsEngine = EnglishIrregularVerbsEngine;', context);
const Engine = context.EnglishIrregularVerbsEngine;
assert.ok(Engine, 'English verb engine class is missing');
const engine = Object.create(Engine.prototype);

const verbData = readJson('tools/en/irregular-verbs/data/verbs.json');
assert.strictEqual(verbData.run.group, 'vowel_change', 'run must not be grouped as add -en/-n');
assert.strictEqual(verbData.outrun.group, 'vowel_change', 'outrun must not be grouped as add -en/-n');
assert.strictEqual(verbData.overrun.group, 'vowel_change', 'overrun must not be grouped as add -en/-n');
const sharedVerbs = readJson('shared/data/verbs-en.json');
assert.strictEqual(sharedVerbs.run.group, 'vowel_change', 'shared English verb data must match the tool data');
assert.deepStrictEqual(sharedVerbs, verbData, 'shared English verb data must match the tool data exactly');

const byGroupDir = path.join(ROOT, 'tools/en/irregular-verbs/data/by-group');
const byGroupVerbs = {};
for (const file of fs.readdirSync(byGroupDir).filter(name => name.endsWith('.json'))) {
    const group = file.replace(/\.json$/, '');
    for (const [key, entry] of Object.entries(readJson(`tools/en/irregular-verbs/data/by-group/${file}`))) {
        assert.ok(!byGroupVerbs[key], `duplicate verb ${key} across by-group shards`);
        assert.strictEqual(entry.group, group, `${key} is in the ${group} shard but labelled ${entry.group}`);
        byGroupVerbs[key] = entry;
    }
}
assert.deepStrictEqual(byGroupVerbs, verbData, 'by-group shards must match verbs.json exactly');

assert.strictEqual(engine.getIngForm('work'), 'working');
assert.strictEqual(engine.getIngForm('study'), 'studying');
assert.strictEqual(engine.getIngForm('make'), 'making');
assert.strictEqual(engine.getIngForm('die'), 'dying');
assert.strictEqual(engine.getIngForm('see'), 'seeing');
assert.strictEqual(engine.getIngForm('stop'), 'stopping');
assert.strictEqual(engine.getIngForm('prefer'), 'preferring');
assert.strictEqual(engine.getIngForm('panic'), 'panicking');
assert.strictEqual(engine.getIngForm('travel'), 'travelling');
assert.strictEqual(engine.getIngForm('be'), 'being');
assert.strictEqual(engine.getIngForm('begin'), 'beginning');
assert.strictEqual(engine.getIngForm('forget'), 'forgetting');
assert.strictEqual(engine.getIngForm('quit'), 'quitting');
assert.strictEqual(engine.getIngForm('split'), 'splitting');
assert.strictEqual(engine.getRegularForms('embed').past, 'embedded');
assert.strictEqual(engine.getRegularForms('transmit').past, 'transmitted');
assert.strictEqual(engine.getRegularForms('program').past, 'programmed');
assert.strictEqual(engine.getRegularForms('equip').past, 'equipped');
assert.strictEqual(engine.getRegularForms('input').past, 'inputted');
assert.strictEqual(engine.getRegularForms('output').past, 'outputted');
assert.strictEqual(engine.getIngForm('input'), 'inputting');
assert.strictEqual(engine.getIngForm('output'), 'outputting');
assert.strictEqual(engine.getIngForm('program'), 'programming');
assert.strictEqual(engine.getIngForm('equip'), 'equipping');
assert.strictEqual(engine.getIngForm('embed'), 'embedding');
assert.strictEqual(engine.getIngForm('transmit'), 'transmitting');

const work = engine.buildConjugation({ base: 'work', past_simple: 'worked', past_participle: 'worked', third_person_singular: 'works' });
const workI = work.rows.find(row => row.label === 'I');
const workHe = work.rows.find(row => row.label === 'He / She / It');
assert.strictEqual(workI.cells.present, 'work');
assert.strictEqual(workHe.cells.present, 'works');
assert.strictEqual(workI.cells.present_cont, 'am working');
assert.strictEqual(workHe.cells.present_perfect, 'has worked');
assert.strictEqual(workI.cells.past, 'worked');
assert.strictEqual(workI.cells.future, 'will work');
assert.strictEqual(workI.cells.conditional_perfect, 'would have worked');

const study = engine.buildConjugation({ base: 'study', past_simple: 'studied', past_participle: 'studied', third_person_singular: 'studies' });
assert.strictEqual(study.rows.find(row => row.label === 'He / She / It').cells.present, 'studies');
assert.strictEqual(study.rows.find(row => row.label === 'I').cells.present_cont, 'am studying');

const be = engine.buildConjugation({ base: 'be', past_simple: 'was/were', past_participle: 'been', third_person_singular: 'is' });
assert.strictEqual(be.rows.find(row => row.label === 'I').cells.present, 'am');
assert.strictEqual(be.rows.find(row => row.label === 'You').cells.past, 'were');
assert.strictEqual(be.rows.find(row => row.label === 'He / She / It').cells.present_perfect, 'has been');
assert.strictEqual(be.rows.find(row => row.label === 'I').cells.present_perfect_cont, '—');

// Nouns, plurals and articles
const nouns = readJson('tools/en/nouns/data/nouns.json');
assert.ok(nouns.length >= 50, 'noun dataset is too small');
assert.strictEqual(new Set(nouns.map(noun => noun.word)).size, nouns.length, 'duplicate noun lemmas');
for (const noun of nouns) {
    for (const field of ['word', 'countability', 'plural_type', 'article', 'level', 'definition', 'example']) {
        assert.ok(noun[field], `${noun.word}: missing ${field}`);
    }
    if (noun.countability === 'uncountable') assert.strictEqual(noun.plural, '', `${noun.word}: uncountable nouns must not have a plural`);
    if (['a', 'an'].includes(noun.article)) assert.strictEqual(noun.countability, 'countable', `${noun.word}: a/an only for countable nouns`);
    if (noun.plural_type !== 'irregular') {
        const expectedPlural = {
            regular: noun.word + 's',
            es: noun.word + 'es',
            ies: noun.word.slice(0, -1) + 'ies',
            ves: (noun.word.endsWith('fe') ? noun.word.slice(0, -2) : noun.word.slice(0, -1)) + 'ves',
            oes: noun.word + 'es',
            os: noun.word + 's',
            same: noun.word,
            uncountable: ''
        }[noun.plural_type];
        assert.ok(expectedPlural !== undefined, `${noun.word}: unknown plural_type ${noun.plural_type}`);
        assert.strictEqual(noun.plural, expectedPlural, `${noun.word}: plural does not match ${noun.plural_type}`);
    }
}
const byWord = Object.fromEntries(nouns.map(noun => [noun.word, noun]));
assert.strictEqual(byWord.child.plural, 'children');
assert.strictEqual(byWord.city.plural, 'cities');
assert.strictEqual(byWord.knife.plural, 'knives');
assert.strictEqual(byWord.tomato.plural, 'tomatoes');
assert.strictEqual(byWord.glass.plural_type, 'es');
assert.strictEqual(byWord.glass.plural, 'glasses');
assert.strictEqual(byWord.sheep.plural, 'sheep');
assert.strictEqual(byWord.apple.article, 'an');
assert.strictEqual(byWord.hour.article, 'an');
assert.strictEqual(byWord.university.article, 'a');
assert.strictEqual(byWord.information.countability, 'uncountable');

// Verb + preposition metadata
const verbPrep = readJson('tools/en/verb-prep/data/verbs.json');
assert.strictEqual(verbPrep['in charge of'].transitivity_code, 'VT');
assert.strictEqual(verbPrep['in charge of'].transitivity, 'Transitive');
assert.ok(verbPrep['agree to'].common_mistake.includes('proposal'), 'agree to should contrast proposal/request with person');
assert.ok(verbPrep['agree to'].common_mistake.includes('person'), 'agree to mistake should name the person contrast');

// Core prepositions
for (const [file, minimum] of [
    ['tools/en/particles/prepositions_place.json', 10],
    ['tools/en/particles/prepositions_time.json', 10],
    ['tools/en/particles/prepositions_direction.json', 10],
    ['tools/en/particles/dependent_prepositions.json', 10]
]) {
    const data = readJson(file);
    assert.ok(data.rules.length >= minimum, `${file}: too few rules`);
    assert.strictEqual(new Set(data.rules.map(rule => rule.preposition)).size, data.rules.length, `${file}: duplicate rule terms`);
    for (const rule of data.rules) {
        assert.ok(rule.preposition && rule.rule && rule.example, `${file}: incomplete rule`);
    }
}

// Syntax patterns
const patterns = readJson('tools/en/syntax/data/patterns.json');
assert.ok(patterns.length >= 20, 'syntax dataset is too small');
assert.strictEqual(new Set(patterns.map(pattern => pattern.id)).size, patterns.length, 'duplicate syntax ids');
for (const pattern of patterns) {
    assert.ok(pattern.pattern && pattern.explanation, `${pattern.id}: missing pattern/explanation`);
    assert.ok(Array.isArray(pattern.examples) && pattern.examples.length >= 2, `${pattern.id}: too few examples`);
    assert.ok(pattern.quiz && Array.isArray(pattern.quiz.options), `${pattern.id}: missing quiz`);
    assert.strictEqual(pattern.quiz.options.length, 4, `${pattern.id}: quiz needs four options`);
    assert.ok(pattern.quiz.answer >= 0 && pattern.quiz.answer < pattern.quiz.options.length, `${pattern.id}: invalid answer index`);
    assert.strictEqual(new Set(pattern.quiz.options).size, 4, `${pattern.id}: duplicate quiz options`);
}

// Speaking scenarios
const speaking = readJson('tools/en/speaking-bot/data/scenarios.json').scenarios;
assert.ok(speaking.length >= 9, 'speaking scenario set is too small');
assert.strictEqual(new Set(speaking.map(scenario => scenario.id)).size, speaking.length, 'duplicate scenario ids');
for (const scenario of speaking) {
    assert.ok(scenario.turns.length >= 4, `${scenario.id}: too few turns`);
    for (const turn of scenario.turns) {
        assert.ok(turn.bot && turn.accept && turn.hint && turn.model, `${scenario.id}: incomplete turn`);
    }
}

console.log(`English gap checks passed: ${nouns.length} nouns, ${patterns.length} syntax patterns, ${speaking.length} speaking scenarios, full conjugation engine.`);
