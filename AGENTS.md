# AGENTS.md

## COSY ecosystem: daily elements

Each "of the day" element lives in the repository that owns it. No repository copies
another's daily content; pages link out instead.

| Daily element | Owning repo | Data / component | Updates daily by |
|---|---|---|---|
| Word / Verb / Verb + Preposition / Phrasal Verb / Idiom of the Day | COSYdictionary | `daily/<lang>/calendar/<slot>/YYYY-MM.json` | `.github/workflows/daily-calendar.yml` (03:30 UTC, `scripts/build-daily-calendar.cjs`) |
| Speaking prompt, Writing prompt | COSYpractice | `data/daily/<lang>/{speaking,writing}.json` | client rotates by day-of-year (`js/daily-strip.js`) |
| Daily Challenge | COSYpractice | `types/writing/daily_data.js` (`DAILY_BANK`) | 7-day schedule (`DAILY_SCHEDULE`) |
| Fun fact | COSYlanguages | `data/daily/<lang>/facts.json` | client rotates by day-of-year |
| Hub daily strip | COSYlanguages | `js/daily-strip.js` (+ `css/daily-strip.css`) | reads the owners above, rotates by day-of-year |
| Shared daily directory | COSYlanguages | `js/daily-directory.js` (+ `css/daily-directory.css`) | static link directory |
| Holiday / Science / Music / Film spotlights | COSYevents | `data/daily-spotlights.json` | `.github/workflows/daily-spotlights.yml` (04:00 UTC) |
| Conjugation, verb + preposition and phrasal verb drills | COSYtools | `shared/js/daily-tools.js` on the hub `#daily`, `shared/js/daily-feed.js` | reads the COSYdictionary calendar, client midnight rollover |

### How hosts mount the directory

```html
<link rel="stylesheet" href="https://cosylanguages.github.io/COSYlanguages/css/daily-directory.css">
<div data-daily-directory data-self="data"></div>   <!-- data | practice | languages | events | tools -->
<script src="https://cosylanguages.github.io/COSYlanguages/js/daily-directory.js" defer></script>
```

`data-self` marks the host's own card as "You are here". The shared directory lists all
five owners (including COSYtools). COSYtools is the host on its own hub, so it is
marked "You are here" there.

### Hub daily element

The COSYtools home page mounts `shared/js/daily-tools.js` above the tool filters. It is
one self-contained element with three tabs — verb forms, verb + preposition and phrasal
verb — and the exercise happens in the card. There is no separate `/practice/daily/`
page; old links to that path are redirected by `404.html` to `/#daily`.

Speaking, writing, fun facts, words and idioms belong to sibling repositories and stay
on their own surfaces. The element fetches the cards from COSYdictionary and drills them
locally; it never copies the data. `data-lang`, `data-band`, `data-title` and
`data-subtitle` name the section without changing the shared defaults. The component is
in the service-worker precache; bump `VERSION` in `sw.js` when its behaviour changes.
The verb + preposition and phrasal verb cards hide the definition until the learner
answers, because the definition often contains the governed preposition or particle.

`shared/js/daily-board.js` remains the cross-repo card board used by COSYlanguages. It
is not mounted on the COSYtools hub.

### Per-language apps

`tools/<lang>/index.html` is a generated, installable app page for one language. It is
not a tool and must not be added to `catalog.json`. All fourteen dictionary languages are built.

- Build: `npm run build:language-app` builds all fourteen apps; each `:de`, `:fr`,
  `:es`, `:it`, `:en`, `:pt`, `:ru`, `:el`, `:hy`, `:ka`, `:br`, `:ba`, `:cv` and `:tt`
  target builds one. The script accepts `--lang <code> --cosydictionary <path>`.
- Icons: `npm run build:language-app-icons` writes `tools/<lang>/icons/` from a
  local Chromium screenshot; the manifest and page use those per-language icons.
