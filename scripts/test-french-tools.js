/** Behavioural guards for the French learner tools (genre, conjugueur, regime). */
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const root = path.resolve(__dirname, '..');
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.statusCode = 404;
    return res.end();
  }
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
  res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function load(page) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error.message));
  const dom = await JSDOM.fromURL(`http://localhost:${server.address().port}/${page}`, {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      window.fetch = (url, options) => fetch(new URL(url, window.location.href).href, options);
    }
  });
  await sleep(900);
  return { window: dom.window, document: dom.window.document, errors };
}

(async () => {
  await new Promise(resolve => server.listen(0, resolve));
  const genre = await load('tools/fr/genre/index.html');
  const gender = genre.window.eval('appEngine');
  assert.ok(gender, 'French gender engine loaded');
  assert.equal(genre.document.querySelectorAll('.game-choice-group .choice-btn').length >= 3, true, 'both-gender choice is present');

  gender.setPracticeMode('plural');
  assert.equal(gender.gamePracticeMode, 'plural', 'plural mode is selectable');
  assert.match(genre.document.querySelector('.game-title h2').textContent, /pluriels/i, 'plural title is shown');
  assert.equal(genre.document.querySelector('.prompt-label').textContent, 'Quel est le pluriel de :');
  const pluralOptions = [...genre.document.querySelectorAll('#game-mc-options .mc-option-btn')];
  assert.equal(pluralOptions.length, 4, 'plural question offers four options');
  assert.ok(
    pluralOptions.some(button => button.textContent.trim() === gender.nounDb[gender.currentQuestion.noun].plural),
    'the correct plural is one of the options'
  );
  gender.checkPluralChoice(gender.currentQuestion.expected);
  assert.match(genre.document.getElementById('game-feedback-box').textContent, /Bravo/, 'plural feedback is shown');

  gender.setPracticeMode('gender');
  assert.ok(gender.getPracticeNouns().includes('élève'), 'dual-gender nouns stay in the gender practice pool');
  gender.currentQuestion = { noun: 'élève', expectedGender: 'Masculin / Féminin' };
  gender.checkGameChoice('Masculin / Féminin');
  assert.match(genre.document.getElementById('game-feedback-box').textContent, /Bravo|Correct/, 'dual-gender nouns can be answered');

  gender.setPracticeMode('gender');
  gender.currentQuestion = { noun: 'soleil', expectedGender: 'Masculin' };
  gender.checkGameChoice('Féminin');
  assert.ok([...genre.document.querySelectorAll('.game-choice-group .choice-btn')].some(button => button.classList.contains('is-wrong')), 'wrong gender answer is marked');
  gender.nextGameQuestion();
  assert.ok([...genre.document.querySelectorAll('.game-choice-group .choice-btn')].every(button => !button.disabled), 'gender choices reset for the next question');

  gender.setPracticeMode('articles');
  assert.match(genre.document.querySelector('.game-title h2').textContent, /articles/i, 'articles mode is selectable');
  for (let i = 0; i < 30; i++) {
    gender.nextArticlesQuestion();
    assert.notEqual(gender.nounDb[gender.currentQuestion.noun].gender, 'Masculin / Féminin', 'articles mode avoids ambiguous dual-gender nouns');
  }
  gender.checkArticlesChoice(gender.currentQuestion.expected);
  assert.match(genre.document.getElementById('game-feedback-box').textContent, /Excellent|correcte/i, 'articles feedback is shown');

  gender.searchNoun('zzzzz');
  assert.match(genre.document.getElementById('gender-badge').textContent, /estimé/i, 'unknown nouns are marked as estimates');
  assert.match(genre.document.getElementById('noun-regularity-badge').textContent, /Non vérifié/, 'unknown nouns are not presented as verified');

  const conjugeur = await load('tools/fr/conjugeur/index.html');
  const conjugation = conjugeur.window.eval('appEngine');
  assert.equal(conjugation.practice.labels.practiceTitle, 'Entraînement', 'practice title is French');
  assert.equal(conjugation.practice.labels.tenseNames.indicatif_imparfait, 'Imparfait', 'tense names are French');
  assert.deepEqual(conjugation.verbDb.prédire.tenses.indicatif_present, ['je prédis', 'tu prédis', 'il/elle prédit', 'nous prédisons', 'vous prédisez', 'ils/elles prédisent'], 'prédire keeps the dire-family vous form');
  assert.deepEqual(conjugation.verbDb.prédire.tenses.imperatif, ['prédis !', 'prédisons !', 'prédisez !'], 'prédire keeps the dire-family imperative');
  assert.equal(conjugation.verbDb.protéger.tenses.indicatif_futur_simple[0], 'je protégerai', 'protéger keeps é in the future stem');
  assert.equal(conjugation.verbDb['agréger'].tenses.conditionnel_present[0], "j'agrégerais", 'agréger keeps é in the conditional stem');
  assert.equal(conjugation.verbDb.léguer.tenses.indicatif_futur_simple[0], 'je léguerai', 'léguer keeps é in the future stem');
  assert.equal(conjugation.verbDb['déléguer'].tenses.indicatif_futur_simple[0], 'je déléguerai', 'déléguer keeps é in the future stem');
  for (const verb of ['rentrer', 'ressortir', 'remonter', 'redescendre']) {
    assert.equal(conjugation.verbDb[verb].auxiliary, 'both', `${verb} records both auxiliaries`);
  }
  assert.equal(conjugation.verbDb.rentrer.tenses.indicatif_present[0], 'je rentre', 'rentrer present is regular');
  assert.equal(conjugation.verbDb.ressortir.tenses.indicatif_present[0], 'je ressors', 'ressortir keeps the doubled s');
  assert.equal(conjugation.verbDb.redescendre.tenses.pc[0], 'je suis redescendu(e)', 'redescendre uses être in the compound past');
  assert.equal(conjugation.verbDb.rappeler.tenses.indicatif_futur_simple[0], 'je rappellerai', 'rappeler doubles the l before a silent ending');
  assert.equal(conjugation.verbDb.geler.tenses.indicatif_futur_simple[0], 'je gèlerai', 'geler takes è in the future stem');
  assert.equal(conjugation.verbDb.ennuyer.tenses.indicatif_futur_simple[0], "j'ennuierai", 'ennuyer changes y to i before a silent ending');
  assert.equal(conjugation.verbDb['disparaître'].id, 'fr:disparaitre:verb', 'disparaître uses an ASCII COSYdictionary id');
  assert.equal(conjugation.verbDb.plaindre.tenses.indicatif_futur_simple[0], 'je plaindrai', 'plaindre keeps the d before r');
  assert.equal(conjugation.verbDb['élever'].tenses.indicatif_futur_simple[0], "j'élèverai", 'élever takes è in the future stem');
  conjugation.practice.startSession('all', 'all', false);
  const practiceHtml = conjugeur.document.getElementById('practice-card-content').innerHTML;
  assert.match(practiceHtml, /Entraînement|CONJUGAISON|Manche/, 'conjugation practice renders French labels');
  assert.doesNotMatch(practiceHtml, />Practice<|Round 1|Tense:/, 'conjugation practice no longer renders English labels');
  const conjugationCard = conjugeur.document.getElementById('practice-card-content');
  const labelsFor = (verb, tenseName, tenseForms) => {
    conjugation.practice.renderConjugateQuestion({ key: verb, entry: conjugation.verbDb[verb], tenseName, tenseForms }, 'conjugate', conjugationCard);
    return [...conjugationCard.querySelectorAll('.conj-label')].map(label => label.textContent);
  };
  assert.deepEqual(labelsFor('frire', 'indicatif_present', conjugation.verbDb.frire.tenses.indicatif_present), ['je', 'tu', 'il/elle'], 'defective three-form present uses singular pronoun labels');
  assert.deepEqual(labelsFor('se lever', 'indicatif_present', conjugation.verbDb['se lever'].tenses.indicatif_present), ['je', 'tu', 'il/elle', 'nous', 'vous', 'ils/elles'], 'pronominal verbs use French pronoun labels');
  assert.deepEqual(labelsFor('frire', 'imperatif', conjugation.verbDb.frire.tenses.imperatif), ['(tu)'], 'one-form imperative uses the tu label');

  const regime = await load('tools/fr/regime/index.html');
  const regimeEngine = regime.window.eval('appEngine');
  const regimeDb = regimeEngine.datasets.verbs;
  assert.ok(regimeDb.plaire && regimeDb['désobéir'], 'common à/de verbs are present in the regime dataset');
  for (const [verb, entry] of Object.entries(regimeDb)) {
    for (const field of ['synonyms', 'antonyms']) {
      assert.ok(entry[field].every(value => typeof value === 'string' && value.trim()), `${verb} has no blank ${field}`);
    }
    assert.ok(entry.common_mistake, `${verb} documents a common mistake`);
  }
  assert.deepEqual(regimeDb["s'excuser"].antonyms, ['accuser'], 's\'excuser has a meaningful antonym');
  assert.ok(!regimeDb.nuire.synonyms.includes('égaler'), 'nuire does not list égaler as a synonym');
  const dashboard = regime.document.getElementById('srs-dashboard-modal');
  assert.ok(dashboard.classList.contains('hidden'), 'dashboard starts hidden');
  assert.ok(!regimeEngine.practice.practiceModes.includes('odd_one_out'), 'regime cannot select an unsupported generic format');
  assert.ok(!regimeEngine.practice.practiceModes.includes('listen_write'), 'regime cannot select an unsupported listening format');
  regimeEngine.toggleDashboard();
  assert.equal(dashboard.style.display, 'flex', 'dashboard opens on demand');
  regimeEngine.toggleDashboard();
  assert.equal(dashboard.style.display, 'none', 'dashboard closes on demand');
  regimeEngine.startSrsSession();
  const regimeHtml = regime.document.getElementById('practice-card-content').innerHTML;
  assert.ok(regimeHtml.length > 0, 'regime practice renders a question');
  assert.doesNotMatch(regimeHtml, /ODD ONE OUT|Find the Fitting Preposition|Listen &amp; Write/, 'regime uses French preposition questions only');

  const cosydictionaryIndexPath = path.resolve(root, '..', 'COSYdictionary', 'vocabulary', 'fr', 'index.json');
  const cosydictionaryIndex = fs.existsSync(cosydictionaryIndexPath) ? JSON.parse(fs.readFileSync(cosydictionaryIndexPath, 'utf8')) : null;
  for (const [label, file] of [['nouns', 'tools/fr/genre/data/nouns.json'], ['regime verbs', 'tools/fr/regime/data/verbs.json']]) {
    const entries = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
    const ids = new Set();
    let mapped = 0;
    for (const [lemma, entry] of Object.entries(entries)) {
      // COSYdictionary is a separate dictionary and does not carry every tool lemma.
      // Only a claimed id must resolve; never leave a stale one behind.
      if (!entry.cosydictionary_id) continue;
      assert.match(entry.cosydictionary_id, /^fr:/, `${label}: ${lemma} has a malformed COSYdictionary id`);
      assert.ok(!ids.has(entry.cosydictionary_id), `${label}: ${lemma} reuses ${entry.cosydictionary_id}`);
      ids.add(entry.cosydictionary_id);
      if (cosydictionaryIndex) assert.ok(cosydictionaryIndex[entry.cosydictionary_id], `${label}: ${lemma} maps to a missing COSYdictionary id`);
      mapped += 1;
    }
    if (label === 'nouns') assert.equal(mapped, Object.keys(entries).length, 'every noun maps to COSYdictionary');
  }

  for (const page of [genre, conjugeur, regime]) {
    const fatal = page.errors.filter(message => !/Could not load|serviceWorker|Not implemented/i.test(message));
    assert.deepEqual(fatal, [], `no script errors: ${fatal.join(' | ')}`);
  }

  console.log('French tools: all assertions passed');
  server.close();
})().catch(error => {
  console.error(error);
  server.close();
  process.exit(1);
});
