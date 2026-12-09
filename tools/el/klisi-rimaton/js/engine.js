function foldGreek(value) {
    return typeof COSYGreekSearch !== 'undefined' ? COSYGreekSearch.fold(value) : String(value || '').toLowerCase();
}

class GreekConjugationEngine extends ConjugatorEngineBase {
    constructor() {
        super({ storeKey: 'cosy-el-klisi-rimaton' });
        this.emptyStateDefaults = null;
    }

    bindEvents() {
        super.bindEvents();
        this.captureEmptyState();

        const clearBtn = document.getElementById('clear-search-btn');
        const input = document.getElementById('verb-search-input');
        if (clearBtn && clearBtn.dataset.bound !== 'true') {
            clearBtn.dataset.bound = 'true';
            clearBtn.addEventListener('click', () => {
                if (input) {
                    input.value = '';
                    this.handleInput('');
                    input.focus();
                }
                this.resetDisplay();
            });
        }

        const ttsBtn = document.getElementById('speak-verb-btn');
        if (ttsBtn && ttsBtn.dataset.bound !== 'true') {
            ttsBtn.dataset.bound = 'true';
            ttsBtn.addEventListener('click', () => this.speakCurrentVerb());
        }
    }

    captureEmptyState() {
        const empty = document.getElementById('empty-state');
        if (!empty) return;
        const title = empty.querySelector('h3');
        const body = empty.querySelector('p');
        this.emptyStateDefaults = {
            title: title ? title.textContent : '',
            body: body ? body.innerHTML : ''
        };
    }

    restoreEmptyState() {
        const empty = document.getElementById('empty-state');
        if (!empty || !this.emptyStateDefaults) return;
        const title = empty.querySelector('h3');
        const body = empty.querySelector('p');
        if (title) title.textContent = this.emptyStateDefaults.title;
        if (body) body.innerHTML = this.emptyStateDefaults.body;
    }

    resetDisplay() {
        const result = document.getElementById('verb-result-container');
        const empty = document.getElementById('empty-state');
        if (result) result.style.display = 'none';
        if (empty) empty.style.display = this.isGameActive ? 'none' : 'block';
        this.restoreEmptyState();
    }

    showNotFound(term) {
        const result = document.getElementById('verb-result-container');
        const empty = document.getElementById('empty-state');
        if (result) result.style.display = 'none';
        if (empty) {
            empty.style.display = 'block';
            const title = empty.querySelector('h3');
            const body = empty.querySelector('p');
            if (title) title.textContent = `Δεν βρέθηκε ρήμα «${term}»`;
            if (body) body.textContent = 'Δοκιμάστε άλλη γραφή ή επιλέξτε ένα από τα προτεινόμενα ρήματα.';
        }
    }

    findVerbKey(query) {
        const target = foldGreek(query);
        return Object.keys(this.verbDb).find(key => foldGreek(key) === target) || null;
    }

    handleInput(query) {
        const clearBtn = document.getElementById('clear-search-btn');
        if (clearBtn) clearBtn.style.display = query ? 'block' : 'none';
        const box = document.getElementById('search-suggestions');
        const q = foldGreek(query);
        if (!box) return;
        if (!q) {
            box.style.display = 'none';
            return;
        }
        const matches = Object.keys(this.verbDb).filter(key => foldGreek(key).startsWith(q));
        if (matches.length === 0) {
            box.style.display = 'none';
            return;
        }
        box.innerHTML = matches.slice(0, 6).map(key => `
            <button type="button" class="suggestion-item" data-key="${COSYEscape.escapeHtml(key)}">
                <span><strong>${COSYEscape.escapeHtml(key)}</strong></span>
                <span>${COSYEscape.escapeHtml(this.verbDb[key].group || '')}</span>
            </button>
        `).join('');
        box.style.display = 'block';
    }