- Freshness: `npm run check:language-app` rebuilds in memory and fails when the
  committed page, manifest or `data/app/` files differ. It needs the sibling
  COSYdictionary checkout, so it is a local gate rather than part of `npm test`.
- Source: COSYdictionary `vocabulary/<lang>/**/*.json` for definitions and examples, plus the
  language's COSYtools datasets for conjugation, gender and prepositions.
- UI strings: `shared/data/language-app-ui.json`, keyed by language. Add the language
  there before generating its page; unknown languages fall back to English.
- Output: `tools/<lang>/index.html`, `tools/<lang>/manifest.json`,
  `tools/<lang>/data/app/word-index.json`, `tools/<lang>/data/app/cards/index.json` and
  one `data/app/cards/<letter>.json` per initial.
- Do not edit the generated page or `data/app/` by hand. Edit
  `shared/templates/language-app.html.tpl`, `shared/css/language-app.css` or
  `shared/js/language-app.js`, then rebuild.
- The root service worker precaches every existing language app shell, manifest and
  icons. The word index and card shards are cached at runtime on first use, so the
  install payload does not grow with every dictionary. Bump `VERSION` in `sw.js`
  when the app shell or data contract changes.
- `npm run test:language-app` runs static data checks and a JSDOM search → card →
  tool-link test for all fourteen languages. It is part of `npm test`.
- The app card must stay monolingual: theme keys and other canonical identifiers are
  not shown as learner-facing labels. `related_forms` values beginning `COSYtools:`
  are internal references and are filtered before rendering.
- Search normalization is Unicode-aware, so Cyrillic, Greek, Armenian and Georgian
  queries work. Chuvash datasets mix Cyrillic `ӑ`/`ӗ`/`ҫ` with Latin `ă`/`ĕ`/`ç`;
  `normalize` and `foldKey` fold both spellings before matching.

### Verb families / prefixed derivatives

`shared/data/verb-families.json` groups verbs that share a base and a transparent
derivation (for example Russian `вести` → `провести`, `завести`, `перевести`,
`навести`; French `faire` → `refaire`, `défaire`, `surfaire`). It covers all fourteen
conjugation languages. The builder reads the canonical tool datasets, accepts only
known prefixes, blocks lookalike verbs, and requires at least two members.

`scripts/verb-family-seeds.js` supplies curated families where concatenative prefix
detection is not enough: Bashkir, Tatar, Chuvash, Armenian, Breton, Georgian, plus
targeted Russian, Greek and Portuguese entries. Seed members carry `relation`
(`prefix`, `suffix`, `compound`, `negative`, `variant`, `aspect`, `opposite`,
`passive`, `related` or `noun`) and an `affix` label. Georgian related verbal nouns
are marked `clickable:false` and render as static pills; they are vocabulary
relatives, not conjugatable verbs. Russian verbs without a prefix family fall back
to their `pair` aspect partner when that partner is in the dataset.

`shared/js/verb-families.js` renders the block at the bottom of each conjugation card;
clicking a pill re-renders that verb in the same tool. The old engine-local family
renderer was removed so a card has one family block, not two. Run
`npm run test:verb-families` after changing the data, seeds or builder. Bump
`VERSION` in `sw.js` when the family script or data changes.

### Verb and noun labels

Conjugation datasets carry `group_label` (the conjugation class used by the game
filter) and `regularity` (`regular` or `irregular`). The shared
`ConjugatorEngineBase` exposes `#game-group-filter` and `#game-regularity-filter`
and filters practice pools through `matchesPracticeFilter`. Gender and case
datasets carry `regularity` as well; the gender engines expose a matching
regularity filter. Russian conjugation keys are single verbs only — phrasal
entries such as `кататься на лыжах` are not stored there.

### Per-language practice pages

