# COSYtools Prioritized Linguistic Review Report

## Executive Summary
This document provides a prioritized, evidence-based audit of linguistic data quality across all **36 catalog tools** and **49 dataset JSON files** in COSYtools, comprising **5,929 total lexical and grammatical records** across 14 languages.

Structural validation (`npm run validate:linguistic`) passes cleanly with 0 errors and 0 warnings.

## Verb-family coverage
`shared/data/verb-families.json` now covers all 14 conjugation languages (363 families):
French 42, Russian 178, German 18, English 35, Spanish 2, Italian 12, Portuguese 2,
Greek 10, Bashkir 7, Breton 10, Chuvash 6, Armenian 6, Georgian 28, Tatar 7. The
Russian total includes aspect-pair fallbacks such as `отдыхать` → `отдохнуть`; those
appear only when neither verb already has a prefix family. Georgian entries are
related verbal nouns (`წერს` → `წერა`), shown as static reference pills because a
noun does not conjugate like the verb. Curated seeds cover compound light-verb
families (Bashkir/Tatar/Chuvash), Breton variants, Armenian negation/passive forms,
and targeted Russian/Greek/Portuguese pairs that prefix detection cannot reach.

---

## Priority 1: High Priority (Stub & Early Stage Datasets)
Languages in development (`stub` catalog status) contain placeholder paradigms and entries marked with `"needs_review": true`. These require native-speaker linguistic review prior to promoting tools to `beta` or `stable`.

| Language | Tool ID | File Path | Total Entries | Needs Review Entries | Primary Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Armenian (hy)** | `hy-conjugeur` | `tools/hy/conjugeur/data/verbs.json` | 27 | 26 | Verbs need full tense aspect paradigm verification. |
| **Armenian (hy)** | `hy-cases` | `tools/hy/cases/data/nouns.json` | 4 | 2 | Noun declension endings require dialectal check (Eastern vs Western Armenian). |
| **Bashkir (ba)** | `ba-conjugeur` | `tools/ba/conjugeur/data/verbs.json` | 24 | 24 | Turkic affixation rules require native review. |
| **Bashkir (ba)** | `ba-cases` | `tools/ba/cases/data/nouns.json` | 5 | 2 | Case suffix harmony needs review. |
| **Breton (br)** | `br-conjugeur` | `tools/br/conjugeur/data/verbs.json` | 26 | 20 | Mutation rules (initial consonant mutations) require review. |
| **Chuvash (cv)** | `cv-conjugeur` | `tools/cv/conjugeur/data/verbs.json` | 24 | 24 | Affixation patterns require native check. |
| **Chuvash (cv)** | `cv-cases` | `tools/cv/cases/data/nouns.json` | 4 | 4 | Declension suffixes need review. |
| **Georgian (ka)** | `ka-conjugeur` | `tools/ka/conjugeur/data/verbs.json` | 23 | 18 | Screeve and polypersonal agreement paradigms require review. |
| **Georgian (ka)** | `ka-cases` | `tools/ka/cases/data/nouns.json` | 4 | 4 | Case declensions need review. |
| **Tatar (tt)** | `tt-conjugeur` | `tools/tt/conjugeur/data/verbs.json` | 24 | 24 | Turkic tense affixes need review. |
| **Tatar (tt)** | `tt-cases` | `tools/tt/cases/data/nouns.json` | 5 | 2 | Case suffixes need review. |

---

## Priority 2: Medium Priority (Beta Datasets)
Datasets in `beta` status are functional and schema-compliant, but require additional example sentence coverage and verification of minor paradigm exceptions.

| Language | Tool ID | File Path | Total Entries | Primary Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Spanish (es)** | `es-conjugeur` | `tools/es/conjugeur/data/verbs.json` | 113 | Tense paradigms valid; needs expanded example sentence coverage. |
| **Spanish (es)** | `es-genre` | `tools/es/genre/data/nouns.json` | 62 | Article and plural forms verified; needs expanded exception notes. |
| **German (de)** | `de-genus` | `tools/de/genus/data/nouns.json` | 65 | Gender values mapped to standard German terms (`Maskulinum`, `Femininum`, `Neutrum`). |
| **Portuguese (pt)**| `pt-conjugeur` | `tools/pt/conjugeur/data/verbs.json` | 114 | Tense paradigms valid; needs regional variant tags (European vs Brazilian). |
| **Portuguese (pt)**| `pt-genre` | `tools/pt/genre/data/nouns.json` | 62 | Gender and plurals verified. |

---

## Priority 3: Low Priority (Stable Core Datasets)
Datasets in `stable` status contain comprehensive grammatical paradigms and definitions.

