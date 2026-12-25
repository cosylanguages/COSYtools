#!/usr/bin/env node
/**
 * Resolver and lexicon-entry tests on a small synthetic COSYdictionary index, so they run in CI without
 * a COSYdictionary checkout. Each case is a bug that once shipped in the id maps or the lexicon snapshots:
 *   - COSYdictionary stores the grammatical form of adjectives and most function words in `pos` only.
 *   - Accent folding put "zählen" (count) and "zahlen" (pay) in one bucket, and the first one won.
 *   - Definitions and examples live in entry.cefr_views[level]; relations are ids, not words.
 */
const { lexicalEntry, normalize, resolve } = require('./lib/cosydictionary-resolver.cjs');

let fails = 0;
const ok = (condition, message) => {
    if (!condition) { fails += 1; console.log('FAIL', message); } else { console.log('ok  ', message); }
};

function makeIndex(lang, entries) {
    const table = new Map();
    const byId = {};
    for (const entry of entries) {
        byId[entry.id] = entry;
        const key = normalize(entry.word);
        if (!table.has(key)) table.set(key, []);
        table.get(key).push(entry);
    }
    return { byLang: { [lang]: table }, byId };
}

// 1. pos-only adjectives resolve; form wins when both exist.
{
    const index = makeIndex('en', [
        { id: 'en:afraid:adjective', word: 'afraid', pos: 'adjective', level: 'A1' },
        { id: 'en:addicted-to:adjective', word: 'addicted to', pos: 'adjective', level: 'B2' },
        { id: 'en:call-off:phrasal_verb', word: 'call off', form: 'phrasal_verb', pos: 'verb', level: 'B1' }
    ]);
    const idOf = (key, type) => (resolve(index, 'en', key, {}, type) || {}).id;
    ok(idOf('afraid', 'adjectives') === 'en:afraid:adjective', 'a pos-only adjective resolves');
    ok(idOf('addicted to', 'adjectives') === 'en:addicted-to:adjective', 'a pos-only adjective phrase resolves to its own entry');
    ok(idOf('call off', 'verbs') === 'en:call-off:phrasal_verb', 'form still wins over pos for phrasal verbs');
}

// 2. Accent folding must not swap two different words, whatever order they are stored in.
for (const order of [['zahlen', 'zaehlen'], ['zaehlen', 'zahlen']]) {
    const entries = {
        zahlen: { id: 'de:zahlen:verb', word: 'zahlen', form: 'verb', level: 'A1' },
        zaehlen: { id: 'de:zaehlen:verb', word: 'zählen', form: 'verb', level: 'A1' }
    };
    const index = makeIndex('de', order.map((key) => entries[key]));
    const idOf = (key) => (resolve(index, 'de', key, {}, 'verbs') || {}).id;
    ok(idOf('zählen') === 'de:zaehlen:verb', `zählen resolves to count, not pay (stored order: ${order.join(', ')})`);
    ok(idOf('zahlen') === 'de:zahlen:verb', `zahlen resolves to pay (stored order: ${order.join(', ')})`);
}

// 3. An adjective that starts with a reflexive prefix is not stripped into another word.
{
    const index = makeIndex('it', [
        { id: 'it:vero:adjective', word: 'vero', pos: 'adjective', level: 'A1' },
        { id: 'it:severo:adjective', word: 'severo', pos: 'adjective', level: 'C1' }
    ]);
    const found = resolve(index, 'it', 'severo con', { prepositions: ['con'] }, 'adjectives');
    ok(found && found.id === 'it:severo:adjective', '"severo con" resolves to severo, not vero');
}

// 4. Lexical entries read the level view and turn relation ids into words.
{
    const byId = {
        'en:assent:verb': { id: 'en:assent:verb', word: 'assent' },
        'en:concur:verb': { id: 'en:concur:verb', word: 'concur' }
    };
    const entry = {
        id: 'en:accede:verb', word: 'accede', level: 'C2', introduced_at: 'C2', pos: 'verb',
        synonym_ids: ['en:assent:verb', 'en:concur:verb', 'en:missing:verb'], unresolved_synonyms: ['acquiesce'],
        antonym_ids: [], unresolved_antonyms: [],
        cefr_views: {
            B2: { definitions: ['lower view'], examples: ['lower example'] },
            C2: { definitions: ['own level view'], examples: ['own level example'], usage_note: 'x' }
        }
    };
    const out = lexicalEntry(entry, byId);
    ok(out.definitions[0] === 'own level view' && out.examples[0] === 'own level example', 'definitions and examples come from the entry level view');
    ok(JSON.stringify(out.synonyms) === JSON.stringify(['assent', 'concur', 'acquiesce']), 'synonym ids become words, unresolved words are kept, unknown ids are skipped');
    ok(out.antonyms === undefined, 'empty relations are left out');
    ok(out.usage_note === undefined, 'fields outside the snapshot shape are not copied');

    const older = lexicalEntry({ id: 'x:y:verb', word: 'y', definitions: ['top level'], examples: ['top'], cefr_views: { A1: { definitions: ['view'] } } }, {});
    ok(older.definitions[0] === 'top level', 'top-level definitions still win when the older data shape appears');

    const noLevelMatch = lexicalEntry({ id: 'x:z:verb', word: 'z', level: 'B1', cefr_views: { C1: { definitions: ['c1'] }, A2: { definitions: ['a2'] } } }, {});
    ok(noLevelMatch.definitions[0] === 'a2', 'with no view for the entry level, the lowest existing view is used');
}

if (fails) { console.log(`\nFAILURES: ${fails}`); process.exit(1); }
console.log('\nall resolver fixture checks passed');
