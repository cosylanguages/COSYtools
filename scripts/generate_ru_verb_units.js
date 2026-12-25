#!/usr/bin/env node
'use strict';

/**
 * Rebuild the Russian V units in tools/ru/data/shards from the audited
 * conjugation tables. Vocabulary lemmas come from COSYdictionary; the forms are
 * produced by COSYtools, so every verb in verbs.json has a real morphology unit.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const VERBS_PATH = path.join(ROOT, 'tools/ru/spryazhenie/data/verbs.json');
const SHARDS_DIR = path.join(ROOT, 'tools/ru/data/shards');
const INDEX_PATH = path.join(SHARDS_DIR, 'index.json');

const verbs = JSON.parse(fs.readFileSync(VERBS_PATH, 'utf8'));
const index = JSON.parse(fs.readFileSync(INDEX_PATH, 'utf8'));
const verbLemmas = new Set(Object.keys(verbs));
const oldSpellings = new Set(['поити', 'выити', 'наити', 'приити']);

const stripAccents = (s) => s.replace(/[\u0300-\u036f]/g, '');
const bare = (s) => stripAccents(s)
    .replace(/^(я|ты|он\/она́?|он|она́?|оно́?|мы|вы|они́?)\s+/i, '')
    .replace(/!$/, '')
    .trim();

const PERSON_NUMBER = [['1', 'SG'], ['2', 'SG'], ['3', 'SG'], ['1', 'PL'], ['2', 'PL'], ['3', 'PL']];

function verbUnit(lemma, data) {
    const forms = [{ form: lemma, features: ['V', 'NFIN'] }];
    const t = data.tenses;

    const past = t.past || [];
    const pastFeatures = [['MASC'], ['FEM'], ['NEUT'], ['PL']];
    past.forEach((form, i) => {
        forms.push({ form: bare(form), features: ['V', 'PST', 'SG', ...(pastFeatures[i] || [])] });
    });
    if (past.length === 4) {
        // the fourth past form is plural, not a second singular
        forms[forms.length - 1].features = ['V', 'PST', 'PL'];
    }

    const impv = t.impv || [];
    if (impv[0] && impv[0] !== '—') {
        forms.push({ form: bare(impv[0]), features: ['V', 'IMP', '2', 'SG'] });
        if (impv[1]) forms.push({ form: bare(impv[1]), features: ['V', 'IMP', '2', 'PL'] });
    }

    const perfective = data.group.startsWith('Совершенный');
    const nonPast = (t.pres && t.pres.length ? t.pres : t.fut) || [];
    const tense = perfective || !(t.pres && t.pres.length) ? 'FUT' : 'PRS';
    nonPast.forEach((form, i) => {
        forms.push({ form: bare(form), features: ['V', tense, ...(PERSON_NUMBER[i] || [])] });
    });

    return {
        lemma,
        pos: 'V',
        forms,
        cosydictionary_id: data.cosydictionary_id,
        cosydictionary_id_secondary: data.cosydictionary_id_secondary,
        source: 'COSYdictionary',
        source_url: 'https://cosylanguages.github.io/COSYdictionary/'
    };
}

const letters = new Set(index.letters);
const shards = new Map();
for (const letter of letters) {
    const file = path.join(SHARDS_DIR, `${letter}.json`);
    if (fs.existsSync(file)) shards.set(letter, JSON.parse(fs.readFileSync(file, 'utf8')));
}

const emitted = new Set();
const dropped = new Set();
for (const [letter, shard] of shards) {
    const next = [];
    for (const unit of shard.units) {
        if (oldSpellings.has(unit.lemma)) continue;
        if (unit.pos === 'V' && !verbLemmas.has(unit.lemma)) {
            dropped.add(unit.lemma);
            continue;
        }
        if (verbLemmas.has(unit.lemma) && (unit.pos === 'V' || unit.pos == null)) {
            if (!emitted.has(unit.lemma)) {
                next.push(verbUnit(unit.lemma, verbs[unit.lemma]));
                emitted.add(unit.lemma);
            }
            continue;
        }
        next.push(unit);
    }
    shard.units = next;
}

for (const lemma of verbLemmas) {
    if (emitted.has(lemma)) continue;
    const letter = lemma[0].toLowerCase();
    if (!shards.has(letter)) continue;
    shards.get(letter).units.push(verbUnit(lemma, verbs[lemma]));
    emitted.add(lemma);
}

for (const [letter, shard] of shards) {
    fs.writeFileSync(path.join(SHARDS_DIR, `${letter}.json`), `${JSON.stringify(shard, null, 2)}\n`, 'utf8');
}

const headwords = new Set(index.headwords.filter((word) => !oldSpellings.has(word) && !dropped.has(word)));
for (const lemma of verbLemmas) headwords.add(lemma);
index.headwords = [...headwords].sort();
fs.writeFileSync(INDEX_PATH, `${JSON.stringify(index, null, 2)}\n`, 'utf8');

console.log(`Russian verb units written: ${emitted.size}/${verbLemmas.size}; headwords: ${index.headwords.length}`);
