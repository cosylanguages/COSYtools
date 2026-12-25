# COSYtools 🔎

COSYtools is an offline-first, 100% client-side language reference suite featuring verb conjugators, noun gender checkers, case declension matrices, prepositional regime lookup, and interactive grammar practice drills supporting 14 languages.

Live Website: [https://cosylanguages.github.io/COSYtools/](https://cosylanguages.github.io/COSYtools/)
Ecosystem Hub: [https://cosylanguages.github.io/COSYlanguages/](https://cosylanguages.github.io/COSYlanguages/)

---

## Architecture & Design Principles

1. **Client-Side & Offline-First:** Zero backend server requirement. All verb conjugations, noun declensions, and preposition rules execute in the user's browser using self-hosted fonts and local JSON datasets.
2. **Two-Tier Dataset Architecture:**
   - **Tool-Specific Datasets (`tools/<lang>/<tool>/data/`):** High-precision, structured schemas powering conjugators, case tables, and syntax engines.
   - **Supplemental Lexicon Shards (`tools/<lang>/data/shards/`):** Letter-sharded dictionary data loaded on-demand to keep initial bundle sizes under 1.5 MB.
3. **Central Registry, Isolated Tools:** `shared/js/languages.js` owns language metadata and `COSYTOOLS_PRIMARY_LANGUAGES`; `catalog.json` owns the tool inventory. Each `tools/<lang>/<tool>/` directory owns that tool's page, code, and data. Shared UI and engines live in `shared/`.
4. **Ecosystem Integration:** Standardized headword deep-linking and integration with COSYdictionary, COSYgames, COSYplatform, and COSYevents.

Language tier and tool maturity are separate: the five primary learning languages are listed in `COSYTOOLS_PRIMARY_LANGUAGES`; other registered languages appear in the hub's secondary group. A tool's `stable`, `beta`, or `stub` catalog status describes that tool only.

## Architecture contracts

Every claim in this README is checked by a gate that runs in `npm test`. The rules, the
measured colour ratios and the reason behind each choice live in
[docs/architecture.md](docs/architecture.md).

| Gate | Protects |
| --- | --- |
| `npm run check:independence` | No page loads an asset from a sibling repository. |
| `npm run test:tool-contract` | A tool loads only its own files and `shared/`. |
| `npm run check:shell` | One generated header, footer, strip and browser-chrome colour. |
| `npm run check:sw` | The offline precache matches the tree. |
| `npm run validate:catalog` | `catalog.json` matches the folders and datasets. |

`shared/vendor/` holds byte-identical copies of COSYlanguages assets (design tokens, the
ecosystem strip) with a SHA-256 manifest. Refresh with `npm run sync:ecosystem-strip` and
review the diff; never edit a vendored file, because `npm run check:ecosystem-strip` hashes
every copy.

---

## Catalog Schema & Status Meanings (`catalog.json`)

The central inventory is maintained in `catalog.json`. Each entry defines:

| Field | Type | Description |
| :--- | :--- | :--- |
| `id` | `string` | Unique tool identifier (e.g. `fr-conjugeur`, `ru-rod-padezhi`). |
| `language` | `string` | Two-letter ISO 639-1 language code (e.g. `fr`, `ru`, `de`). |
| `type` | `string` | Task category: `conjugation`, `gender`, `case`, `gender-case`, `nouns`, `prepositions`, `syntax`, or `speaking`. Use `gender` for gender-only tools, `case` for case-only tools, and `gender-case` only when the tool covers both. |
| `status` | `string` | Maturity level: `stable`, `beta`, or `stub`. |
| `title` | `string` | Native-language display title. |
| `description` | `string` | Native-language summary of features. |
| `entry_url` | `string` | Relative path to canonical HTML entry point. |
| `data_file_paths` | `array` | Relative paths to JSON datasets loaded by the tool. |
| `entry_counts` | `object` | Total and per-file record counts. |

### Status Meanings
- **`stable`:** Comprehensive, verified dataset and fully featured interactive tool. Visible by default.
- **`beta`:** Fully functional tool with a growing dataset. Visible by default.
- **`stub`:** Tool page in active development. Hidden by default in the hub unless *"Show tools in development"* is enabled.

These statuses describe individual tools, not the language's primary/secondary hub tier.

---

## Supported URL Query Parameters & Deep Linking

All COSYtools engines accept headword query parameters on page load to link directly to specific lexical entries:

- **Verb Conjugators:** `?verb=<lemma>` or `?infinitive=<lemma>`
  *Example:* `https://cosylanguages.github.io/COSYtools/tools/fr/conjugeur/?verb=avoir`
- **Noun Gender & Case Checkers:** `?word=<noun>` or `?noun=<noun>`
  *Example:* `https://cosylanguages.github.io/COSYtools/tools/de/genus/?noun=Haus`
- **Preposition & Syntax Regimes:** `?q=<keyword>` or `?search=<keyword>`
  *Example:* `https://cosylanguages.github.io/COSYtools/tools/it/reggenza/?q=pensare`
- **Hub Page Filtering:** `?lang=<code>`, `?type=<type>`, `?q=<search>`, `?dev=1`
  *Example:* `https://cosylanguages.github.io/COSYtools/?lang=de&type=conjugation`

### English language tools

- `tools/en/irregular-verbs/` — principal parts, full conjugation tables, pattern groups and practice.
- `tools/en/verb-prep/` — 553 dependent prepositions for verbs, nouns and adjectives, including phrasal verbs.
- `tools/en/speaking-bot/` — nine CEFR-levelled role-play scenarios with instant feedback.
- `tools/en/nouns/` — plurals, countable/uncountable nouns, articles and quantifiers.
- `tools/en/particles/` — core prepositions of place, time and movement, plus dependent patterns.
- `tools/en/syntax/` — questions, negatives, word order, clauses and sentence patterns.
- `verb-patterns/index.html` — cross-language verb pattern guide.

### Daily verb practice (hub element)
The daily practice lives on the hub itself. `index.html` mounts `shared/js/daily-tools.js` above the tool filters: one self-contained element with three tabs — verb forms, verb + preposition and phrasal verb — and the exercise happens in the card. There is no separate `/practice/daily/` page any more; old links to that path are redirected to `/#daily` by `404.html`.

Form drills keep the `shared/engines/srs-store.js` API, but it now writes the canonical `cosy_study_v1` store through the vendored `shared/vendor/practice-kit-*.js` files. It imports the old per-tool keys, merges a newer review from an old cached page, and keeps them as a rollback snapshot. Cards use the COSYdictionary entry id plus facet (`fr:parler:verb#conjugation:indicatif-present`) when the dataset carries one; Form pages load generated entry-id maps so migrated progress keeps the same identity. The maps prefer the real COSYdictionary entry id, so `avoir besoin` resolves to `fr:avoir-besoin-de:phrase`, not a slug guess. The canonical store is owned by COSYpractice and shared with COSYdictionary Word Lab; the ownership map is `COSYdictionary/docs/practice.md`.

Lexical metadata follows the same ownership rule. COSYdictionary owns definitions, examples, transcription, synonyms/antonyms, level and grammatical metadata; COSYtools keeps the drill rules (`grammar_rule`, `common_mistake`, `pattern`, government, phrasal flags). `npm run generate:cosydictionary-lexicon` writes `shared/data/cosydictionary-lexicon-<lang>.json` from a COSYdictionary checkout (`COSYDICTIONARY_ROOT` or `../COSYdictionary`), and `shared/js/cosydictionary-lexicon.js` merges it into the loaded datasets. Canonical definitions win and canonical examples lead the list; local examples remain for drill coverage, and local content is the fallback for words COSYdictionary does not cover. `npm run test:cosydictionary-lexicon` checks both the snapshot and the merge.

Form Lab keeps six questions apart: conjugation drills one lexical verb (`parler`, `se lever`) and never a phrase with its own object (`κάνω σκι`); verb + preposition drills one verb and its governed preposition (`dépendre de`, `depend on`); phrasal verbs drills one particle (`give up`) or two (`put up with`); collocations drill verb + noun/adjective + preposition (`avoir besoin de`, `be interested in`); declension drills noun/adjective case forms; case government drills the case a preposition or verb governs. `practice/index.html` links each facet to its live tool, and `tools/en/verb-prep`, `tools/fr/regime`, `tools/it/reggenza` and `tools/de/praepositionen` accept `?type=verbs|nouns|adjectives` for collocation deep links. COSYtools' practice engine filters phrase entries out of conjugation pools, and `npm run test:engine-base` covers the rule.

The gender tools keep lookup only: `tools/fr/genre`, `tools/it/genere`, `tools/el/genos-ptoseis` and `tools/ru/rod-padezhi` no longer quiz gender because that practice belongs to Word Lab. Their in-page games now practise endings, articles/plurals and cases.

The verb data lives here: `shared/data/verbs-<lang>.json` for paradigms, `tools/<lang>/<tool>/data/verbs.json` for government, transitivity and English phrasal flags, and `tools/<lang>/<tool>/data/nouns.json` / `adjectives.json` for collocations. COSYdictionary's daily verb cards are content feeds, not the practice item bank.

The exercises read the verb, verb + preposition and phrasal verb cards from COSYdictionary and drill them locally. Speaking, writing, fun facts, words and idioms stay on their own surfaces. The element accepts `?lang=<code>` and `?band=<a1|a2|b1-b2|c1-c2>`; `?date=<YYYY-MM-DD>` opens another day.

| Element | Owning repository | Where it is shown |
| :--- | :--- | :--- |
| Word / Verb / Verb + Preposition / Phrasal Verb / Idiom of the Day | COSYdictionary | COSYdictionary home (dictionary daily strip) |
| Speaking & Writing prompts, Daily Challenge | COSYpractice | COSYpractice `#daily-challenge` |
| Fun fact, word, idiom (hub strip) | COSYlanguages | COSYlanguages home (daily strip) |
| Cultural spotlights (holiday, science, music, film & TV) | COSYevents | COSYevents home |

---

## How to Run Validation Scripts & Tests

COSYtools includes automated test suites covering syntax, templates, hub rendering, catalog integrity, broken links, deep-link parameter parsing, accessibility, security, and linguistic rules.

```bash
# Install development dependencies
npm install

# Rebuild the main hub (index.html) from catalog.json
npm run generate:hub

# Run the complete test suite
npm test
```

### Individual Check Commands:
```bash
npm run check:js-syntax      # Validate JavaScript file syntax
npm run check:inline-js      # Validate inline HTML <script> syntax
npm run check:shell          # Verify shell strip and footer HTML template synchronization
npm run check:hub            # Verify hub rendering against catalog.json
npm run check:shared-data    # Verify public gender data mirrors match canonical tool data
npm run sync:shared-data     # Regenerate those mirrors after changing canonical data
npm run validate:catalog     # Validate catalog schema, file existence, and record counts
npm run check:links          # Detect broken local links and test deep-link parameter parsing
npm run test:hub             # Test hub filter and search state behavior (jsdom)
npm run check:fonts          # Audit self-hosted web font links
npm run check:a11y           # Audit HTML pages for accessibility compliance
npm run validate:linguistic  # Perform language-aware structural and grammatical validation
npm run test:security        # Test XSS sanitization, SSO token origin checks, and CSP
npm run check:smoke          # Run browser smoke test (requires Chrome)
```

---

## How to Add a New Tool or Language Dataset

For a new language, register its code, English name, and native name in `shared/js/languages.js`. Add it to `COSYTOOLS_PRIMARY_LANGUAGES` only when it should appear among the five main hub choices; otherwise the hub places it in the secondary language group. The hub generator checks that every primary language has catalogued tools.

### Step 1: Create Tool Folder & HTML Entry Point
Create a directory under `tools/<lang>/<tool-name>/` with an `index.html` file using standard COSY shared CSS/JS headers:
```html
<link rel="stylesheet" href="../../../shared/css/base.css">
<link rel="stylesheet" href="../../../shared/css/components.css">
<script src="../../../shared/js/shell.js" defer></script>
```

### Step 2: Add Dataset JSON
Place the structured JSON dataset in `tools/<lang>/<tool-name>/data/` (e.g. `verbs.json` or `nouns.json`). Ensure all entries include required fields (`group`, `level`, `definition`, etc.).

### Step 3: Register in `catalog.json`
Add a new entry to `catalog.json` with appropriate `id`, `language`, `type`, `status`, `title`, `description`, `entry_url`, `data_file_paths`, and `entry_counts`.

### Step 4: Rebuild & Validate
```bash
npm run generate:hub
npm run check:shared-data
npm test
```

---

## Reporting Linguistic Errors

If you discover a grammatical error, missing tense form, or inaccurate case ending:
1. Open an issue on GitHub describing the language, tool, headword, and expected correction backed by an authoritative dictionary or grammar reference.
2. Alternatively, submit a pull request updating the respective `data/*.json` file, setting `"review_status": "needs_review"` and adding a `"review_notes"` explanation.

---

## Contribution & Licensing Policy

- **Code, data and content:** Copyright (c) COSY Languages. All rights reserved. The tools are public so they can be used and read online; the repository is not open source (see `LICENSE`).
- **Third-party material:** fonts and other third-party files keep their own licences (see `THIRD_PARTY_NOTICES.md`).
- **Contributions:** Pull requests adding verified language datasets or expanding existing tools are welcomed. New tool folder additions or structural schema modifications require maintainer approval.
