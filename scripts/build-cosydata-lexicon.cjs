#!/usr/bin/env node
/**
 * Generates shared/data/cosydata-lexicon-<lang>.json from a COSYdata checkout.
 * The snapshot carries only lexical fields (definitions, examples, transcription,
 * relations, level, grammatical metadata). Drill rules stay in the tools.
 */
const { buildLexicon, writeLexicon } = require('./lib/cosydata-lexicon.cjs');

try {
    const { entries, stats } = buildLexicon();
    writeLexicon(entries);
    console.log(
        `COSYdata lexicon: ${Object.entries(stats).map(([lang, s]) => `${lang}=${Object.keys(entries[lang]).length} entries/${s.missing} missing`).join(', ')}`
    );
} catch (error) {
    console.error(error.message);
    process.exit(1);
}
