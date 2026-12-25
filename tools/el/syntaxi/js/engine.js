/**
 * COSYlanguages Standalone App — Greek Verbs Syntax Engine (el-syntaxi)
 * Provides search, case government (Accusative / Genitive), prepositions,
 * English-contrast rules, cross-reference links to el-genos-ptoseis nouns dataset.
 */

function foldGreek(value) {
    return typeof COSYGreekSearch !== 'undefined' ? COSYGreekSearch.fold(value) : String(value || '').toLowerCase();
}

class GreekSyntaxiEngine {
    constructor() {
        this.verbDb = {};
        this.nounDb = {};
        this.verbKeys = [];
        this.filteredKeys = [];
        this.activeFilter = 'all';
        this.currentIndex = -1;
        this.appMode = 'lookup';
        this.gameScore = 0;
        this.gameStreak = 0;
        this.currentQuestion = null;
        this.emptyStateDefaults = null;

        this.init();
    }

    async init() {
        try {
            const [verbsRes, nounsRes] = await Promise.all([
                fetch('data/verbs.json'),
                fetch('../genos-ptoseis/data/nouns.json').catch(() => null)
            ]);

            this.verbDb = await verbsRes.json();
            if (nounsRes && nounsRes.ok) {
                this.nounDb = await nounsRes.json();
            }
            if (typeof COSYDictionaryLexicon !== 'undefined') {
                this.verbDb = await COSYDictionaryLexicon.apply(this.verbDb, 'cosy-el-syntaxi', ['verbs']);
                this.nounDb = await COSYDictionaryLexicon.apply(this.nounDb, 'cosy-el-syntaxi', ['nouns']);
            }
            this.buildNounIndex();

            this.srsStore = new SpacedRepetitionStore('cosy-el-syntaxi');
            this.practice = new PracticeManager(this, this.srsStore);

            this.verbKeys = Object.keys(this.verbDb);
            this.filteredKeys = [...this.verbKeys];

            this.bindEvents();
            this.updateFilteredKeys();

            const params = new URLSearchParams(window.location.search);
            const initial = ['verb', 'q', 'word', 'search'].map((key) => params.get(key)).find((v) => v && v.trim());
            const input = document.getElementById('verb-search-input');
            if (initial) {
                if (input) input.value = initial;
                this.searchVerb(initial);
            } else {
                const key = this.verbDb['περιμένω'] ? 'περιμένω' : this.verbKeys[0];
                if (key) {
                    this.currentIndex = this.filteredKeys.indexOf(key);
                    this.renderVerbResult(key, this.verbDb[key]);
                }
            }
        } catch (err) {
            console.error("Failed to load Greek syntax database:", err);
        }
    }

    get dbMap() {
        return { verbs: this.verbDb };
    }

    buildNounIndex() {
        this.nounIndex = new Map();
        for (const [key, entry] of Object.entries(this.nounDb)) {
            const bare = key.replace(/^(ο\/η|ο|η|το|οι|τα)\s+/i, '').trim();
            this.nounIndex.set(foldGreek(bare), key);
        }
    }

    resolveLinkedNoun(nounKey) {
        const key = this.nounIndex.get(foldGreek(nounKey));
        return key ? { key, entry: this.nounDb[key] } : { key: nounKey, entry: null };
    }

