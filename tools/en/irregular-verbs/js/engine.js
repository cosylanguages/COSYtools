/**
 * COSYlanguages Standalone App — English Irregular Verbs Engine (en-irregular-verbs)
 * Provides verb lookup, principal parts (Base, Past Simple, Past Participle, 3rd Person),
 * pedagogical pattern grouping, spaced-repetition practice modes & dashboard.
 */

// Regular verbs whose final consonant doubles before -ed. This covers the common
// stress and British -l cases that a simple CVC-length rule gets wrong.
const DOUBLE_FINAL = new Set([
    'abet', 'acquit', 'admit', 'chat', 'commit', 'compel', 'concur', 'confer',
    'cancel', 'control', 'counsel', 'defer', 'deter', 'dial', 'distil', 'emit', 'enrol', 'excel', 'expel', 'extol',
    'format', 'fuel', 'fulfil', 'handicap', 'incur', 'infer', 'initial', 'instal', 'kidnap', 'label', 'level',
    'marshal', 'model', 'occur', 'omit', 'patrol', 'pedal', 'permit', 'plan',
    'prefer', 'propel', 'rebel', 'recur', 'refer', 'refuel', 'regret', 'remit',
    'repel', 'revel', 'shovel', 'signal', 'snorkel', 'spiral', 'submit', 'total', 'transfer', 'travel', 'worship',
    'tunnel', 'unravel', 'embed', 'transmit', 'program', 'equip', 'input', 'output'
]);

// Bases whose -ing form doubles the final consonant even though the past form
// is supplied by the irregular dataset (begin -> beginning, forget -> forgetting).
const ING_DOUBLE = new Set([
    ...DOUBLE_FINAL,
    'begin', 'forget', 'forbid', 'upset', 'output', 'input', 'reset', 'quit',
    'split', 'equip', 'bid', 'dig', 'spit', 'rid', 'embed', 'transmit',
    'offset', 'preset', 'typeset', 'program'
]);

class EnglishIrregularVerbsEngine {
    constructor() {
        this.verbDb = {};
        this.verbKeys = [];
        this.filteredKeys = [];
        this.appMode = 'practice'; // 'practice' | 'lookup' | 'dashboard'
        this.activePatternFilter = 'all';
        this.activeLevelFilter = 'all';
        this.currentIndex = -1;

        this.srsStore = null;
        this.practice = null;
        this.dashboard = null;

        this.init();
    }

    async init() {
        try {
            const res = await fetch('data/verbs.json');
            this.verbDb = await res.json();
            if (typeof COSYDictionaryLexicon !== 'undefined') {
                this.verbDb = await COSYDictionaryLexicon.apply(this.verbDb, 'cosy-en-irregular-verbs', ['conjugate']);
            }
            this.verbKeys = Object.keys(this.verbDb);
            this.filteredKeys = [...this.verbKeys];

            this.srsStore = new SpacedRepetitionStore('cosy-en-irregular-verbs');
            this.practice = new PracticeManager(this, this.srsStore);
            this.dashboard = new DashboardManager(this, this.srsStore);

            this.bindEvents();
            this.setAppMode('practice');
            this.handleInitialQueryParams();
        } catch (err) {
            console.error("Failed to load irregular verbs database:", err);
        }
    }

    handleInitialQueryParams() {
        const params = new URLSearchParams(window.location.search);
        const preset = params.get('preset') || params.get('mode');
        if (preset === 'top10_present' || preset === 'top10' || preset === 'present_top10') {
            this.setAppMode('practice');
            if (this.practice) {
                this.practice.setPracticeMode('present_top10');
            }
            return;
        }

        const target = params.get('verb') || params.get('infinitive') || params.get('word') || params.get('q') || params.get('search');
        if (target) {
            if (target === 'top10_present' || target === 'top10' || target === 'present_top10') {
                this.setAppMode('practice');
                if (this.practice) {
                    this.practice.setPracticeMode('present_top10');
                }
            } else {
                this.setAppMode('lookup');
                const input = document.getElementById('verb-search-input');
                if (input) input.value = target;
                this.searchVerb(target);
            }
        }
    }

