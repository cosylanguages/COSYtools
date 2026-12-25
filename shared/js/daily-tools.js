/**
 * shared/js/daily-tools.js
 *
 * The self-contained daily verb practice on the COSYtools hub.
 * Three short exercises — verb forms, verb + preposition and phrasal verb — drawn
 * from the COSYdictionary daily calendars and drilled in place. There is no separate
 * /practice/daily/ page: this element is the daily practice surface.
 */
(function (root) {
    'use strict';

    var ENGINE = root.CosyDaily;
    var FEED = root.COSYDailyFeed;
    if (!ENGINE || !FEED) return;

    var ELEMENTS = [
        { id: 'verb', label: 'Verb forms', icon: '🔤', title: 'Verb forms' },
        { id: 'verb-prep', label: 'Verb + preposition', icon: '🧩', title: 'Verb + preposition' },
        { id: 'phrasal-verb', label: 'Phrasal verb', icon: '🔗', title: 'Phrasal verb' }
    ];
    var ORDER = ELEMENTS.map(function (element) { return element.id; });
    var LANGS = ['en', 'fr', 'it', 'es', 'de', 'ru', 'el', 'pt', 'hy', 'ka', 'tt', 'ba', 'cv', 'br'];
    var SPEECH_LANG = {
        en: 'en-US', fr: 'fr-FR', it: 'it-IT', es: 'es-ES', de: 'de-DE', ru: 'ru-RU',
        el: 'el-GR', pt: 'pt-PT', hy: 'hy-AM', ka: 'ka-GE', tt: 'tt-RU', ba: 'ba-RU',
        cv: 'cv-RU', br: 'pt-BR'
    };
    var PREP_DISTRACTORS = {
        en: ['in', 'at', 'to', 'for', 'with', 'from', 'on', 'about', 'by', 'of'],
        fr: ['à', 'de', 'en', 'pour', 'avec', 'sur', 'dans', 'par', 'chez', 'sans'],
        it: ['a', 'di', 'da', 'in', 'con', 'su', 'per', 'tra', 'fra', 'senza'],
        es: ['a', 'de', 'en', 'con', 'por', 'para', 'sin', 'sobre', 'entre', 'hasta'],
        de: ['an', 'auf', 'bei', 'für', 'mit', 'nach', 'von', 'zu', 'über', 'unter'],
        ru: ['в', 'на', 'с', 'к', 'от', 'до', 'из', 'за', 'под', 'о'],
        el: ['σε', 'με', 'για', 'από', 'προς', 'κατά', 'μετά', 'χωρίς', 'πάνω', 'κάτω']
    };
    var PARTICLES = [
        'out', 'up', 'down', 'in', 'on', 'off', 'over', 'back', 'away', 'through',
        'around', 'about', 'for', 'to', 'with', 'into', 'from', 'at', 'by'
    ];

    function esc(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function attr(value) { return esc(value).replace(/`/g, '&#96;'); }

    function normalize(value) {
        return String(value == null ? '' : value)
            .normalize('NFC')
            .toLowerCase()
            .replace(/[.!?]+$/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function matches(expected, input) {
        var e = normalize(expected);
        var i = normalize(input);
        if (!i) return false;
        if (i === e) return true;
        var parts = e.split(' ');
        return parts.length > 1 && i === parts[parts.length - 1];
    }

    function escapeRegExp(value) {
        return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function blankWord(text, word) {
        if (!text || !word) return '';
        var re = new RegExp('(^|\\s)' + escapeRegExp(word) + '(?=\\s|[.,;:!?)]|$)', 'i');
        return text.replace(re, '$1________');
    }

    function formatDate(dateKey) {
        try {
            return new Intl.DateTimeFormat('en', { weekday: 'short', day: 'numeric', month: 'short' })
                .format(new Date(dateKey + 'T12:00:00'));
        } catch (e) { return dateKey; }
    }

    function todayKey() { return ENGINE.localDateKey(new Date()); }

    function shiftDate(dateKey, delta) {
        var date = new Date(dateKey + 'T12:00:00');
        date.setDate(date.getDate() + delta);
        return ENGINE.localDateKey(date);
    }

    function validDate(value) {
        return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && !isNaN(new Date(value + 'T12:00:00').getTime());
    }
    function validLang(value) { return LANGS.indexOf(String(value || '')) !== -1 ? String(value) : ''; }
    function validBand(value) { return ENGINE.BANDS.indexOf(String(value || '')) !== -1 ? String(value) : ''; }

    function readParams() {
        var params = new URLSearchParams(root.location ? root.location.search : '');
        return {
            lang: params.get('lang'),
            band: params.get('band'),
            level: params.get('level'),
            date: params.get('date')
        };
    }

    function repoBase() {
        if (document.currentScript && document.currentScript.src) {
            try { return new URL('../../', document.currentScript.src).href; } catch (e) { /* fall through */ }
        }
        var scripts = document.querySelectorAll('script[src]');
        for (var i = scripts.length - 1; i >= 0; i--) {
            var src = scripts[i].getAttribute('src') || '';
            if (src.indexOf('daily-tools.js') === -1) continue;
            try { return new URL('../../', new URL(src, document.baseURI)).href; } catch (e) { /* next */ }
        }
        return new URL('./', document.baseURI).href;
    }

    function chipsHTML(items) {
        var out = items.filter(function (item) { return item && item.value; }).map(function (item) {
            return '<span class="daily-card-chip"><span class="daily-card-chip-label">' + esc(item.label) + '</span> ' + esc(item.value) + '</span>';
        });
        return out.length ? '<div class="daily-card-chips">' + out.join('') + '</div>' : '';
    }

    function prepositionsOf(entry) {
        var list = [];
        if (Array.isArray(entry.prepositions)) list = entry.prepositions.slice();
        else if (entry.preposition) list = String(entry.preposition).split(/\s*\/\s*|\s*,\s*/);
        else if (Array.isArray(entry.government)) list = entry.government.map(function (item) { return item && item.preposition; }).filter(Boolean);
        return list.map(function (item) { return String(item).trim(); }).filter(function (item) { return item && item !== 'none'; });
    }

    function firstExample(entry) {
        if (Array.isArray(entry.examples) && entry.examples.length) {
            var first = entry.examples[0];
            return typeof first === 'string' ? first : (first && first.sentence) || '';
        }
        return entry.example || '';
    }

    function uniqueOptions(correct, pool) {
        var seen = {};
        var out = [correct];
        seen[normalize(correct)] = true;
        (pool || []).forEach(function (value) {
            if (out.length >= 4 || !value) return;
            var key = normalize(value);
            if (seen[key]) return;
            seen[key] = true;
            out.push(value);
        });
        for (var i = out.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
        }
        return out;
    }

    function pickTense(tenses) {
        var order = ['present', 'past', 'perfect', 'future', 'aorist', 'imperfect', 'subjunctive_or_conditional'];
        for (var i = 0; i < order.length; i++) {
            if (Array.isArray(tenses[order[i]]) && tenses[order[i]].length) return order[i];
        }
        var keys = Object.keys(tenses || {}).filter(function (key) { return Array.isArray(tenses[key]) && tenses[key].length; });
        return keys[0] || '';
    }

    function fieldHTML(label, index) {
        return '<label class="daily-tool-field"><span>' + esc(label) + '</span>' +
            '<input class="daily-tool-input" type="text" data-daily-form="' + attr(index) + '" autocomplete="off" autocapitalize="off" spellcheck="false"></label>';
    }

    function formsHTML(tenses) {
        var scalar = ['past_simple', 'past_participle', 'third_person_singular', 'present_participle'];
        var keys = Object.keys(tenses || {}).filter(function (key) {
            var value = tenses[key];
            if (Array.isArray(value)) return value.length > 0;
            return scalar.indexOf(key) !== -1 && typeof value === 'string' && value.trim();
        });
        if (!keys.length) return '';
        return keys.map(function (key) {
            var value = Array.isArray(tenses[key]) ? tenses[key].join(', ') : tenses[key];
            return '<span class="daily-tool-form"><span>' + esc(key.replace(/_/g, ' ')) + '</span> ' + esc(value) + '</span>';
        }).join('');
    }

    function cardHTML(state, meta, level, body, speech) {
        var done = ENGINE.isDone(meta.id, state.dateKey);
        return '<article class="daily-card daily-tool-card' + (done ? ' is-done' : '') + '" data-daily-element="' + attr(meta.id) + '">' +
            '<div class="daily-card-top">' +
                '<span class="daily-card-icon" aria-hidden="true">' + esc(meta.icon) + '</span>' +
                '<div class="daily-card-heading"><h3>' + esc(meta.title) + '</h3><p>COSYDICTIONARY</p></div>' +
                (level ? '<span class="daily-card-level">' + esc(level) + '</span>' : '') +
            '</div>' +
            '<div class="daily-card-body">' + body + '</div>' +
            '<div class="daily-card-actions">' +
                (speech ? '<button type="button" class="daily-card-btn" data-daily-listen="' + attr(speech) + '">🔊 Listen</button>' : '') +
                '<button type="button" class="daily-card-btn daily-card-done" data-daily-done aria-pressed="' + String(done) + '">' + (done ? '✓ Done' : '○ Mark done') + '</button>' +
            '</div>' +
        '</article>';
    }

    function verbCard(state) {
        var pack = state.pack;
        var entry = pack.verbEntry || {};
        var daily = pack.verbOfDay || {};
        var same = daily && daily.word && pack.lemma && normalize(daily.word) === normalize(pack.lemma);
        var headword = pack.lemma || entry.base || entry.lemma || daily.word || '';
        var definition = (same && daily.definition) || entry.definition || daily.definition || '';
        var example = (same && daily.example) || firstExample(entry) || daily.example || '';
        var ipa = (same && daily.transcription) || entry.transcription || '';
        var level = (same && daily.level) || entry.level || daily.level || '';
        var tenses = pack.keyTenses || {};
        var drill = '';

        if (state.lang === 'en' && tenses.base && tenses.past_simple && tenses.past_participle) {
            state.drill = { kind: 'forms', expected: [tenses.past_simple, tenses.past_participle] };
            drill = '<div class="daily-tool-exercise">' +
                '<p class="daily-tool-prompt">Write the past simple and past participle of <strong>' + esc(headword) + '</strong>.</p>' +
                '<p class="daily-tool-base">Base: <strong>' + esc(tenses.base) + '</strong></p>' +
                '<div class="daily-tool-input-row">' + fieldHTML('Past simple', 0) + fieldHTML('Past participle', 1) + '</div>' +
                '<button type="button" class="daily-tool-check" data-daily-check-forms>Check</button>' +
                '<p class="daily-tool-feedback" data-daily-feedback role="status" aria-live="polite"></p>' +
                '<div class="daily-tool-forms" data-daily-forms hidden>' + formsHTML(tenses) + '</div>' +
            '</div>';
        } else {
            var tense = pickTense(tenses);
            if (tense) {
                var expected = tenses[tense][0];
                state.drill = { kind: 'forms', expected: [expected] };
                drill = '<div class="daily-tool-exercise">' +
                    '<p class="daily-tool-prompt">Write the ' + esc(tense.replace(/_/g, ' ')) + ' form of <strong>' + esc(headword) + '</strong>.</p>' +
                    '<div class="daily-tool-input-row">' + fieldHTML(tense.replace(/_/g, ' '), 0) + '</div>' +
                    '<button type="button" class="daily-tool-check" data-daily-check-forms>Check</button>' +
                    '<p class="daily-tool-feedback" data-daily-feedback role="status" aria-live="polite"></p>' +
                    '<div class="daily-tool-forms" data-daily-forms hidden>' + formsHTML(tenses) + '</div>' +
                '</div>';
            } else {
                state.drill = { kind: 'none' };
                drill = '<p class="daily-tool-empty">No form drill for this verb today. Read the example and mark it done.</p>';
            }
        }

        var body = '<p class="daily-card-headword">' + esc(headword) + '</p>' +
            (definition ? '<p class="daily-card-copy">' + esc(definition) + '</p>' : '') +
            (example ? '<p class="daily-tool-example">“' + esc(example) + '”</p>' : '') +
            chipsHTML([{ label: 'IPA', value: ipa }]) +
            drill;
        return cardHTML(state, ELEMENTS[0], level, body, [headword, definition, example].filter(Boolean).join('. ').slice(0, 500));
    }

    function prepCard(state) {
        var pack = state.pack;
        var entry = pack.prepEntry || {};
        var daily = pack.verbPrepOfDay || {};
        var headword = pack.prepLemma || entry.verb || entry.lemma || entry.word || daily.word || '';
        var fullDefinition = entry.definition || daily.definition || '';
        var definition = '';
        var level = entry.level || daily.level || '';
        var ipa = entry.transcription || daily.transcription || '';
        var prepositions = prepositionsOf(entry);
        var correct = prepositions[0] || '';
        var example = firstExample(entry) || daily.example || '';
        var pattern = entry.pattern || daily.pattern || '';
        var answer = [example, pattern, fullDefinition].filter(Boolean).join(' · ') || (headword + ' ' + correct);
        var drill = '';

        if (!FEED.isLexicalVerb(headword)) {
            state.drill = { kind: 'none' };
            drill = '<p class="daily-tool-empty">This card is not a single verb + preposition. Try another day, or use the Phrasal verb tab for a phrasal verb.</p>';
        } else if (!correct) {
            state.drill = { kind: 'none' };
            drill = '<p class="daily-tool-empty">This verb takes a direct object today — there is no preposition to choose.</p>';
        } else {
            var sentence = blankWord(example, correct) || blankWord(pattern, correct) || (headword + ' ________');
            var prompt = /________/.test(sentence)
                ? 'Complete the sentence: “' + esc(sentence) + '”'
                : 'Which preposition follows <strong>' + esc(headword) + '</strong>?';
            var pool = PREP_DISTRACTORS[state.lang];
            if (pool) {
                var options = uniqueOptions(correct, pool);
                state.drill = { kind: 'choice', expected: correct, answer: answer };
                drill = '<div class="daily-tool-exercise">' +
                    '<p class="daily-tool-prompt">' + prompt + '</p>' +
                    '<div class="daily-tool-choices">' + options.map(function (option) {
                        return '<button type="button" class="daily-tool-choice" data-daily-choice data-daily-value="' + attr(option) + '">' + esc(option) + '</button>';
                    }).join('') + '</div>' +
                    '<p class="daily-tool-feedback" data-daily-feedback role="status" aria-live="polite"></p>' +
                    '<p class="daily-tool-answer" data-daily-answer hidden></p>' +
                '</div>';
            } else {
                state.drill = { kind: 'text', expected: correct, answer: answer };
                drill = '<div class="daily-tool-exercise">' +
                    '<p class="daily-tool-prompt">' + prompt + '</p>' +
                    '<div class="daily-tool-input-row"><label class="daily-tool-field"><span>Preposition</span>' +
                    '<input class="daily-tool-input" type="text" data-daily-prep-input autocomplete="off" autocapitalize="off" spellcheck="false"></label></div>' +
                    '<button type="button" class="daily-tool-check" data-daily-check-prep>Check</button>' +
                    '<p class="daily-tool-feedback" data-daily-feedback role="status" aria-live="polite"></p>' +
                    '<p class="daily-tool-answer" data-daily-answer hidden></p>' +
                '</div>';
            }
        }

        var body = '<p class="daily-card-headword">' + esc(headword) + '</p>' +
            (definition ? '<p class="daily-card-copy">' + esc(definition) + '</p>' : '') +
            chipsHTML([{ label: 'IPA', value: ipa }]) +
            drill;
        return cardHTML(state, ELEMENTS[1], level, body, [headword, definition].filter(Boolean).join('. ').slice(0, 500));
    }

    function phrasalCard(state) {
        var pack = state.pack;
        var entry = pack.phrasalOfDay;
        var headword = entry && entry.word ? entry.word : '';
        var fullDefinition = entry && entry.definition ? entry.definition : '';
        var definition = '';
        var level = entry && entry.level ? entry.level : '';
        var ipa = entry && entry.transcription ? entry.transcription : '';
        var drill = '';

        if (!entry || !headword) {
            state.drill = { kind: 'none' };
            drill = '<p class="daily-tool-empty">No phrasal verb for this language today.</p>';
        } else {
            var pieces = headword.split(/\s+/);
            var verb = pieces.shift();
            var particle = pieces.join(' ');
            if (!particle) {
                state.drill = { kind: 'none' };
                drill = '<p class="daily-tool-empty">This entry has no separable particle today.</p>';
            } else {
                var example = entry.example || '';
                var sentence = blankWord(example, particle) || (verb + ' ________');
                var options = uniqueOptions(particle, PARTICLES);
                state.drill = { kind: 'choice', expected: particle, answer: headword + (fullDefinition ? ' — ' + fullDefinition : '') };
                drill = '<div class="daily-tool-exercise">' +
                    '<p class="daily-tool-prompt">Complete the phrasal verb: “' + esc(sentence) + '”</p>' +
                    '<div class="daily-tool-choices">' + options.map(function (option) {
                        return '<button type="button" class="daily-tool-choice" data-daily-choice data-daily-value="' + attr(option) + '">' + esc(option) + '</button>';
                    }).join('') + '</div>' +
                    '<p class="daily-tool-feedback" data-daily-feedback role="status" aria-live="polite"></p>' +
                    '<p class="daily-tool-answer" data-daily-answer hidden></p>' +
                '</div>';
            }
        }

        var body = headword
            ? '<p class="daily-card-headword">' + esc(headword) + '</p>' +
              (definition ? '<p class="daily-card-copy">' + esc(definition) + '</p>' : '') +
              chipsHTML([{ label: 'IPA', value: ipa }]) + drill
            : drill;
        return cardHTML(state, ELEMENTS[2], level, body, [headword, definition].filter(Boolean).join('. ').slice(0, 500));
    }

    function shellHTML(state) {
        var langOptions = LANGS.map(function (code) {
            return '<option value="' + attr(code) + '"' + (code === state.lang ? ' selected' : '') + '>' + esc(code.toUpperCase()) + '</option>';
        }).join('');
        var bandOptions = ENGINE.BANDS.map(function (band) {
            return '<option value="' + attr(band) + '"' + (band === state.band ? ' selected' : '') + '>' + esc(band.toUpperCase()) + '</option>';
        }).join('');
        var tabs = ELEMENTS.map(function (element) {
            return '<button type="button" class="daily-tool-tab" role="tab" id="daily-tool-tab-' + attr(element.id) + '"' +
                ' data-daily-tab="' + attr(element.id) + '" aria-controls="daily-tool-panel" aria-selected="' + String(element.id === state.active) + '"' +
                ' tabindex="' + (element.id === state.active ? '0' : '-1') + '">' +
                '<span aria-hidden="true">' + esc(element.icon) + '</span> ' + esc(element.label) + '</button>';
        }).join('');
        return '<div class="daily-board-head">' +
                '<div><p class="daily-board-eyebrow" data-daily-date>' + esc(formatDate(state.dateKey)) + '</p>' +
                '<h2>' + esc(state.title) + '</h2><p class="daily-board-sub">' + esc(state.subtitle) + '</p></div>' +
                '<div class="daily-board-progress" data-daily-progress aria-live="polite">' +
                    '<div class="daily-board-progress-inner">' +
                        '<span class="daily-board-progress-label" data-daily-progress-label>Daily practice</span>' +
                        '<strong data-daily-progress-text>0/3</strong>' +
                        '<div class="daily-board-progress-track" role="progressbar" aria-label="Daily practice progress" aria-valuemin="0" aria-valuemax="3" aria-valuenow="0"><span data-daily-progress-bar></span></div>' +
                    '</div>' +
                '</div>' +
            '</div>' +
            '<div class="daily-board-controls">' +
                '<div class="daily-board-nav">' +
                    '<button type="button" class="daily-board-icon-btn" data-daily-step="-1" aria-label="Previous day">←</button>' +
                    '<button type="button" class="daily-board-today" data-daily-today>Today</button>' +
                    '<button type="button" class="daily-board-icon-btn" data-daily-step="1" aria-label="Next day">→</button>' +
                '</div>' +
                '<label class="daily-board-select"><span>Language</span><select data-daily-lang>' + langOptions + '</select></label>' +
                '<label class="daily-board-select"><span>Level</span><select data-daily-band>' + bandOptions + '</select></label>' +
                '<button type="button" class="daily-board-copy" data-daily-copy>Copy link</button>' +
            '</div>' +
            '<div class="daily-tool-tabs" role="tablist" aria-label="Daily verb exercises">' + tabs + '</div>' +
            '<div class="daily-tool-panel" id="daily-tool-panel" data-daily-panel role="tabpanel" aria-live="polite"></div>';
    }

    function updateHeader(host, state) {
        var date = host.querySelector('[data-daily-date]');
        if (date) date.textContent = formatDate(state.dateKey);
        var lang = host.querySelector('[data-daily-lang]');
        if (lang) lang.value = state.lang;
        var band = host.querySelector('[data-daily-band]');
        if (band) band.value = state.band;
    }

    function renderTabs(host, state) {
        var tabs = host.querySelectorAll('[data-daily-tab]');
        Array.prototype.forEach.call(tabs, function (tab) {
            var id = tab.getAttribute('data-daily-tab');
            var selected = id === state.active;
            var done = ENGINE.isDone(id, state.dateKey);
            tab.setAttribute('aria-selected', String(selected));
            tab.setAttribute('tabindex', selected ? '0' : '-1');
            tab.classList.toggle('is-done', done);
        });
    }

    function renderProgress(host, state) {
        var progress = ENGINE.progress(ORDER, state.dateKey);
        var text = host.querySelector('[data-daily-progress-text]');
        if (text) text.textContent = progress.done + '/' + progress.total;
        var bar = host.querySelector('[data-daily-progress-bar]');
        if (bar) bar.style.width = progress.percent + '%';
        var track = host.querySelector('.daily-board-progress-track');
        if (track) {
            track.setAttribute('aria-valuenow', String(progress.done));
            track.setAttribute('aria-valuemax', String(progress.total));
        }
        var label = host.querySelector('[data-daily-progress-label]');
        if (label) label.textContent = progress.done === progress.total ? 'Daily practice complete' : 'Daily practice';
        var inner = host.querySelector('.daily-board-progress-inner');
        if (inner) inner.classList.toggle('is-complete', progress.total > 0 && progress.done === progress.total);
    }

    function renderPanel(host, state) {
        var panel = host.querySelector('[data-daily-panel]');
        if (!panel) return;
        panel.setAttribute('aria-labelledby', 'daily-tool-tab-' + state.active);
        if (state.loading) {
            panel.innerHTML = '<div class="daily-board-loading">Loading today’s verb practice…</div>';
            renderTabs(host, state);
            return;
        }
        if (state.error) {
            panel.innerHTML = '<div class="daily-board-empty"><p>' + esc(state.error) + '</p><button type="button" class="daily-card-btn" data-daily-retry>Try again</button></div>';
            renderTabs(host, state);
            return;
        }
        if (!state.pack) {
            panel.innerHTML = '<div class="daily-board-empty">No practice for this language and level yet.</div>';
            renderTabs(host, state);
            return;
        }
        panel.innerHTML = state.active === 'verb' ? verbCard(state)
            : state.active === 'verb-prep' ? prepCard(state)
            : phrasalCard(state);
        renderTabs(host, state);
    }

    function updateURL(state) {
        try {
            var url = new URL(root.location.href);
            url.searchParams.set('lang', state.lang);
            url.searchParams.set('band', state.band);
            if (state.dateKey === todayKey()) url.searchParams.delete('date');
            else url.searchParams.set('date', state.dateKey);
            root.history.replaceState(null, '', url.pathname + url.search + url.hash);
        } catch (e) { /* history unavailable */ }
    }

    async function load(host, state) {
        var requestId = ++state.requestId;
        state.loading = true;
        state.error = '';
        renderPanel(host, state);
        var levels = ENGINE.levelPrefs(state.band, ENGINE.daysSinceEpoch(state.dateKey));
        var level = levels[0] || 'B1';
        try {
            var pack = await FEED.getDailyGrammarPack(state.lang, state.dateKey, repoBase(), level);
            if (requestId !== state.requestId) return;
            state.pack = pack;
            state.loading = false;
            updateHeader(host, state);
            renderPanel(host, state);
            renderProgress(host, state);
        } catch (e) {
            if (requestId !== state.requestId) return;
            state.loading = false;
            state.pack = null;
            state.error = 'Could not load today’s verb practice. Please try again.';
            renderPanel(host, state);
        }
    }

    function feedback(host, ok, message) {
        var el = host.querySelector('[data-daily-feedback]');
        if (!el) return;
        el.classList.remove('is-correct', 'is-wrong');
        el.classList.add(ok ? 'is-correct' : 'is-wrong');
        el.textContent = message;
    }

    function showAnswer(host, text) {
        var answer = host.querySelector('[data-daily-answer]');
        if (!answer) return;
        answer.textContent = text;
        answer.hidden = false;
    }

    function checkForms(host, state) {
        var drill = state.drill;
        if (!drill || drill.kind !== 'forms') return;
        var inputs = host.querySelectorAll('[data-daily-form]');
        var values = Array.prototype.map.call(inputs, function (input) { return input.value; });
        var ok = drill.expected.every(function (expected, index) { return matches(expected, values[index]); });
        feedback(host, ok, ok ? 'Correct — ' + drill.expected.join(' / ') + '.' : 'Not quite. Expected: ' + drill.expected.join(' / ') + '.');
        var forms = host.querySelector('[data-daily-forms]');
        if (forms) forms.hidden = false;
    }

    function answerChoice(host, state, button) {
        var drill = state.drill;
        if (!drill || drill.kind !== 'choice') return;
        var value = button.getAttribute('data-daily-value') || '';
        var ok = normalize(value) === normalize(drill.expected);
        Array.prototype.forEach.call(host.querySelectorAll('[data-daily-choice]'), function (choice) {
            choice.disabled = true;
            if (normalize(choice.getAttribute('data-daily-value')) === normalize(drill.expected)) choice.classList.add('is-correct');
        });
        if (!ok) button.classList.add('is-wrong');
        feedback(host, ok, ok ? 'Correct.' : 'Not quite. The answer is “' + drill.expected + '”.');
        showAnswer(host, drill.answer);
    }

    function checkPrepositionInput(host, state) {
        var drill = state.drill;
        if (!drill || drill.kind !== 'text') return;
        var input = host.querySelector('[data-daily-prep-input]');
        var ok = matches(drill.expected, input ? input.value : '');
        feedback(host, ok, ok ? 'Correct.' : 'Not quite. The answer is “' + drill.expected + '”.');
        showAnswer(host, drill.answer);
    }

    function speak(text, lang) {
        if (!text || !root.speechSynthesis || typeof root.SpeechSynthesisUtterance !== 'function') return;
        var utterance = new root.SpeechSynthesisUtterance(text);
        utterance.lang = SPEECH_LANG[lang] || 'en-US';
        root.speechSynthesis.cancel();
        root.speechSynthesis.speak(utterance);
    }

    function toggleDone(host, state) {
        var id = state.active;
        var done = !ENGINE.isDone(id, state.dateKey);
        ENGINE.markDone(id, state.dateKey, done);
        var card = host.querySelector('[data-daily-element="' + id + '"]');
        if (card) {
            card.classList.toggle('is-done', done);
            var button = card.querySelector('[data-daily-done]');
            if (button) {
                button.setAttribute('aria-pressed', String(done));
                button.textContent = done ? '✓ Done' : '○ Mark done';
            }
        }
        renderProgress(host, state);
        renderTabs(host, state);
    }

    function copyText(value) {
        if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
            return root.navigator.clipboard.writeText(value);
        }
        return Promise.reject(new Error('clipboard unavailable'));
    }

    function copyLink(host, state) {
        var button = host.querySelector('[data-daily-copy]');
        try {
            var url = new URL(root.location.href);
            url.searchParams.set('lang', state.lang);
            url.searchParams.set('band', state.band);
            if (state.dateKey !== todayKey()) url.searchParams.set('date', state.dateKey);
            url.hash = 'daily';
            copyText(url.href).then(function () {
                if (!button) return;
                button.textContent = 'Link copied';
                setTimeout(function () { button.textContent = 'Copy link'; }, 1600);
            }).catch(function () {
                if (button) button.textContent = 'Copy failed';
            });
        } catch (e) { /* no clipboard */ }
    }

    function bind(host, state) {
        host.addEventListener('click', function (event) {
            var target = event.target.closest ? event.target.closest('[data-daily-tab], [data-daily-step], [data-daily-today], [data-daily-copy], [data-daily-retry], [data-daily-check-forms], [data-daily-check-prep], [data-daily-choice], [data-daily-listen], [data-daily-done]') : null;
            if (!target || !host.contains(target)) return;
            if (target.hasAttribute('data-daily-tab')) {
                state.active = target.getAttribute('data-daily-tab');
                renderPanel(host, state);
                return;
            }
            if (target.hasAttribute('data-daily-step')) {
                state.dateKey = shiftDate(state.dateKey, parseInt(target.getAttribute('data-daily-step'), 10) || 0);
                updateURL(state);
                load(host, state);
                return;
            }
            if (target.hasAttribute('data-daily-today')) {
                state.dateKey = todayKey();
                updateURL(state);
                load(host, state);
                return;
            }
            if (target.hasAttribute('data-daily-copy')) {
                copyLink(host, state);
                return;
            }
            if (target.hasAttribute('data-daily-retry')) {
                load(host, state);
                return;
            }
            if (target.hasAttribute('data-daily-check-forms')) {
                checkForms(host, state);
                return;
            }
            if (target.hasAttribute('data-daily-check-prep')) {
                checkPrepositionInput(host, state);
                return;
            }
            if (target.hasAttribute('data-daily-choice')) {
                answerChoice(host, state, target);
                return;
            }
            if (target.hasAttribute('data-daily-listen')) {
                speak(target.getAttribute('data-daily-listen'), state.lang);
                return;
            }
            if (target.hasAttribute('data-daily-done')) {
                toggleDone(host, state);
            }
        });

        host.addEventListener('change', function (event) {
            var target = event.target;
            if (target.hasAttribute('data-daily-lang')) {
                state.lang = validLang(target.value) || 'en';
                ENGINE.setPrefs({ lang: state.lang });
                updateURL(state);
                load(host, state);
            } else if (target.hasAttribute('data-daily-band')) {
                state.band = validBand(target.value) || 'b1-b2';
                ENGINE.setPrefs({ band: state.band });
                updateURL(state);
                load(host, state);
            }
        });

        host.addEventListener('keydown', function (event) {
            if (event.key !== 'Enter') return;
            if (event.target.hasAttribute('data-daily-form')) {
                event.preventDefault();
                checkForms(host, state);
            } else if (event.target.hasAttribute('data-daily-prep-input')) {
                event.preventDefault();
                checkPrepositionInput(host, state);
            }
        });
    }

    function mount(host) {
        if (host.getAttribute('data-daily-tools-ready')) return;
        host.setAttribute('data-daily-tools-ready', '1');

        var params = readParams();
        var prefs = ENGINE.getPrefs();
        var mountBand = host.getAttribute('data-band') || host.getAttribute('data-level');
        var paramBand = params.band || params.level;
        var state = {
            host: host,
            lang: validLang(params.lang) || validLang(host.getAttribute('data-lang')) || validLang(prefs.lang) || 'en',
            band: validBand(paramBand) || (paramBand ? (ENGINE.bandOfLevel(paramBand) || '') : '') ||
                validBand(mountBand) || (mountBand ? (ENGINE.bandOfLevel(mountBand) || '') : '') ||
                validBand(prefs.band) || 'b1-b2',
            dateKey: validDate(params.date) ? params.date : todayKey(),
            active: 'verb',
            pack: null,
            loading: true,
            error: '',
            requestId: 0,
            drill: null,
            title: host.getAttribute('data-title') || 'Today on COSYtools',
            subtitle: host.getAttribute('data-subtitle') || 'Three short daily verb exercises: forms, verb + preposition and phrasal verbs.'
        };
        host.__cosyDailyTools = state;
        host.classList.add('daily-board');
        host.setAttribute('data-daily-theme', host.getAttribute('data-theme') || 'hub');
        host.innerHTML = shellHTML(state);
        bind(host, state);
        renderProgress(host, state);
        load(host, state);
    }

    function init() {
        Array.prototype.forEach.call(document.querySelectorAll('[data-daily-tools]'), mount);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
