#!/usr/bin/env node
/**
 * Behavioural test: a learner who already has progress stored under an id
 * from an older form-entry map keeps that progress once the map is corrected.
 *
 * The store re-keys a card through its legacyId when the canonical id for the
 * same legacy key changes. Each scenario below is a real id that used to
 * differ between the committed maps and COSYdata:
 *   - collocation detail:   en:sorry-for:adjective#collocation  ->  en:sorry:adjective#collocation:for
 *   - umlaut handling:      de:zaehlen:verb#verb-preposition:zu ->  de:zahlen:verb#verb-preposition:zu
 *   - wrong entry (a bug):  it:vero:adjective#collocation:con   ->  it:severo:adjective#collocation:con
 *
 * Run with the shipped map: the learner is "migrated" from the old id to the
 * id the shipped map produces. It fails when a shipped map still holds a
 * superseded id.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const kit = [
    path.join(root, 'shared/vendor/practice-kit-scheduler.js'),
    path.join(root, 'shared/vendor/practice-kit-store.js'),
    path.join(root, 'shared/engines/srs-store.js')
];

let fails = 0;
const ok = (condition, message) => {
    if (!condition) { fails += 1; console.log('FAIL', message); } else { console.log('ok  ', message); }
};

function makeContext(storage, extraFiles = [], preset = null) {
    const localStorage = {
        getItem: (key) => (storage.has(key) ? storage.get(key) : null),
        setItem: (key, value) => storage.set(key, String(value)),
        removeItem: (key) => storage.delete(key)
    };
    const context = { console, localStorage, Date, Math, JSON, setTimeout, clearTimeout };
    context.window = context;
    context.global = context;
    context.self = context;
    vm.createContext(context);
    if (preset) context.COSY_FORM_ENTRY_IDS = preset;
    [kit[0], kit[1], ...extraFiles, kit[2]].forEach((file) => vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file }));
    return context;
}

const scenarios = [
    { lang: 'en', prefix: 'cosy-en-verb-prep', type: 'adjectives', key: 'sorry for',
      oldId: 'en:sorry-for:adjective#collocation', newId: 'en:sorry:adjective#collocation:for' },
    { lang: 'de', prefix: 'cosy-de-praepositionen', type: 'verbs', key: 'zählen',
      oldId: 'de:zaehlen:verb#verb-preposition:zu', newId: 'de:zahlen:verb#verb-preposition:zu' },
    { lang: 'it', prefix: 'cosy-it-reggenza', type: 'adjectives', key: 'severo con',
      oldId: 'it:vero:adjective#collocation:con', newId: 'it:severo:adjective#collocation:con' }
];

for (const s of scenarios) {
    const legacyKey = `${s.prefix}:${s.type}:${s.key}`.toLowerCase();
    const storage = new Map();

    // Before: the learner studied with a map that produced the old id.
    const before = makeContext(storage, [], { [legacyKey]: s.oldId });
    const oldStore = new before.SpacedRepetitionStore(s.prefix);
    ok(oldStore.canonicalItemId(s.type, s.key) === s.oldId, `${s.lang}: the old map produces ${s.oldId}`);
    oldStore.recordAnswer(s.type, s.key, true);
    oldStore.recordAnswer(s.type, s.key, true);
    const oldBlob = JSON.parse(storage.get('cosy_study_v1'));
    const oldCard = oldBlob.cards[s.oldId];
    ok(Boolean(oldCard) && oldCard.seen === 2, `${s.lang}: progress was stored under the old id`);

    // After: same browser storage, the map that ships in the repo.
    const after = makeContext(storage, [path.join(root, `shared/data/form-entry-ids-${s.lang}.js`)]);
    const newStore = new after.SpacedRepetitionStore(s.prefix);
    ok(newStore.canonicalItemId(s.type, s.key) === s.newId, `${s.lang}: the shipped map produces ${s.newId}`);
    const progress = newStore.getWordProgress(s.type, s.key);
    ok(progress.totalReviews === 2, `${s.lang}: the learner's 2 reviews are still found`);
    ok(progress.masteryLevel === 2, `${s.lang}: the mastery level is unchanged`);
    const newBlob = JSON.parse(storage.get('cosy_study_v1'));
    const newCard = newBlob.cards[s.newId];
    ok(Boolean(newCard) && newCard.seen === 2 && newCard.due === oldCard.due, `${s.lang}: the card exists under the new id with the same due date`);

    // The next review continues the schedule instead of starting from zero.
    newStore.recordAnswer(s.type, s.key, true);
    const nextBlob = JSON.parse(storage.get('cosy_study_v1'));
    ok(((nextBlob.cards[s.newId]) || {}).seen === 3, `${s.lang}: the next review continues from 2 to 3 reviews`);
}

if (fails) {
    console.log(`\nFAILURES: ${fails}`);
    process.exit(1);
}
console.log('\nall migration checks passed');