    speak(text) {
        if (!text || !('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'el-GR';
        utterance.rate = 0.9;
        window.speechSynthesis.speak(utterance);
    }

    speakCurrentVerb() {
        const title = document.getElementById('verb-infinitive');
        this.speak(title ? title.textContent.trim() : '');
    }

    handlePreset(params) {
        const preset = params.get('preset');
        if (preset === 'top10_present' || preset === 'top_present') {
            this.startTopVerbsPractice();
            return true;
        }
        return false;
    }

    startTopVerbsPractice() {
        if (!this.isGameActive) {
            this.toggleGameMode();
        }
        if (this.practice && window.COSYTopVerbs) {
            const pool = window.COSYTopVerbs.getTopVerbsPool('el', this.getPracticeDb());
            this.practice.startSession('all', 'all', false, { presetPool: pool });
        }
    }

    searchVerb(query) {
        const clearBtn = document.getElementById('clear-search-btn');
        if (clearBtn) clearBtn.style.display = query ? 'block' : 'none';
        const q = query.trim().toLowerCase();
        const box = document.getElementById('search-suggestions');
        if (box) box.style.display = 'none';
        const key = this.findVerbKey(q);
        if (key) {
            this.renderVerb(key, this.verbDb[key]);
        } else if (q) {
            this.showNotFound(q);
        }
    }

    formatColorCoded(form, isIrregular = false) {
        if (isIrregular) {
            return COSYEscape.escapeHtml(form);
        }
        const endings = ['ουμε', 'ετε', 'ουν', 'εις', 'ει', 'αμε', 'ατε', 'αν', 'ες', 'ει', 'ω', 'α'];
        let words = form.split(' ');
        let lastWord = words.pop();
        words = words.map(COSYEscape.escapeHtml);
        for (let end of endings) {
            if (lastWord.endsWith(end) && lastWord.length > end.length) {
                let stem = lastWord.slice(0, -end.length);
                words.push(`<span class="stem">${COSYEscape.escapeHtml(stem)}</span><span class="ending">${COSYEscape.escapeHtml(end)}</span>`);
                return words.join(' ');
            }
        }
        words.push(COSYEscape.escapeHtml(lastWord));
        return words.join(' ');
    }

    renderVerb(verb, data) {
        this.restoreEmptyState();
        for (const id of ['pres', 'imp', 'aor', 'fut', 'perf', 'subj', 'cond', 'impv', 'impv_imperfective', 'impv_perfective']) {
            const list = document.getElementById(`tense-${id}`);
            if (list) list.innerHTML = '';
        }
        document.getElementById('empty-state').style.display = 'none';
        document.getElementById('verb-result-container').style.display = 'block';
        document.getElementById('verb-infinitive').textContent = verb;
        document.getElementById('verb-group-badge').textContent = data.group;
        document.getElementById('verb-voice-badge').textContent = data.voice || '—';

        let levelBadge = document.getElementById('verb-cefr-badge');
        if (!levelBadge) {
            levelBadge = document.createElement('span');
            levelBadge.id = 'verb-cefr-badge';
            levelBadge.className = 'badge cefr-badge';
            const voiceBadge = document.getElementById('verb-voice-badge');
            if (voiceBadge) voiceBadge.insertAdjacentElement('afterend', levelBadge);
        }
        if (levelBadge) levelBadge.textContent = `Επίπεδο : ${data.level || 'A1'}`;

        document.getElementById('verb-definition').textContent = data.definition;
        if (window.COSYVerbFamilies) COSYVerbFamilies.render('el', verb, document.querySelector('#verb-result-container .lexical-box'), next => this.searchVerb(next));

        const usageBox = document.getElementById('usage-container');
        const usageHintEl = document.getElementById('verb-usage-hint');
        if (usageHintEl) {
            const usage = data.usage_hint || `${verb} + αιτιατική (άμεσο αντικείμενο)`;
            usageHintEl.textContent = usage;
            if (usageBox) usageBox.style.display = 'flex';
        }

        const ruleBox = document.getElementById('grammar-rule-container');
        const ruleTextEl = document.getElementById('grammar-rule-text');
        if (ruleTextEl && ruleBox) {
            if (data.grammar_rule) {
                ruleTextEl.textContent = data.grammar_rule;
                ruleBox.style.display = 'flex';
            } else {
                ruleBox.style.display = 'none';
            }
        }

        const antonymsBox = document.getElementById('antonyms-pills');
        if (data.antonyms && data.antonyms.length > 0) {
            document.getElementById('antonyms-container').style.display = 'flex';
            antonymsBox.innerHTML = data.antonyms.map(a => `<button class="antonym-pill" onclick="appEngine.searchVerb('${a}')">↔ ${a}</button>`).join('');
        } else document.getElementById('antonyms-container').style.display = 'none';
        this.renderVerbFamily(verb, data);

        const pronouns = ['εγώ', 'εσύ', 'αυτός/αυτή', 'εμείς', 'εσείς', 'αυτοί/αυτές'];
        const tenseIdList = ['pres', 'imp', 'aor', 'fut', 'perf', 'subj', 'cond', 'impv_imperfective', 'impv_perfective'];
        const impersonal = data.group === 'Απρόσωπο';

        for (let t of tenseIdList) {
            const list = document.getElementById(`tense-${t}`);
            if (list && data.tenses && data.tenses[t]) {
                const forms = impersonal && !t.startsWith('impv')
                    ? [...new Set(data.tenses[t])]
                    : data.tenses[t];
                const listPronouns = t.startsWith('impv') ? ['εσύ', 'εσείς'] : (impersonal ? [''] : pronouns);
                list.innerHTML = forms.map((f, i) => {
                    const cleanForm = f.replace(/^(εγώ|εσύ|αυτός\/αυτή|αυτός|αυτή|εμείς|εσείς|αυτοί\/αυτές|αυτοί|αυτές)\s+/i, '').trim();
                    return `<li><span class="pronoun">${listPronouns[i] || ''}</span> <span>${this.formatColorCoded(cleanForm, data.irregular)}</span></li>`;
                }).join('');
            }
            const cardId = t === 'impv_imperfective' ? 'card-impv-imp' : t === 'impv_perfective' ? 'card-impv-perf' : `card-${t}`;
            const card = document.getElementById(cardId);
            if (card && data.tenses && data.tenses[t]) {
                const visible = data.tenses[t].some(f => f && f !== '—');
                card.style.display = visible ? '' : 'none';
            }
        }
    }

    setPracticeMode(mode) {
        this.gamePracticeMode = mode;
        const cBtn = document.getElementById('mode-conj-btn');
        const gBtn = document.getElementById('mode-prep-btn');
        if (cBtn && gBtn) {
            cBtn.className = mode === 'conjugation' ? 'badge active-mode' : 'badge';
            gBtn.className = mode === 'preposition' ? 'badge active-mode' : 'badge';
        }
        this.nextGameQuestion();
    }

    nextGameQuestion() {
        if (this.gamePracticeMode === 'preposition') {
            this.nextPrepositionQuestion();
            return;
        }
        const answerInput = document.getElementById('game-answer-input');
        const mcGroup = document.getElementById('game-mc-options');
        if (answerInput) answerInput.parentElement.style.display = 'flex';
        if (mcGroup) mcGroup.style.display = 'none';
        const verbs = Object.keys(this.verbDb);
        const randomVerb = verbs[Math.floor(Math.random() * verbs.length)];
        const data = this.verbDb[randomVerb];
        const pronouns = ['εγώ', 'εσύ', 'αυτός/αυτή', 'εμείς', 'εσείς', 'αυτοί/αυτές'];
        const pIdx = Math.floor(Math.random() * 6);
        const presForms = data.tenses.pres || [];
        const rawTarget = presForms[pIdx] || 'γράφει';
        const target = rawTarget.replace(/^(εγώ|εσύ|αυτός\/αυτή|εμείς|εσείς|αυτοί\/αυτές)\s+/i, '').trim();

        this.currentQuestion = { verb: randomVerb, pronoun: pronouns[pIdx], expected: target };
        document.getElementById('game-verb-prompt').textContent = randomVerb;
        document.getElementById('game-pronoun-prompt').textContent = pronouns[pIdx];
        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
        const inp = document.getElementById('game-answer-input');
        inp.value = ''; inp.disabled = false; inp.focus();
    }

    sanitizeUsageHint(hint, verb) {
        if (!hint) return '';
        let clean = hint;

        clean = clean.replace(/\+\s*αιτιατική\s*\([^)]*\)/gi, '+ αιτιατική');

        if (verb) {
            const verbEscaped = verb.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
            clean = clean.replace(new RegExp(`^${verbEscaped}\\s+`, 'i'), '');
            clean = clean.replace(new RegExp(`\\b${verbEscaped}\\b`, 'gi'), '');
        }

        clean = clean.replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim();
        return clean || hint;
    }

    nextPrepositionQuestion() {
        const inputGroup = document.querySelector('.game-input-group');
        let mcGroup = document.getElementById('game-mc-options');
        if (inputGroup) inputGroup.style.display = 'none';
        if (!mcGroup) {
            mcGroup = document.createElement('div');
            mcGroup.id = 'game-mc-options';
            mcGroup.className = 'mc-options-grid';
            document.querySelector('.game-prompt-box').insertAdjacentElement('afterend', mcGroup);
        }
        mcGroup.style.display = 'grid';

        const verbsWithHints = Object.keys(this.verbDb).filter(k => this.verbDb[k].usage_hint);
        if (verbsWithHints.length === 0) return;

        const targetVerb = verbsWithHints[Math.floor(Math.random() * verbsWithHints.length)];
        const correctRawHint = this.verbDb[targetVerb].usage_hint;
        const correctHint = this.sanitizeUsageHint(correctRawHint, targetVerb);

        const allSanitizedHints = [];
        for (const v of verbsWithHints) {
            const sanitized = this.sanitizeUsageHint(this.verbDb[v].usage_hint, v);
            if (sanitized && sanitized !== correctHint && !allSanitizedHints.includes(sanitized)) {
                allSanitizedHints.push(sanitized);
            }
        }

        allSanitizedHints.sort(() => 0.5 - Math.random());
        const distractors = allSanitizedHints.slice(0, 3);
        const options = [correctHint, ...distractors].sort(() => 0.5 - Math.random());

        this.currentQuestion = { verb: targetVerb, expected: correctHint, isPreposition: true };

        document.getElementById('game-verb-prompt').textContent = targetVerb;
        document.getElementById('game-tense-badge').textContent = 'Προθέσεις & Σύνταξη';
        document.getElementById('game-pronoun-prompt').textContent = 'Επιλέξτε τη σωστή σύνταξη:';

        mcGroup.innerHTML = options.map(opt => `
            <button class="mc-option-btn" onclick="appEngine.checkPrepositionChoice('${opt.replace(/'/g, "\\'")}')">${opt}</button>
        `).join('');

        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-submit-btn').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
    }

    checkPrepositionChoice(selected) {
        if (!this.currentQuestion) return;
        const isCorrect = selected === this.currentQuestion.expected;
        const feedbackBox = document.getElementById('game-feedback-box');
        feedbackBox.style.display = 'block';

        if (isCorrect) {
            this.gameScore += 10; this.gameStreak += 1;
            feedbackBox.className = 'feedback-card correct';
            feedbackBox.innerHTML = `✅ Μπράβο! <strong>${this.currentQuestion.verb}</strong> ➔ ${selected} (+10 πόντοι).`;
        } else {
            this.gameStreak = 0;
            feedbackBox.className = 'feedback-card wrong';
            feedbackBox.innerHTML = `❌ Λάθος! Η σωστή απάντηση είναι: <strong>${this.currentQuestion.verb}</strong> ➔ <strong>${this.currentQuestion.expected}</strong>.`;
        }

        document.getElementById('game-score').textContent = this.gameScore;
        document.getElementById('game-streak').textContent = this.gameStreak;
        document.getElementById('game-next-btn').style.display = 'block';
    }

    checkGameAnswer() {
        if (!this.currentQuestion) return;
        const answer = document.getElementById('game-answer-input').value.trim().toLowerCase();
        const feedback = document.getElementById('game-feedback-box');
        feedback.style.display = 'block';
        if (answer === this.currentQuestion.expected.toLowerCase()) {
            this.gameScore += 10; this.gameStreak += 1;
            feedback.className = 'feedback-card correct';
            feedback.innerHTML = `✅ Μπράβο! <strong>${this.currentQuestion.pronoun} ${this.currentQuestion.expected}</strong> (+10 πόντοι).`;
        } else {
            this.gameStreak = 0;
            feedback.className = 'feedback-card wrong';
            feedback.innerHTML = `❌ Λάθος! Το σωστό είναι: <strong>${this.currentQuestion.pronoun} ${this.currentQuestion.expected}</strong>.`;
        }
        document.getElementById('game-score').textContent = this.gameScore;
        document.getElementById('game-streak').textContent = this.gameStreak;
        document.getElementById('game-next-btn').style.display = 'block';
    }
}

let appEngine;
document.addEventListener('DOMContentLoaded', () => { appEngine = new GreekConjugationEngine(); });
