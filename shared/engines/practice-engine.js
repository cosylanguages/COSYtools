/**
 * COSYlanguages Shared Practice Engine
 * Pluggable, reusable practice session runner that manages session queues,
 * question format rendering, scoring, inline feedback, and SRS integration.
 */

/* Fisher–Yates shuffle (unbiased, in place) */
function cosyShuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}
/* Escape text for use inside an HTML attribute / text node */
function cosyEsc(v) {
    return String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
const COSY_SR_ONLY = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;';

/**
 * A conjugation drill needs a lexical verb, not a phrase with its own object or
 * adverbial. French pronominal verbs (se lever) are still one lexical verb.
 */
function isConjugationVerb(key) {
    const parts = String(key || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return true;
    return parts.length === 2 && /^(se|s['’])$/i.test(parts[0]);
}

class PracticeEngine {
    constructor(options = {}) {
        this.engine = options.engine || null;
        this.srsStore = options.srsStore || null;
        this.containerId = options.containerId || 'practice-card-content';
        this.practiceModes = options.practiceModes || null;
        this.labels = options.labels || {};
        this.conjugateTenses = options.conjugateTenses || null;

        // Default session length for "conjugate" mode is 5 verb+tense rounds (instead of 10-item sessions used elsewhere)
        // because each round requires 6 input responses (30 total inputs per session).
        const isConjugateMode = Boolean(
            (this.practiceModes && this.practiceModes.includes('conjugate')) ||
            (options.engine && options.engine.manifest && Array.isArray(options.engine.manifest.practiceModes) && options.engine.manifest.practiceModes.includes('conjugate'))
        );
        this.sessionLength = options.sessionLength || (isConjugateMode ? 5 : 10);
        this.scorePerCorrect = options.scorePerCorrect || 10;

        // Custom pool provider function (targetLevel, targetType, isWeakSpot, extraParams)
        this.defaultExtraParams = options.defaultExtraParams || {};
        this.poolProvider = options.poolProvider || ((targetLevel = 'all', targetType = 'all', isWeakSpot = false, extraParams = {}) => {
            if (!this.srsStore || !this.engine) return [];
            const dbMap = this.engine.dbMap || this.engine.verbDb;
            if (!dbMap) return [];

            const isConjugateEngine = Boolean(
                (this.practiceModes && this.practiceModes.includes('conjugate')) ||
                (Object.values(dbMap)[0] && Object.values(dbMap)[0].tenses && !Object.values(dbMap)[0].prepositions)
            );

            if (isConjugateEngine) {
                const candidates = [];
                const nowIso = new Date().toISOString();
                const groupFilter = extraParams.group || 'all';
                const engineFilter = this.engine && typeof this.engine.matchesPracticeFilter === 'function'
                    ? this.engine.matchesPracticeFilter.bind(this.engine)
                    : null;
                for (const [verbKey, entry] of Object.entries(dbMap)) {
                    if (!isConjugationVerb(verbKey)) continue;
                    if (targetLevel !== 'all' && entry.level !== targetLevel) continue;
                    if (groupFilter !== 'all' && String(entry.group_id || '') !== String(groupFilter)) continue;
                    if (engineFilter && !engineFilter(entry)) continue;
                    if (!entry.tenses) continue;
                    for (const [tenseName, forms] of Object.entries(entry.tenses)) {
                        if (!forms || forms.length === 0) continue;
                        if (this.conjugateTenses && !this.conjugateTenses.includes(tenseName)) continue;
                        const itemKey = `${verbKey}:${tenseName}`;
                        const prog = this.srsStore.getWordProgress('conjugate', itemKey);
                        const isDue = !prog.dueDate || prog.dueDate <= nowIso;
                        if (isWeakSpot && prog.masteryLevel > 1) continue;

                        candidates.push({
                            type: 'conjugate',
                            key: itemKey,
                            verbKey: verbKey,
                            tenseName: tenseName,
                            entry: entry,
                            data: entry,
                            tenseForms: forms,
                            progress: prog,
                            state: prog,
                            isDue: isDue,
                            mastery: prog.masteryLevel
                        });
                    }
                }
                candidates.sort((a, b) => {
                    if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
                    if (a.mastery !== b.mastery) return a.mastery - b.mastery;
                    return Math.random() - 0.5;
                });
                return candidates;
            }

            if (isWeakSpot) {
                return this.srsStore.getWeakCandidates(dbMap);
            }
            return this.srsStore.getDueCandidatePool(dbMap, targetLevel, targetType);
        });

        // Pluggable format renderers map
        this.renderers = new Map();

        // Custom format selector function (item, engine) -> format string
        this.formatSelector = options.formatSelector || null;

        // Callbacks
        this.onSessionComplete = options.onSessionComplete || null;
        this.onAnswerChecked = options.onAnswerChecked || null;

        // Session state
        this.currentSession = [];
        this.currentIndex = 0;
        this.sessionScore = 0;
        this.sessionCorrectItems = [];
        this.sessionWrongItems = [];
        this.masteredThisSession = [];
        this.activeQuestion = null;

        // Register default built-in format renderers
        this.registerFormat('mc', (item, format, container) => this.renderMcQuestion(item, format, container));
        this.registerFormat('type', (item, format, container) => this.renderTypeQuestion(item, format, container));
        this.registerFormat('spot_mistake', (item, format, container) => this.renderSpotMistakeQuestion(item, format, container));
        this.registerFormat('blank', (item, format, container) => this.renderBlankQuestion(item, format, container));
        this.registerFormat('match', (item, format, container) => this.renderMatchQuestion(item, format, container));
        this.registerFormat('conjugate', (item, format, container) => this.renderConjugateQuestion(item, format, container));
        this.registerFormat('odd_one_out', (item, format, container) => this.renderOddOneOutQuestion(item, format, container));
        this.registerFormat('listen_write', (item, format, container) => this.renderListenWriteQuestion(item, format, container));
        this.registerFormat('say_it', (item, format, container) => this.renderSayItQuestion(item, format, container));

        if (options.renderers) {
            Object.keys(options.renderers).forEach(format => {
                this.registerFormat(format, options.renderers[format]);
            });
        }
    }

    /**
     * Answer normalization helper logic used across tools:
     * - Case-insensitive comparison
     * - Trimmed whitespace
     * - Slash-separated alternate accepted answers (e.g., "went/gone" or "on/upon")
     */
    static normalizeAnswer(typed, expected) {
        if (typed === undefined || typed === null) return false;
        const normalizedTyped = String(typed).trim().toLowerCase();
        if (!normalizedTyped) return false;

        const expectedStr = String(expected || '').trim().toLowerCase();
        const options = expectedStr.split('/').map(s => s.trim()).filter(Boolean);

        return options.some(opt => normalizedTyped === opt || normalizedTyped.split(/\s+/).includes(opt));
    }

    /**
     * Accent-insensitive answer normalization logic for conjugation inputs:
     * - Strips diacritics / accents (e.g., é, è, ê, à, ò, ό, ά) for typing friction reduction
     * - Strips pronoun/prefix from expected form to accept both stripped and full inputs
     */
    static normalizeConjugationAnswer(typed, expectedRaw) {
        if (typed === undefined || typed === null) return false;
        const rawTypedStr = String(typed).trim();
        if (!rawTypedStr) return false;

        const stripAccents = (str) => String(str || '').normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

        const cleanExpected = String(expectedRaw || '').replace(/[!.,;]/g, '').trim();

        const prefixRegex = /^(je\s+|j'|tu\s+|il\/elle\s+|nous\s+|vous\s+|ils\/elles\s+|que\s+je\s+|que\s+j'|que\s+tu\s+|qu'il\/elle\s+|que\s+nous\s+|que\s+vous\s+|qu'ils\/elles\s+|che\s+io\s+|che\s+tu\s+|che\s+egli\s+|che\s+noi\s+|che\s+voi\s+|che\s+essi\s+|io\s+|tu\s+|lui\/lei\s+|noi\s+|voi\s+|loro\s+|я\s+|ты\s+|он\/она́\s+|он\/она\s+|он\s+|она\s+|оно\s+|мы\s+|вы\s+|они́\s+|они\s+|я\s+бы\s+|ты\s+бы\s+|он\s+бы\s+|мы\s+бы\s+|вы\s+бы\s+|они\s+бы\s+|εγώ\s+|εσύ\s+|αυτός\/η\/ο\s+|αυτός\/αυτή\/αυτό\s+|εμείς\s+|εσείς\s+|αυτοί\/ες\/α\s+|αυτοί\/αυτές\/αυτά\s+)/i;

        const strippedExpected = cleanExpected.replace(prefixRegex, '').trim();

        const normTypedStripped = stripAccents(rawTypedStr.replace(prefixRegex, '').trim());
        const normTypedFull = stripAccents(rawTypedStr);
        const normExpectedFull = stripAccents(cleanExpected);
        const normExpectedStripped = stripAccents(strippedExpected);

        const expectedOptions = cleanExpected.replace(/он\/она́?/g, 'он').split('/').map(s => s.trim());
        for (const opt of expectedOptions) {
            const optStripped = opt.replace(prefixRegex, '').trim();
            const normOptFull = stripAccents(opt);
            const normOptStripped = stripAccents(optStripped);

            if (
                normTypedStripped === normOptStripped ||
                normTypedFull === normOptFull ||
                normTypedStripped === normOptFull
            ) {
                return true;
            }
        }

        return (
            normTypedStripped === normExpectedStripped ||
            normTypedFull === normExpectedFull ||
            normTypedStripped === normExpectedFull
        );
    }

    registerFormat(formatName, renderFn) {
        this.renderers.set(formatName, renderFn);
    }

    getContainer() {
        return document.getElementById(this.containerId);
    }

    label(key, fallback) {
        return this.labels[key] || fallback;
    }

    startSession(targetLevel = 'all', targetType = 'all', isWeakSpotOnly = false, extraParams = {}) {
        const params = { ...(this.defaultExtraParams || {}), ...(extraParams || {}) };
        let pool = Array.isArray(params.presetPool) && params.presetPool.length
            ? params.presetPool.slice()
            : (this.poolProvider(targetLevel, targetType, isWeakSpotOnly, params) || []);

        const hasGroupFilter = params.group && params.group !== 'all';
        if (pool.length === 0 && !hasGroupFilter && !this.disableSrsFallback && this.srsStore && this.engine) {
            const dbMap = this.engine.dbMap || this.engine.verbDb;
            pool = this.srsStore.getDueCandidatePool(dbMap, 'all', 'all') || [];
            if (this.engine && typeof this.engine.matchesPracticeFilter === 'function') {
                pool = pool.filter((item) => this.engine.matchesPracticeFilter(item.entry || item.data || item));
            }
        }

        if (pool.length === 0) {
            const container = this.getContainer();
            if (container) {
                container.innerHTML = `<div class="empty-state-box"><p>${cosyEsc((this.engine && this.engine.emptyFilterMessage) || 'No practice items match the selected filter.')}</p></div>`;
            }
            return;
        }

        this.currentSession = pool.slice(0, this.sessionLength);
        this.currentIndex = 0;
        this.sessionScore = 0;
        this.sessionCorrectItems = [];
        this.sessionWrongItems = [];
        this.masteredThisSession = [];
        this.activeQuestion = null;

        this.renderQuestion();
    }

    getValidFormatForItem(item, preferredFormat = null) {
        const data = item.entry || item.data || item;
        let allowedModes = this.practiceModes;

        if (!allowedModes && this.engine && this.engine.manifest && Array.isArray(this.engine.manifest.practiceModes)) {
            allowedModes = this.engine.manifest.practiceModes;
        }

        if (!allowedModes || !Array.isArray(allowedModes) || allowedModes.length === 0) {
            allowedModes = Array.from(this.renderers.keys());
        }

        const validModes = allowedModes.filter(mode => {
            if (mode === 'spot_mistake') {
                return Boolean(data && data.common_mistake);
            }
            if (mode === 'blank') {
                return Boolean(data && ((data.examples && data.examples.length > 0) || data.base));
            }
            return this.renderers.has(mode);
        });

        if (validModes.length === 0) {
            return this.renderers.has('mc') ? 'mc' : (Array.from(this.renderers.keys())[0] || 'default');
        }

        if (preferredFormat && validModes.includes(preferredFormat)) {
            return preferredFormat;
        }

        return validModes[Math.floor(Math.random() * validModes.length)];
    }

    renderQuestion() {
        const container = this.getContainer();
        if (!container) return;

        if (this.currentIndex >= this.currentSession.length) {
            this.finishSession();
            return;
        }

        const item = this.currentSession[this.currentIndex];

        let selectedFormat = null;
        if (typeof this.formatSelector === 'function') {
            selectedFormat = this.formatSelector(item, this);
        }

        const format = this.getValidFormatForItem(item, selectedFormat);
        const renderer = this.renderers.get(format) || this.renderers.get('default') || this.renderers.values().next().value;

        if (typeof renderer === 'function') {
            renderer(item, format, container, this);
        }

        // Give the question's h3 headings a parent heading (hidden visually, available to screen readers)
        container.insertAdjacentHTML('afterbegin', `<h2 style="${COSY_SR_ONLY}">${this.label('practiceTitle', 'Practice')}</h2>`);

        // `autofocus` is ignored for dynamically inserted content, so focus explicitly
        const first = container.querySelector('input:not([disabled]), .choice-btn, .match-left');
        if (first && typeof first.focus === 'function') first.focus();
    }

    /* ── BUILT-IN DEFAULT RENDERERS ── */

    renderMcQuestion(item, format, container) {
        const data = item.entry || item.data || item;
        const key = item.key || data.base || '';

        let promptWord = key;
        if (data.prepositions && data.prepositions.length > 0 && data.prepositions[0] !== 'none') {
            for (const p of data.prepositions) {
                if (p === 'none') continue;
                const reg = new RegExp(`\\s+${p.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}$`, 'i');
                if (reg.test(promptWord)) {
                    promptWord = promptWord.replace(reg, '');
                    break;
                }
            }
            promptWord = promptWord.trim();
        }

        const expected = data.prepositions?.[0] || data.past_simple || data.answer || 'none';
        const prepPool = ['on', 'in', 'at', 'for', 'to', 'from', 'with', 'about', 'of', 'none'];

        let choices = [expected];
        while (choices.length < 4) {
            const pick = prepPool[Math.floor(Math.random() * prepPool.length)];
            if (!choices.includes(pick)) choices.push(pick);
        }
        cosyShuffle(choices);

        this.activeQuestion = {
            item,
            format: 'mc',
            expected,
            choices
        };

        const choiceBtnsHtml = choices.map(choice => `
            <button type="button" class="choice-btn" data-choice="${cosyEsc(choice)}" onclick="appEngine.practice.checkAnswer(this.dataset.choice)">
                ${choice === 'none' ? 'No Preposition (Direct)' : choice}
            </button>
        `).join('');

        container.innerHTML = `
            <div class="question-header">
                <div class="meta-info">
                    <span class="badge type-badge">${item.type ? String(item.type).toUpperCase() : 'PRACTICE'}</span>
                    ${data.level ? `<span class="badge cefr-badge">Level: ${data.level}</span>` : ''}
                    <span class="progress-count">Item ${this.currentIndex + 1} of ${this.currentSession.length}</span>
                </div>
            </div>

            <div class="mc-prompt">
                <span class="prompt-badge mc-badge">🎯 Select Correct Option</span>
                <h3>${promptWord}</h3>
                ${data.definition ? `<p class="definition-hint"><em>${data.definition}</em></p>` : ''}
            </div>

            <div class="choice-grid">
                ${choiceBtnsHtml}
            </div>

            <div id="practice-feedback-box" role="status" aria-live="polite" class="inline-feedback-card" style="display: none;"></div>
            <button id="practice-next-btn" class="game-btn" style="display: none;" onclick="appEngine.practice.nextQuestion()">Continue ➔</button>
        `;
    }

    renderTypeQuestion(item, format, container) {
        const data = item.entry || item.data || item;
        const key = item.key || data.base || '';

        let promptWord = key;
        const expected = data.prepositions?.[0] || data.past_simple || data.answer || key;

        if (data.prepositions && data.prepositions.length > 0 && data.prepositions[0] !== 'none') {
            for (const p of data.prepositions) {
                if (p === 'none') continue;
                const reg = new RegExp(`\\s+${p.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}$`, 'i');
                if (reg.test(promptWord)) {
                    promptWord = promptWord.replace(reg, '');
                    break;
                }
            }
            promptWord = promptWord.trim();
        }

        let sentenceHtml = '';
        if (data.examples && data.examples.length > 0) {
            const ex = data.examples[0];
            let blankSentence = ex;
            if (expected && expected !== 'none') {
                const reg = new RegExp(`\\b${expected.replace(/[\/]/g, '|')}\\b`, 'gi');
                blankSentence = blankSentence.replace(reg, '<strong class="blank-spot">[ ___ ]</strong>');
            }
            sentenceHtml = `<p class="sentence-box">"${blankSentence}"</p>`;
        }

        this.activeQuestion = {
            item,
            format: 'type',
            expected,
            comparator: (typed, exp) => PracticeEngine.normalizeAnswer(typed, exp)
        };

        container.innerHTML = `
            <div class="question-header">
                <div class="meta-info">
                    <span class="badge type-badge">${item.type ? String(item.type).toUpperCase() : 'PRACTICE'}</span>
                    ${data.level ? `<span class="badge cefr-badge">Level: ${data.level}</span>` : ''}
                    <span class="progress-count">Item ${this.currentIndex + 1} of ${this.currentSession.length}</span>
                </div>
            </div>

            <div class="blank-prompt">
                <span class="prompt-badge blank-badge">✍️ Type Answer</span>
                <h3>${promptWord}</h3>
                ${data.definition ? `<p class="definition-hint"><em>${data.definition}</em></p>` : ''}
                ${sentenceHtml}
            </div>

            <div style="display: flex; gap: 0.5rem; margin-bottom: 1.25rem;">
                <input type="text" id="type-answer-input" class="sprint-input-group" style="flex: 1; padding: 0.8rem 1rem; border-radius: 12px; border: 2px solid var(--border-color); font-size: 1.1rem;" placeholder="Type your answer..." autocomplete="off" autofocus onkeydown="if(event.key==='Enter') appEngine.practice.checkTypedAnswer()" aria-label="Type answer">
                <button class="game-btn" style="width: auto; padding: 0.8rem 1.5rem;" onclick="appEngine.practice.checkTypedAnswer()">Check ➔</button>
            </div>

            <div id="practice-feedback-box" role="status" aria-live="polite" class="inline-feedback-card" style="display: none;"></div>
            <button id="practice-next-btn" class="game-btn" style="display: none;" onclick="appEngine.practice.nextQuestion()">Continue ➔</button>
        `;
    }

    renderSpotMistakeQuestion(item, format, container) {
        const data = item.entry || item.data || item;
        const key = item.key || data.base || '';

        let promptWord = key;
        const expected = data.prepositions?.[0] || data.past_simple || data.answer || key;

        if (data.prepositions && data.prepositions.length > 0 && data.prepositions[0] !== 'none') {
            for (const p of data.prepositions) {
                if (p === 'none') continue;
                const reg = new RegExp(`\\s+${p.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}$`, 'i');
                if (reg.test(promptWord)) {
                    promptWord = promptWord.replace(reg, '');
                    break;
                }
            }
            promptWord = promptWord.trim();
        }

        const mistakeText = data.common_mistake || '';
        const mistakeDisplay = mistakeText.split('➜')[0] || mistakeText;

        this.activeQuestion = {
            item,
            format: 'spot_mistake',
            expected,
            comparator: (typed, exp) => PracticeEngine.normalizeAnswer(typed, exp)
        };

        container.innerHTML = `
            <div class="question-header">
                <div class="meta-info">
                    <span class="badge type-badge">${item.type ? String(item.type).toUpperCase() : 'PRACTICE'}</span>
                    ${data.level ? `<span class="badge cefr-badge">Level: ${data.level}</span>` : ''}
                    <span class="progress-count">Item ${this.currentIndex + 1} of ${this.currentSession.length}</span>
                </div>
            </div>

            <div class="mistake-spot-prompt">
                <span class="prompt-badge spot-badge">⚠️ Spot &amp; Fix Pitfall</span>
                <h3 style="font-size: 1em;">Identify the correct pattern for: <strong class="highlight-word">${promptWord}</strong></h3>
                <p class="mistake-line">${mistakeDisplay}</p>
            </div>

            <div style="display: flex; gap: 0.5rem; margin-bottom: 1.25rem;">
                <input type="text" id="type-answer-input" class="sprint-input-group" style="flex: 1; padding: 0.8rem 1rem; border-radius: 12px; border: 2px solid var(--border-color); font-size: 1.1rem;" placeholder="Type the correct preposition or word..." autocomplete="off" autofocus onkeydown="if(event.key==='Enter') appEngine.practice.checkTypedAnswer()" aria-label="Type corrected answer">
                <button class="game-btn" style="width: auto; padding: 0.8rem 1.5rem;" onclick="appEngine.practice.checkTypedAnswer()">Check ➔</button>
            </div>

            <div id="practice-feedback-box" role="status" aria-live="polite" class="inline-feedback-card" style="display: none;"></div>
            <button id="practice-next-btn" class="game-btn" style="display: none;" onclick="appEngine.practice.nextQuestion()">Continue ➔</button>
        `;
    }

    renderBlankQuestion(item, format, container) {
        return this.renderTypeQuestion(item, format, container);
    }

    renderOddOneOutQuestion(item, format, container) {
        const data = item.entry || item.data || item;
        const key = item.key || data.base || '';
        const targetCategory = data.prepositions?.[0] || data.pattern_group || 'target';

        const poolOptions = ['at', 'in', 'on', 'with', 'for', 'by', 'from', 'to', 'of', 'about'];
        const distractors = poolOptions.filter(o => o !== targetCategory).slice(0, 3);
        const choices = cosyShuffle([targetCategory, ...distractors]);

        this.activeQuestion = {
            item,
            format: 'odd_one_out',
            expected: targetCategory
        };

        const choiceBtns = choices.map(choice => `
            <button type="button" class="choice-btn" data-choice="${cosyEsc(choice)}" onclick="appEngine.practice.checkAnswer(this.dataset.choice)">
                ${choice}
            </button>
        `).join('');

        container.innerHTML = `
            <div class="question-header">
                <div class="meta-info">
                    <span class="badge type-badge">ODD ONE OUT</span>
                    <span class="progress-count">Item ${this.currentIndex + 1} of ${this.currentSession.length}</span>
                </div>
            </div>

            <div class="mc-prompt">
                <span class="prompt-badge mc-badge">🔍 Find the Fitting Preposition/Pattern</span>
                <h3>${key}</h3>
                <p class="definition-hint">Select the option that matches this word's governance pattern.</p>
            </div>

            <div class="choice-grid">
                ${choiceBtns}
            </div>

            <div id="practice-feedback-box" role="status" aria-live="polite" class="inline-feedback-card" style="display: none;"></div>
            <button id="practice-next-btn" class="game-btn" style="display: none;" onclick="appEngine.practice.nextQuestion()">Continue ➔</button>
        `;
    }

    renderListenWriteQuestion(item, format, container) {
        const data = item.entry || item.data || item;
        const targetText = item.key || data.base || data.lemma || '';

        this.activeQuestion = {
            item,
            format: 'listen_write',
            expected: targetText,
            comparator: (typed, exp) => PracticeEngine.normalizeAnswer(typed, exp)
        };

        container.innerHTML = `
            <div class="question-header">
                <div class="meta-info">
                    <span class="badge type-badge">LISTEN &amp; WRITE</span>
                    <span class="progress-count">Item ${this.currentIndex + 1} of ${this.currentSession.length}</span>
                </div>
            </div>

            <div class="blank-prompt">
                <span class="prompt-badge blank-badge">🎧 Listen &amp; Type</span>
                <div style="margin: 1rem 0;">
                    <button class="game-btn secondary-btn" type="button" data-text="${cosyEsc(targetText)}" onclick="window.speechSynthesis ? window.speechSynthesis.speak(new SpeechSynthesisUtterance(this.dataset.text)) : null">
                        🔊 Play Audio
                    </button>
                </div>
                ${data.definition ? `<p class="definition-hint">Hint: <em>${data.definition}</em></p>` : ''}
            </div>

            <div style="display: flex; gap: 0.5rem; margin-bottom: 1.25rem;">
                <input type="text" id="type-answer-input" class="sprint-input-group" style="flex: 1; padding: 0.8rem 1rem; border-radius: 12px; border: 2px solid var(--border-color); font-size: 1.1rem;" placeholder="Type what you hear..." autocomplete="off" autofocus onkeydown="if(event.key==='Enter') appEngine.practice.checkTypedAnswer()" aria-label="Type what you hear">
                <button class="game-btn" style="width: auto; padding: 0.8rem 1.5rem;" onclick="appEngine.practice.checkTypedAnswer()">Check ➔</button>
            </div>

            <div id="practice-feedback-box" role="status" aria-live="polite" class="inline-feedback-card" style="display: none;"></div>
            <button id="practice-next-btn" class="game-btn" style="display: none;" onclick="appEngine.practice.nextQuestion()">Continue ➔</button>
        `;
    }

    renderSayItQuestion(item, format, container) {
        const data = item.entry || item.data || item;
        const targetText = item.key || data.base || data.lemma || '';

        this.activeQuestion = {
            item,
            format: 'say_it',
            expected: targetText
        };

        container.innerHTML = `
            <div class="question-header">
                <div class="meta-info">
                    <span class="badge type-badge">SAY IT</span>
                    <span class="progress-count">Item ${this.currentIndex + 1} of ${this.currentSession.length}</span>
                </div>
            </div>

            <div class="blank-prompt" style="text-align: center;">
                <span class="prompt-badge blank-badge">🎙️ Pronunciation Practice</span>
                <h3 style="font-size: 2rem; margin: 0.5rem 0;">${targetText}</h3>
                ${data.definition ? `<p class="definition-hint"><em>${data.definition}</em></p>` : ''}

                <div style="margin: 1.5rem 0; display: flex; justify-content: center; gap: 1rem;">
                    <button class="game-btn secondary-btn" type="button" data-text="${cosyEsc(targetText)}" onclick="window.speechSynthesis ? window.speechSynthesis.speak(new SpeechSynthesisUtterance(this.dataset.text)) : null">
                        🔊 Listen
                    </button>
                    <button class="game-btn" type="button" onclick="appEngine.practice.checkAnswer(true)">
                        🎙️ I Said It! / Self-Check ✅
                    </button>
                </div>
            </div>

            <div id="practice-feedback-box" role="status" aria-live="polite" class="inline-feedback-card" style="display: none;"></div>
            <button id="practice-next-btn" class="game-btn" style="display: none;" onclick="appEngine.practice.nextQuestion()">Continue ➔</button>
        `;
    }

    renderConjugateQuestion(item, format, container) {
        const data = item.entry || item.data || item;
        const verbKey = item.verbKey || (typeof item.key === 'string' && item.key.includes(':') ? item.key.split(':')[0] : item.key);

        let tenseName = item.tenseName;
        let forms = item.tenseForms;

        if (!tenseName || !forms) {
            const availableTenses = this.conjugateTenses || Object.keys(data.tenses || {});
            tenseName = availableTenses[Math.floor(Math.random() * availableTenses.length)];
            forms = data.tenses?.[tenseName] || [];
        }

        const tenseMap = PracticeEngine.TENSE_NAMES || {};
        const tenseDisplay = (this.labels.tenseNames && this.labels.tenseNames[tenseName]) ||
            tenseMap[tenseName] ||
            tenseName.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

        const defaultPronounMap = {
            6: ["1st Sg (je / io / я / εγώ)", "2nd Sg (tu / ты / εσύ)", "3rd Sg (il/elle / lui / он / αυτός)", "1st Pl (nous / noi / мы / εμείς)", "2nd Pl (vous / voi / вы / εσείς)", "3rd Pl (ils/elles / loro / они / αυτοί)"],
            4: ["Masculine (он)", "Feminine (она)", "Neuter (оно)", "Plural (они)"],
            3: ["2nd Sg (tu / tu / εσύ)", "1st Pl (nous / noi / εμείς)", "2nd Pl (vous / voi / εσείς)"],
            2: ["Singular / Pres.", "Plural / Pass."],
            1: ["Form"]
        };

        const prefixRegex = /^(je\s+|j'|tu\s+|il\/elle\s+|nous\s+|vous\s+|ils\/elles\s+|que\s+je\s+|que\s+j'|que\s+tu\s+|qu'il\/elle\s+|que\s+nous\s+|que\s+vous\s+|qu'ils\/elles\s+|che\s+io\s+|che\s+tu\s+|che\s+egli\s+|che\s+noi\s+|che\s+voi\s+|che\s+essi\s+|io\s+|tu\s+|lui\/lei\s+|noi\s+|voi\s+|loro\s+|я\s+|ты\s+|он\/она́\s+|он\/она\s+|он\s+|она\s+|оно\s+|мы\s+|вы\s+|они́\s+|они\s+|я\s+бы\s+|ты\s+бы\s+|он\s+бы\s+|мы\s+бы\s+|вы\s+бы\s+|они\s+бы\s+|εγώ\s+|εσύ\s+|αυτός\/η\/ο\s+|αυτός\/αυτή\/αυτό\s+|εμείς\s+|εσείς\s+|αυτοί\/ες\/α\s+|αυτοί\/αυτές\/αυτά\s+)/i;

        const rowItems = forms.map((rawForm, idx) => {
            const match = rawForm.match(prefixRegex);
            let label = match ? match[0].trim() : null;
            if (!label) {
                const tensePronouns = tenseName === 'imperatif' ? this.labels.imperativePronouns : null;
                const defaults = (tensePronouns && tensePronouns[forms.length]) ||
                    (this.labels.pronouns && this.labels.pronouns[forms.length]) ||
                    defaultPronounMap[forms.length] || defaultPronounMap[6];
                label = defaults[idx] || `Form ${idx + 1}`;
            }
            return {
                index: idx,
                label: label,
                expected: match ? rawForm.slice(match[0].length).trim() : rawForm
            };
        });

        this.activeQuestion = {
            item: item,
            format: 'conjugate',
            verbKey: verbKey,
            tenseName: tenseName,
            rowItems: rowItems,
            forms: forms
        };

        this.injectConjugateStyles();

        const rowsHtml = rowItems.map(row => `
            <div class="conjugate-row" id="conj-row-${row.index}">
                <label class="conj-label" for="conj-input-${row.index}">${row.label}</label>
                <input type="text" id="conj-input-${row.index}" class="conj-input" autocomplete="off" ${row.index === 0 ? 'autofocus' : ''} placeholder="${this.label('placeholder', 'Type conjugated form...')}" aria-label="${row.label} ${this.label('form', 'form')}">
                <span class="conj-feedback-text" id="conj-feedback-${row.index}"></span>
            </div>
        `).join('');

        container.innerHTML = `
            <div class="question-header">
                <div class="meta-info">
                    <span class="badge type-badge">${this.label('typeBadge', 'CONJUGAISON')}</span>
                    ${data.level ? `<span class="badge cefr-badge">${this.label('level', 'Level')}: ${data.level}</span>` : ''}
                    <span class="progress-count">${this.label('round', 'Round')} ${this.currentIndex + 1} ${this.label('of', 'of')} ${this.currentSession.length}</span>
                </div>
            </div>

            <div class="blank-prompt">
                <span class="prompt-badge blank-badge">${this.label('conjugatePrompt', '✍️ Conjugate Verb')}</span>
                <h3 style="margin-bottom: 0.25rem;">${verbKey}</h3>
                <p class="definition-hint" style="margin-bottom: 0.5rem;">${this.label('tense', 'Tense')}: <strong style="color: var(--sage, #416b49);">${tenseDisplay}</strong></p>
                ${data.definition ? `<p class="definition-hint"><em>${data.definition}</em></p>` : ''}
            </div>

            <form id="conjugate-form" onsubmit="event.preventDefault(); appEngine.practice.checkConjugateAnswer();">
                <div class="conjugate-grid">
                    ${rowsHtml}
                </div>
                <button type="submit" id="conjugate-submit-btn" class="game-btn" style="margin-top: 1.25rem;">${this.label('submit', 'Valider / Check All Forms ➔')}</button>
            </form>

            <div id="practice-feedback-box" role="status" aria-live="polite" class="inline-feedback-card" style="display: none; margin-top: 1rem;"></div>
            <button id="practice-next-btn" class="game-btn" style="display: none; margin-top: 1rem;" onclick="appEngine.practice.nextQuestion()">${this.label('continue', 'Continue ➔')}</button>
        `;
    }

    checkConjugateAnswer() {
        if (!this.activeQuestion || this.activeQuestion.format !== 'conjugate') return;

        const q = this.activeQuestion;
        let correctCount = 0;
        const totalForms = q.rowItems.length;

        q.rowItems.forEach(row => {
            const input = document.getElementById(`conj-input-${row.index}`);
            const rowEl = document.getElementById(`conj-row-${row.index}`);
            const fbEl = document.getElementById(`conj-feedback-${row.index}`);

            if (!input || !rowEl) return;

            const typed = input.value;
            const isCorrect = PracticeEngine.normalizeConjugationAnswer(typed, row.expected);

            input.disabled = true;

            if (isCorrect) {
                correctCount += 1;
                rowEl.classList.add('correct-row');
                if (fbEl) fbEl.innerHTML = `<span aria-hidden="true" style="color: var(--cosy-semantic-success); font-weight: bold;">✅</span><span style="${COSY_SR_ONLY}">${this.label('correct', 'Correct')}</span>`;
            } else {
                rowEl.classList.add('wrong-row');
                const cleanExpected = `${row.label} ${row.expected}`.replace(/^[!.,;]+|[!.,;]+$/g, '').trim();
                if (fbEl) fbEl.innerHTML = `<span style="color: var(--cosy-semantic-error); font-size: 0.88rem;"><span aria-hidden="true">❌</span><span style="${COSY_SR_ONLY}">${this.label('incorrectExpected', 'Incorrect, expected:')}</span> ${cosyEsc(cleanExpected)}</span>`;
            }
        });

        const overallCorrect = (correctCount === totalForms);
        const itemKey = `${q.verbKey}:${q.tenseName}`;

        let newProg = null;
        if (this.srsStore) {
            newProg = this.srsStore.recordAnswer('conjugate', itemKey, overallCorrect, q.item.entry || q.item.data || q.item);
        } else {
            newProg = { masteryLevel: 0 };
        }

        const scoreEarned = Math.round((correctCount / totalForms) * this.scorePerCorrect);
        this.sessionScore += scoreEarned;

        if (overallCorrect) {
            this.sessionCorrectItems.push(q.item);
            if ((newProg.masteryLevel ?? 0) >= 4) {
                this.masteredThisSession.push(q.item);
            }
        } else {
            this.sessionWrongItems.push(q.item);
        }

        const feedbackBox = document.getElementById('practice-feedback-box');
        const submitBtn = document.getElementById('conjugate-submit-btn');
        const nextBtn = document.getElementById('practice-next-btn');

        if (submitBtn) submitBtn.style.display = 'none';

        if (feedbackBox) {
            const tenseDisplay = (this.labels.tenseNames && this.labels.tenseNames[q.tenseName]) ||
                PracticeEngine.TENSE_NAMES[q.tenseName] || q.tenseName;
            feedbackBox.className = overallCorrect ? 'inline-feedback-card feedback-correct' : 'inline-feedback-card feedback-wrong';
            feedbackBox.innerHTML = `
                <div class="feedback-title">${overallCorrect ? this.label('perfect', '🎉 Perfect Conjugation!') : `${this.label('roundResults', '📊 Round Results:')} ${correctCount} / ${totalForms} ${this.label('formsCorrect', 'forms correct')}`}</div>
                <div class="feedback-srs-info" style="margin: 0.25rem 0; font-weight: 600; font-size: 0.9rem;">${this.label('mastery', '⭐ SRS Mastery')} (${q.verbKey} - ${tenseDisplay}): ${this.label('masteryLevel', 'Level')} ${newProg.masteryLevel}/5</div>
            `;
            feedbackBox.style.display = 'block';
        }

        if (nextBtn) { nextBtn.style.display = 'block'; nextBtn.focus(); }
    }

    injectConjugateStyles() {
        if (document.getElementById('practice-conjugate-styles')) return;
        const style = document.createElement('style');
        style.id = 'practice-conjugate-styles';
        style.textContent = `
            .conjugate-grid {
                display: flex;
                flex-direction: column;
                gap: 0.65rem;
                margin-top: 1rem;
            }
            .conjugate-row {
                display: flex;
                align-items: center;
                gap: 0.75rem;
                background: var(--cosy-color-surface, #ffffff);
                padding: 0.5rem 0.85rem;
                border-radius: 10px;
                border: 1.5px solid var(--border-color, #d2c8be);
                transition: all 0.2s ease;
            }
            .conjugate-row.correct-row {
                border-color: #48bb78;
                background: #f0fff4;
            }
            .conjugate-row.wrong-row {
                border-color: #f56565;
                background: #fff5f5;
            }
            .conj-label {
                min-width: 100px;
                font-weight: 600;
                color: var(--sage, #416b49);
                font-size: 0.95rem;
                text-align: right;
            }
            .conj-input {
                flex: 1;
                padding: 0.5rem 0.85rem;
                border-radius: 8px;
                border: 1.5px solid var(--border-color, #ccc);
                font-size: 1rem;
                font-family: var(--font-sans, inherit);
                background: var(--cosy-color-surface, #ffffff);
            }
            .conj-input:focus-visible {
                outline: 3px solid var(--cosy-focus-ring, #087A80);
                outline-offset: 1px;
            }
            .conj-input:focus {
                border-color: var(--sage, #416b49);
                box-shadow: 0 0 0 2px rgba(65, 107, 73, 0.2);
            }
            .conj-feedback-text {
                min-width: 120px;
                text-align: left;
            }
        `;
        document.head.appendChild(style);
    }

    getRightTextForItem(batchItem) {
        const data = batchItem.entry || batchItem.data || batchItem;
        if (data.past_participle) {
            return data.past_participle;
        } else if (data.prepositions && data.prepositions.length > 0 && data.prepositions[0] !== 'none') {
            return data.prepositions[0];
        } else if (data.definition) {
            return data.definition;
        } else if (data.answer) {
            return data.answer;
        }
        return 'direct';
    }

    renderMatchQuestion(item, format, container) {
        // Collect candidate items from currentSession starting at currentIndex with unique rightText values
        const batchItems = [];
        const batchIndices = [];
        const seenRights = new Set();

        for (let i = this.currentIndex; i < this.currentSession.length && batchItems.length < 5; i++) {
            const cand = this.currentSession[i];
            const rightVal = this.getRightTextForItem(cand);
            if (!seenRights.has(rightVal)) {
                seenRights.add(rightVal);
                batchItems.push(cand);
                batchIndices.push(i);
            }
        }

        // If not enough unique items were found in the remainder, fill from remaining items anyway
        if (batchItems.length < Math.min(3, this.currentSession.length - this.currentIndex)) {
            for (let i = this.currentIndex; i < this.currentSession.length && batchItems.length < 5; i++) {
                if (!batchIndices.includes(i)) {
                    batchItems.push(this.currentSession[i]);
                    batchIndices.push(i);
                }
            }
        }

        // Swap selected batch items to be contiguous in currentSession starting at currentIndex
        batchIndices.forEach((origIdx, k) => {
            const targetIdx = this.currentIndex + k;
            if (origIdx !== targetIdx) {
                const temp = this.currentSession[targetIdx];
                this.currentSession[targetIdx] = this.currentSession[origIdx];
                this.currentSession[origIdx] = temp;
            }
        });

        const pairs = batchItems.map((batchItem, idx) => {
            const data = batchItem.entry || batchItem.data || batchItem;
            let leftText = batchItem.key || data.base || '';
            const rightText = this.getRightTextForItem(batchItem);

            if (data.prepositions && data.prepositions.length > 0 && data.prepositions[0] !== 'none') {
                for (const p of data.prepositions) {
                    if (p === 'none') continue;
                    const reg = new RegExp(`\\s+${p.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}$`, 'i');
                    if (reg.test(leftText)) {
                        leftText = leftText.replace(reg, '');
                        break;
                    }
                }
                leftText = leftText.trim();
            }

            return {
                id: idx,
                item: batchItem,
                leftText,
                rightText
            };
        });

        const leftItems = [...pairs];
        const rightItems = cosyShuffle([...pairs]);

        this.activeQuestion = {
            item: pairs[0] ? pairs[0].item : item,
            format: 'match',
            batch: pairs,
            batchSize: pairs.length,
            selectedLeft: null,
            matchedCount: 0,
            totalPairs: pairs.length,
            timeoutId: null
        };

        const leftHtml = leftItems.map(p => `
            <button type="button" class="match-btn match-left" id="match-left-${p.id}" aria-pressed="false" onclick="appEngine.practice.handleMatchClick('left', ${p.id})">
                ${p.leftText}
            </button>
        `).join('');

        const rightHtml = rightItems.map(p => `
            <button type="button" class="match-btn match-right" id="match-right-${p.id}" onclick="appEngine.practice.handleMatchClick('right', ${p.id})">
                ${p.rightText}
            </button>
        `).join('');

        container.innerHTML = `
            <div class="question-header">
                <div class="meta-info">
                    <span class="badge type-badge">MATCHING</span>
                    <span class="progress-count">Matched <span id="match-score-count">0</span> of ${pairs.length} pairs</span>
                </div>
            </div>

            <div class="mc-prompt">
                <span class="prompt-badge mc-badge">🧩 Match Pair Items</span>
                <h3>Click a word on the left, then click its corresponding match on the right.</h3>
            </div>

            <div class="match-container" style="display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-top: 1rem;">
                <div class="match-col left-col" style="display: flex; flex-direction: column; gap: 0.5rem;">
                    ${leftHtml}
                </div>
                <div class="match-col right-col" style="display: flex; flex-direction: column; gap: 0.5rem;">
                    ${rightHtml}
                </div>
            </div>

            <div id="practice-feedback-box" role="status" aria-live="polite" class="inline-feedback-card" style="display: none; margin-top: 1rem;"></div>
            <button id="practice-next-btn" class="game-btn" style="display: none; margin-top: 1rem;" onclick="appEngine.practice.advanceMatchRound()">Continue ➔</button>
        `;

        this.injectMatchStyles();
    }

    injectMatchStyles() {
        if (document.getElementById('practice-match-styles')) return;
        const style = document.createElement('style');
        style.id = 'practice-match-styles';
        style.textContent = `
            .match-btn {
                padding: 0.8rem 1rem;
                font-size: 1rem;
                font-family: var(--font-sans, inherit);
                border: 2px solid var(--cosy-color-border, #d2c8be);
                border-radius: 12px;
                background: var(--cosy-color-surface, #ffffff);
                color: var(--cosy-color-ink, #2c2523);
                cursor: pointer;
                transition: all 0.2s ease;
                text-align: center;
            }
            .match-btn:hover:not(:disabled) {
                border-color: var(--sage, #416b49);
                background: rgba(65, 107, 73, 0.05);
            }
            .match-btn.selected {
                border-color: var(--sage, #416b49);
                background: rgba(65, 107, 73, 0.15);
                font-weight: bold;
            }
            .match-btn.matched {
                border-color: var(--cosy-semantic-success, #48bb78);
                background: var(--cosy-semantic-success-light, #f0fff4);
                color: var(--cosy-semantic-success, #276749);
                cursor: default;
                opacity: 0.7;
            }
            .match-btn.wrong-shake {
                border-color: var(--cosy-semantic-error, #f56565);
                background: var(--cosy-semantic-error-light, #fff5f5);
                color: var(--cosy-semantic-error, #9b2c2c);
            }
        `;
        document.head.appendChild(style);
    }

    handleMatchClick(col, pairId) {
        if (!this.activeQuestion || this.activeQuestion.format !== 'match') return;

        const q = this.activeQuestion;
        const btn = document.getElementById(`match-${col}-${pairId}`);
        if (!btn || btn.classList.contains('matched')) return;

        if (col === 'left') {
            if (q.timeoutId) {
                clearTimeout(q.timeoutId);
                q.timeoutId = null;
                document.querySelectorAll('.match-btn.wrong-shake').forEach(b => b.classList.remove('wrong-shake'));
            }

            if (q.selectedLeft !== null) {
                const oldBtn = document.getElementById(`match-left-${q.selectedLeft}`);
                if (oldBtn) { oldBtn.classList.remove('selected'); oldBtn.setAttribute('aria-pressed', 'false'); }
            }
            q.selectedLeft = pairId;
            btn.classList.add('selected'); btn.setAttribute('aria-pressed', 'true');
        } else if (col === 'right') {
            if (q.selectedLeft === null) {
                const feedbackBox = document.getElementById('practice-feedback-box');
                if (feedbackBox) {
                    feedbackBox.className = 'inline-feedback-card feedback-wrong';
                    feedbackBox.innerHTML = '<div class="feedback-title">👉 Select an item on the left first!</div>';
                    feedbackBox.style.display = 'block';
                }
                return;
            }

            if (q.timeoutId) {
                clearTimeout(q.timeoutId);
                q.timeoutId = null;
                document.querySelectorAll('.match-btn.wrong-shake').forEach(b => b.classList.remove('wrong-shake'));
            }

            const leftId = q.selectedLeft;
            const leftBtn = document.getElementById(`match-left-${leftId}`);

            const leftPair = q.batch.find(p => p.id === leftId);
            const rightPair = q.batch.find(p => p.id === pairId);

            const isMatch = (leftPair && rightPair && leftPair.rightText === rightPair.rightText);
            const item = leftPair ? leftPair.item : q.item;

            let type = item.type;
            let key = item.key;
            const entry = item.entry || item.data || item;
            let newProg = null;
            if (this.srsStore) {
                newProg = type ? this.srsStore.recordAnswer(type, key, isMatch, entry) : this.srsStore.recordAnswer(key, isMatch, null, entry);
            } else {
                newProg = { masteryLevel: 0 };
            }

            const feedbackBox = document.getElementById('practice-feedback-box');

            if (isMatch) {
                leftBtn.classList.remove('selected');
                leftBtn.setAttribute('aria-pressed', 'false');
                leftBtn.classList.add('matched');
                leftBtn.disabled = true;

                btn.classList.add('matched');
                btn.disabled = true;

                q.selectedLeft = null;
                q.matchedCount += 1;
                this.sessionScore += this.scorePerCorrect;
                this.sessionCorrectItems.push(item);

                const countEl = document.getElementById('match-score-count');
                if (countEl) countEl.textContent = String(q.matchedCount);

                if (feedbackBox) {
                    feedbackBox.className = 'inline-feedback-card feedback-correct';
                    feedbackBox.innerHTML = `<div class="feedback-title">✅ Correct Match! (${leftPair.leftText} ➔ ${leftPair.rightText})</div>`;
                    feedbackBox.style.display = 'block';
                }

                if (q.matchedCount >= q.totalPairs) {
                    const nextBtn = document.getElementById('practice-next-btn');
                    if (nextBtn) { nextBtn.style.display = 'block'; nextBtn.focus(); }
                }
            } else {
                leftBtn.classList.add('wrong-shake');
                btn.classList.add('wrong-shake');

                this.sessionWrongItems.push(item);

                if (feedbackBox) {
                    feedbackBox.className = 'inline-feedback-card feedback-wrong';
                    feedbackBox.innerHTML = '<div class="feedback-title">❌ Not a match! Try again.</div>';
                    feedbackBox.style.display = 'block';
                }

                q.timeoutId = setTimeout(() => {
                    leftBtn.classList.remove('wrong-shake', 'selected'); leftBtn.setAttribute('aria-pressed', 'false');
                    btn.classList.remove('wrong-shake');
                    q.selectedLeft = null;
                    q.timeoutId = null;
                }, 800);
            }
        }
    }

    advanceMatchRound() {
        if (!this.activeQuestion || this.activeQuestion.format !== 'match') return;
        const batchSize = this.activeQuestion.batchSize || this.activeQuestion.totalPairs || 1;
        this.currentIndex += batchSize;
        this.renderQuestion();
    }

    checkTypedAnswer() {
        const input = document.getElementById('type-answer-input');
        if (!input || !this.activeQuestion) return;

        const typed = input.value;
        const result = this.checkAnswer(typed);
        if (!result) return;

        const { isCorrect, expected, newProg, item } = result;
        const feedbackBox = document.getElementById('practice-feedback-box');
        const nextBtn = document.getElementById('practice-next-btn');

        const data = item.entry || item.data || item;

        if (feedbackBox) {
            feedbackBox.className = isCorrect ? 'inline-feedback-card feedback-correct' : 'inline-feedback-card feedback-wrong';
            feedbackBox.innerHTML = isCorrect
                ? `<div class="feedback-title">✅ Correct! (${expected === 'none' ? 'No Preposition' : expected})</div>
                   <div class="feedback-srs-info" style="margin: 0.25rem 0; font-weight: 600; font-size: 0.9rem;">⭐ Mastery: Level ${newProg.masteryLevel}/5</div>
                   ${data.grammar_rule ? `<div class="feedback-rule">📌 Rule: ${data.grammar_rule}</div>` : ''}`
                : `<div class="feedback-title">❌ Incorrect! Expected: <strong>${expected === 'none' ? 'No Preposition' : expected}</strong></div>
                   <div class="feedback-srs-info" style="margin: 0.25rem 0; font-weight: 600; font-size: 0.9rem;">⭐ Mastery: Level ${newProg.masteryLevel}/5</div>
                   ${data.grammar_rule ? `<div class="feedback-rule">📌 Rule: ${data.grammar_rule}</div>` : ''}
                   ${data.common_mistake ? `<div class="feedback-mistake">⚠️ Pitfall Fix: ${data.common_mistake}</div>` : ''}`;
            feedbackBox.style.display = 'block';
        }

        input.disabled = true;
        if (nextBtn) { nextBtn.style.display = 'block'; nextBtn.focus(); }
    }

    checkAnswer(userChoice, expectedOverride) {
        if (!this.activeQuestion) return null;

        const item = this.activeQuestion.item;
        const expected = expectedOverride !== undefined ? expectedOverride : this.activeQuestion.expected;

        let isCorrect = false;
        if (typeof userChoice === 'boolean') {
            isCorrect = userChoice;
        } else if (typeof this.activeQuestion.comparator === 'function') {
            isCorrect = this.activeQuestion.comparator(userChoice, expected);
        } else {
            isCorrect = PracticeEngine.normalizeAnswer(userChoice, expected);
        }

        let type = item.type;
        let key = item.key;
        const entry = item.entry || item.data || item;
        let newProg = null;

        if (this.srsStore) {
            if (type) {
                newProg = this.srsStore.recordAnswer(type, key, isCorrect, entry);
            } else {
                newProg = this.srsStore.recordAnswer(key, isCorrect, null, entry);
            }
        } else {
            newProg = { masteryLevel: 0, level: 0 };
        }

        const masteryLevel = newProg.masteryLevel ?? newProg.level ?? 0;

        if (isCorrect) {
            this.sessionScore += this.scorePerCorrect;
            this.sessionCorrectItems.push(item);
            if (masteryLevel >= 4) {
                this.masteredThisSession.push(item);
            }
        } else {
            this.sessionWrongItems.push(item);
        }

        if (typeof this.onAnswerChecked === 'function') {
            this.onAnswerChecked(isCorrect, userChoice, expected, newProg, this);
        }

        return { isCorrect, expected, newProg, item };
    }

    nextQuestion() {
        this.currentIndex += 1;
        this.renderQuestion();
    }

    /**
     * Spawns lightweight DOM particle confetti animation on victory or session completion.
     */
    launchVictoryConfetti() {
        if (typeof document === 'undefined') return;

        const colors = ['#416b49', '#e07a5f', '#f4a261', '#2a9d8f', '#e76f51', '#3a86ff'];
        const container = document.body;
        const particleCount = 28;

        for (let i = 0; i < particleCount; i++) {
            const p = document.createElement('div');
            const color = colors[Math.floor(Math.random() * colors.length)];
            const left = Math.random() * 100;
            const size = Math.floor(Math.random() * 8) + 6;
            const animDuration = (Math.random() * 1.5 + 1.2).toFixed(2);

            p.style.cssText = `
                position: fixed;
                top: -10px;
                left: ${left}vw;
                width: ${size}px;
                height: ${size * 1.4}px;
                background-color: ${color};
                border-radius: 2px;
                opacity: 0.9;
                pointer-events: none;
                z-index: 9999;
                transform: rotate(${Math.floor(Math.random() * 360)}deg);
                transition: transform ${animDuration}s cubic-bezier(0.25, 0.46, 0.45, 0.94), top ${animDuration}s cubic-bezier(0.25, 0.46, 0.45, 0.94), opacity ${animDuration}s ease-out;
            `;

            container.appendChild(p);

            setTimeout(() => {
                p.style.top = `${Math.random() * 40 + 60}vh`;
                p.style.transform = `translate(${Math.random() * 120 - 60}px, 0) rotate(${Math.floor(Math.random() * 720)}deg)`;
                p.style.opacity = '0';
            }, 30);

            setTimeout(() => {
                if (p.parentNode) p.parentNode.removeChild(p);
            }, parseFloat(animDuration) * 1000 + 100);
        }
    }

    finishSession() {
        if (this.srsStore) {
            this.srsStore.recordSessionCompletion();
        }

        this.launchVictoryConfetti();

        // Parallel best-effort Supabase user_scores sync (if user is authenticated in ecosystem)
        const totalItems = this.currentSession.length || 1;
        const correctItems = this.sessionCorrectItems.length || 0;
        const maxScore = totalItems * this.scorePerCorrect;
        const accuracy = Math.round((correctItems / totalItems) * 100);
        const toolName = (this.engine && this.engine.srsStore && this.engine.srsStore.prefix)
            ? this.engine.srsStore.prefix
            : (this.srsStore && this.srsStore.prefix ? this.srsStore.prefix : 'cosy-practice');

        if (window.COSYReferenceUtils && typeof window.COSYReferenceUtils.syncUserScore === 'function') {
            window.COSYReferenceUtils.syncUserScore(toolName, this.sessionScore, maxScore, accuracy);
        }

        if (typeof this.onSessionComplete === 'function') {
            this.onSessionComplete(this);
            return;
        }

        const container = this.getContainer();
        if (!container) return;

        const streakInfo = this.srsStore ? this.srsStore.getStreakInfo() : { streakDays: 0, todayCount: 0, goal: 10 };

        container.innerHTML = `
            <div class="session-summary-box">
                <span class="summary-icon">🎉</span>
                <h2 style="font-size: 1.17em;">${this.label('completeTitle', 'Practice Round Complete!')}</h2>
                <p>${this.label('completeText', 'Great job! You answered')} ${this.sessionCorrectItems.length} ${this.label('outOf', 'out of')} ${this.currentSession.length} ${this.label('correctly', 'correctly.')}</p>

                <div class="summary-stats-grid">
                    <div class="stat-box">
                        <span class="stat-num">${this.sessionScore}</span>
                        <span class="stat-lbl">${this.label('points', 'Points Earned')}</span>
                    </div>
                    <div class="stat-box">
                        <span class="stat-num">${this.masteredThisSession.length}</span>
                        <span class="stat-lbl">${this.label('mastered', 'Items Mastered')}</span>
                    </div>
                    <div class="stat-box">
                        <span class="stat-num">${streakInfo.streakDays}🔥</span>
                        <span class="stat-lbl">${this.label('streak', 'Daily Streak')}</span>
                    </div>
                </div>

                <div class="summary-actions">
                    <button class="game-btn secondary-btn" onclick="appEngine.practice.startSession('all', 'all', true)">
                        ${this.label('reviewWeak', '🔁 Review Weak Spots Now')}
                    </button>
                    <button class="game-btn" onclick="appEngine.exitPractice ? appEngine.exitPractice() : appEngine.setAppMode('practice')">
                        ${this.label('done', '✅ Done for Today')}
                    </button>
                </div>
            </div>
        `;
    }

    getStreakInfo() {
        return this.srsStore ? this.srsStore.getStreakInfo() : { streakDays: 0, todayCount: 0, goal: 10 };
    }
}

PracticeEngine.TENSE_NAMES = {
    'indicatif_present': 'Présent (Indicatif)',
    'indicatif_imparfait': 'Imparfait (Indicatif)',
    'pc': 'Passé composé',
    'indicatif_passe_compose': 'Passé composé',
    'indicatif_futur_simple': 'Futur simple',
    'conditionnel_present': 'Conditionnel présent',
    'subjonctif_present': 'Subjonctif présent',
    'pqp': 'Plus-que-parfait',
    'fut_ant': 'Futur antérieur',
    'cond_pass': 'Conditionnel passé',
    'subj_pass': 'Subjonctif passé',
    'pres': 'Present / Presente / Настоящее',
    'imp': 'Imperfect / Imperfetto / Παρατατικός',
    'fut': 'Future / Futuro / Будущее / Μέλλοντας',
    'cond': 'Conditional / Condizionale / Δυνητική',
    'subj': 'Subjunctive / Congiuntivo / Υποτακτική',
    'subj_imp': 'Congiuntivo imperfetto',
    'trap_pass': 'Trapassato prossimo',
    'pass_rem': 'Passato remoto / Preterite',
    'trap_rem': 'Trapassato remoto',
    'subj_trap': 'Congiuntivo trapassato',
    'past': 'Past / Прошедшее время',
    'aor': 'Aorist / Αόριστος',
    'perf': 'Perfect / Παρακείμενος',
    'pluperfect': 'Pluperfect / Υπερσυντέλικος',
    'future_perfect': 'Future Perfect / Συντελεσμένος Μέλλοντας',
    'impv': 'Imperative / Impératif / Повелительное',
    'part': 'Participle / Participe / Причастие'
};

(typeof window !== 'undefined' ? window : global).PracticeEngine = PracticeEngine;
if (typeof module !== 'undefined') {
    module.exports = PracticeEngine;
}
