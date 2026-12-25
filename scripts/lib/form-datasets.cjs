/**
 * Form datasets that participate in the COSYdictionary id and lexical snapshots.
 * `base` keeps only the entry id; `full` keeps the canonical item id.
 */
const DATASETS = [
    { lang: 'fr', prefix: 'cosy-fr-conjugeur', file: 'tools/fr/conjugeur/data/verbs.json', type: 'conjugate', mode: 'base' },
    { lang: 'fr', prefix: 'cosy-fr-regime', file: 'tools/fr/regime/data/verbs.json', type: 'verbs', mode: 'full' },
    { lang: 'fr', prefix: 'cosy-fr-regime', file: 'tools/fr/regime/data/nouns.json', type: 'nouns', mode: 'full' },
    { lang: 'fr', prefix: 'cosy-fr-regime', file: 'tools/fr/regime/data/adjectives.json', type: 'adjectives', mode: 'full' },

    { lang: 'it', prefix: 'cosy-it-coniugatore', file: 'tools/it/coniugatore/data/verbs.json', type: 'conjugate', mode: 'base' },
    { lang: 'it', prefix: 'cosy-it-reggenza', file: 'tools/it/reggenza/data/verbs.json', type: 'verbs', mode: 'full' },
    { lang: 'it', prefix: 'cosy-it-reggenza', file: 'tools/it/reggenza/data/nouns.json', type: 'nouns', mode: 'full' },
    { lang: 'it', prefix: 'cosy-it-reggenza', file: 'tools/it/reggenza/data/adjectives.json', type: 'adjectives', mode: 'full' },

    { lang: 'es', prefix: 'cosy-es-regimen', file: 'tools/es/regimen/data/verbs.json', type: 'verbs', mode: 'full' },
    { lang: 'es', prefix: 'cosy-es-regimen', file: 'tools/es/regimen/data/nouns.json', type: 'nouns', mode: 'full' },
    { lang: 'es', prefix: 'cosy-es-regimen', file: 'tools/es/regimen/data/adjectives.json', type: 'adjectives', mode: 'full' },

    { lang: 'de', prefix: 'cosy-de-praepositionen', file: 'tools/de/praepositionen/data/verbs.json', type: 'verbs', mode: 'full' },
    { lang: 'de', prefix: 'cosy-de-praepositionen', file: 'tools/de/praepositionen/data/nouns.json', type: 'nouns', mode: 'full' },
    { lang: 'de', prefix: 'cosy-de-praepositionen', file: 'tools/de/praepositionen/data/adjectives.json', type: 'adjectives', mode: 'full' },

    { lang: 'en', prefix: 'cosy-en-verb-prep', file: 'tools/en/verb-prep/data/verbs.json', type: 'verbs', mode: 'full' },
    { lang: 'en', prefix: 'cosy-en-verb-prep', file: 'tools/en/verb-prep/data/nouns.json', type: 'nouns', mode: 'full' },
    { lang: 'en', prefix: 'cosy-en-verb-prep', file: 'tools/en/verb-prep/data/adjectives.json', type: 'adjectives', mode: 'full' },
    { lang: 'en', prefix: 'cosy-en-irregular-verbs', file: 'tools/en/irregular-verbs/data/verbs.json', type: 'conjugate', mode: 'base' },

    { lang: 'el', prefix: 'cosy-el-klisi-rimaton', file: 'tools/el/klisi-rimaton/data/verbs.json', type: 'conjugate', mode: 'base' },
    { lang: 'el', prefix: 'cosy-el-syntaxi', file: 'tools/el/syntaxi/data/verbs.json', type: 'verbs', mode: 'full' },
    { lang: 'el', prefix: 'cosy-el-syntaxi', file: 'tools/el/syntaxi/data/nouns.json', type: 'nouns', mode: 'full' },
    { lang: 'el', prefix: 'cosy-el-genos-ptoseis', file: 'tools/el/genos-ptoseis/data/nouns.json', type: 'ending', mode: 'base' },
    { lang: 'el', prefix: 'cosy-el-genos-ptoseis', file: 'tools/el/genos-ptoseis/data/nouns.json', type: 'cases', mode: 'base', expandCases: true },
    { lang: 'el', prefix: 'cosy-el-genos-ptoseis', file: 'tools/el/genos-ptoseis/data/nouns.json', type: 'gender', mode: 'base' },

    { lang: 'ru', prefix: 'cosy-ru-spryazhenie', file: 'tools/ru/spryazhenie/data/verbs.json', type: 'conjugate', mode: 'base' },
    { lang: 'ru', prefix: 'cosy-ru-rod-padezhi', file: 'tools/ru/rod-padezhi/data/nouns.json', type: 'ending', mode: 'base' },
    { lang: 'ru', prefix: 'cosy-ru-rod-padezhi', file: 'tools/ru/rod-padezhi/data/nouns.json', type: 'cases', mode: 'base', expandCases: true },
    { lang: 'ru', prefix: 'cosy-ru-rod-padezhi', file: 'tools/ru/rod-padezhi/data/nouns.json', type: 'gender', mode: 'base' }
];

const LANGUAGES = [...new Set(DATASETS.map((dataset) => dataset.lang))];

module.exports = { DATASETS, LANGUAGES };
