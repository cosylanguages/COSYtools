#!/usr/bin/env node
/**
 * Generates shared/data/cosydictionary-lexicon-<lang>.json from a COSYdictionary checkout.
 * The snapshot carries only lexical fields (definitions, examples, transcription,
 * relations, level, grammatical metadata). Drill rules stay in the tools.
 */
const { buildLexicon, writeLexicon } = require('./lib/cosydictionary-lexicon.cjs');

try {
    const { entries, stats } = buildLexicon();
    writeLexicon(entries);
    console.log(
        `COSYdictionary lexicon: ${Object.entries(stats).map(([lang, s]) => `${lang}=${Object.keys(entries[lang]).length} entries/${s.missing} missing`).join(', ')}`
    );
} catch (error) {
    console.error(error.message);
    process.exit(1);
}
