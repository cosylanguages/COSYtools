#!/usr/bin/env node
/**
 * Language-app checks for the generated installable dictionaries.
 *
 * Static checks prove the generated data is coherent; a JSDOM pass runs the real
 * language-app.js against each generated index and card shard and verifies the
 * search -> card -> tool-link path.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const FIXTURES = {
    de: {
        word: 'Haus',
        plural: 'Häuser',
        verb: 'gehen',
        inflectedVerb: 'ging',
        nounId: 'de:haus:noun',
        verbId: 'de:gehen:verb',
        article: 'das',
        genderLabel: 'Genus',
        readyLabel: 'Einträge bereit',
        present: 'ich gehe',
        presentLabel: 'Präsens',
        conjugationTool: 'konjugation',
        genderTool: 'genus',
        actionText: 'Konjugation',
        savedKey: 'cosy_de_saved',
    },
    fr: {
        word: 'maison',
        plural: 'maisons',
        verb: 'aller',
        inflectedVerb: 'allait',
        nounId: 'fr:maison:noun',
        verbId: 'fr:aller:verb',
        article: 'la',
        genderLabel: 'Genre',
        readyLabel: 'entrées prêtes',
        present: 'je vais',
        presentLabel: 'Présent',
        conjugationTool: 'conjugeur',
        genderTool: 'genre',
        actionText: 'conjugaison',
        savedKey: 'cosy_fr_saved',
    },
    es: {
        word: 'casa',
        plural: 'casas',
        verb: 'hablar',
        inflectedVerb: 'hablaba',
        nounId: 'es:casa:noun',
        verbId: 'es:hablar:verb',
        article: 'la',
        genderLabel: 'Género',
        readyLabel: 'entradas listas',
        present: 'hablo',
        presentLabel: 'Presente',
        conjugationTool: 'conjugeur',
        genderTool: 'genre',
        actionText: 'conjugación',
        savedKey: 'cosy_es_saved',
    },
    it: {
        word: 'casa',
        plural: 'case',
        verb: 'parlare',
        inflectedVerb: 'parlava',
        nounId: 'it:casa:noun',
        verbId: 'it:parlare:verb',
        article: 'la',
        genderLabel: 'Genere',
        readyLabel: 'voci pronte',
        present: 'parlo',
        presentLabel: 'Presente',
        conjugationTool: 'coniugatore',
        genderTool: 'genere',
        actionText: 'coniugazione',
        savedKey: 'cosy_it_saved',
    },
    en: {
        word: 'book',
        plural: 'books',
        verb: 'break',
        inflectedVerb: 'to break',
        nounId: 'en:book:noun',
        verbId: 'en:break:verb',
        article: 'a',
        readyLabel: 'entries ready',
        conjugationTool: 'irregular-verbs',
        genderTool: 'nouns',
        actionText: 'verb guide',
        savedKey: 'cosy_en_saved',
    },
    pt: {
        word: 'casa',
        plural: 'casas',
        verb: 'falar',
        inflectedVerb: 'falava',
        nounId: 'pt:casa:noun',
        verbId: 'pt:falar:verb',
        article: 'a',
        genderLabel: 'Género',
        readyLabel: 'entradas prontas',
        present: 'falo',
        presentLabel: 'Presente',
        conjugationTool: 'conjugeur',
        genderTool: 'genre',
        actionText: 'conjugação',
        savedKey: 'cosy_pt_saved',
    },
    ru: {
        word: 'дом',
        plural: 'дома',
        verb: 'читать',
        inflectedVerb: 'чита́ю',
        nounId: 'ru:dom:noun',
        verbId: 'ru:chitat:verb',
        genderLabel: 'Род',
        readyLabel: 'слов готово',
        present: 'я чита́ю',
        presentLabel: 'Настоящее время',
        conjugationTool: 'spryazhenie',
        genderTool: 'sklonenie',
        actionText: 'спряжение',
        savedKey: 'cosy_ru_saved',
    },
    el: {
        word: 'σπίτι',
        plural: 'σπίτια',
        verb: 'ακούω',
        inflectedVerb: 'ακούς',
        nounId: 'el:spiti:noun',
        verbId: 'el:akoyo:verb',
        article: 'το',
        genderLabel: 'Γένος',
        readyLabel: 'λήμματα έτοιμα',
        present: 'ακούω',
        presentLabel: 'Ενεστώτας',
        conjugationTool: 'klisi-rimaton',
        genderTool: 'genos-ptoseis',
        actionText: 'κλίσης',
        savedKey: 'cosy_el_saved',
    },
    hy: {
        word: 'տուն',
        plural: 'տներ',
        verb: 'խոսել',
        inflectedVerb: 'խոսում եմ',
        nounId: 'hy:to-n:noun',
        verbId: 'hy:khosel:verb',
        readyLabel: 'գրառում պատրաստ',
        present: 'խոսում եմ',
        presentLabel: 'Ներկա ժամանակ',
        conjugationTool: 'conjugeur',
        actionText: 'խոնարհում',
        savedKey: 'cosy_hy_saved',
    },
    ka: {
        word: 'სახლი',
        plural: 'სახლები',
        verb: 'ყოფნა',
        inflectedVerb: 'ვართ',
        nounId: 'ka:sakli:noun',
        verbId: 'ka:qopna:verb',
        readyLabel: 'ჩანაწერი მზადაა',
        present: 'ვარ',
        presentLabel: 'აწმყო',
        conjugationTool: 'conjugeur',
        actionText: 'უღვლილ',
        savedKey: 'cosy_ka_saved',
    },
    br: {
        word: 'ti',
        plural: 'tiez',
        verb: 'komz',
        inflectedVerb: 'komzan',
        nounId: 'br:ti-1:noun',
        verbId: 'br:komz-1:verb',
        article: 'an',
        genderLabel: 'Reizh',
        readyLabel: 'enmont prest',
        present: 'komzan',
        presentLabel: 'Amzer-vremañ',
        conjugationTool: 'conjugeur',
        genderTool: 'genre',
        actionText: 'displegadur',
        savedKey: 'cosy_br_saved',
    },
    ba: {
        word: 'өй',
        plural: 'өйҙәр',
        verb: 'булыу',
        inflectedVerb: 'буламын',
        nounId: 'ba:oi:noun',
        verbId: 'ba:bulyu:verb',
        readyLabel: 'яҙма әҙер',
        present: 'буламын',
        presentLabel: 'Хәҙерге заман',
        conjugationTool: 'conjugeur',
        actionText: 'Ҡалыптар',
        savedKey: 'cosy_ba_saved',
    },
    cv: {
        word: 'ҫурт',
        plural: 'ҫуртсем',
        verb: 'вӗренни',
        inflectedVerb: 'вӗренни',
        nounId: 'cv:curt:noun',
        verbId: 'cv:verenni:verb',
        readyLabel: 'ҫыру хатӗр',
        conjugationTool: 'conjugeur',
        actionText: 'Глагол',
        savedKey: 'cosy_cv_saved',
    },
    tt: {
        word: 'өй',
        plural: 'өйләр',
        verb: 'булу',
        inflectedVerb: 'булам',
        nounId: 'tt:oi:noun',
        verbId: 'tt:bulu:verb',
        readyLabel: 'язма әзер',
        present: 'булам',
        presentLabel: 'Хәзерге заман',
        conjugationTool: 'conjugeur',
        actionText: 'Затланыш',
        savedKey: 'cosy_tt_saved',
    },
};

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
let passed = 0;
const ok = (name) => {
    passed++;
    console.log('ok   ' + name);
};

function tick(ms = 20) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function response(data, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

function load(lang) {
    const app = path.join(ROOT, 'tools', lang);
    const index = readJson(path.join(app, 'data/app/word-index.json'));
    const cardsIndex = readJson(path.join(app, 'data/app/cards/index.json'));
    const cardsByLetter = new Map(
        cardsIndex.letters.map((letter) => [letter, readJson(path.join(app, 'data/app/cards', `${letter}.json`))])
    );
    const manifest = readJson(path.join(app, 'manifest.json'));
    const html = fs.readFileSync(path.join(app, 'index.html'), 'utf8');
    const allCards = [...cardsByLetter.values()].flatMap((shard) => shard.cards);
    return { lang, app, index, cardsIndex, cardsByLetter, manifest, html, allCards };
}

function checkStatic(fixture, data) {
    const { lang, index, cardsIndex, allCards, manifest, html } = data;
    assert.equal(index.language, lang);
    assert.ok(index.entries.length >= 500, `${lang}: index should contain the dictionary`);
    assert.equal(new Set(index.entries.map((entry) => entry.id)).size, index.entries.length, `${lang}: search ids are unique`);
    assert.equal(cardsIndex.count, index.entries.length, `${lang}: one card per search entry`);
    ok(`${lang}: ${index.entries.length} search entries and ${cardsIndex.count} cards`);

    assert.equal(new Set(allCards.map((card) => card.id)).size, allCards.length, `${lang}: card ids are unique`);
    for (const card of allCards) {
        assert.ok(card.word && card.id, `${lang}: card has a word and id`);
        assert.ok(Array.isArray(card.definitions) && card.definitions.length, `${lang}: ${card.id} has a definition`);
        assert.ok(Array.isArray(card.examples) && card.examples.length, `${lang}: ${card.id} has an example`);
    }
    ok(`${lang}: every card has a definition and an example`);

    const nounEntry = index.entries.find((entry) => entry.id === fixture.nounId);
    const verbEntry = index.entries.find((entry) => entry.id === fixture.verbId);
    assert.ok(nounEntry, `${lang}: ${fixture.word} is indexed`);
    assert.ok(nounEntry.forms.includes(fixture.plural), `${lang}: ${fixture.word} indexes its plural`);
    assert.ok(verbEntry, `${lang}: ${fixture.verb} is indexed`);
    assert.ok(verbEntry.forms.includes(fixture.inflectedVerb), `${lang}: ${fixture.verb} indexes an inflected form`);
    ok(`${lang}: search index resolves headwords, plurals and inflected forms`);

    const noun = allCards.find((card) => card.id === fixture.nounId);
    assert.ok(noun, `${lang}: ${fixture.word} card exists`);
    if (fixture.article) assert.equal(noun.grammar.article, fixture.article);
    assert.equal(noun.grammar.plural, fixture.plural);
    if (fixture.genderTool) assert.ok(noun.tools.some((tool) => tool.href.startsWith(`${fixture.genderTool}/?noun=`)), `${lang}: ${fixture.word} links to the gender tool`);

    const verb = allCards.find((card) => card.id === fixture.verbId);
    assert.ok(verb, `${lang}: ${fixture.verb} card exists`);
    if (fixture.present) assert.ok(verb.grammar.present.includes(fixture.present), `${lang}: ${fixture.verb} carries present-tense forms`);
    assert.ok(verb.tools.some((tool) => tool.href.startsWith(`${fixture.conjugationTool}/?verb=`)), `${lang}: ${fixture.verb} links to the conjugation tool`);
    ok(`${lang}: cards combine dictionary data with grammar-tool data`);

    assert.equal(manifest.start_url, './index.html');
    assert.ok(manifest.icons.some((icon) => icon.sizes === '192x192' && icon.purpose === 'any'));
    assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'maskable'));
    for (const icon of manifest.icons) assert.ok(fs.existsSync(path.resolve(data.app, icon.src)), `${lang}: missing ${icon.src}`);
    for (const shortcut of manifest.shortcuts) {
        const target = shortcut.url.split('#')[0].split('?')[0];
        assert.ok(fs.existsSync(path.resolve(data.app, target, target.endsWith('/') ? 'index.html' : '')), `${lang}: missing shortcut ${shortcut.url}`);
    }
    ok(`${lang}: manifest icons and shortcuts resolve`);

    assert.match(html, /<link rel="manifest" href="manifest\.json">/);
    assert.match(html, /<link rel="apple-touch-icon" href="icons\/apple-touch-icon\.png">/);
    assert.match(html, /shared\/js\/sw-register\.js/);
    assert.match(html, new RegExp(`data-language-app="${lang}"`));
    ok(`${lang}: language page is installable and registers the service worker`);
}

async function runDom(data, url) {
    const { index, cardsByLetter, html } = data;
    const dom = new JSDOM(html, { url, runScripts: 'outside-only', pretendToBeVisual: true });
    const { window } = dom;
    window.HTMLElement.prototype.scrollIntoView = () => {};
    window.fetch = async (input) => {
        const target = new URL(String(input), window.location.href);
        if (target.pathname.endsWith('/data/app/word-index.json')) return response(index);
        const match = target.pathname.match(/\/data\/app\/cards\/(.+)\.json$/);
        if (match) {
            const shard = cardsByLetter.get(decodeURIComponent(match[1]));
            return shard ? response(shard) : response({ cards: [] }, 404);
        }
        return response({}, 404);
    };
    window.eval(fs.readFileSync(path.join(ROOT, 'shared/js/language-app.js'), 'utf8'));
    if (window.document.readyState === 'loading') {
        window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
    }
    await tick(40);
    return dom;
}

async function checkDom(fixture, data) {
    const { lang } = data;
    const dom = await runDom(data, `https://tools.test/tools/${lang}/index.html`);
    const { window } = dom;
    const input = window.document.getElementById('la-search');
    const results = window.document.getElementById('la-results');
    const card = window.document.getElementById('la-card');
    const status = window.document.getElementById('la-status');

    assert.match(status.textContent, new RegExp(fixture.readyLabel), `${lang}: initial status is localized`);
    assert.equal(results.children.length, 0, `${lang}: search starts empty`);
    input.value = fixture.word;
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    await tick(140);
    assert.ok(results.querySelector('.la-result'), `${lang}: typing ${fixture.word} produces a result`);
    assert.match(results.textContent, new RegExp(fixture.word));

    results.querySelector('.la-result').click();
    await tick(40);
    assert.equal(card.hidden, false, `${lang}: card opens`);
    assert.equal(window.document.getElementById('la-card-word').textContent, fixture.word);
    if (fixture.article) assert.match(window.document.getElementById('la-grammar').textContent, new RegExp(fixture.article));
    if (fixture.genderLabel) assert.match(window.document.getElementById('la-grammar').textContent, new RegExp(fixture.genderLabel));
    assert.doesNotMatch(window.document.getElementById('la-card').textContent, /COSYtools:/);
    assert.match(window.document.getElementById('la-grammar').textContent, new RegExp(fixture.plural));
    assert.match(decodeURIComponent(window.location.search), new RegExp(`word=${fixture.word}`));
    ok(`${lang}: typing a word opens its full card and updates the URL`);

    input.value = fixture.plural;
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    await tick(140);
    assert.match(results.textContent, new RegExp(fixture.word));
    ok(`${lang}: an inflected form resolves to its lemma`);

    input.value = fixture.inflectedVerb;
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    await tick(140);
    const resultButtons = [...results.querySelectorAll('.la-result')];
    const first = resultButtons.find((button) => button.querySelector('.la-result-word')?.textContent === fixture.verb) || resultButtons[0];
    assert.match(first.textContent, new RegExp(fixture.verb));
    first.click();
    await tick(40);
    assert.equal(window.document.getElementById('la-card-word').textContent, fixture.verb);
    if (fixture.presentLabel) assert.match(window.document.getElementById('la-grammar').textContent, new RegExp(fixture.presentLabel));
    const action = [...window.document.querySelectorAll('#la-card-actions a')].find((link) => new RegExp(fixture.actionText, 'i').test(link.textContent));
    assert.ok(action, `${lang}: ${fixture.verb} card has a conjugation action`);
    assert.match(decodeURIComponent(action.getAttribute('href')), new RegExp(`${fixture.conjugationTool}/\\?verb=${fixture.verb}`));
    ok(`${lang}: an inflected query opens the lemma and its conjugation tool`);

    const save = window.document.getElementById('la-save');
    save.click();
    assert.equal(save.getAttribute('aria-pressed'), 'true');
    assert.ok(window.localStorage.getItem(fixture.savedKey).includes(fixture.verbId));
    ok(`${lang}: the card can be saved locally`);

    const deep = await runDom(data, `https://tools.test/tools/${lang}/index.html?word=${encodeURIComponent(fixture.word)}`);
    await tick(40);
    assert.equal(deep.window.document.getElementById('la-card-word').textContent, fixture.word);
    ok(`${lang}: ?word=${fixture.word} opens the card directly`);
}

(async () => {
    for (const [lang, fixture] of Object.entries(FIXTURES)) {
        const data = load(lang);
        checkStatic(fixture, data);
        await checkDom(fixture, data);
    }
    console.log(`\nLanguage apps: ${passed} checks passed.`);
})().catch((error) => {
    console.error(error);
    process.exit(1);
});