COSYpractice owns a stable landing page for every language at
`practice/<lang>/index.html` (generated by `scripts/build-language-practice-pages.js`). It links
vocabulary, grammar, speaking, the daily challenge, Word Lab and the dictionary. Every COSYtools
language app links to the matching page, and to Word Lab with `?lang=<code>`.

Word Lab publishes vocabulary recognition for A1–A2 in all 14 languages. Number and plural cover
every language; gender covers the eight languages with gendered nouns; French also has article and
agreement decks. `?lang=<code>` selects the language; the facet buttons show only decks that exist
for it.

### Notes

- The French conjugator stores `indicatif_passe_simple` for every verb; the gérondif is
  derived from `part[0]` in the UI. `npm run test:french-coverage` guards the tense, the
  common noun/plural entries and the high-frequency prepositional regimes.
- COSYdictionary's daily calendars are built ~14 months ahead and are deterministic and
  idempotent: re-running the build with no new month leaves `git status` clean.
- COSYpractice and COSYlanguages each gained a minimal CI workflow that runs their daily
  validator / tests (`validate-daily-prompts.js`; `node --test tests/*.test.js`).
- Live daily data is served from GitHub Pages under `https://cosylanguages.github.io/`.

### Practice ownership

COSYtools owns form practice (`form.*`): conjugation, declension, case government, verb +
preposition, phrasal verbs and collocations. Word-level practice (gender, number, plural,
articles, agreement, vocabulary) belongs to COSYdictionary Word Lab; the gender checkers link there.
Skill practice (speaking, writing, mixed review) belongs to COSYpractice. The ownership table is
COSYdictionary's `taxonomy/practice-facets.json`, documented in `COSYdictionary/docs/practice.md`.

`tools/fr/genre` is a lookup-only reference. Its in-page quick-check game was removed because
French gender practice lives in Word Lab; the header keeps a "Practise in Word Lab" link. The
French, Italian, Greek and Russian gender tools keep lookup only; their in-page games practise
endings, articles/plurals and cases. Gender practice is in Word Lab. `scripts/test-gender-golden.js` therefore records only `tools/it/genere`.

The form facets keep six different questions apart:

| Facet | What is drilled | What is excluded |
|---|---|---|
| `form.conjugation` | One lexical verb and its person/tense forms: `parler`, `se lever` | A phrase with its own object or adverbial: `κάνω σκι`, `кататься на лыжах` |
| `form.verb-preposition` | One verb plus the preposition it governs: `dépendre de`, `depend on` | Multiword phrasal verbs, and verb + noun/adjective patterns |
| `form.phrasal-verb` | A multiword verb with one particle (`give up`) or two (`put up with`) | A bare verb + preposition such as `depend on` |
| `form.declension` | Noun and adjective case forms where the language has cases | Gender, number and article choice, which belong to Word Lab |
| `form.case-government` | The case a preposition or verb governs: `в Москву` (accusative) | Free adjuncts that do not change the governed case |
| `form.collocation` | Verb + noun or adjective + preposition: `avoir besoin de`, `be interested in` | A bare verb + preposition, and phrasal verbs |

`practice/index.html` is the Form Lab hub: each facet links to the tool that drills it.
`tools/en/verb-prep`, `tools/fr/regime`, `tools/it/reggenza` and `tools/de/praepositionen` accept `?type=verbs|nouns|adjectives` so a
collocation link opens the noun or adjective set directly; `npm run test:practice-pages`
covers those deep links. Add the link when a new facet gets a live surface.

COSYtools' practice engine filters conjugation pools with `isConjugationVerb()` so a phrase entry
never becomes a conjugation item. `npm run test:engine-base` covers that rule.

