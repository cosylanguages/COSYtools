/**
 * Builds the per-language lexical snapshots consumed by shared/js/cosydictionary-lexicon.js.
 * Only fields owned by COSYdictionary are copied; drill-specific fields stay in the tools.
 */
const fs = require('fs');
const path = require('path');
const { DATASETS, LANGUAGES } = require('./form-datasets.cjs');
const { findRoot, lexicalEntry, loadIndex, resolve } = require('./cosydictionary-resolver.cjs');

const ROOT = path.resolve(__dirname, '../..');
const SCHEMA = 'cosy.cosydictionary-lexicon/1';

function readJson(relative) {
    return JSON.parse(fs.readFileSync(path.join(ROOT, relative), 'utf8'));
}

function buildLexicon({ cosydictionaryRoot = findRoot() } = {}) {
    if (!cosydictionaryRoot) throw new Error('COSYdictionary checkout not found. Set COSYDICTIONARY_ROOT.');
    const index = loadIndex(cosydictionaryRoot);
    const entries = Object.fromEntries(LANGUAGES.map((lang) => [lang, {}]));
    const stats = Object.fromEntries(LANGUAGES.map((lang) => [lang, { resolved: 0, missing: 0 }]));
    const seen = new Set();

    for (const dataset of DATASETS) {
        const db = readJson(dataset.file);
        for (const key of Object.keys(db)) {
            const marker = `${dataset.file}\0${key}`;
            if (seen.has(marker)) continue;
            seen.add(marker);
            const found = resolve(index, dataset.lang, key, db[key] || {}, dataset.type);
            if (!found) {
                stats[dataset.lang].missing += 1;
                continue;
            }
            entries[dataset.lang][found.id] = lexicalEntry(found, index.byId);
            stats[dataset.lang].resolved += 1;
        }
    }

    for (const lang of LANGUAGES) {
        entries[lang] = Object.fromEntries(Object.entries(entries[lang]).sort(([a], [b]) => a.localeCompare(b)));
    }
    return { entries, stats };
}

function renderLexicon(lang, entries) {
    return JSON.stringify({
        schema: SCHEMA,
        source: 'COSYdictionary/vocabulary',
        language: lang,
        entries
    });
}

function writeLexicon(entries) {
    for (const [lang, map] of Object.entries(entries)) {
        fs.writeFileSync(
            path.join(ROOT, `shared/data/cosydictionary-lexicon-${lang}.json`),
            renderLexicon(lang, map)
        );
    }
}

module.exports = { SCHEMA, buildLexicon, renderLexicon, writeLexicon };
