#!/usr/bin/env node
/**
 * Builds the form-entry maps used by shared/engines/srs-store.js.
 *
 * When a COSYdictionary checkout is available, every entry is resolved to its real
 * COSYdictionary id. Conjugation maps keep only the entry id; government,
 * collocation and declension maps keep the full item id so old progress
 * migrates to the same key the runtime resolver produces.
 */
const { buildMaps, writeMaps } = require('./lib/form-entry-map.cjs');
const { findRoot } = require('./lib/cosydictionary-resolver.cjs');

let root = null;
try {
    root = findRoot();
} catch (error) {
    console.warn(`${error.message} Falling back to slug ids.`);
}

const { maps, stats } = buildMaps({ cosydictionaryRoot: root });
writeMaps(maps);
console.log(
    `form entry ids: ${Object.entries(maps).map(([lang, map]) => `${lang}=${Object.keys(map).length}`).join(', ')}` +
    ` (${stats.entries} dataset entries${root ? '' : ', no COSYdictionary checkout'})`
);