    setAppMode(mode) {
        this.appMode = mode;

        ['practice', 'lookup', 'dashboard'].forEach(m => {
            const btn = document.getElementById(`nav-${m}-btn`);
            const container = document.getElementById(`${m}-view-container`);
            if (btn) {
                if (m === mode) btn.classList.add('active');
                else btn.classList.remove('active');
            }
            if (container) {
                container.style.display = (m === mode) ? 'block' : 'none';
            }
        });

        if (mode === 'practice') {
            this.updateStreakWidget();
            if (!this.practice.currentSession || this.practice.currentSession.length === 0) {
                this.startNewPracticeSession();
            }
        } else if (mode === 'dashboard') {
            if (this.dashboard) this.dashboard.renderDashboard();
        }
    }

    updateStreakWidget() {
        if (!this.srsStore) return;
        const streakInfo = this.srsStore.getStreakInfo();
        const streakEl = document.getElementById('practice-streak-count');
        const goalEl = document.getElementById('practice-goal-sub');

        if (streakEl) streakEl.textContent = streakInfo.streakDays;
        if (goalEl) goalEl.textContent = `Goal: ${streakInfo.todayCount} / ${streakInfo.goal} sessions today`;
    }

    startNewPracticeSession() {
        const levelSelect = document.getElementById('practice-level-select');
        const lvl = levelSelect ? levelSelect.value : 'all';

        if (this.practice) {
            this.practice.startSession(lvl);
        }
    }

    onPracticeFilterChange() {
        this.startNewPracticeSession();
    }

    getFormPattern(verb) {
        const forms = [verb.base, verb.past_simple, verb.past_participle].map(form => form.toLowerCase().split('/')[0]);
        const [base, past, participle] = forms;

        if (base === past && past === participle) return { key: 'aaa', label: 'A-A-A (cut-cut-cut)' };
        if (base === past) return { key: 'aab', label: 'A-A-B (beat-beat-beaten)' };
        if (base === participle) return { key: 'aba', label: 'A-B-A (come-came-come)' };
        if (past === participle) return { key: 'abb', label: 'A-B-B (buy-bought-bought)' };
        return { key: 'abc', label: 'A-B-C (go-went-gone)' };
    }

    getRhymeFamily(verb) {
        const families = {
            sing: 'i-a-u family (sing/ring/drink)',
            ring: 'i-a-u family (sing/ring/drink)',
            drink: 'i-a-u family (sing/ring/drink)',
            feel: 'feel/felt family (feel/keep/sleep/sweep)',
            keep: 'feel/felt family (feel/keep/sleep/sweep)',
            sleep: 'feel/felt family (feel/keep/sleep/sweep)',
            sweep: 'feel/felt family (feel/keep/sleep/sweep)'
        };
        return families[verb.base] || '';
    }

    setPatternFilter(filterType) {
        this.activePatternFilter = filterType;

        ['all', 'no_change', 'vowel_change', 'same_past_participle', 'totally_irregular', 'add_en_or_n'].forEach(f => {
            const btn = document.getElementById(`filter-${f}`);
            if (btn) {
                if (f === filterType) btn.classList.add('active');
                else btn.classList.remove('active');
            }
        });

        this.updateFilteredKeys();

        const input = document.getElementById('verb-search-input');
        if (input && input.value.trim()) {
            this.handleSearchInput(input.value);
        }
    }

    updateFilteredKeys() {
        this.filteredKeys = this.verbKeys.filter(key => {
            const verb = this.verbDb[key];
            const matchPattern = (this.activePatternFilter === 'all' || verb.pattern_group === this.activePatternFilter);
            const matchLevel = (this.activeLevelFilter === 'all' || verb.level === this.activeLevelFilter);
            return matchPattern && matchLevel;
        });
    }

