/**
 * Behavioural test: SpacedRepetitionStore writes the canonical cosy_study_v1
 * store when the vendored practice kit is loaded, migrates old per-tool keys,
 * and still works without the kit.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const files = {
    scheduler: path.join(root, 'shared/vendor/practice-kit-scheduler.js'),
    store: path.join(root, 'shared/vendor/practice-kit-store.js'),
    srs: path.join(root, 'shared/engines/srs-store.js')
};

let fails = 0;
const ok = (condition, message) => {
    if (!condition) {
        fails += 1;
        console.log('FAIL', message);
    } else {
        console.log('ok  ', message);
    }
};

function makeContext(withKit, extraFiles = []) {
    const storage = new Map();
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
    const list = withKit ? [files.scheduler, files.store, ...extraFiles, files.srs] : [files.srs];
    list.forEach((file) => vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file }));
    return { context, storage, Store: context.SpacedRepetitionStore };
}

function cardBlob(storage) {
    return JSON.parse(storage.get('cosy_study_v1'));
}

// ---------- fallback without the practice kit ----------
{
    const { storage, Store } = makeContext(false);
    const srs = new Store('cosy-fallback');
    ok(srs.canonical === null, 'fallback: no practice kit means legacy storage');
    srs.recordAnswer('conjugate', 'parler', true);
    ok(Boolean(storage.get('cosy-fallback-progress')), 'fallback: writes the old progress key');
    ok(!storage.has('cosy_study_v1'), 'fallback: does not invent a canonical store');
}

// ---------- canonical write and reload ----------
{
    const { storage, Store } = makeContext(true);
    const srs = new Store('cosy-fr-conjugeur');
    ok(Boolean(srs.canonical), 'canonical: practice kit detected');

    const result = srs.recordAnswer('conjugate', 'parler:indicatif_present', true);
    const blob = cardBlob(storage);
    const card = blob.cards['fr:parler:verb#conjugation:indicatif-present'];
    ok(Boolean(card), 'canonical: answer writes a canonical item id');
    ok(card.correct === 1 && card.seen === 1 && card.box === 1, 'canonical: scheduler records the good grade');
    ok(card.lang === 'fr' && card.kind === 'conjugate', 'canonical: card carries language and kind');
    ok(!storage.has('cosy-fr-conjugeur-progress'), 'canonical: legacy progress key is not written');
    ok(result.masteryLevel === 1 && result.totalReviews === 1, 'canonical: legacy-shaped result is returned');

    const reloaded = new Store('cosy-fr-conjugeur');
    const progress = reloaded.getWordProgress('conjugate', 'parler:indicatif_present');
    ok(progress.masteryLevel === 1 && progress.timesCorrect === 1, 'canonical: a new instance reads the same card');
    ok(progress.nextDue === card.due && progress.intervalDays === card.interval, 'canonical: due date and interval survive reload');
}

// ---------- canonical item id resolution ----------
{
    const { Store } = makeContext(true);
    ok(new Store('cosy-en-verb-prep').canonicalItemId('adjectives', 'tired of') === 'en:tired:adjective#collocation:of', 'ids: adjective collocation strips the preposition');
    ok(new Store('cosy-fr-regime').canonicalItemId('verbs', 'avoir besoin') === 'fr:avoir-besoin:phrase#collocation', 'ids: multiword verb phrase is a collocation');
    ok(new Store('cosy-it-reggenza').canonicalItemId('verbs', 'dubitare di', { vocabulary_id: 'it:dubitare:verb' }) === 'it:dubitare:verb#verb-preposition:di', 'ids: verb + preposition keeps the dataset entry id');
    ok(new Store('cosy-it-reggenza').canonicalItemId('verbs', 'dubitare di') === 'it:dubitare:verb#verb-preposition:di', 'ids: verb + preposition is inferred without an entry id');
    ok(new Store('cosy-de-praepositionen').canonicalItemId('verbs', 'ärgern (sich)') === 'de:argern:verb#verb-preposition', 'ids: reflexive note is stripped from the headword');
    ok(new Store('cosy-en-verb-prep').canonicalItemId('verbs', 'give up', { is_phrasal: true }) === 'en:give-up:verb#phrasal-verb', 'ids: phrasal verb uses the full entry id');
    ok(new Store('cosy-fr-regime').canonicalItemId('verbs', 'avoir besoin', { prepositions: ['de'] }) === 'fr:avoir-besoin:phrase#collocation:de', 'ids: verb phrase without an entry id becomes a collocation');
    ok(new Store('cosy-fr-regime').canonicalItemId('verbs', 'avoir besoin', { id: 'fr:avoir-besoin:phrase', prepositions: ['de'] }) === 'fr:avoir-besoin:phrase#collocation:de', 'ids: phrase entry keeps the collocation facet');
    const mapped = makeContext(true, [path.join(root, 'shared/data/form-entry-ids-en.js')]).Store;
    ok(new mapped('cosy-en-verb-prep').canonicalItemId('verbs', 'give up') === 'en:give-up:verb#phrasal-verb', 'ids: the English map keeps the full phrasal id without context');
    ok(new Store('cosy-el-syntaxi').canonicalItemId('verbs', 'περιμένω', { vocabulary_id: 'el:perimeno:verb', government: [{ case: 'αιτιατική' }] }) === 'el:perimeno:verb#case-government', 'ids: syntax government uses the dataset entry id');
}

// ---------- mapped non-Latin conjugation ----------
{
    const { storage, Store } = makeContext(true, [path.join(root, 'shared/data/form-entry-ids-ru.js')]);
    const srs = new Store('cosy-ru-spryazhenie');
    srs.recordAnswer('conjugate', 'читать:pres', true);
    const blob = cardBlob(storage);
    ok(Boolean(blob.cards['ru:chitat:verb#conjugation:pres']), 'map: Russian conjugation writes the COSYdictionary entry id');
    ok(srs.getWordProgress('conjugate', 'читать:pres').masteryLevel === 1, 'map: Russian progress reads back through the map');
}

// ---------- mapped migration of non-Latin progress ----------
{
    const { storage, Store } = makeContext(true, [path.join(root, 'shared/data/form-entry-ids-ru.js')]);
    storage.set('cosy-ru-spryazhenie-progress', JSON.stringify({
        'conjugate:читать:pres': { masteryLevel: 3, timesCorrect: 4, totalReviews: 4, lastReviewed: Date.now() }
    }));
    const srs = new Store('cosy-ru-spryazhenie');
    const blob = cardBlob(storage);
    ok(Boolean(blob.cards['ru:chitat:verb#conjugation:pres']), 'map: old Russian progress migrates to the COSYdictionary entry id');
    ok(srs.getWordProgress('conjugate', 'читать:pres').masteryLevel === 3, 'map: migrated Russian progress is readable');
}

// ---------- cards are scoped to their tool ----------
{
    const { storage, Store } = makeContext(true);
    storage.set('cosy_study_v1', JSON.stringify({
        v: 1,
        cards: {
            'en:depend:verb#verb-preposition': {
                id: 'en:depend:verb#verb-preposition',
                legacyId: 'cosy-en-verb-prep:verbs:depend',
                box: 2,
                correct: 2,
                wrong: 0,
                seen: 2,
                due: Date.now() + 86400000,
                interval: 3,
                last: Date.now(),
                updated: Date.now()
            }
        },
        records: {},
        sessions: [],
        dirty: { cards: [], records: [], sessions: [] }
    }));
    const french = new Store('cosy-fr-regime');
    ok(french.getWordProgress('verbs', 'depend').masteryLevel === 0, 'scope: another tool does not read the card');
    const blob = cardBlob(storage);
    ok(!blob.cards['fr:depend:verb#verb-preposition'], 'scope: another tool does not alias the card');
    const english = new Store('cosy-en-verb-prep');
    ok(english.getWordProgress('verbs', 'depend').masteryLevel === 2, 'scope: the owning tool reads the card');
}

// ---------- namespaced canonical cards are aliased ----------
{
    const { storage, Store } = makeContext(true);
    storage.set('cosy_study_v1', JSON.stringify({
        v: 1,
        cards: {
            'cosy-en-verb-prep:adjectives:tired of': {
                id: 'cosy-en-verb-prep:adjectives:tired of',
                box: 3,
                correct: 4,
                wrong: 1,
                seen: 5,
                due: Date.now() + 86400000,
                interval: 7,
                last: Date.now() - 86400000,
                updated: Date.now() - 86400000
            }
        },
        records: {},
        sessions: [],
        dirty: { cards: [], records: [], sessions: [] }
    }));
    const srs = new Store('cosy-en-verb-prep');
    ok(srs.getWordProgress('adjectives', 'tired of').masteryLevel === 3, 'alias: namespaced card is readable through the canonical id');
    const blob = cardBlob(storage);
    ok(Boolean(blob.cards['en:tired:adjective#collocation:of']), 'alias: namespaced card is copied to the canonical id');
}

// ---------- legacy migration ----------
{
    const { storage, Store } = makeContext(true);
    const due = Date.now() + 86400000;
    storage.set('cosy-fr-regime-progress', JSON.stringify({
        'verbs:parler': {
            masteryLevel: 3,
            intervalDays: 7,
            dueDate: new Date(due).toISOString(),
            nextDue: due,
            timesCorrect: 5,
            timesWrong: 2,
            totalReviews: 7,
            streak: 2,
            lastReviewed: Date.now() - 86400000
        }
    }));
    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    storage.set('cosy-fr-regime-streak', JSON.stringify({ streakDays: 4, lastDate: yesterday, todayCount: 3 }));
    storage.set('cosy-fr-regime-goal', '15');

    const srs = new Store('cosy-fr-regime');
    const blob = cardBlob(storage);
    const card = blob.cards['fr:parler:verb#verb-preposition'];
    ok(Boolean(card), 'migration: old progress becomes a canonical card');
    ok(card.box === 3 && card.correct === 5 && card.wrong === 2 && card.seen === 7, 'migration: counters and box are preserved');
    ok(card.due === due && card.interval === 7, 'migration: due date and interval are preserved');
    ok(Boolean(blob.records['cosy-fr-regime:legacy-imported']), 'migration: import is marked');
    ok(storage.has('cosy-fr-regime-progress'), 'migration: old key is kept for rollback');
    ok(srs.getWordProgress('verbs', 'parler').masteryLevel === 3, 'migration: migrated state is readable');
    ok(srs.getStreakInfo().streakDays === 4 && srs.getStreakInfo().goal === 15, 'migration: streak and goal are preserved');
}

// ---------- nested legacy migration ----------
{
    const { storage, Store } = makeContext(true);
    storage.set('cosy-fr-regime-progress', JSON.stringify({
        items: {
            'verbs:parler': { masteryLevel: 2, timesCorrect: 2, timesWrong: 1, totalReviews: 3 }
        },
        streak: 6,
        lastActiveDate: new Date().toISOString().split('T')[0],
        dailyCompletedToday: 2
    }));
    const srs = new Store('cosy-fr-regime');
    ok(srs.getWordProgress('verbs', 'parler').masteryLevel === 2, 'nested migration: items are imported');
    ok(srs.getStreakInfo().streakDays === 6 && srs.getStreakInfo().todayCount === 2, 'nested migration: nested streak is imported');
}

// ---------- newer legacy writes are merged after migration ----------
{
    const { storage, Store } = makeContext(true);
    const first = new Store('cosy-merge');
    first.recordAnswer('conjugate', 'parler', true);
    const later = Date.now() + 1000;
    storage.set('cosy-merge-progress', JSON.stringify({
        'conjugate:parler': {
            masteryLevel: 4,
            intervalDays: 14,
            nextDue: later + 1209600000,
            timesCorrect: 9,
            timesWrong: 1,
            totalReviews: 10,
            lastReviewed: later
        }
    }));
    const second = new Store('cosy-merge');
    const progress = second.getWordProgress('conjugate', 'parler');
    ok(progress.masteryLevel === 4 && progress.timesCorrect === 9, 'merge: newer legacy review wins');
    ok(progress.totalReviews === 10 && progress.timesWrong === 1, 'merge: counters keep the larger values');
}

// ---------- goal and streak writes ----------
{
    const { storage, Store } = makeContext(true);
    const srs = new Store('cosy-de-praepositionen');
    srs.setDailyGoal(20);
    srs.recordAnswer('verbs', 'warten', true);
    const reloaded = new Store('cosy-de-praepositionen');
    ok(reloaded.getStreakInfo().goal === 20, 'canonical: daily goal survives reload');
    ok(reloaded.getStreakInfo().todayCount === 1, 'canonical: daily count survives reload');
    const blob = cardBlob(storage);
    ok(blob.records['cosy-de-praepositionen:goal'].value === 20, 'canonical: goal is stored as a record');
}

// ---------- multiword English verbs use the full entry id ----------
{
    const { storage, Store } = makeContext(true);
    const srs = new Store('cosy-en-verb-prep');
    srs.recordAnswer('verbs', 'give up', true, { is_phrasal: true, particle: 'up' });
    srs.recordAnswer('verbs', 'take care of', true, { is_phrasal: true, particle: 'care of' });
    const blob = cardBlob(storage);
    ok(Boolean(blob.cards['en:give-up:verb#phrasal-verb']), 'phrasal: give up uses the full entry id');
    ok(Boolean(blob.cards['en:take-care-of:verb#phrasal-verb']), 'phrasal: take care of uses the full entry id');
}

console.log(fails ? `FAILURES: ${fails}` : 'ALL SRS CANONICAL CHECKS PASSED');
process.exit(fails ? 1 : 0);
