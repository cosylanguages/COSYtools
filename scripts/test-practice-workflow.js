#!/usr/bin/env node
/**
 * scripts/test-practice-workflow.js
 * Integration test for the reference-to-practice workflow (fr-conjugeur).
 */

const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(ROOT, 'tools', 'fr', 'conjugeur', 'index.html');
const VERBS_PATH = path.join(ROOT, 'tools', 'fr', 'conjugeur', 'data', 'verbs.json');

console.log('=== Testing Reference-to-Practice Workflow ===\n');

let failures = 0;
function check(name, cond, detail) {
  if (cond) {
    console.log(`  PASS ${name}`);
  } else {
    failures++;
    console.error(`  FAIL ${name}${detail ? ' — ' + detail : ''}`);
  }
}

async function testWorkflow() {
  const htmlContent = fs.readFileSync(HTML_PATH, 'utf8');
  const verbsData = JSON.parse(fs.readFileSync(VERBS_PATH, 'utf8'));

  const dom = new JSDOM(htmlContent, {
    url: 'https://cosylanguages.github.io/COSYtools/tools/fr/conjugeur/index.html',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });

  const { window } = dom;

  // Mock window.fetch for verbs.json before loading scripts
  window.fetch = async (url) => {
    if (url === 'data/verbs.json' || url.endsWith('verbs.json')) {
      return {
        ok: true,
        json: async () => verbsData
      };
    }
    throw new Error(`Unexpected fetch URL: ${url}`);
  };

  // Load shared & engine scripts into window scope
  const srsScript = fs.readFileSync(path.join(ROOT, 'shared', 'engines', 'srs-store.js'), 'utf8');
  const practiceScript = fs.readFileSync(path.join(ROOT, 'shared', 'engines', 'practice-engine.js'), 'utf8');
  const engineScript = fs.readFileSync(path.join(ROOT, 'tools', 'fr', 'conjugeur', 'js', 'engine.js'), 'utf8');

  window.eval(fs.readFileSync(path.join(ROOT, 'shared', 'js', 'escape.js'), 'utf8'));
  window.eval(srsScript);
  window.eval(practiceScript);
  window.eval(engineScript);

  if (!window.appEngine && typeof window.ConjugationEngine === 'function') {
    window.appEngine = new window.ConjugationEngine();
  }

  await new Promise(r => setTimeout(r, 100));

  const engine = window.appEngine;
  check('ConjugationEngine initialized', !!engine);

  if (engine) {
    // 1. Search a verb
    engine.searchVerb('parler');
    const resultCard = window.document.getElementById('verb-result-container');
    const infHead = window.document.getElementById('verb-infinitive');
    check('Verb result view displayed', resultCard.style.display === 'block');
    check('Infinitive heading renders "parler"', infHead.textContent === 'parler');
    const passeSimple = [...window.document.querySelectorAll('#tense-ps li')].map(li => li.textContent.replace(/\s+/g, ' ').trim());
    check('Passé simple renders six persons', passeSimple.length === 6, passeSimple.join(' | '));
    check('Passé simple includes "je parlai" and "nous parlâmes"', passeSimple.some(t => t.includes('je parlai')) && passeSimple.some(t => t.includes('nous parlâmes')), passeSimple.join(' | '));
    const gerondif = window.document.getElementById('tense-ger')?.textContent.replace(/\s+/g, ' ').trim();
    check('Gérondif renders "en parlant"', gerondif === 'en parlant', gerondif);
    engine.searchVerb('falloir');
    check('No gérondif is invented for an impersonal verb', window.document.getElementById('tense-ger')?.textContent.trim() === '');
    engine.searchVerb('parler');

    // 2. Launch practice from verb result
    const practiceBtn = window.document.getElementById('practice-this-verb-btn');
    check('Practice button present in result header', !!practiceBtn);

    engine.launchPracticeForVerb('parler');
    check('Practice game mode active', engine.isGameActive === true);
    const gameContainer = window.document.getElementById('game-container');
    check('Game container visible', gameContainer.style.display === 'block');
    check('Result container hidden during practice', resultCard.style.display === 'none');

    // 2b. Group filter limits the practice pool
    engine.setGroupFilter('2');
    const group2 = engine.practice.currentSession || [];
    check('Group 2 filter returns a pool', group2.length > 0);
    check('Group 2 filter only contains 2e groupe verbs', group2.every(item => item.entry.group_id === '2'));
    engine.setGroupFilter('all');
    check('All-groups filter restores the full pool', (engine.practice.currentSession || []).length > 0);
    check('Verb phrases are not conjugation entries', !Object.prototype.hasOwnProperty.call(verbsData, 'faire la vaisselle'));

    // 3. Return to reference tool
    engine.toggleGameMode();
    check('Game mode deactivated', engine.isGameActive === false);
    check('Returns to verb result container for "parler"', resultCard.style.display === 'block');
    check('Headword preserved as "parler"', infHead.textContent === 'parler');
  }

  if (failures > 0) {
    console.error(`\nWorkflow test failed with ${failures} error(s).`);
    process.exit(1);
  } else {
    console.log('\nAll Reference-to-Practice workflow tests passed cleanly!');
  }
}

testWorkflow().catch(err => {
  console.error('Unhandled error in workflow test:', err);
  process.exit(1);
});
