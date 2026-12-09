class RussianConjugationEngine extends ConjugatorEngineBase {
    constructor() {
        super({ storeKey: 'cosy-ru-spryazhenie' });
    }

    searchVerb(query) {
        const q = query.trim().toLowerCase();
        const box = document.getElementById('search-suggestions');
        if (box) box.style.display = 'none';
        if (this.verbDb[q]) {
            this.renderVerb(q, this.verbDb[q]);
        } else if (q) {
            this.renderVerb(q, {
                group: 'не найден',
                pair: '—',
                level: '—',
                definition: `Глагол «${q}» отсутствует в базе. Проверьте написание или выберите вариант из подсказок.`,
                usage_hint: '',
                antonyms: [],
                tenses: {},
                irregular: false
            });
        }
    }

    formatColorCoded(form, isIrregular = false) {
        if (isIrregular) {
            return COSYEscape.escapeHtml(form);
        }
        const endings = ['ешь', 'ет', 'ем', 'ете', 'ют', 'ит', 'им', 'ите', 'ат', 'ят', 'ла', 'ло', 'ли', 'ю', 'у', 'л'];
        let words = form.split(' ');
        let lastWord = words.pop();
        words = words.map(COSYEscape.escapeHtml);
        for (let end of endings) {
            let clean = lastWord.replace(/[\u0300-\u036f]/g, "");
            if (clean.endsWith(end) && clean.length > end.length) {
                let stem = lastWord.slice(0, -end.length);
                let actualEnd = lastWord.slice(-end.length);
                words.push(`<span class="stem">${COSYEscape.escapeHtml(stem)}</span><span class="ending">${COSYEscape.escapeHtml(actualEnd)}</span>`);
                return words.join(' ');
            }
        }
        words.push(COSYEscape.escapeHtml(lastWord));
        return words.join(' ');
    }

    renderVerb(verb, data) {
        document.getElementById('empty-state').style.display = 'none';
        document.getElementById('verb-result-container').style.display = 'block';
        document.getElementById('verb-infinitive').textContent = verb;
        document.getElementById('verb-group-badge').textContent = data.group;
        document.getElementById('verb-aspect-badge').textContent = `Пара: ${data.pair || '—'}`;

        let levelBadge = document.getElementById('verb-cefr-badge');
        if (!levelBadge) {
            levelBadge = document.createElement('span');
            levelBadge.id = 'verb-cefr-badge';
            levelBadge.className = 'badge cefr-badge';
            document.getElementById('verb-aspect-badge').insertAdjacentElement('afterend', levelBadge);
        }
        levelBadge.textContent = `Уровень: ${data.level || 'A1'}`;
        document.getElementById('verb-definition').textContent = data.definition;

        const usageBox = document.getElementById('usage-container');
        const usageHintEl = document.getElementById('verb-usage-hint');
        if (usageHintEl && usageBox) {
            if (data.usage_hint) {
                usageHintEl.textContent = data.usage_hint;
                usageBox.style.display = 'flex';
            } else {
                usageBox.style.display = 'none';
            }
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

        const pronounsPres = ['я', 'ты', 'он/она́', 'мы', 'вы', 'они́'];
        const pronounsPast = ['он', 'она́', 'оно́', 'они́'];
        const showCard = (list, visible) => {
            if (!list) return;
            const card = list.closest('.tense-card');
            if (card) card.style.display = visible ? '' : 'none';
        };
        const stripPronoun = (f, re) => f.replace(re, '').trim();

        const listPres = document.getElementById('tense-pres');
        const pres = data.tenses.pres || [];
        if (listPres) {
            if (pres.length) {
                listPres.innerHTML = pres.map((f, i) => {
                    const cleanForm = stripPronoun(f, /^(я|ты|он\/она́|он|она|мы|вы|они́|они)\s+/i);
                    return `<li><span class="pronoun">${pronounsPres[i] || ''}</span> <span>${this.formatColorCoded(cleanForm, data.irregular)}</span></li>`;
                }).join('');
            } else listPres.innerHTML = '';
            showCard(listPres, pres.length > 0);
        }

        const listPast = document.getElementById('tense-past');
        const past = data.tenses.past || [];
        if (listPast) {
            if (past.length) {
                listPast.innerHTML = past.map((f, i) => {
                    const cleanForm = stripPronoun(f, /^(он|она́|она|оно́|оно|они́|они)\s+/i);
                    return `<li><span class="pronoun">${pronounsPast[i] || ''}</span> <span>${this.formatColorCoded(cleanForm, data.irregular)}</span></li>`;
                }).join('');
            } else listPast.innerHTML = '';
            showCard(listPast, past.length > 0);
        }

        const listFut = document.getElementById('tense-fut');
        const fut = data.tenses.fut || [];
        if (listFut) {
            if (fut.length) {
                listFut.innerHTML = fut.map((f, i) => {
                    const cleanForm = stripPronoun(f, /^(я|ты|он\/она́|он|она|мы|вы|они́|они)\s+/i);
                    return `<li><span class="pronoun">${pronounsPres[i] || ''}</span> <span>${COSYEscape.escapeHtml(cleanForm)}</span></li>`;
                }).join('');
            } else listFut.innerHTML = '';
            showCard(listFut, fut.length > 0);
        }

        const listCond = document.getElementById('tense-cond');
        const cond = data.tenses.cond || [];
        if (listCond) {
            if (cond.length) {
                listCond.innerHTML = cond.map((f, i) => {
                    const cleanForm = stripPronoun(f, /^(я|ты|он\/она́|он|она|мы|вы|они́|они)\s+/i);
                    return `<li><span class="pronoun">${pronounsPres[i] || ''}</span> <span>${COSYEscape.escapeHtml(cleanForm)}</span></li>`;
                }).join('');
            } else listCond.innerHTML = '';
            showCard(listCond, cond.length > 0);
        }

        const listImpv = document.getElementById('tense-impv');
        const impv = data.tenses.impv || [];
        if (listImpv) {
            listImpv.innerHTML = impv.map((f, i) => `
                <li><span class="pronoun">${i === 0 ? '(ты)' : '(вы)'}</span> <span>${COSYEscape.escapeHtml(f)}</span></li>
            `).join('');
            showCard(listImpv, impv.length > 0);
        }

        const listPart = document.getElementById('tense-part');
        const part = data.tenses.part || [];
        const ger = data.tenses.ger || [];
        const partItems = [];
        if (part[0]) partItems.push(['наст. прич.', part[0]]);
        if (part[1]) partItems.push(['прош. прич.', part[1]]);
        if (ger[0]) partItems.push(['деепр. наст.', ger[0]]);
        if (ger[1]) partItems.push(['деепр. прош.', ger[1]]);
        if (listPart) {
            listPart.innerHTML = partItems.map(([label, form]) => `
                <li><span class="pronoun">${label}</span> <span>${COSYEscape.escapeHtml(form)}</span></li>
            `).join('');
            showCard(listPart, partItems.length > 0);
        }
    }

    setPracticeMode(mode) {
        this.gamePracticeMode = mode;
        const cBtn = document.getElementById('mode-conj-btn');
        const iBtn = document.getElementById('mode-irregular-btn');
        const gBtn = document.getElementById('mode-gov-btn');
        if (cBtn && gBtn) {
            cBtn.className = mode === 'conjugation' ? 'badge active-mode' : 'badge';
            gBtn.className = mode === 'government' ? 'badge active-mode' : 'badge';
        }
        if (iBtn) iBtn.className = mode === 'irregular' ? 'badge active-mode' : 'badge';
        this.nextGameQuestion();
    }

    nextGameQuestion() {
        if (this.gamePracticeMode === 'irregular') {
            this.nextIrregularQuestion();
            return;
        }
        if (this.gamePracticeMode === 'government') {
            this.nextGovernmentQuestion();
            return;
        }
        const inputGroup = document.querySelector('.game-input-group');
        const mcGroup = document.getElementById('game-mc-options');
        if (inputGroup) inputGroup.style.display = 'flex';
        if (mcGroup) mcGroup.style.display = 'none';
        const verbs = Object.keys(this.verbDb).filter(v => {
            const t = this.verbDb[v].tenses;
            return t && Array.isArray(t.pres) && t.pres.length > 0;
        });
        if (verbs.length === 0) return;
        const randomVerb = verbs[Math.floor(Math.random() * verbs.length)];
        const data = this.verbDb[randomVerb];
        const pronouns = ['я', 'ты', 'он/она', 'мы', 'вы', 'они'];
        const pIdx = Math.floor(Math.random() * 6);
        const presForms = data.tenses.pres || [];
        const rawTarget = presForms[pIdx];
        if (!rawTarget) return;
        const target = rawTarget.replace(/[\u0300-\u036f]/g, "").replace(/^(я|ты|он\/она́|мы|вы|они́)\s+/i, '').trim();

        this.currentQuestion = { verb: randomVerb, pronoun: pronouns[pIdx], expected: target };
        document.getElementById('game-verb-prompt').textContent = randomVerb;
        document.getElementById('game-pronoun-prompt').textContent = pronouns[pIdx];
        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
        const inp = document.getElementById('game-answer-input');
        inp.value = ''; inp.disabled = false; inp.focus();
    }

    nextIrregularQuestion() {
        const inputGroup = document.querySelector('.game-input-group');
        const mcGroup = document.getElementById('game-mc-options');
        if (inputGroup) inputGroup.style.display = 'flex';
        if (mcGroup) mcGroup.style.display = 'none';

        const verbs = Object.keys(this.verbDb).filter(verb => this.verbDb[verb].irregular === true);
        if (verbs.length === 0) return;

        const verb = verbs[Math.floor(Math.random() * verbs.length)];
        const data = this.verbDb[verb];
        const tenseKeys = ['pres', 'past'].filter(k => Array.isArray(data.tenses[k]) && data.tenses[k].length > 0);
        if (tenseKeys.length === 0) return;
        const tenseKey = tenseKeys[Math.floor(Math.random() * tenseKeys.length)];
        const forms = data.tenses[tenseKey] || [];
        const pIdx = Math.floor(Math.random() * forms.length);
        const pronouns = tenseKey === 'past' ? ['он', 'она', 'оно', 'они'] : ['я', 'ты', 'он/она', 'мы', 'вы', 'они'];
        const target = (forms[pIdx] || '')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/^(я|ты|он\/она́|он|она́|она|оно́|оно|мы|вы|они́|они)\s+/i, '')
            .trim();

        this.currentQuestion = { verb, pronoun: pronouns[pIdx] || 'они', expected: target };
        document.getElementById('game-verb-prompt').textContent = verb;
        document.getElementById('game-tense-badge').textContent = tenseKey === 'pres' ? 'Настоящее время' : 'Прошедшее время';
        document.getElementById('game-pronoun-prompt').textContent = `${this.irregularFamily(data)} · ${this.currentQuestion.pronoun}`;
        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
        const input = document.getElementById('game-answer-input');
        input.value = ''; input.disabled = false; input.focus();
    }

    irregularFamily(data) {
        if (data.group === 'разносклоняемое') return `Разносклоняемый · вид: ${data.pair || '—'}`;
        if (data.group === 'разноспрягаемое') return `Разноспрягаемый · вид: ${data.pair || '—'}`;
        if (data.group === 'особое спряжение') return `Особое спряжение · вид: ${data.pair || '—'}`;
        return `Иррегулярный глагол · вид: ${data.pair || '—'}`;
    }

    sanitizeUsageHint(hint, verb) {
        if (!hint) return '';
        let clean = hint;

        if (verb) {
            const verbEscaped = verb.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
            clean = clean.replace(new RegExp(`^${verbEscaped}\\s+`, 'i'), '');
            clean = clean.replace(new RegExp(`\\b${verbEscaped}\\b`, 'gi'), '');
        }

        clean = clean.replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim();
        return clean || hint;
    }

    nextGovernmentQuestion() {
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

        this.currentQuestion = { verb: targetVerb, expected: correctHint, isGovernment: true };

        document.getElementById('game-verb-prompt').textContent = targetVerb;
        document.getElementById('game-tense-badge').textContent = 'Управление & Предлоги';
        document.getElementById('game-pronoun-prompt').textContent = 'Выберите верный вариант:';

        mcGroup.innerHTML = options.map(opt => `
            <button class="mc-option-btn" onclick="appEngine.checkGovernmentChoice('${opt.replace(/'/g, "\\'")}')">${opt}</button>
        `).join('');

        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
    }

    checkGovernmentChoice(selected) {
        if (!this.currentQuestion) return;
        const isCorrect = selected === this.currentQuestion.expected;
        const feedback = document.getElementById('game-feedback-box');
        feedback.style.display = 'block';

        if (isCorrect) {
            this.gameScore += 10; this.gameStreak += 1;
            feedback.className = 'feedback-card correct';
            feedback.innerHTML = `✅ Отлично! <strong>${this.currentQuestion.verb}</strong> ➔ ${selected} (+10 очков).`;
        } else {
            this.gameStreak = 0;
            feedback.className = 'feedback-card wrong';
            feedback.innerHTML = `❌ Ошибка! Правильно: <strong>${this.currentQuestion.verb}</strong> ➔ <strong>${this.currentQuestion.expected}</strong>.`;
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
            feedback.innerHTML = `✅ Отлично! <strong>${this.currentQuestion.pronoun} ${this.currentQuestion.expected}</strong> (+10 очков).`;
        } else {
            this.gameStreak = 0;
            feedback.className = 'feedback-card wrong';
            feedback.innerHTML = `❌ Ошибка! Правильно: <strong>${this.currentQuestion.pronoun} ${this.currentQuestion.expected}</strong>.`;
        }
        document.getElementById('game-score').textContent = this.gameScore;
        document.getElementById('game-streak').textContent = this.gameStreak;
        document.getElementById('game-next-btn').style.display = 'block';
    }
}

let appEngine;
document.addEventListener('DOMContentLoaded', () => { appEngine = new RussianConjugationEngine(); });