    bindEvents() {
        const input = document.getElementById('verb-search-input');
        const clearBtn = document.getElementById('clear-search-btn');
        const ttsBtn = document.getElementById('speak-verb-btn');

        if (input) {
            input.addEventListener('input', (e) => this.handleSearchInput(e.target.value));
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    this.searchVerb(input.value);
                    this.hideSuggestions();
                }
            });
        }

        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                if (input) input.value = '';
                clearBtn.style.display = 'none';
                this.resetDisplay();
            });
        }

        if (ttsBtn) {
            ttsBtn.addEventListener('click', () => {
                const verbText = document.getElementById('verb-title').textContent;
                if (verbText && 'speechSynthesis' in window) {
                    const utterance = new SpeechSynthesisUtterance(verbText);
                    utterance.lang = 'en-US';
                    window.speechSynthesis.speak(utterance);
                }
            });
        }
    }

    handleSearchInput(query) {
        const clearBtn = document.getElementById('clear-search-btn');
        const suggestionsBox = document.getElementById('search-suggestions');
        const cleanQuery = query.trim().toLowerCase();

        if (clearBtn) {
            clearBtn.style.display = cleanQuery ? 'block' : 'none';
        }

        if (!cleanQuery) {
            this.hideSuggestions();
            return;
        }

        const pool = this.filteredKeys.length > 0 ? this.filteredKeys : this.verbKeys;
        const matches = pool.filter(key => {
            const verb = this.verbDb[key];
            return key.toLowerCase().includes(cleanQuery) ||
                   verb.past_simple.toLowerCase().includes(cleanQuery) ||
                   verb.past_participle.toLowerCase().includes(cleanQuery);
        });

        if (matches.length > 0 && suggestionsBox) {
            suggestionsBox.innerHTML = matches.slice(0, 8).map(key => {
                const data = this.verbDb[key];
                return `
                <button type="button" class="suggestion-item" data-key="${String(key).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')}" onclick="appEngine.selectSuggestion(this.dataset.key)">
                    <span><strong>${key}</strong> <small style="color: var(--ink-muted);">(${data.past_simple} / ${data.past_participle})</small></span>
                    <span class="badge cefr-badge">${data.level}</span>
                </button>
            `;
            }).join('');
            suggestionsBox.style.display = 'block';
        } else if (suggestionsBox) {
            this.hideSuggestions();
        }
    }

    selectSuggestion(verbKey) {
        const input = document.getElementById('verb-search-input');
        if (input) input.value = verbKey;
        this.hideSuggestions();
        this.searchVerb(verbKey);
    }

    hideSuggestions() {
        const suggestionsBox = document.getElementById('search-suggestions');
        if (suggestionsBox) suggestionsBox.style.display = 'none';
    }

    getRegularForms(base) {
        const lower = String(base || '').toLowerCase();
        const third = /[^aeiou]y$/.test(lower)
            ? `${lower.slice(0, -1)}ies`
            : /(s|x|z|ch|sh|o)$/.test(lower) ? `${lower}es` : `${lower}s`;
        let past;
        if (/[^aeiou]y$/.test(lower)) past = `${lower.slice(0, -1)}ied`;
        else if (/e$/.test(lower)) past = `${lower}d`;
        else if (DOUBLE_FINAL.has(lower) || (lower.length <= 4 && /[^aeiou][aeiou][bdgklmnprt]$/.test(lower) && !/en$/.test(lower))) {
            past = `${lower}${lower.slice(-1)}ed`;
        } else if (/c$/.test(lower)) {
            past = `${lower}ked`;
        } else past = `${lower}ed`;
        return { third, past };
    }

    firstForm(value) {
        return String(value || '').split('/')[0].trim();
    }

    getIngForm(base) {
        const lower = String(base || '').toLowerCase();
        if (lower === 'be') return 'being';
        if (/ie$/.test(lower)) return `${lower.slice(0, -2)}ying`;
        if (/(ee|oe|ye)$/.test(lower)) return `${lower}ing`;
        if (/e$/.test(lower)) return `${lower.slice(0, -1)}ing`;
        if (ING_DOUBLE.has(lower) || (lower.length <= 4 && /[^aeiou][aeiou][bdgklmnprt]$/.test(lower) && !/en$/.test(lower))) {
            if (/c$/.test(lower)) return `${lower}king`;
            return `${lower}${lower.slice(-1)}ing`;
        }
        if (/c$/.test(lower)) return `${lower}king`;
        return `${lower}ing`;
    }

    buildConjugation(data) {
        const base = this.firstForm(data.base);
        const regular = this.getRegularForms(base);
        const past = this.firstForm(data.past_simple) || regular.past;
        const participle = this.firstForm(data.past_participle) || past;
        const third = this.firstForm(data.third_person_singular) || regular.third;
        const ing = this.getIngForm(base);
        const isBe = base === 'be';

        const persons = [
            { label: 'I', be: 'am', pastBe: 'was', have: 'have' },
            { label: 'You', be: 'are', pastBe: 'were', have: 'have' },
            { label: 'He / She / It', be: 'is', pastBe: 'was', have: 'has' },
            { label: 'We', be: 'are', pastBe: 'were', have: 'have' },
            { label: 'They', be: 'are', pastBe: 'were', have: 'have' }
        ];

        const rows = persons.map(person => {
            const thirdPerson = person.label === 'He / She / It';
            const present = isBe ? person.be : (thirdPerson ? third : base);
            const pastSimple = isBe ? person.pastBe : past;
            return {
                label: person.label,
                cells: {
                    present,
                    present_cont: `${person.be} ${ing}`,
                    present_perfect: `${person.have} ${participle}`,
                    present_perfect_cont: isBe ? '—' : `${person.have} been ${ing}`,
                    past: pastSimple,
                    past_cont: `${person.pastBe} ${ing}`,
                    past_perfect: `had ${participle}`,
                    past_perfect_cont: isBe ? '—' : `had been ${ing}`,
                    future: `will ${base}`,
                    future_cont: isBe ? '—' : `will be ${ing}`,
                    future_perfect: `will have ${participle}`,
                    future_perfect_cont: isBe ? '—' : `will have been ${ing}`,
                    conditional: `would ${base}`,
                    conditional_perfect: `would have ${participle}`
                }
            };
        });

        const core = [
            { key: 'present', label: 'Present simple' },
            { key: 'present_cont', label: 'Present continuous' },
            { key: 'present_perfect', label: 'Present perfect' },
            { key: 'past', label: 'Past simple' },
            { key: 'past_cont', label: 'Past continuous' },
            { key: 'past_perfect', label: 'Past perfect' },
            { key: 'future', label: 'Future simple' },
            { key: 'conditional', label: 'Conditional' }
        ];

        const extended = [
            { key: 'present_perfect_cont', label: 'Present perfect continuous' },
            { key: 'past_perfect_cont', label: 'Past perfect continuous' },
            { key: 'future_cont', label: 'Future continuous' },
            { key: 'future_perfect', label: 'Future perfect' },
            { key: 'future_perfect_cont', label: 'Future perfect continuous' },
            { key: 'conditional_perfect', label: 'Conditional perfect' }
        ];

        const patterns = [
            {
                label: 'Present simple',
                question: isBe ? 'Is she ____?' : `Does she ${base} ____?`,
                negative: isBe ? 'She is not ____.' : `She does not ${base} ____.`
            },
            {
                label: 'Present continuous',
                question: `Is she ${ing} ____?`,
                negative: `She is not ${ing} ____.`
            },
            {
                label: 'Present perfect',
                question: `Has she ${participle} ____?`,
                negative: `She has not ${participle} ____.`
            },
            {
                label: 'Past simple',
                question: isBe ? 'Was she ____?' : `Did she ${base} ____?`,
                negative: isBe ? 'She was not ____.' : `She did not ${base} ____.`
            },
            {
                label: 'Future',
                question: `Will she ${base} ____?`,
                negative: `She will not ${base} ____.`
            },
            {
                label: 'Conditional',
                question: `Would she ${base} ____?`,
                negative: `She would not ${base} ____.`
            }
        ];

        return { rows, core, extended, patterns };
    }

    renderConjugation(data) {
        const container = document.getElementById('full-conjugation-content');
        if (!container) return;

        const esc = window.COSYEscape ? COSYEscape.escapeHtml : (value) => String(value);
        const conjugation = this.buildConjugation(data);
        const table = (tenses) => `
            <div class="conj-scroll">
                <table class="conj-table">
                    <thead><tr><th scope="col">Subject</th>${tenses.map(t => `<th scope="col">${esc(t.label)}</th>`).join('')}</tr></thead>
                    <tbody>
                        ${conjugation.rows.map(row => `<tr><th scope="row">${esc(row.label)}</th>${tenses.map(t => `<td>${esc(row.cells[t.key])}</td>`).join('')}</tr>`).join('')}
                    </tbody>
                </table>
            </div>`;

        container.innerHTML = `
            <div class="conj-block">
                <h4>Core tenses</h4>
                ${table(conjugation.core)}
            </div>
            <div class="conj-block">
                <h4>Perfect, continuous and conditional forms</h4>
                ${table(conjugation.extended)}
            </div>
            <div class="conj-patterns">
                <h4>Questions and negatives</h4>
                <div class="conj-pattern-grid">
                    ${conjugation.patterns.map(pattern => `
                        <div class="conj-pattern">
                            <span class="conj-pattern-label">${esc(pattern.label)}</span>
                            <p><strong>Question:</strong> ${esc(pattern.question)}</p>
                            <p><strong>Negative:</strong> ${esc(pattern.negative)}</p>
                        </div>`).join('')}
                </div>
            </div>
            <p class="conj-footnote">Use the base form after <em>do / does / did</em> and <em>will</em>. The blank stands for the rest of the sentence.</p>`;

        const details = document.getElementById('full-conjugation');
        if (details) details.open = true;
    }

    searchVerb(query) {
        if (!query) return;

        const cleanQuery = query.trim().toLowerCase();
        let matchedKey = this.verbKeys.find(k => k.toLowerCase() === cleanQuery);

        if (!matchedKey) {
            const matchesForm = (value, query) => String(value || '')
                .toLowerCase().split('/').map(part => part.trim()).includes(query);
            matchedKey = this.verbKeys.find(k => {
                const verb = this.verbDb[k];
                return k.toLowerCase().startsWith(cleanQuery) ||
                       matchesForm(verb.past_simple, cleanQuery) ||
                       matchesForm(verb.past_participle, cleanQuery) ||
                       matchesForm(verb.third_person_singular, cleanQuery);
            });
        }

        if (matchedKey) {
            const pool = this.filteredKeys.length > 0 ? this.filteredKeys : this.verbKeys;
            this.currentIndex = pool.indexOf(matchedKey);
            this.renderVerbResult(matchedKey, this.verbDb[matchedKey]);
        } else {
            this.currentIndex = -1;
            const regular = this.getRegularForms(cleanQuery);
            const fallbackData = {
                base: cleanQuery,
                past_simple: regular.past,
                past_participle: regular.past,
                third_person_singular: regular.third,
                pattern_group: "regular_fallback",
                level: "A2",
                definition: `Regular verb '${cleanQuery}' (estimated forms).`,
                examples: [
                    `I ${cleanQuery} every day.`,
                    `She ${regular.past} yesterday.`,
                    `They have ${regular.past} before.`
                ]
            };
            this.renderVerbResult(cleanQuery, fallbackData);
        }
    }

    renderVerbResult(verbKey, data) {
        document.getElementById('empty-state').style.display = 'none';
        const resultCard = document.getElementById('verb-result-container');
        resultCard.style.display = 'block';

        document.getElementById('verb-title').textContent = data.base || verbKey;

        // Forms matrix
        document.getElementById('form-base-val').textContent = data.base || verbKey;
        document.getElementById('form-v2-val').textContent = data.past_simple || '-';
        document.getElementById('form-v3-val').textContent = data.past_participle || '-';
        document.getElementById('form-3rd-val').textContent = data.third_person_singular || '-';

        // Pattern Group
        const patternLabels = {
            "no_change": "No Change (cut-cut-cut)",
            "vowel_change": "Vowel Change (sing-sang-sung)",
            "same_past_participle": "Same Past Participle (buy-bought-bought)",
            "totally_irregular": "Totally Irregular (go-went-gone)",
            "add_en_or_n": "Add -en / -n (speak-spoke-spoken)",
            "regular_fallback": "Regular Verb (estimated forms)"
        };

        const patternBadge = document.getElementById('verb-pattern-badge');
        if (patternBadge) {
            const groupLabel = patternLabels[data.pattern_group] || data.pattern_group;
            const formPattern = this.getFormPattern(data);
            const rhymeFamily = this.getRhymeFamily(data);
            patternBadge.textContent = `${groupLabel} · ${formPattern.label}${rhymeFamily ? ` · ${rhymeFamily}` : ''}`;
        }

        // CEFR Level
        document.getElementById('verb-cefr-badge').textContent = `Level: ${data.level || 'A2'}`;

        // Definition
        document.getElementById('verb-definition').textContent = data.definition || 'Definition unavailable.';

        // Example sentences
        const examplesList = document.getElementById('examples-list');
        if (data.examples && data.examples.length > 0) {
            examplesList.innerHTML = data.examples.map(ex => `<li>${COSYEscape.escapeHtml(ex)}</li>`).join('');
            document.getElementById('examples-container').style.display = 'block';
        } else {
            document.getElementById('examples-container').style.display = 'none';
        }
        this.renderConjugation(data);
        if (window.COSYVerbFamilies) window.COSYVerbFamilies.render('en', data.base || verbKey, resultCard, v => this.searchVerb(v));
    }

    navigateNext() {
        const pool = this.filteredKeys.length > 0 ? this.filteredKeys : this.verbKeys;
        if (pool.length === 0) return;
        this.currentIndex = (this.currentIndex + 1) % pool.length;
        const key = pool[this.currentIndex];
        this.searchVerb(key);
    }

    navigatePrevious() {
        const pool = this.filteredKeys.length > 0 ? this.filteredKeys : this.verbKeys;
        if (pool.length === 0) return;
        this.currentIndex = (this.currentIndex - 1 + pool.length) % pool.length;
        const key = pool[this.currentIndex];
        this.searchVerb(key);
    }

    navigateRandom() {
        const pool = this.filteredKeys.length > 0 ? this.filteredKeys : this.verbKeys;
        if (pool.length === 0) return;
        let nextIdx = Math.floor(Math.random() * pool.length);
        if (nextIdx === this.currentIndex && pool.length > 1) {
            nextIdx = (nextIdx + 1) % pool.length;
        }
        this.currentIndex = nextIdx;
        const key = pool[this.currentIndex];
        this.searchVerb(key);
    }

    resetDisplay() {
        document.getElementById('verb-result-container').style.display = 'none';
        document.getElementById('empty-state').style.display = 'block';
    }
}

let appEngine;
document.addEventListener('DOMContentLoaded', () => {
    appEngine = new EnglishIrregularVerbsEngine();
});
