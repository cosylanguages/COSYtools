/**
 * Merges COSYdictionary lexical metadata into COSYtools form entries.
 *
 * COSYdictionary owns definitions, examples, transcription, relations, level and
 * grammatical metadata. The tool keeps its drill rules and any local fallback
 * content for words that COSYdictionary does not cover yet.
 */
(function (root) {
    'use strict';

    const script = root.document && root.document.currentScript;
    const dataBase = script
        ? new URL('../data/', script.src)
        : new URL('/shared/data/', root.location ? root.location.href : 'https://cosylanguages.github.io/COSYtools/');
    const cache = new Map();

    function languageFromPrefix(prefix) {
        const match = /^cosy-([a-z]{2,3})-/.exec(String(prefix || ''));
        return match ? match[1] : null;
    }

    function baseId(id) {
        return String(id || '').split('#')[0];
    }

    function unique(values) {
        return [...new Set((values || []).filter((value) => value !== undefined && value !== null && value !== ''))];
    }

    async function load(lang) {
        if (!lang) return {};
        if (!cache.has(lang)) {
            cache.set(lang, fetch(new URL(`cosydictionary-lexicon-${lang}.json`, dataBase))
                .then((response) => (response.ok ? response.json() : { entries: {} }))
                .then((payload) => payload.entries || {})
                .catch(() => ({})));
        }
        return cache.get(lang);
    }

    function merge(entry, lexical) {
        if (!entry || !lexical) return entry;
        const merged = { ...entry };

        if (Array.isArray(lexical.definitions) && lexical.definitions.length) {
            merged.definitions = [...lexical.definitions];
            merged.definition = lexical.definitions[0];
        }
        if (Array.isArray(lexical.examples) && lexical.examples.length) {
            merged.examples = unique([...lexical.examples, ...(entry.examples || [])]);
        }
        if (Array.isArray(lexical.synonyms) && lexical.synonyms.length) {
            merged.synonyms = unique([...lexical.synonyms, ...(entry.synonyms || [])]);
        }
        if (Array.isArray(lexical.antonyms) && lexical.antonyms.length) {
            merged.antonyms = unique([...lexical.antonyms, ...(entry.antonyms || [])]);
        }
        for (const field of ['transcription', 'level', 'valency', 'governs_case', 'emoji', 'domain', 'theme', 'sub_theme', 'unit_type']) {
            if (lexical[field] !== undefined && lexical[field] !== null) merged[field] = lexical[field];
        }
        if (lexical.pos !== undefined) merged.lexicalPos = lexical.pos;
        // These labels are localized for each tool's game UI; canonical values stay
        // available under lexical* for callers that need them.
        if (!merged.transitivity && lexical.transitivity !== undefined) merged.transitivity = lexical.transitivity;
        if (!merged.gender && lexical.gender !== undefined) merged.gender = lexical.gender;
        if (!merged.plural && lexical.plural !== undefined) merged.plural = lexical.plural;
        if (lexical.transitivity !== undefined) merged.lexicalTransitivity = lexical.transitivity;
        if (lexical.gender !== undefined) merged.lexicalGender = lexical.gender;
        if (lexical.plural !== undefined) merged.lexicalPlural = lexical.plural;

        merged.lexicalId = lexical.id;
        merged.lexicalSource = 'cosydictionary';
        return merged;
    }

    function entryId(entry) {
        return entry && (entry.id || entry.vocabulary_id || entry.cosydictionary_id) || null;
    }

    async function apply(entries, prefix, types) {
        const lexicon = await load(languageFromPrefix(prefix));
        if (!entries || !Object.keys(lexicon).length) return entries;
        const map = root.COSY_FORM_ENTRY_IDS || {};
        const out = {};

        for (const key of Object.keys(entries)) {
            const entry = entries[key];
            let id = entryId(entry);
            let lexical = id ? lexicon[baseId(id)] : null;
            if (!lexical) {
                for (const type of types || []) {
                    id = map[`${prefix}:${type}:${key}`.toLowerCase()];
                    if (id) break;
                }
                lexical = id ? lexicon[baseId(id)] : null;
            }
            out[key] = lexical ? merge(entry, lexical) : entry;
        }
        return out;
    }

    async function applyAll(datasets, prefix, types) {
        if (!datasets) return datasets;
        for (const type of types || Object.keys(datasets)) {
            if (datasets[type] && typeof datasets[type] === 'object' && !Array.isArray(datasets[type])) {
                datasets[type] = await apply(datasets[type], prefix, [type]);
            }
        }
        return datasets;
    }

    root.COSYDictionaryLexicon = { apply, applyAll, baseId, languageFromPrefix, load, merge };
})(typeof globalThis !== 'undefined' ? globalThis : this);