`shared/vendor/practice-kit-scheduler.js` and `shared/vendor/practice-kit-store.js` are pinned
copies of COSYpractice's scheduler and store. `shared/engines/srs-store.js` keeps the old public
API but writes `cosy_study_v1` when the kit is loaded: it imports `<prefix>-progress`,
`<prefix>-streak` and `<prefix>-goal`, merges a newer legacy review from an old cached page, keeps
the old keys as a rollback snapshot, and falls back to them if a page forgets the vendor scripts.
Cards use the canonical item id `<entry-id>#<facet>[:<detail>]` where the dataset or COSYdictionary
entry id is available (`fr:parler:verb#conjugation:indicatif-present`); otherwise the resolver
derives `lang:<headword>:<pos>`. Every form page with SRS loads a generated `shared/data/form-entry-ids-<lang>.js` map, so
old progress keys migrate to the same ids the resolver derives from the dataset entry. The maps
are built from COSYdictionary when it is available, so `avoir besoin` uses the real
`fr:avoir-besoin-de:phrase` entry instead of a slug fallback.
`npm run test:srs-canonical` and `npm run test:form-entry-ids` cover migration, reload, aliasing
and the fallback. Bump `VERSION` in `sw.js` when the adapter, maps or vendor files change.

Lexical content follows the same split. `shared/data/cosydictionary-lexicon-<lang>.json` is generated
from COSYdictionary by `npm run generate:cosydictionary-lexicon`; `shared/js/cosydictionary-lexicon.js` merges its
definitions, examples, transcription, relations, level and grammatical metadata into the form
datasets at runtime. Canonical definitions win and canonical examples lead the list; local examples
remain for drill coverage, and local content is the fallback for uncovered words.
Drill fields (`grammar_rule`, `common_mistake`, `pattern`, government, phrasal flags) never
come from the snapshot. `npm run test:cosydictionary-lexicon` checks the files and the merge.

The resolver accepts a declared COSYdictionary id, an exact normalized headword, an article or reflexive
alias, and a governed or trailing preposition. It never falls back to a different form: `se fier`
does not become the adjective `fier`, and a phrasal verb with a particle (`call off`) does not become
its bare verb. A prepositional verb without a particle (`think of`) may resolve to its base verb.
`npm run test:cosydictionary-lexicon` covers these cases.

The verb data lives in this repository: `shared/data/verbs-<lang>.json` holds the conjugation
paradigms; `tools/<lang>/<tool>/data/verbs.json` holds government, transitivity and the English
`is_phrasal`/`particle_count` flags; `tools/<lang>/<tool>/data/nouns.json` and `adjectives.json`
hold the collocation patterns. COSYdictionary's daily verb, verb + preposition and phrasal verb cards are
content feeds, not the practice item bank.

## Spanish prepositional regime (es-regimen)
- `tools/es/regimen/` is the Spanish preposition tool, modelled on `it/reggenza`: data in
  `data/{verbs,nouns,adjectives}.json`, 109 records (69 verbs, 18 nouns, 22 adjectives),
  each with `prepositions`, `pattern`, `level`, `definition`, `grammar_rule`, `examples`,
  `common_mistake`, `synonyms`, `antonyms` and `vocabulary_id` when the dictionary has the word.
- Reflexive verbs are keyed by their pronominal form (`acordarse`, `quejarse`, `reirse`), and the
  resolver does not strip the Spanish `-se` suffix, so those keys stay unresolved
  (`es=80 entries/29 missing` in `npm run generate:cosydictionary-lexicon`). Either add the pronominal
  headwords to COSYdictionary or teach `scripts/lib/cosydictionary-resolver.cjs` to strip `-se` like Italian
  `-arsi/-ersi/-irsi`.
- The page must keep `id="result-display"` on the detail card and load `shared/js/shell.js`:
  `test:result-announce` finds the container by one of four ids and needs shell.js's announcer.
- Practice blanks only a standalone preposition: build the regex as
  `(^|\\s)<prep>(?=\\s|$|\\s*\\+)`, never `pattern.replace(prep, '___')`, which blanks the
  preposition inside the headword (`empez__r`).
- `style.css` carries a `?v=` query; without it the browser keeps the old copy after edits.
