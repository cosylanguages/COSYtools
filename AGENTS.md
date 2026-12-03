# AGENTS.md

## COSY ecosystem: daily elements

Each "of the day" element lives in the repository that owns it. No repository copies
another's daily content; pages link out instead.

| Daily element | Owning repo | Data / component | Updates daily by |
|---|---|---|---|
| Word / Verb / Verb + Preposition / Phrasal Verb / Idiom of the Day | COSYdata | `daily/<lang>/calendar/<slot>/YYYY-MM.json` | `.github/workflows/daily-calendar.yml` (03:30 UTC, `scripts/build-daily-calendar.cjs`) |
| Speaking prompt, Writing prompt | COSYpractice | `data/daily/<lang>/{speaking,writing}.json` | client rotates by day-of-year (`js/daily-strip.js`) |
| Daily Challenge | COSYpractice | `types/writing/daily_data.js` (`DAILY_BANK`) | 7-day schedule (`DAILY_SCHEDULE`) |
| Fun fact | COSYlanguages | `data/daily/<lang>/facts.json` | client rotates by day-of-year |
| Hub daily strip | COSYlanguages | `js/daily-strip.js` (+ `css/daily-strip.css`) | reads the owners above, rotates by day-of-year |
| Shared daily directory | COSYlanguages | `js/daily-directory.js` (+ `css/daily-directory.css`) | static link directory |
| Holiday / Science / Music / Film spotlights | COSYevents | `data/daily-spotlights.json` | `.github/workflows/daily-spotlights.yml` (04:00 UTC) |
| Conjugation, verb + preposition and phrasal verb drills | COSYtools | `shared/js/daily-tools.js` on the hub `#daily`, `shared/js/daily-feed.js` | reads the COSYdata calendar, client midnight rollover |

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
on their own surfaces. The element fetches the cards from COSYdata and drills them
locally; it never copies the data. `data-lang`, `data-band`, `data-title` and
`data-subtitle` name the section without changing the shared defaults. The component is
in the service-worker precache; bump `VERSION` in `sw.js` when its behaviour changes.

`shared/js/daily-board.js` remains the cross-repo card board used by COSYlanguages. It
is not mounted on the COSYtools hub.

### Notes

- COSYdata's daily calendars are built ~14 months ahead and are deterministic and
  idempotent: re-running the build with no new month leaves `git status` clean.
- COSYpractice and COSYlanguages each gained a minimal CI workflow that runs their daily
  validator / tests (`validate-daily-prompts.js`; `node --test tests/*.test.js`).
- Live daily data is served from GitHub Pages under `https://cosylanguages.github.io/`.
