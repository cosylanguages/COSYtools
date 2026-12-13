#!/usr/bin/env node
/**
 * Regression checks for Italian learner aids: conjugated-form lookup, plural-form
 * lookup, IPA/examples, and the full set of articulated-preposition practice prompts.
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
let failures = 0;
const check = (name, condition, detail) => {
  if (condition) console.log(`  PASS ${name}`);
  else {
    failures++;
    console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function read(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
}

function loadPage(htmlPath, dataUrl, dataPath, scripts, url, extraData = {}) {
  const dom = new JSDOM(read(htmlPath), { url, runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const data = JSON.parse(read(dataPath));
  window.fetch = async (requestedUrl) => {
    const file = requestedUrl.split('/').pop();
    if (extraData[file]) return { ok: true, json: async () => extraData[file] };
    if (requestedUrl === dataUrl || requestedUrl.endsWith(dataUrl.split('/').pop())) {
      return { ok: true, json: async () => data };
    }
    throw new Error(`Unexpected fetch URL: ${requestedUrl}`);
  };
  scripts.forEach((script) => window.eval(read(script)));
  return window;
}

async function testConjugator() {
  console.log('\nItalian conjugation lookup');
  const window = loadPage(
    'tools/it/coniugatore/index.html',
    'data/verbs.json',
    'tools/it/coniugatore/data/verbs.json',
    [
      'shared/js/escape.js',
      'shared/engines/srs-store.js',
      'shared/engines/practice-engine.js',
      'shared/engines/conjugator-base.js',
      'tools/it/coniugatore/js/engine.js',
    ],
    'https://cosylanguages.github.io/COSYtools/tools/it/coniugatore/index.html'
  );
  const engine = new window.ItalianConjugationEngine();
  await wait(50);

  engine.searchVerb('parlo');
  check('conjugated form parlo resolves to parlare', window.document.getElementById('verb-infinitive').textContent === 'parlare');
  check('form hint explains the lookup', /parlo/.test(window.document.getElementById('verb-form-hint').textContent));
  check('verb card shows IPA', window.document.getElementById('verb-transcription').textContent === '/parˈlaː.re/');
  check('verb card shows an example sentence', window.document.querySelectorAll('#verb-examples-list li').length > 0);
  check('verb card shows congiuntivo trapassato', window.document.querySelectorAll('#tense-subj_trap li').length === 6);
  check('verb card shows passato remoto', window.document.querySelectorAll('#tense-pass_rem li').length === 6);
  check('verb card shows trapassato remoto', window.document.querySelectorAll('#tense-trap_rem li').length === 6);

  engine.handleInput('sono');
  const suggestions = window.document.getElementById('search-suggestions').textContent;
  check('suggestions include essere for sono', /essere/.test(suggestions));
  check('suggestions identify the matched form', /sono/.test(suggestions));
  engine.searchVerb('parlai');
  check('passato remoto form parlai resolves to parlare', window.document.getElementById('verb-infinitive').textContent === 'parlare');
  engine.searchVerb('tengo');
  check('present form tengo resolves to tenere', window.document.getElementById('verb-infinitive').textContent === 'tenere');
}

async function testReggenza() {
  console.log('\nItalian verb government lookup');
  const window = loadPage(
    'tools/it/reggenza/index.html',
    'data/verbs.json',
    'tools/it/reggenza/data/verbs.json',
    ['shared/js/escape.js', 'tools/it/reggenza/js/engine.js'],
    'https://cosylanguages.github.io/COSYtools/tools/it/reggenza/index.html',
    {
      'nouns.json': JSON.parse(read('tools/it/reggenza/data/nouns.json')),
      'adjectives.json': JSON.parse(read('tools/it/reggenza/data/adjectives.json')),
    }
  );
  window.SpacedRepetitionStore = class { recordAnswer() {} getStreakInfo() { return { current: 0, best: 0 }; } };
  window.PracticeManager = class { startSession() {} };
  window.DashboardManager = class { renderDashboard() {} };
  const engine = new window.ItalianReggenzaEngine();
  await wait(50);

  engine.searchVerb('pensare a');
  check('reggenza result title is pensare a', window.document.getElementById('verb-title').textContent === 'pensare a');
  check('reggenza card shows IPA', window.document.getElementById('verb-transcription').textContent === '/penˈsaː.re/');
  check('reggenza card shows examples', window.document.querySelectorAll('#examples-list li').length > 0);
}

async function testGender() {
  console.log('\nItalian gender lookup');
  const window = loadPage(
    'tools/it/genere/index.html',
    'data/nouns.json',
    'tools/it/genere/data/nouns.json',
    [
      'shared/js/escape.js',
      'shared/engines/srs-store.js',
      'shared/engines/gender-base.js',
      'tools/it/genere/js/engine.js',
    ],
    'https://cosylanguages.github.io/COSYtools/tools/it/genere/index.html'
  );
  const engine = new window.ItalianGenderEngine();
  await wait(50);

  engine.searchNoun('case');
  check('plural form case resolves to casa', window.document.getElementById('noun-title').textContent === 'casa');
  check('plural hint explains the lookup', /case/.test(window.document.getElementById('noun-form-hint').textContent));
  check('noun card shows IPA', window.document.getElementById('noun-transcription').textContent === '/ˈka.za/');
  check('noun card shows an example sentence', window.document.querySelectorAll('#noun-examples-list li').length > 0);

  engine.searchNoun('casa');
  check('direct noun lookup hides the form hint', window.document.getElementById('noun-form-hint').style.display === 'none');
  engine.searchNoun('colleghe');
  check('feminine plural collega resolves to collega', window.document.getElementById('noun-title').textContent === 'collega');
  const reggenza = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/it/reggenza/data/verbs.json'), 'utf8'));
  check('reggenza IPA never repeats the preposition', Object.values(reggenza).every((v) => !/\s(?:a|di|da|in|con|su|per|tra|fra|verso|contro)\/$/.test(v.transcription || '')));

  const preps = new Set();
  for (let i = 0; i < 100; i++) {
    engine.nextArticlesQuestion();
    if (engine.currentQuestion) preps.add(engine.currentQuestion.prep);
  }
  ['in', 'a', 'da', 'di', 'su'].forEach((prep) => {
    check(`articulated-preposition practice includes ${prep}`, preps.has(prep));
  });

  engine.setPracticeMode('plural');
  check('plural drill asks for a plural form', /plurale/i.test(window.document.querySelector('.prompt-label').textContent));
  check('plural drill has a correct answer', Boolean(engine.currentQuestion && engine.currentQuestion.expected));
  const pluralAnswer = engine.currentQuestion.expected;
  engine.checkPluralChoice(pluralAnswer);
  check('plural drill accepts the correct form', /Esatto/.test(window.document.getElementById('game-feedback-box').textContent));
  engine.setPracticeMode('gender');
  let dualGenderQuestion = false;
  for (let i = 0; i < 80; i += 1) {
    engine.nextGameQuestion();
    if (engine.currentQuestion && String(engine.currentQuestion.expectedGender || '').includes('/')) dualGenderQuestion = true;
  }
  check('binary gender drill never asks about a dual-gender noun', !dualGenderQuestion);
}

(async () => {
  await testConjugator();
  await testReggenza();
  await testGender();
  if (failures) {
    console.error(`\nItalian tool checks failed with ${failures} error(s).`);
    process.exit(1);
  }
  console.log('\nAll Italian learner-aid checks passed.');
})();