| Language | Tool ID | File Path | Total Entries | Status |
| :--- | :--- | :--- | :--- | :--- |
| **English (en)** | `en-irregular-verbs` | `tools/en/irregular-verbs/data/verbs.json` | 221 | Verified. |
| **English (en)** | `en-verb-prep` | `tools/en/verb-prep/data/*.json` | 553 | Verified. |
| **English (en)** | `en-nouns` | `tools/en/nouns/data/nouns.json` | 57 | Verified. |
| **English (en)** | `en-core-prepositions` | `tools/en/particles/*.json` | 53 | Verified. |
| **English (en)** | `en-syntax` | `tools/en/syntax/data/patterns.json` | 24 | Verified. |
| **English (en)** | `en-speaking-bot` | `tools/en/speaking-bot/data/scenarios.json` | 9 | Verified. |
| **French (fr)** | `fr-conjugeur` | `tools/fr/conjugeur/data/verbs.json` | 684 | Verified. |
| **French (fr)** | `fr-genre` | `tools/fr/genre/data/nouns.json` | 396 | Verified. |
| **French (fr)** | `fr-regime` | `tools/fr/regime/data/*.json` | 262 | Verified. |
| **Italian (it)** | `it-coniugatore` | `tools/it/coniugatore/data/verbs.json` | 220 | Verified. |
| **Italian (it)** | `it-genere` | `tools/it/genere/data/nouns.json` | 354 | Verified. |
| **Italian (it)** | `it-reggenza` | `tools/it/reggenza/data/*.json` | 515 | Verified. |
| **Russian (ru)** | `ru-spryazhenie` | `tools/ru/spryazhenie/data/verbs.json` | 426 | Verified. |
| **Russian (ru)** | `ru-rod-padezhi` | `tools/ru/rod-padezhi/data/nouns.json` | 283 | Verified. |
| **Greek (el)** | `el-klisi-rimaton` | `tools/el/klisi-rimaton/data/verbs.json` | 150 | Verified. |
| **Greek (el)** | `el-genos-ptoseis` | `tools/el/genos-ptoseis/data/nouns.json` | 269 | Verified. |
| **Greek (el)** | `el-syntaxi` | `tools/el/syntaxi/data/*.json` | 352 | Verified. |
| **German (de)** | `de-konjugation` | `tools/de/konjugation/data/verbs.json` | 165 | Verified. |
| **German (de)** | `de-praepositionen`| `tools/de/praepositionen/data/*.json` | 130 | Verified. |

### English audit notes
- `en-verb-prep`: clarified the preferred `exception to` pattern and the narrower `exception from` case; clarified `work of art` versus `work by [artist]`; added missing `about` and `by` preposition metadata; added second examples to five thin entries and corrected the `bring` pattern and mistake.
- `en-irregular-verbs`: search now matches split forms such as `was` and `were`; regular-verb fallback applies `-y`, `-e`, and short CVC spelling rules instead of naive `+ed`/`+s`; the result card now shows full conjugation tables, including -ing doubling for `begin`, `forget`, `quit` and `split`. The `run` / `outrun` / `overrun` family is consistently in `vowel_change`; the by-group shards, the master dataset and `shared/data/verbs-en.json` are now checked for exact equality.
- `en-nouns`: `glass` is tagged as an `-es` plural and appears in the tricky-plural filter; plural spelling rules are now covered by tests.
- `en-verb-prep`: transitivity badges no longer render duplicate labels such as `Both (Both)`; `in charge of` has corrected transitivity metadata and a complete mistake example; `agree to` has an unambiguous error example.
- `en-nouns`, `en-core-prepositions` and `en-syntax` close the former noun/article, core-preposition and syntax gaps with reference cards and ten-question checks.
- `en-speaking-bot` now includes directions, shopping returns, doctor, hotel, phone appointment and airport problem scenarios. Answer matching uses whole words for `anyOf`, limits substring matching to real phrases, and accepts uncontracted alternatives such as `I am`, `I have`, `I would like`, `It is` and `have not`.
- `en-core-prepositions`: quiz prompts match prepositions as whole words, so `in` does not blank the `in` inside `into` or `interested in`; deep links accept `q`, `word`, `preposition` and `search`.
- All English PWA manifests now list the practice modes their pages actually expose.

---

## Language-Specific Validation Limitations
1. **Agglutinative Suffix Harmony (Turkic & Uralic Languages):** Bashkir, Tatar, and Chuvash possess vowel harmony and consonant assimilation rules that require morphological analyzer integration (e.g., UniMorph) rather than plain regex pattern matching.
2. **Grammatical Voice & Aspectual Imperfective/Perfective Pairs:** Slavic (Russian) aspectual pairs and Greek passive/active voices require contextual dictionary lookup rather than algorithmic generation.
3. **Breton Initial Mutations:** Breton initial consonant mutations (soft, hard, spirant, nasal) vary depending on preceeding particle syntax and require sentence-level parsing.