    setFilter(filterType) {
        this.activeFilter = filterType;

        ['all', 'acc-direct', 'prep-acc', 'genitive'].forEach(f => {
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
        if (this.activeFilter === 'acc-direct') {
            this.filteredKeys = this.verbKeys.filter(k => {
                const gov = this.verbDb[k].government || [];
                return gov.some(g => g.case === 'αιτιατική' && !g.preposition);
            });
        } else if (this.activeFilter === 'prep-acc') {
            this.filteredKeys = this.verbKeys.filter(k => {
                const gov = this.verbDb[k].government || [];
                return gov.some(g => g.case === 'αιτιατική' && g.preposition);
            });
        } else if (this.activeFilter === 'genitive') {
            this.filteredKeys = this.verbKeys.filter(k => {
                const gov = this.verbDb[k].government || [];
                return gov.some(g => g.case === 'γενική');
            });
        } else {
            this.filteredKeys = [...this.verbKeys];
        }
    }

    bindEvents() {
        const input = document.getElementById('verb-search-input');
        const clearBtn = document.getElementById('clear-search-btn');
        const ttsBtn = document.getElementById('speak-verb-btn');
        this.captureEmptyState();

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
                    utterance.lang = 'el-GR';
                    window.speechSynthesis.speak(utterance);
                }
            });
        }
    }

    handleSearchInput(query) {
        const clearBtn = document.getElementById('clear-search-btn');
        const suggestionsBox = document.getElementById('search-suggestions');
        const cleanQuery = query.trim().toLowerCase();
        const foldedQuery = foldGreek(cleanQuery);

        if (clearBtn) {
            clearBtn.style.display = cleanQuery ? 'block' : 'none';
        }

        if (!foldedQuery) {
            this.hideSuggestions();
            return;
        }

        const pool = this.filteredKeys.length > 0 ? this.filteredKeys : this.verbKeys;
        const matches = pool.filter(key => foldGreek(key).includes(foldedQuery) || foldGreek(this.verbDb[key].display || '').includes(foldedQuery));

        if (matches.length > 0 && suggestionsBox) {
            suggestionsBox.innerHTML = matches.slice(0, 6).map(key => {
                const data = this.verbDb[key];
                const govText = (data.government || []).map(g => this.formatGov(g)).join(', ');
                return `
                <button type="button" class="suggestion-item" data-key="${String(key).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')}" onclick="appEngine.selectSuggestion(this.dataset.key)">
                    <span><strong>${data.display || key}</strong></span>
                    <span style="color: var(--sage-primary); font-size: 0.85rem; font-weight: 600;">${govText}</span>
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

    searchVerb(query) {
        if (!query) return;

        const cleanQuery = query.trim().toLowerCase();
        const foldedQuery = foldGreek(cleanQuery);
        const matchedKey = this.verbKeys.find(key => foldGreek(key) === foldedQuery)
            || this.verbKeys.find(key => foldGreek(key).startsWith(foldedQuery));

        if (matchedKey) {
            const pool = this.filteredKeys.length > 0 ? this.filteredKeys : this.verbKeys;
            this.currentIndex = pool.indexOf(matchedKey);
            this.renderVerbResult(matchedKey, this.verbDb[matchedKey]);
        } else if (cleanQuery) {
            this.currentIndex = -1;
            this.showNotFound(cleanQuery);
        }
    }

    captureEmptyState() {
        const heading = document.getElementById('empty-state-heading');
        const description = document.getElementById('empty-state-description');
        this.emptyStateDefaults = {
            heading: heading ? heading.textContent : '',
            description: description ? description.innerHTML : ''
        };
    }

    restoreEmptyState() {
        if (!this.emptyStateDefaults) return;
        const heading = document.getElementById('empty-state-heading');
        const description = document.getElementById('empty-state-description');
        if (heading) heading.textContent = this.emptyStateDefaults.heading;
        if (description) description.innerHTML = this.emptyStateDefaults.description;
    }

    showNotFound(term) {
        const result = document.getElementById('verb-result-container');
        const empty = document.getElementById('empty-state');
        if (result) result.style.display = 'none';
        if (empty) {
            empty.style.display = 'block';
            const heading = document.getElementById('empty-state-heading');
            const description = document.getElementById('empty-state-description');
            if (heading) heading.textContent = `Δεν βρέθηκε ρήμα «${term}»`;
            if (description) description.textContent = 'Δοκιμάστε άλλη γραφή ή επιλέξτε ένα από τα προτεινόμενα ρήματα.';
        }
    }

    renderVerbResult(verbKey, data) {
        this.restoreEmptyState();
        document.getElementById('empty-state').style.display = 'none';
        const resultCard = document.getElementById('verb-result-container');
        resultCard.style.display = 'block';

        document.getElementById('verb-title').textContent = data.display || verbKey;

        // Government Badge
        const govBadge = document.getElementById('gov-badge');
        const govStrings = (data.government || []).map(g => this.formatGov(g));
        govBadge.textContent = govStrings.join(' / ');

        // CEFR Level
        document.getElementById('verb-cefr-badge').textContent = `Επίπεδο: ${data.level || 'A1'}`;

        // Lexical details
        document.getElementById('verb-definition').textContent = data.definition || '';
        if (window.COSYVerbFamilies) COSYVerbFamilies.render('el', verbKey, document.querySelector('#verb-result-container .lexical-box'), next => this.searchVerb(next));
        document.getElementById('verb-pattern-text').textContent = data.pattern || verbKey;

        // Noun Parallel & Linked Noun Keys
        const nounParallelBox = document.getElementById('noun-parallel-container');
        const nounParallelText = document.getElementById('noun-parallel-text');
        let contrastHtml = '';

        if (data.noun_parallel) {
            contrastHtml += `<div>${data.noun_parallel}</div>`;
        }

        if (data.linked_noun_keys && data.linked_noun_keys.length > 0) {
            contrastHtml += `<div style="margin-top: 0.5rem; display: flex; gap: 0.4rem; flex-wrap: wrap; align-items: center;">`;
            contrastHtml += `<span style="font-size: 0.85rem; font-weight: 700; color: var(--ink-muted);">Συνδεδεμένα ουσιαστικά:</span>`;
            data.linked_noun_keys.forEach(nounKey => {
                const resolved = this.resolveLinkedNoun(nounKey);
                const label = COSYEscape.escapeHtml(resolved.key);
                const vocabularyId = resolved.entry && resolved.entry.vocabulary_id
                    ? ` data-vocabulary-id="${COSYEscape.escapeHtml(resolved.entry.vocabulary_id)}"`
                    : '';
                if (resolved.entry) {
                    const href = `../genos-ptoseis/index.html?noun=${encodeURIComponent(resolved.key)}`;
                    contrastHtml += `<a class="xref-chip" href="${href}"${vocabularyId} title="Άνοιγμα στο Γένος & Πτώσεις">📦 ${label}</a>`;
                } else {
                    contrastHtml += `<span class="xref-chip" style="cursor: default;"${vocabularyId}>📦 ${label}</span>`;
                }
            });
            contrastHtml += `</div>`;
        }

        if (contrastHtml) {
            nounParallelText.innerHTML = contrastHtml;
            nounParallelBox.style.display = 'block';
        } else {
            nounParallelBox.style.display = 'none';
        }

        document.getElementById('grammar-rule-text').textContent = data.grammar_rule || '';

        // Mistake box
        const mistakeBox = document.getElementById('mistake-container');
        const mistakeEl = document.getElementById('mistake-text');
        if (data.common_mistake) {
            mistakeEl.textContent = data.common_mistake;
            mistakeBox.style.display = 'block';
        } else {
            mistakeBox.style.display = 'none';
        }

        // Example sentences
        const examplesList = document.getElementById('examples-list');
        if (data.examples && data.examples.length > 0) {
            examplesList.innerHTML = data.examples.map(ex => `<li>${COSYEscape.escapeHtml(ex)}</li>`).join('');
            document.getElementById('examples-container').style.display = 'block';
        } else {
            document.getElementById('examples-container').style.display = 'none';
        }

        // Synonyms & Antonyms
        const antonymsBox = document.getElementById('antonyms-pills');
        const items = [...(data.synonyms || []).map(s => `≈ ${s}`), ...(data.antonyms || []).map(a => `↔ ${a}`)];
        if (items.length > 0) {
            antonymsBox.innerHTML = items.map(item => `<span class="antonym-pill">${item}</span>`).join('');
            document.getElementById('antonyms-container').style.display = 'block';
        } else {
            document.getElementById('antonyms-container').style.display = 'none';
        }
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
        this.restoreEmptyState();
    }

    setAppMode(mode) {
        this.appMode = mode;
        const lookupView = document.getElementById('lookup-view-container');
        const practiceView = document.getElementById('practice-view-container');
        const lookupBtn = document.getElementById('nav-lookup-btn');
        const practiceBtn = document.getElementById('nav-practice-btn');

        if (mode === 'practice') {
            lookupView.style.display = 'none';
            practiceView.style.display = 'block';
            if (lookupBtn) lookupBtn.className = 'nav-mode-btn';
            if (practiceBtn) practiceBtn.className = 'nav-mode-btn active';
            if (this.practice) {
                this.practice.startSession();
            }
        } else {
            lookupView.style.display = 'block';
            practiceView.style.display = 'none';
            if (lookupBtn) lookupBtn.className = 'nav-mode-btn active';
            if (practiceBtn) practiceBtn.className = 'nav-mode-btn';
        }
    }

    formatGov(g) {
        if (g.case === 'πρόταση') return g.preposition === 'να' ? 'να + υποτακτική' : `${g.preposition || 'ότι'} + πρόταση`;
        const caseGreek = g.case === 'γενική' ? 'Γενική' : (g.case === 'αιτιατική' ? 'Αιτιατική' : (g.case === 'ονομαστική' ? 'Ονομαστική' : g.case));
        return g.preposition ? `${g.preposition} + ${caseGreek}` : `${caseGreek} (χωρίς πρόθεση)`;
    }

    formatGovPattern(data) {
        if (!data || !data.government) return '';
        const govStrings = data.government.map(g => this.formatGov(g));
        return govStrings.join(' / ');
    }

    nextPracticeQuestion() {
        if (this.verbKeys.length === 0) return;

        const targetVerb = this.verbKeys[Math.floor(Math.random() * this.verbKeys.length)];
        const verbData = this.verbDb[targetVerb];
        const correctGov = this.formatGovPattern(verbData);

        const allPatterns = [];
        for (const k of this.verbKeys) {
            const pat = this.formatGovPattern(this.verbDb[k]);
            if (pat && pat !== correctGov && !allPatterns.includes(pat)) {
                allPatterns.push(pat);
            }
        }

        allPatterns.sort(() => 0.5 - Math.random());
        const distractors = allPatterns.slice(0, 3);
        const choices = [correctGov, ...distractors].sort(() => 0.5 - Math.random());

        this.currentQuestion = {
            verb: verbData.display || targetVerb,
            expected: correctGov,
            data: verbData
        };

        document.getElementById('game-verb-prompt').textContent = verbData.display || targetVerb;
        document.getElementById('game-cefr-badge').textContent = `Επίπεδο: ${verbData.level || 'A1'}`;
        document.getElementById('game-def-prompt').textContent = verbData.definition || '';

        const mcGroup = document.getElementById('game-mc-options');
        mcGroup.innerHTML = choices.map(choice => `
            <button class="choice-btn" onclick="appEngine.checkPracticeAnswer('${choice.replace(/'/g, "\\'")}')">${choice}</button>
        `).join('');

        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
    }

    checkPracticeAnswer(selected) {
        if (!this.currentQuestion) return;

        const isCorrect = selected === this.currentQuestion.expected;
        const feedbackBox = document.getElementById('game-feedback-box');
        feedbackBox.style.display = 'block';

        if (isCorrect) {
            this.gameScore += 10;
            this.gameStreak += 1;
            feedbackBox.className = 'feedback-card correct';
            feedbackBox.innerHTML = `✅ Σωστά! Το ρήμα <strong>${this.currentQuestion.verb}</strong> συντάσσεται με: <strong>${selected}</strong>. (+10 pti).`;
        } else {
            this.gameStreak = 0;
            feedbackBox.className = 'feedback-card wrong';
            feedbackBox.innerHTML = `❌ Λάθος! Η σωστή σύνταξη για το ρήμα <strong>${this.currentQuestion.verb}</strong> είναι: <strong>${this.currentQuestion.expected}</strong>.<br><small style="margin-top:4px; display:block;">📌 Κανόνας: ${this.currentQuestion.data.grammar_rule || ''}</small>`;
        }

        document.getElementById('game-score').textContent = this.gameScore;
        document.getElementById('game-streak').textContent = this.gameStreak;
        document.getElementById('game-next-btn').style.display = 'block';
    }
}

let appEngine;
document.addEventListener('DOMContentLoaded', () => {
    appEngine = new GreekSyntaxiEngine();
});
