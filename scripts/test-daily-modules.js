/**
 * Automated test suite for COSYDailyFeed and the COSYtools hub daily element.
 */
require('./lib/ignore-closed-window-errors');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const root = path.join(__dirname, '..');
const feed = require('../shared/js/daily-feed.js');

let fails = 0;
const ok = (c, m) => {
    if (!c) {
        fails++;
        console.error('FAIL', m);
    } else {
        console.log('ok  ', m);
    }
};

const DAILY_FIXTURE = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><link rel="stylesheet" href="/shared/css/daily-board.css"></head>
<body>
<div data-daily-tools data-lang="en" data-band="b1-b2"></div>
<script src="/shared/js/daily-engine.js"></script>
<script src="/shared/js/daily-feed.js"></script>
<script src="/shared/js/daily-tools.js"></script>
</body>
</html>`;

const server = http.createServer((req, res) => {
    if (req.url.split('?')[0] === '/__daily-tools-fixture.html') {
        res.setHeader('content-type', 'text/html');
        return res.end(DAILY_FIXTURE);
    }
    const filePath = path.join(root, decodeURIComponent(req.url.split('?')[0]));
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.statusCode = 404;
        return res.end('404');
    }
    const ext = path.extname(filePath);
    const mimes = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.json': 'application/json',
        '.css': 'text/css'
    };
    res.setHeader('content-type', mimes[ext] || 'application/octet-stream');
    res.end(fs.readFileSync(filePath));
}).listen(0);

const sleep = ms => new Promise(r => setTimeout(r, ms));
const { pageErrors } = require('./lib/shared-asset-errors');

async function runTests() {
    console.log('--- Testing COSYDailyFeed Unit Functions ---');

    // 1. Date calculation & midnight rollover format
    const sampleDate = new Date('2026-11-15T00:00:00');
    ok(feed.getLocalDateString(sampleDate) === '2026-11-15', 'getLocalDateString returns YYYY-MM-DD');
    ok(feed.getYearMonth('2026-11-15') === '2026-11', 'getYearMonth parses YYYY-MM');

    // 2. Ecosystem links formatting
    const links = feed.getEcosystemLinks('2026-11-15', 'break');
    ok(links.conversation === 'https://cosylanguages.github.io/COSYlanguages/?date=2026-11-15', 'COSYlanguages conversation deep-link has date');
    ok(links.practice === 'https://cosylanguages.github.io/COSYpractice/?verb=break', 'COSYpractice deep-link has verb ID');

    // 3. Verb matching and tense extraction
    const enVerbs = JSON.parse(fs.readFileSync(path.join(root, 'tools/en/irregular-verbs/data/verbs.json'), 'utf8'));
    const matched = feed.matchVerbEntry(enVerbs, 'break');
    ok(matched && matched.past_simple === 'broke', 'matchVerbEntry finds irregular verb');
    const tenses = feed.extractKeyTenses(matched, 'en');
    ok(tenses.is_irregular && tenses.past_participle === 'broken', 'extractKeyTenses highlights English irregular forms');

    // 3b. Per-language tense maps: German must show present/past/perfect, not only the future.
    const deVerbs = JSON.parse(fs.readFileSync(path.join(root, 'tools/de/konjugation/data/verbs.json'), 'utf8'));
    const deTenses = feed.extractKeyTenses(deVerbs.lernen, 'de');
    ok(deTenses.present && deTenses.present[0] === 'ich lerne', 'German present tense is extracted');
    ok(deTenses.past && deTenses.past[0] === 'ich lernte', 'German präteritum is extracted');
    ok(deTenses.perfect && deTenses.perfect[0] === 'ich habe gelernt', 'German perfekt is extracted');
    ok(deTenses.future && deTenses.future[0] === 'ich werde lernen', 'German future is still extracted');
    ok(Object.keys(deTenses).length >= 4, 'German card has more than the future block');

    // 3c. Spanish must not confuse the imperfect with the perfect.
    const esVerbs = JSON.parse(fs.readFileSync(path.join(root, 'tools/es/conjugeur/data/verbs.json'), 'utf8'));
    const esTenses = feed.extractKeyTenses(esVerbs.visitar, 'es');
    ok(esTenses.past && esTenses.past[0] === 'visité', 'Spanish preterite is extracted as past');
    ok(esTenses.imperfect && esTenses.imperfect[0] === 'visitaba', 'Spanish imperfect is extracted separately');
    ok(esTenses.perfect && esTenses.perfect[0] === 'he visitado', 'Spanish perfect is extracted separately');
    ok(esTenses.imperfect[0] !== esTenses.perfect[0], 'Spanish imperfect and perfect are not the same block');

    // 3d. French and Italian keep their perfect forms.
    const frVerbs = JSON.parse(fs.readFileSync(path.join(root, 'tools/fr/conjugeur/data/verbs.json'), 'utf8'));
    const frTenses = feed.extractKeyTenses(frVerbs.parler, 'fr');
    ok(frTenses.present && frTenses.present[0] === 'je parle' && frTenses.perfect && frTenses.perfect[0] === "j'ai parlé", 'French present and passé composé are extracted');
    const itVerbs = JSON.parse(fs.readFileSync(path.join(root, 'tools/it/coniugatore/data/verbs.json'), 'utf8'));
    const itTenses = feed.extractKeyTenses(itVerbs.parlare, 'it');
    ok(itTenses.present && itTenses.present[0] === 'parlo' && itTenses.past && itTenses.past[0] === 'ho parlato', 'Italian present and passato prossimo are extracted');

    // 3e. Greek keeps aorist and perfect apart, and Russian keeps its past/future.
    const elVerbs = JSON.parse(fs.readFileSync(path.join(root, 'tools/el/klisi-rimaton/data/verbs.json'), 'utf8'));
    const elTenses = feed.extractKeyTenses(elVerbs['γράφω'], 'el');
    ok(elTenses.present && elTenses.present[0] === 'γράφω', 'Greek present is extracted');
    ok(elTenses.past && elTenses.past[0] === 'έγραφα', 'Greek imperfect is extracted as past');
    ok(elTenses.aorist && elTenses.aorist[0] === 'έγραψα', 'Greek aorist is extracted separately');
    ok(elTenses.perfect && elTenses.perfect[0] === 'έχω γράψει', 'Greek perfect is extracted');
    ok(elTenses.future && elTenses.future[0] === 'θα γράψω', 'Greek future is extracted');
    const ruVerbs = JSON.parse(fs.readFileSync(path.join(root, 'tools/ru/spryazhenie/data/verbs.json'), 'utf8'));
    const ruTenses = feed.extractKeyTenses(ruVerbs['говорить'], 'ru');
    ok(ruTenses.present && ruTenses.present[0] === 'я говорю́', 'Russian present is extracted');
    ok(ruTenses.past && ruTenses.past[0] === 'он говори́л', 'Russian past is extracted');
    ok(ruTenses.future && ruTenses.future[0] === 'я бу́ду говори́ть', 'Russian future is extracted');

    // 4. Preposition governance matching
    const enPrep = JSON.parse(fs.readFileSync(path.join(root, 'tools/en/verb-prep/data/verbs.json'), 'utf8'));
    const prepEntry = feed.matchPrepositionEntry(enPrep, 'depend');
    ok(prepEntry && prepEntry.prepositions.includes('on'), 'matchPrepositionEntry matches dependent prepositions');
    ok(feed.isLexicalVerb('parler') && feed.isLexicalVerb('se lever'), 'single verbs and pronominal verbs are lexical');
    ok(!feed.isLexicalVerb('κάνω σκι') && !feed.isLexicalVerb('look up'), 'phrases with an object or particle are not lexical verbs');

    // 5. Deterministic fallback test
    const fb = feed.getFallbackDailyEntry('en', enVerbs, enPrep, '2026-11-15');
    ok(fb && fb.verbKey && fb.verbEntry, 'getFallbackDailyEntry yields deterministic valid verb entry');

    // 6. Full pack generation test
    const pack = await feed.getDailyGrammarPack('en', '2026-11-15', '');
    ok(pack && pack.verbEntry && pack.prepEntry && pack.links, 'getDailyGrammarPack generates full bundle');

    // 7. COSYdictionary calendars hold one card per CEFR level per date
    const lvlDay = { A2: { id: 'a', word: 'head out', definition: 'x' }, B1: { id: 'b', word: 'hand out', definition: 'y' }, B2: { id: 'c', word: 'tone down', definition: 'z' } };
    ok(feed.pickLevelCard(lvlDay, 'B2').word === 'tone down', 'pickLevelCard returns the requested level');
    ok(feed.pickLevelCard(lvlDay, 'B2').level === 'B2', 'pickLevelCard records the level on the card');
    ok(feed.pickLevelCard(lvlDay, 'C1').word === 'hand out', 'pickLevelCard falls back to B1 when the level is missing');
    ok(feed.pickLevelCard({ A2: lvlDay.A2 }, 'C1').word === 'head out', 'pickLevelCard falls back to any published level');
    ok(feed.pickLevelCard({ word: 'flat', definition: 'old feed' }).word === 'flat', 'pickLevelCard passes a flat card through');
    ok(feed.pickLevelCard(null) === null && feed.pickLevelCard({}) === null && feed.pickLevelCard({ B1: { word: '  ' } }) === null, 'pickLevelCard rejects empty days and cards');

    const realFetch = global.fetch;
    global.fetch = async (url) => {
        const m = String(url).match(/calendar\/([\w-]+)\/(\d{4}-\d{2})/);
        if (m && m[1] === 'phrasal-verb') return { ok: true, json: async () => ({ days: { '2026-11-15': { A2: { id: 'p', word: 'look up', definition: 'To search for information.', example: 'Look up the word.' }, B1: { id: 'p2', word: 'work through', definition: 'To deal with.', example: 'We worked through it.' } } } }) };
        if (m && m[1] === 'word') return { ok: true, json: async () => ({ days: { '2026-11-15': { B1: { id: 'w', word: 'soft', pos: 'adjective', definition: 'not hard', example: 'Soft.' } } } }) };
        return { ok: false, status: 404, json: async () => null };
    };
    try {
        const lvlPack = await feed.getDailyGrammarPack('en', '2026-11-15', '', 'A2');
        ok(lvlPack.phrasalOfDay && lvlPack.phrasalOfDay.word === 'look up', 'pack reads the phrasal verb of the requested level from a per-level calendar');
        ok(lvlPack.wordOfDay && lvlPack.wordOfDay.word === 'soft', 'pack reads the word of the day from a per-level calendar');
        ok(lvlPack.prepEntry && String(lvlPack.prepEntry.pattern || '').trim() !== '[object]' && String(lvlPack.prepEntry.pattern || '').trim() !== '', 'a per-level feed never produces a preposition card with an empty verb');
    } finally {
        global.fetch = realFetch;
    }

    // 8. verb and verb-prep calendars drive the conjugation and preposition cards
    const realFetch2 = global.fetch;
    const calendars = {
        verb: { B1: { id: 'en:begin:verb', word: 'begin', level: 'A1', definition: 'To start doing something.', example: 'We begin the lesson at nine.' } },
        'verb-prep': { B1: { id: 'en:depend:verb', word: 'depend', level: 'A2', definition: 'To rely on something.', example: 'It depends on the weather.' } },
        'phrasal-verb': { B1: { id: 'en:look-up:verb', word: 'look up', level: 'A2', definition: 'To search for information.', example: 'Look up the word.' } }
    };
    global.fetch = async (url) => {
        const m = String(url).match(/calendar\/([\w-]+)\/(\d{4}-\d{2})/);
        if (m && calendars[m[1]]) return { ok: true, json: async () => ({ days: { '2026-11-15': calendars[m[1]] } }) };
        return { ok: false, status: 404, json: async () => null };
    };
    try {
        const vp = await feed.getDailyGrammarPack('en', '2026-11-15', '', 'B1');
        ok(vp.lemma === 'begin' && vp.source === 'cosydictionary-feed', 'the verb of the day drives the conjugation card (no local fallback)');
        ok(vp.verbEntry && vp.verbOfDay && vp.verbOfDay.word === 'begin', 'pack exposes verbOfDay and its conjugation entry');
        ok(vp.prepLemma === 'depend' && vp.prepEntry && /depend/.test(String(vp.prepEntry.pattern || '')), 'the verb + preposition of the day drives the preposition card');
        ok(vp.verbPrepOfDay && vp.verbPrepOfDay.word === 'depend', 'pack exposes verbPrepOfDay');
        ok(vp.phrasalOfDay && vp.phrasalOfDay.word === 'look up', 'the phrasal verb of the day is still returned separately');
        calendars['verb-prep'] = { B1: { id: 'en:look-up:verb', word: 'look up', level: 'A2', definition: 'To search for information.', example: 'Look up the word.' } };
        const ph = await feed.getDailyGrammarPack('en', '2026-11-15', '', 'B1');
        ok(ph.prepLemma !== 'look up' && !/look up/.test(String(ph.prepEntry && ph.prepEntry.pattern || '')), 'a phrasal verb never drives the verb + preposition card');
        calendars['verb-prep'] = { B1: { id: 'en:depend:verb', word: 'depend', level: 'A2', definition: 'To rely on something.', example: 'It depends on the weather.' } };
        delete calendars['verb-prep'];
        const noPrep = await feed.getDailyGrammarPack('en', '2026-11-15', '', 'B1');
        ok(noPrep.lemma === 'begin' && noPrep.verbPrepOfDay === null, 'without a verb-prep calendar the verb of the day still works');
        delete calendars.verb; delete calendars['phrasal-verb'];
        const none = await feed.getDailyGrammarPack('en', '2026-11-15', '', 'B1');
        ok(none.source === 'local-fallback' && none.verbOfDay === null && none.verbEntry, 'with no calendars the local fallback still produces a full pack');
    } finally {
        global.fetch = realFetch2;
    }

    // 9. Ecosystem daily destinations: a link directory grouped by owning repository
    const dests = feed.getDailyDestinations();
    ok(Array.isArray(dests) && dests.length === 5, 'getDailyDestinations returns one entry per owning repository (' + dests.length + ')');
    const repos = dests.map(d => d.repo);
    ok(repos.includes('COSYdictionary') && repos.includes('COSYpractice') && repos.includes('COSYlanguages') && repos.includes('COSYevents') && repos.includes('COSYplatform'), 'the directory covers vocabulary, practice, hub, events and platform repositories');
    const vocab = dests.find(d => d.repo === 'COSYdictionary');
    ok(/^https:\/\/cosylanguages\.github\.io\/COSYdictionary\//.test(vocab.url), 'vocabulary links to the COSYdictionary daily page');
    ok(vocab.slots.some(s => /Word of the Day/.test(s.label)) && vocab.slots.some(s => /Idiom of the Day/.test(s.label)), 'COSYdictionary entry lists its vocabulary slots');
    const practice = dests.find(d => d.repo === 'COSYpractice');
    ok(practice.url.includes('#daily-challenge') && practice.slots.some(s => /Daily Challenge/.test(s.label)), 'COSYpractice entry links to the Daily Challenge');
    ok(dests.every(d => d.slots.length > 0 && /^https:\/\//.test(d.url)), 'every destination has a daily URL and at least one slot');
    ok(typeof feed.getDailyElements === 'undefined' && typeof feed.DAILY_ELEMENT_SOURCES === 'undefined', 'content-consolidation API is gone (no duplicated daily content)');


    console.log('\n--- Testing the self-contained daily element in JSDOM ---');

    ok(!fs.existsSync(path.join(root, 'practice/daily/index.html')), 'the separate daily page is gone');

    const mockDailyFetch = async (input) => {
        const url = String(input);
        const json = (body) => ({ ok: true, json: async () => body });
        const verb = { id: 'en:get:verb', word: 'get', level: 'A1', definition: 'to receive or obtain something', example: 'I get a gift today.', transcription: '/ɡet/' };
        const prep = { id: 'en:get:verb', word: 'get', level: 'A1', definition: 'to receive or obtain something', example: 'How do you get to the train station?', preposition: 'to', prepositions: ['to'], pattern: 'get to [place]' };
        const phrasal = { id: 'en:splash-out:verb', word: 'splash out', definition: 'To spend money freely or extravagantly on something special.', example: 'On our anniversary night, we decided to splash out on a luxury suite.', transcription: '/splæʃ aʊt/' };
        if (/\/COSYdictionary\/daily\/en\/calendar\/verb\//.test(url)) return json({ days: { '2026-12-03': { B1: verb, B2: verb } } });
        if (/\/COSYdictionary\/daily\/en\/calendar\/verb-prep\//.test(url)) return json({ days: { '2026-12-03': { B1: prep, B2: prep } } });
        if (/\/COSYdictionary\/daily\/en\/calendar\/phrasal-verb\//.test(url)) return json({ days: { '2026-12-03': { B1: phrasal, B2: phrasal } } });
        if (/\/tools\/en\/irregular-verbs\/data\/verbs\.json$/.test(url)) return json({ get: { base: 'get', past_simple: 'got', past_participle: 'gotten', third_person_singular: 'gets', level: 'A1', definition: 'to receive or obtain something' } });
        if (/\/tools\/en\/verb-prep\/data\/verbs\.json$/.test(url)) return json({ get: { verb: 'get', prepositions: ['to'], pattern: 'get to [place]', level: 'A1', definition: 'to receive or obtain something', examples: ['How do you get to the train station?'] } });
        return { ok: false, status: 404, json: async () => null };
    };

    const dailyDom = async (query) => {
        const errs = [];
        const vc = new VirtualConsole();
        vc.on('jsdomError', (e) => errs.push(e.message));
        const dom = await JSDOM.fromURL(`http://localhost:${server.address().port}/__daily-tools-fixture.html${query}`, {
            runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
            beforeParse(win) { win.fetch = mockDailyFetch; }
        });
        const start = Date.now();
        while (Date.now() - start < 3000) {
            if (dom.window.document.querySelector('[data-daily-check-forms]') || dom.window.document.querySelector('.daily-board-empty')) break;
            await sleep(25);
        }
        return { dom, doc: dom.window.document, errs };
    };

    {
        const { dom, doc, errs } = await dailyDom('?date=2026-12-03&lang=en&band=b1-b2');
        ok(pageErrors(errs).length === 0, 'No script errors in the daily element: ' + pageErrors(errs).join('|'));
        ok(doc.querySelector('[data-daily-tools]'), 'Daily element mounted');
        ok(doc.querySelectorAll('[data-daily-tab]').length === 3, 'Three daily exercise tabs rendered');
        ok(doc.querySelector('[data-daily-tab="verb"]').getAttribute('aria-selected') === 'true', 'Verb forms tab is active by default');
        const formInputs = doc.querySelectorAll('[data-daily-form]');
        ok(formInputs.length === 2, 'Verb card asks for both past simple and past participle');
        ok(/past simple and past participle/.test(doc.querySelector('.daily-tool-prompt').textContent), 'Verb prompt names both forms');
        formInputs[0].value = 'got';
        formInputs[1].value = 'gotten';
        doc.querySelector('[data-daily-check-forms]').click();
        ok(/Correct/.test(doc.querySelector('[data-daily-feedback]').textContent), 'Verb form check accepts got / gotten');
        ok(!doc.querySelector('[data-daily-forms]').hidden, 'Verb forms are revealed after checking');
        ok(/got/.test(doc.querySelector('[data-daily-forms]').textContent), 'The revealed forms include the correct past forms');

        doc.querySelector('[data-daily-tab="verb-prep"]').click();
        ok(!/to receive or obtain something/.test(doc.querySelector('.daily-card-body').textContent), 'Preposition card hides the definition before answering');
        const prepChoices = Array.from(doc.querySelectorAll('[data-daily-choice]'));
        ok(prepChoices.length >= 2, 'Preposition card renders choice buttons');
        const toChoice = prepChoices.find((button) => button.textContent.trim() === 'to');
        ok(!!toChoice, 'Preposition choices include the correct preposition');
        toChoice.click();
        ok(/Correct/.test(doc.querySelector('[data-daily-feedback]').textContent), 'Preposition choice is checked');
        ok(/How do you get to the train station/.test(doc.querySelector('[data-daily-answer]').textContent), 'Preposition answer is revealed after the choice');
        ok(/to receive or obtain something/.test(doc.querySelector('[data-daily-answer]').textContent), 'Preposition definition is revealed after the choice');

        doc.querySelector('[data-daily-tab="phrasal-verb"]').click();
        ok(!/To spend money freely/.test(doc.querySelector('.daily-card-body').textContent), 'Phrasal card hides the definition before answering');
        const particleChoices = Array.from(doc.querySelectorAll('[data-daily-choice]'));
        ok(particleChoices.length >= 2, 'Phrasal verb card renders particle choices');
        const outChoice = particleChoices.find((button) => button.textContent.trim() === 'out');
        ok(!!outChoice, 'Phrasal choices include the correct particle');
        outChoice.click();
        ok(/Correct/.test(doc.querySelector('[data-daily-feedback]').textContent), 'Phrasal particle is checked');

        doc.querySelector('[data-daily-done]').click();
        ok(/1\/3/.test(doc.querySelector('[data-daily-progress-text]').textContent), 'Mark done updates progress');
        doc.querySelector('[data-daily-tab="verb"]').click();
        doc.querySelector('[data-daily-done]').click();
        doc.querySelector('[data-daily-tab="verb-prep"]').click();
        doc.querySelector('[data-daily-done]').click();
        ok(/3\/3/.test(doc.querySelector('[data-daily-progress-text]').textContent), 'All three exercises complete');
        ok(!doc.querySelector('a[href*="practice/daily"]'), 'No link to a separate daily page');
        ok(!/Open in COSYtools/.test(doc.body.textContent), 'Cards do not link out to a separate daily page');
        dom.window.close();
    }

    {
        const errs = [];
        const vc = new VirtualConsole();
        vc.on('jsdomError', (e) => errs.push(e.message));
        const dom = await JSDOM.fromURL(`http://localhost:${server.address().port}/__daily-tools-fixture.html?date=2026-12-03&lang=fr&band=b1-b2`, {
            runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
            beforeParse(win) { win.fetch = mockDailyFetch; }
        });
        await sleep(350);
        const doc = dom.window.document;
        ok(doc.querySelector('[data-daily-lang]').value === 'fr', 'Practice language can be French');
        ok(/Language/.test(doc.querySelector('.daily-board-controls').textContent), 'Daily chrome stays in the interface language');
        ok(!/Langue/.test(doc.querySelector('.daily-board-controls').textContent), 'Daily chrome does not follow the practice language');
        ok(pageErrors(errs).length === 0, 'No script errors when practising French from an English hub');
        dom.window.close();
    }

    server.close();
    if (fails > 0) {
        console.error(`\nFAILED with ${fails} error(s).`);
        process.exit(1);
    } else {
        console.log('\nALL DAILY MODULE TESTS PASSED!');
        process.exit(0);
    }
}

runTests().catch(e => {
    console.error('Test runner crashed:', e);
    server.close();
    process.exit(1);
});
