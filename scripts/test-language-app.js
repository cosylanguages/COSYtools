#!/usr/bin/env node
/**
 * German language-app pilot.
 *
 * Static checks prove the generated data is coherent; a JSDOM pass runs the real
 * language-app.js against the generated index and card shards and verifies the
 * search -> card -> tool-link path.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const LANG = 'de';
const APP = path.join(ROOT, 'tools', LANG);
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
let passed = 0;
const ok = (name) => {
    passed++;
    console.log('ok   ' + name);
};

const index = readJson(path.join(APP, 'data/app/word-index.json'));
const cardsIndex = readJson(path.join(APP, 'data/app/cards/index.json'));
const cardsByLetter = new Map(
    cardsIndex.letters.map((letter) => [letter, readJson(path.join(APP, 'data/app/cards', `${letter}.json`))])
);

assert.equal(index.language, LANG);
assert.ok(index.entries.length >= 2000, 'German index should contain the dictionary');
assert.equal(new Set(index.entries.map((entry) => entry.id)).size, index.entries.length, 'search ids are unique');
assert.equal(cardsIndex.count, index.entries.length, 'one card per search entry');
ok(`${index.entries.length} search entries and ${cardsIndex.count} cards`);

const allCards = [...cardsByLetter.values()].flatMap((shard) => shard.cards);
assert.equal(new Set(allCards.map((card) => card.id)).size, allCards.length, 'card ids are unique');
for (const card of allCards) {
    assert.ok(card.word && card.id, 'card has a word and id');
    assert.ok(Array.isArray(card.definitions) && card.definitions.length, `${card.id} has a definition`);
    assert.ok(Array.isArray(card.examples) && card.examples.length, `${card.id} has an example`);
}
ok('every card has a definition and an example');

const byWord = new Map(index.entries.map((entry) => [entry.word, entry]));
assert.ok(byWord.has('Haus'), 'Haus is indexed');
assert.ok(byWord.get('Haus').forms.includes('Häuser'), 'Haus indexes its plural');
assert.ok(byWord.has('gehen'), 'gehen is indexed');
assert.ok(byWord.get('gehen').forms.includes('ging'), 'gehen indexes its past form');
assert.ok(byWord.get('gehen').forms.includes('geht'), 'gehen indexes its present form');
ok('search index resolves headwords, plurals and inflected forms');

const haus = allCards.find((card) => card.id === 'de:haus:noun');
assert.ok(haus, 'Haus card exists');
assert.equal(haus.grammar.article, 'das');
assert.equal(haus.grammar.plural, 'Häuser');
assert.ok(haus.tools.some((tool) => tool.href.startsWith('genus/?noun=')), 'Haus links to the gender tool');

const gehen = allCards.find((card) => card.id === 'de:gehen:verb');
assert.ok(gehen, 'gehen card exists');
assert.ok(gehen.grammar.present.includes('ich gehe'), 'gehen carries present-tense forms');
assert.ok(gehen.tools.some((tool) => tool.href.startsWith('konjugation/?verb=')), 'gehen links to the conjugation tool');
ok('cards combine dictionary data with grammar-tool data');

const manifest = readJson(path.join(APP, 'manifest.json'));
assert.equal(manifest.start_url, './index.html');
assert.ok(manifest.icons.some((icon) => icon.sizes === '192x192' && icon.purpose === 'any'));
assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'maskable'));
for (const icon of manifest.icons) assert.ok(fs.existsSync(path.resolve(APP, icon.src)), `missing ${icon.src}`);
for (const shortcut of manifest.shortcuts) {
    const target = shortcut.url.split('#')[0].split('?')[0];
    assert.ok(fs.existsSync(path.resolve(APP, target, target.endsWith('/') ? 'index.html' : '')), `missing shortcut ${shortcut.url}`);
}
ok('manifest icons and shortcuts resolve');

const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
assert.match(html, /<link rel="manifest" href="manifest\.json">/);
assert.match(html, /<link rel="apple-touch-icon" href="\.\.\/\.\.\/shared\/images\/pwa\/apple-touch-icon\.png">/);
assert.match(html, /shared\/js\/sw-register\.js/);
assert.match(html, /data-language-app="de"/);
ok('language page is installable and registers the service worker');

function tick(ms = 20) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function response(data, status = 200) {
    return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

async function runDom(url = 'https://tools.test/tools/de/index.html') {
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

(async () => {
    const dom = await runDom();
    const { window } = dom;
    const input = window.document.getElementById('la-search');
    const results = window.document.getElementById('la-results');
    const card = window.document.getElementById('la-card');

    assert.equal(results.children.length, 0, 'search starts empty');
    input.value = 'Haus';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    await tick(140);
    assert.ok(results.querySelector('.la-result'), 'typing Haus produces a result');
    assert.match(results.textContent, /Haus/);

    results.querySelector('.la-result').click();
    await tick(40);
    assert.equal(card.hidden, false, 'card opens');
    assert.equal(window.document.getElementById('la-card-word').textContent, 'Haus');
    assert.match(window.document.getElementById('la-grammar').textContent, /das/);
    assert.match(window.document.getElementById('la-grammar').textContent, /Häuser/);
    assert.match(window.location.search, /word=Haus/);
    ok('typing a word opens its full card and updates the URL');

    input.value = 'Häuser';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    await tick(140);
    assert.match(results.textContent, /Haus/);
    assert.match(results.textContent, /Häuser/);
    ok('an inflected form resolves to its lemma');

    input.value = 'ging';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    await tick(140);
    const first = results.querySelector('.la-result');
    assert.match(first.textContent, /gehen/);
    first.click();
    await tick(40);
    assert.equal(window.document.getElementById('la-card-word').textContent, 'gehen');
    assert.match(window.document.getElementById('la-grammar').textContent, /Präsens/);
    const action = [...window.document.querySelectorAll('#la-card-actions a')].find((link) => link.textContent.includes('Konjugation'));
    assert.ok(action, 'gehen card has a conjugation action');
    assert.match(action.getAttribute('href'), /konjugation\/\?verb=gehen/);
    ok('an inflected query opens the lemma and its conjugation tool');

    const save = window.document.getElementById('la-save');
    save.click();
    assert.equal(save.getAttribute('aria-pressed'), 'true');
    assert.ok(window.localStorage.getItem('cosy_de_saved').includes('de:gehen:verb'));
    ok('the card can be saved locally');

    const deep = await runDom('https://tools.test/tools/de/index.html?word=Haus');
    await tick(40);
    assert.equal(deep.window.document.getElementById('la-card-word').textContent, 'Haus');
    ok('?word=Haus opens the card directly');

    console.log(`\nLanguage app pilot: ${passed} checks passed.`);
})().catch((error) => {
    console.error(error);
    process.exit(1);
});
