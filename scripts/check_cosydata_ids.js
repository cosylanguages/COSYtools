#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const ID_PATTERN = /^(ru|el):[a-z0-9-]+:(adjective|noun|number|pronoun|verb|phrase)$/;

const datasets = [
  {
    path: 'tools/ru/spryazhenie/data/verbs.json',
    form: 'verb',
    entries: (data) => Object.entries(data)
  },
  {
    path: 'tools/ru/rod-padezhi/data/nouns.json',
    form: 'noun',
    entries: (data) => Object.entries(data)
  },
  {
    path: 'tools/ru/sklonenie/data/declensions.json',
    form: 'adjective',
    entries: (data) => data.adjectives.map((entry) => [entry.lemma, entry])
  },
  {
    path: 'tools/ru/sklonenie/data/declensions.json',
    form: 'pronoun',
    entries: (data) => data.pronouns.map((entry) => [entry.lemma, entry])
  },
  {
    path: 'tools/ru/sklonenie/data/declensions.json',
    form: 'number',
    entries: (data) => (data.numerals.numbers || []).map((entry) => [entry.word, entry])
  },
  {
    path: 'tools/el/klisi-rimaton/data/verbs.json',
    form: 'verb',
    entries: (data) => Object.entries(data).filter(([, entry]) => entry.vocabulary_id?.endsWith(':verb'))
  },
  {
    path: 'tools/el/genos-ptoseis/data/nouns.json',
    form: 'noun',
    entries: (data) => Object.entries(data)
  },
  {
    path: 'tools/el/syntaxi/data/verbs.json',
    form: 'verb',
    entries: (data) => Object.entries(data)
  },
  {
    path: 'tools/el/syntaxi/data/nouns.json',
    form: 'noun',
    entries: (data) => Object.entries(data)
  },
  {
    path: 'tools/el/klisi-rimaton/data/verbs.json',
    form: 'phrase',
    entries: (data) => Object.entries(data).filter(([, entry]) => entry.vocabulary_id?.endsWith(':phrase'))
  }
];

const REQUIRED = {
  'уметь': 'ru:umet:verb',
  'гордиться': 'ru:gorditsya:verb',
  'поздравить': 'ru:pozdravit:verb',
  'интересоваться': 'ru:interesovatsya:verb',
  'показаться': 'ru:pokazatsya:verb'
};

const errors = [];
const seen = new Map();
let matched = 0;
let unmatched = 0;

for (const dataset of datasets) {
  const data = JSON.parse(fs.readFileSync(path.join(root, dataset.path), 'utf8'));
  let datasetMatched = 0;
  let datasetUnmatched = 0;

  for (const [key, entry] of dataset.entries(data)) {
    const ids = [...new Set([entry.cosydata_id, entry.vocabulary_id, entry.canonical_vocabulary_id, ...(entry.cosydata_id_secondary || [])].filter(Boolean))];
    if (!ids.length) {
      datasetUnmatched += 1;
      errors.push(`${dataset.path}: "${key}" has no cosydata_id`);
      continue;
    }

    datasetMatched += 1;
    for (const id of ids) {
      if (!ID_PATTERN.test(id)) {
        errors.push(`${dataset.path}: "${key}" has malformed COSYdata id "${id}"`);
        continue;
      }
      if (dataset.form && !entry.vocabulary_id && !id.endsWith(`:${dataset.form}`)) {
        errors.push(`${dataset.path}: "${key}" points at "${id}", expected form :${dataset.form}`);
      }
      seen.set(id, { dataset: dataset.path, label: `${dataset.form}:${key}` });
    }
  }

  matched += datasetMatched;
  unmatched += datasetUnmatched;
  console.log(
    `${dataset.form.padEnd(9)} ${String(datasetMatched).padStart(3)} mapped, ` +
    `${String(datasetUnmatched).padStart(3)} without an upstream ID (${dataset.path})`
  );
}

const verbs = JSON.parse(fs.readFileSync(path.join(root, 'tools/ru/spryazhenie/data/verbs.json'), 'utf8'));
for (const [lemma, expected] of Object.entries(REQUIRED)) {
  if (!verbs[lemma]) {
    errors.push(`required Russian verb "${lemma}" is missing`);
  } else if (verbs[lemma].cosydata_id !== expected) {
    errors.push(`"${lemma}" should point at "${expected}", got "${verbs[lemma].cosydata_id || 'nothing'}"`);
  }
}

console.log(`\nCOSYdata provenance: ${matched} mapped, ${unmatched} without an upstream record.`);

if (errors.length) {
  console.error(`\nCOSYdata ID check failed with ${errors.length} error(s):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log('COSYdata ID check passed.');
