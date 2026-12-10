class RussianGenderCasesEngine {
    constructor() {
        this.nounDb = {};
        this.isGameActive = false;
        this.gameScore = 0;
        this.gameStreak = 0;
        this.currentQuestion = null;
        this.gamePracticeMode = 'gender';
        this.gameAnswered = false;
        this.gameQuestionNumber = 0;
        this.gameAnsweredCount = 0;
        this.gameCorrectCount = 0;
        this.lastNoun = null;
        this.nounFilters = { declension: 'all', regularity: 'all' };
        this.srsStore = typeof SpacedRepetitionStore !== 'undefined' ? new SpacedRepetitionStore('cosy-ru-rod-padezhi') : null;
        this.init();
    }

    async init() {
        try {
            const res = await fetch('data/nouns.json');
            this.nounDb = await res.json();
            this.bindEvents();
            this.bindGameFilters();
        } catch (e) { console.error(e); }
    }

    bindGameFilters() {
        const bind = (id, key) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.value = this.nounFilters[key];
            el.addEventListener('change', () => {
                this.nounFilters[key] = el.value;
                if (this.isGameActive) this.nextGameQuestion();
            });
        };
        bind('noun-declension-filter', 'declension');
        bind('noun-regularity-filter', 'regularity');
    }

    filteredNounKeys(requireGender = false) {
        return Object.keys(this.nounDb).filter((noun) => {
            const data = this.nounDb[noun];
            if (requireGender && !['Мужской', 'Женский', 'Средний'].includes(data.gender)) return false;
            if (this.nounFilters.declension !== 'all' && data.declension !== this.nounFilters.declension) return false;
            if (this.nounFilters.regularity === 'regular' && !data.regular) return false;
            if (this.nounFilters.regularity === 'irregular' && data.regular) return false;
            return true;
        });
    }

    showFilterEmpty() {
        this.currentQuestion = null;
        const prompt = document.getElementById('game-noun-prompt');
        if (prompt) prompt.textContent = 'Нет слов в выбранной группе';
        const choiceGroup = document.querySelector('.game-choice-group');
        if (choiceGroup) choiceGroup.style.display = 'none';
        const mcGroup = document.getElementById('game-mc-options');
        if (mcGroup) mcGroup.style.display = 'none';
        const feedback = document.getElementById('game-feedback-box');
        if (feedback) {
            feedback.style.display = 'block';
            feedback.className = 'feedback-card';
            feedback.innerHTML = 'Выберите другую группу или снимите фильтр.';
        }
        const next = document.getElementById('game-next-btn');
        if (next) next.style.display = 'none';
    }

    bindEvents() {
        const input = document.getElementById('noun-search-input');
        if (input) {
            input.addEventListener('input', (e) => this.handleInput(e.target.value));
            input.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.searchNoun(input.value); });
        }
        document.addEventListener('keydown', (event) => this.handleGameKey(event));
    }

    handleGameKey(event) {
        if (!this.isGameActive || event.target.matches('input, select, textarea')) return;
        if (event.key === 'Enter' && this.gameAnswered) {
            event.preventDefault();
            this.nextGameQuestion();
            return;
        }
        if (this.gameAnswered) return;
        const options = [...document.querySelectorAll('#game-mc-options .mc-option-btn, .game-choice-group .choice-btn')]
            .filter((button) => button.offsetParent !== null);
        const index = Number(event.key) - 1;
        if (Number.isInteger(index) && index >= 0 && index < options.length) {
            event.preventDefault();
            options[index].click();
        }
    }

    handleInput(query) {
        const norm = (value, foldYo = true) => {
            const text = value.trim().toLowerCase().replace(/[\u0300-\u036f]/g, '');
            return foldYo ? text.replace(/ё/g, 'е') : text;
        };
        const foldYo = !norm(query, false).includes('ё');
        const q = norm(query, foldYo);
        const box = document.getElementById('search-suggestions');
        if (!q) { box.innerHTML = ''; box.style.display = 'none'; return; }
        const keys = Object.keys(this.nounDb);
        const match = (value) => {
            const text = norm(value, foldYo);
            return text.startsWith(q) || (!foldYo && text.includes(q));
        };
        const baseMatches = keys.filter(match);
        const formMatches = baseMatches.length ? [] : keys.filter((n) => {
            const data = this.nounDb[n];
            return Object.values(data.cases || {}).some((form) => match(String(form)));
        });
        const matches = [...new Set([...baseMatches, ...formMatches])];
        if (matches.length > 0) {
            box.innerHTML = matches.map(n => `
                <button type="button" class="suggestion-item" data-key="${String(n).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')}" onclick="appEngine.searchNoun(this.dataset.key)">
                    <span><strong>${n}</strong></span>
                    <span>${this.genderFeedback(this.nounDb[n].gender).replace(/\.$/, '')}</span>
                </button>
            `).join('');
            box.style.display = 'block';
        } else { box.innerHTML = ''; box.style.display = 'none'; }
    }

    searchNoun(query) {
        const norm = (value, foldYo = true) => {
            const text = value.trim().toLowerCase().replace(/[\u0300-\u036f]/g, '');
            return foldYo ? text.replace(/ё/g, 'е') : text;
        };
        const foldYo = !norm(query, false).includes('ё');
        const q = norm(query, foldYo);
        document.getElementById('search-suggestions').style.display = 'none';
        const keys = Object.keys(this.nounDb);
        const key = keys.find((n) => norm(n, foldYo) === q)
            || keys.find((n) => Object.values(this.nounDb[n].cases || {}).some((form) => norm(String(form), foldYo) === q))
            || keys.find((n) => norm(n, foldYo).startsWith(q));
        if (key) {
            this.renderNoun(key, this.nounDb[key]);
        } else if (q) {
            this.renderNoun(q, {
                gender: '—',
                animacy: '—',
                level: '—',
                definition: `Существительное «${q}» отсутствует в базе. Проверьте написание или выберите вариант из подсказок.`,
                antonyms: [],
                cases: {},
                declension: '—',
                group: '—',
                pattern: '—',
                regular: false,
                irregular: false,
                notFound: true
            });
        }
    }

    formatColorCoded(word, isIrregular = false) {
        if (isIrregular) {
            return word;
        }
        const endings = ['ами', 'ях', 'ах', 'ов', 'ев', 'ом', 'ем', 'ой', 'ей', 'ам', 'ям', 'а', 'я', 'у', 'ю', 'ы', 'и', 'е', 'о'];
        let clean = word.replace(/[\u0300-\u036f]/g, "");
        for (let end of endings) {
            if (clean.endsWith(end) && clean.length > end.length) {
                let stem = word.slice(0, -end.length);
                let actualEnd = word.slice(-end.length);
                return `<span class="stem">${stem}</span><span class="ending">${actualEnd}</span>`;
            }
        }
        return `<span class="stem">${word}</span>`;
    }

    renderNoun(noun, data) {
        document.getElementById('empty-state').style.display = 'none';
        document.getElementById('noun-result-container').style.display = 'block';
        const titleForm = data.cases?.nom_sing && data.cases.nom_sing !== '—'
            ? data.cases.nom_sing
            : (data.cases?.nom_plur || noun);
        document.getElementById('noun-title').textContent = titleForm;
        const nounSpeak = document.getElementById('noun-speak-btn');
        if (nounSpeak) nounSpeak.dataset.speak = titleForm;

        const badge = document.getElementById('gender-badge');
        const genderLabels = {
            'Мужской': 'Мужской род (Он)',
            'Женский': 'Женский род (Она)',
            'Средний': 'Средний род (Оно)',
            'Не имеет': 'Род не определяется',
            'Мужской / Женский': 'Общий род (Он/Она)',
            'Мужской (Мн.ч.)': 'Мужской род (только мн. ч.)'
        };
        badge.textContent = data.notFound ? '—' : (genderLabels[data.gender] || `${data.gender} род`);
        badge.className = `badge ${data.gender === 'Мужской' ? 'gender-masc' : (data.gender === 'Женский' ? 'gender-fem' : 'gender-neut')}`;
        document.getElementById('animacy-badge').textContent = data.animacy;
        const declBadge = document.getElementById('declension-badge');
        if (declBadge) declBadge.textContent = data.notFound ? '—' : (data.group || '—');
        const regBadge = document.getElementById('regularity-badge');
        if (regBadge) {
            regBadge.textContent = data.notFound ? '—' : (data.regular ? 'Правильное' : 'Неправильное');
            regBadge.className = `badge ${data.regular ? 'regular-badge' : 'irregular-badge'}`;
        }
        const patternBadge = document.getElementById('gender-pattern-badge');
        if (patternBadge) patternBadge.textContent = data.notFound ? '—' : this.getEndingClass(noun, data).label;

        let levelBadge = document.getElementById('noun-cefr-badge');
        if (!levelBadge) {
            levelBadge = document.createElement('span');
            levelBadge.id = 'noun-cefr-badge';
            levelBadge.className = 'badge cefr-badge';
            const animacyBadge = document.getElementById('animacy-badge');
            if (animacyBadge) animacyBadge.insertAdjacentElement('afterend', levelBadge);
        }
        if (levelBadge) levelBadge.textContent = data.notFound ? '—' : `Уровень: ${data.level || 'A1'}`;

        document.getElementById('noun-definition').textContent = data.definition;

        const casesCaption = document.getElementById('cases-caption');
        const casesTable = document.querySelector('.cases-table');
        if (casesCaption) {
            if (data.notFound) casesCaption.textContent = 'Формы не найдены.';
            else if (data.singularOnly) casesCaption.textContent = 'Падежные окончания существительного в единственном числе';
            else if (data.pluralOnly) casesCaption.textContent = 'Падежные окончания существительного во множественном числе';
            else casesCaption.textContent = 'Падежные окончания существительного в единственном и множественном числе';
        }
        if (casesTable) casesTable.style.display = data.notFound ? 'none' : '';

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
            const norm = (value) => value.trim().toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/ё/g, 'е');
            antonymsBox.innerHTML = data.antonyms.map((a) => {
                const exists = Object.keys(this.nounDb).some((n) => norm(n) === norm(a));
                return exists
                    ? `<button class="antonym-pill" onclick="appEngine.searchNoun('${a}')">↔ ${a}</button>`
                    : `<span class="antonym-pill">↔ ${a}</span>`;
            }).join('');
        } else document.getElementById('antonyms-container').style.display = 'none';

        const caseMeta = [
            { sing: 'nom_sing', plur: 'nom_plur', legacy: 'nom', name: 'Именительный', q: 'Кто? Что?' },
            { sing: 'gen_sing', plur: 'gen_plur', legacy: 'gen', name: 'Родительный', q: 'Кого? Чего?' },
            { sing: 'dat_sing', plur: 'dat_plur', legacy: 'dat', name: 'Дательный', q: 'Кому? Чему?' },
            { sing: 'acc_sing', plur: 'acc_plur', legacy: 'acc', name: 'Винительный', q: 'Кого? Что?' },
            { sing: 'ins_sing', plur: 'ins_plur', legacy: 'inst', name: 'Творительный', q: 'Кем? Чем?' },
            { sing: 'pre_sing', plur: 'pre_plur', legacy: 'prep', name: 'Предложный', q: 'О ком? О чём?' }
        ];

        const tbody = document.getElementById('cases-table-body');
        tbody.innerHTML = caseMeta.map(c => {
            let singVal = data.cases[c.sing] || (data.cases[c.legacy] ? data.cases[c.legacy][0] : '-');
            let plurVal = data.cases[c.plur] || (data.cases[c.legacy] ? data.cases[c.legacy][1] : '-');
            return `
            <tr>
                <td><strong>${c.name}</strong></td>
                <td style="color: var(--ink-muted);">${c.q}</td>
                <td>${this.formatColorCoded(singVal, data.irregular)}</td>
                <td>${this.formatColorCoded(plurVal, data.irregular)}</td>
            </tr>
        `;
        }).join('');
    }

    setPracticeMode(mode) {
        this.gamePracticeMode = mode;
        this.nextGameQuestion();
    }

    toggleGameMode() {
        this.isGameActive = !this.isGameActive;
        document.getElementById('game-container').style.display = this.isGameActive ? 'block' : 'none';
        document.getElementById('search-section-container').style.display = this.isGameActive ? 'none' : 'block';
        document.getElementById('noun-result-container').style.display = 'none';
        document.getElementById('empty-state').style.display = this.isGameActive ? 'none' : 'block';
        if (this.isGameActive) {
            this.resetGameSession();
            this.nextGameQuestion();
        }
    }

    resetGameSession() {
        this.gameScore = 0;
        this.gameStreak = 0;
        this.gameQuestionNumber = 0;
        this.gameAnsweredCount = 0;
        this.gameCorrectCount = 0;
        this.lastNoun = null;
        this.gameAnswered = false;
        this.updateGameStats();
    }

    setModeUi(mode) {
        const titles = {
            gender: '🎮 Тренажёр рода',
            ending: '🎮 Тренажёр окончаний',
            cases: '🎮 Тренажёр падежей'
        };
        const help = {
            gender: 'Выберите род существительного. После ответа появится объяснение.',
            ending: 'Определите класс окончания и род. Ошибиться не страшно — объяснение поможет запомнить.',
            cases: 'Выберите правильную падежную форму. Обратите внимание на число и вопрос.'
        };
        const title = document.getElementById('game-title');
        const helpEl = document.getElementById('game-help');
        const keyboardHint = document.getElementById('game-keyboard-hint');
        if (title) title.textContent = titles[mode] || titles.gender;
        if (helpEl) helpEl.textContent = help[mode] || help.gender;
        if (keyboardHint) {
            const keys = mode === 'ending' ? '1–6' : (mode === 'cases' ? '1–4' : '1–3');
            keyboardHint.textContent = `Клавиши ${keys} выбирают ответ, «Ввод» открывает следующий вопрос.`;
        }
        const active = {
            gender: document.getElementById('mode-gender-btn'),
            ending: document.getElementById('mode-ending-btn'),
            cases: document.getElementById('mode-cases-btn')
        };
        Object.entries(active).forEach(([key, button]) => {
            if (!button) return;
            button.className = key === mode ? 'badge active-mode' : 'badge';
        });
    }

    updateGameStats() {
        const progress = document.getElementById('game-progress');
        const correct = document.getElementById('game-correct');
        const answered = document.getElementById('game-answered');
        const accuracy = document.getElementById('game-accuracy');
        if (progress) progress.textContent = Math.max(1, this.gameQuestionNumber);
        if (correct) correct.textContent = this.gameCorrectCount;
        if (answered) answered.textContent = this.gameAnsweredCount;
        if (accuracy) accuracy.textContent = this.gameAnsweredCount
            ? `${Math.round((this.gameCorrectCount / this.gameAnsweredCount) * 100)}%`
            : '—';
        const score = document.getElementById('game-score');
        const streak = document.getElementById('game-streak');
        if (score) score.textContent = this.gameScore;
        if (streak) streak.textContent = this.gameStreak;
    }

    pickNoun(nouns) {
        const pool = nouns.length > 1 && this.lastNoun ? nouns.filter((noun) => noun !== this.lastNoun) : nouns;
        const noun = pool[Math.floor(Math.random() * pool.length)];
        this.lastNoun = noun;
        return noun;
    }

    clearOptions() {
        document.querySelectorAll('#game-mc-options .mc-option-btn, .game-choice-group .choice-btn').forEach((button) => {
            button.disabled = false;
            button.classList.remove('is-correct', 'is-wrong');
            button.removeAttribute('aria-pressed');
        });
    }

    markOptions(selected, expected) {
        document.querySelectorAll('#game-mc-options .mc-option-btn, .game-choice-group .choice-btn').forEach((button) => {
            const choice = button.dataset.choice;
            if (choice === expected) button.classList.add('is-correct');
            if (choice === selected && selected !== expected) button.classList.add('is-wrong');
            button.disabled = true;
        });
    }

    ensureMcGroup() {
        let mcGroup = document.getElementById('game-mc-options');
        if (!mcGroup) {
            mcGroup = document.createElement('div');
            mcGroup.id = 'game-mc-options';
            mcGroup.className = 'mc-options-grid';
            document.querySelector('.game-prompt-box').insertAdjacentElement('afterend', mcGroup);
        }
        mcGroup.style.display = 'grid';
        return mcGroup;
    }

    showFeedback(isCorrect, html) {
        this.gameAnswered = true;
        this.gameAnsweredCount += 1;
        if (isCorrect) {
            this.gameScore += 10;
            this.gameStreak += 1;
            this.gameCorrectCount += 1;
        } else {
            this.gameStreak = 0;
        }
        const feedback = document.getElementById('game-feedback-box');
        if (feedback) {
            feedback.style.display = 'block';
            feedback.className = `feedback-card ${isCorrect ? 'correct' : 'wrong'}`;
            feedback.innerHTML = html;
        }
        this.updateGameStats();
        const next = document.getElementById('game-next-btn');
        if (next) {
            next.style.display = 'block';
            next.focus();
        }
    }

    regularityOf(data) {
        return data.regularity || (data.irregular ? 'irregular' : 'regular');
    }

    filteredNouns() {
        const all = Object.keys(this.nounDb);
        if (this.regularityFilter === 'all') return all;
        return all.filter((n) => this.regularityOf(this.nounDb[n]) === this.regularityFilter);
    }

    setRegularityFilter(value) {
        this.regularityFilter = value;
        const ids = { all: 'regularity-all-btn', regular: 'regularity-regular-btn', irregular: 'regularity-irregular-btn' };
        for (const [filter, id] of Object.entries(ids)) {
            const btn = document.getElementById(id);
            if (btn) btn.className = filter === value ? 'badge active-mode' : 'badge';
        }
        if (this.isGameActive) this.nextGameQuestion();
    }

    nextGameQuestion() {
        this.gameAnswered = false;
        this.gameQuestionNumber += 1;
        this.clearOptions();
        this.setModeUi(this.gamePracticeMode);
        const feedback = document.getElementById('game-feedback-box');
        if (feedback) feedback.style.display = 'none';
        const next = document.getElementById('game-next-btn');
        if (next) next.style.display = 'none';
        if (this.gamePracticeMode === 'ending') {
            this.nextEndingQuestion();
            return;
        }
        if (this.gamePracticeMode === 'cases') {
            this.nextCasesQuestion();
            return;
        }
        const choiceGroup = document.querySelector('.game-choice-group');
        const mcGroup = document.getElementById('game-mc-options');
        if (choiceGroup) choiceGroup.style.display = 'flex';
        if (mcGroup) mcGroup.style.display = 'none';
        const promptLabel = document.getElementById('game-prompt-label');
        if (promptLabel) promptLabel.textContent = 'Какого рода слово:';
        const nouns = this.filteredNounKeys(true);
        if (!nouns.length) { this.showFilterEmpty(); return; }
        const randomNoun = this.pickNoun(nouns);
        this.currentQuestion = { noun: randomNoun, expectedGender: this.nounDb[randomNoun].gender, mode: 'gender' };
        document.getElementById('game-noun-prompt').textContent = randomNoun;
        this.updateGameStats();
    }

    genderFeedback(gender) {
        const labels = {
            'Мужской': 'Мужской род.',
            'Женский': 'Женский род.',
            'Средний': 'Средний род.',
            'Не имеет': 'Род не определяется.',
            'Мужской / Женский': 'Общий род.',
            'Мужской (Мн.ч.)': 'Мужской род (только мн. ч.).'
        };
        return labels[gender] || `${gender} род.`;
    }

    getEndingClass(noun, data) {
        const exceptionPatterns = new Set(['несклоняемое', 'только мн. ч.', 'супплетив', 'разносклоняемое', 'наращение -ер-', 'особое мн. ч.', 'составное']);
        if (exceptionPatterns.has(data.pattern) || noun.includes(' ')) return { key: 'exception', label: 'Исключение: запомнить отдельно' };
        if (data.pluralOnly) return { key: 'exception', label: 'Только множественное число' };
        if (data.gender === 'Мужской / Женский') return { key: 'common', label: 'Общий род: род определяется контекстом' };
        const ending = noun.toLowerCase().replace(/[\u0300-\u036f]/g, '').slice(-1);
        if (data.gender === 'Мужской' && (ending === 'а' || ending === 'я')) return { key: 'masculine', label: 'Мужской род: окончание -а/-я' };
        if (ending === 'о' || ending === 'е' || ending === 'ё' || noun.toLowerCase().endsWith('мя')) return { key: 'neuter', label: 'Средний род: типичное окончание -о/-е' };
        if (ending === 'а' || ending === 'я') return { key: 'feminine', label: 'Женский род: типичное окончание -а/-я' };
        if (noun.endsWith('ь')) return { key: 'ambiguous', label: 'Мягкий знак: род нужно запомнить' };
        if (/[бвгджзклмнпрстфхцчшщй]$/.test(noun.toLowerCase())) return { key: 'masculine', label: 'Мужской род: согласная или -й' };
        return { key: 'ambiguous', label: 'Неоднозначное окончание' };
    }

    escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, (char) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[char]));
    }

    stripStress(value) {
        return String(value).replace(/[\u0300-\u036f]/g, '');
    }

    nextEndingQuestion() {
        const choiceGroup = document.querySelector('.game-choice-group');
        if (choiceGroup) choiceGroup.style.display = 'none';
        const mcGroup = this.ensureMcGroup();
        const nouns = this.filteredNounKeys(false);
        if (!nouns.length) { this.showFilterEmpty(); return; }
        const noun = this.pickNoun(nouns);
        const pattern = this.getEndingClass(noun, this.nounDb[noun]);
        const keys = ['masculine', 'feminine', 'neuter', 'common', 'ambiguous', 'exception'];
        const labels = ['Мужской род', 'Женский род', 'Средний род', 'Общий род', 'Мягкий знак / неоднозначно', 'Исключение'];
        this.currentQuestion = { noun, expectedPattern: pattern.key, mode: 'ending' };
        document.getElementById('game-noun-prompt').textContent = noun;
        const label = document.getElementById('game-prompt-label');
        if (label) label.textContent = 'Какой класс окончания?';
        mcGroup.innerHTML = labels.map((option, index) =>
            `<button type="button" class="mc-option-btn" data-choice="${keys[index]}" onclick="appEngine.checkEndingChoice(this.dataset.choice)">${option}</button>`
        ).join('');
        this.updateGameStats();
    }

    checkEndingChoice(selected) {
        if (!this.currentQuestion || this.currentQuestion.mode !== 'ending' || this.gameAnswered) return;
        const data = this.nounDb[this.currentQuestion.noun];
        const expected = this.getEndingClass(this.currentQuestion.noun, data);
        const isCorrect = selected === expected.key;
        this.markOptions(selected, expected.key);
        const genderText = this.genderFeedback(data.gender);
        const definition = data.definition ? `<span class="feedback-note">${this.escapeHtml(data.definition)}</span>` : '';
        const html = isCorrect
            ? `✅ Верно! <strong>${this.escapeHtml(expected.label)}</strong>. ${genderText}${definition}`
            : `❌ Правильный класс: <strong>${this.escapeHtml(expected.label)}</strong>. ${genderText}${definition}`;
        this.showFeedback(isCorrect, html);
        if (this.srsStore) this.srsStore.recordAnswer(`ending:${this.currentQuestion.noun}`, isCorrect);
    }

    nextCasesQuestion() {
        const choiceGroup = document.querySelector('.game-choice-group');
        if (choiceGroup) choiceGroup.style.display = 'none';
        const mcGroup = this.ensureMcGroup();

        const caseMeta = [
            { key: 'gen_sing', legacyKey: 'gen', legacyIdx: 0, name: 'Родительный п. (ед.ч.)' },
            { key: 'dat_sing', legacyKey: 'dat', legacyIdx: 0, name: 'Дательный п. (ед.ч.)' },
            { key: 'acc_sing', legacyKey: 'acc', legacyIdx: 0, name: 'Винительный п. (ед.ч.)' },
            { key: 'ins_sing', legacyKey: 'inst', legacyIdx: 0, name: 'Творительный п. (ед.ч.)' },
            { key: 'pre_sing', legacyKey: 'prep', legacyIdx: 0, name: 'Предложный п. (ед.ч.)' },
            { key: 'nom_plur', legacyKey: 'nom', legacyIdx: 1, name: 'Именительный п. (мн.ч.)' },
            { key: 'gen_plur', legacyKey: 'gen', legacyIdx: 1, name: 'Родительный п. (мн.ч.)' },
            { key: 'dat_plur', name: 'Дательный п. (мн.ч.)' },
            { key: 'acc_plur', name: 'Винительный п. (мн.ч.)' },
            { key: 'ins_plur', name: 'Творительный п. (мн.ч.)' },
            { key: 'pre_plur', name: 'Предложный п. (мн.ч.)' }
        ];
        const caseValue = (data, c) => data.cases
            ? (data.cases[c.key] || (data.cases[c.legacyKey] ? data.cases[c.legacyKey][c.legacyIdx] : null))
            : null;

        const nouns = this.filteredNounKeys(false).filter((noun) => caseMeta.some((c) => {
            const value = caseValue(this.nounDb[noun], c);
            return value && value !== '—';
        }));
        if (nouns.length === 0) { this.showFilterEmpty(); return; }

        const targetNoun = this.pickNoun(nouns);
        const data = this.nounDb[targetNoun];

        const availableCases = caseMeta.filter((c) => {
            const value = caseValue(data, c);
            return value && value !== '—';
        });
        if (availableCases.length === 0) return;

        const targetCase = availableCases[Math.floor(Math.random() * availableCases.length)];
        const rawCorrect = caseValue(data, targetCase);
        if (!rawCorrect || rawCorrect === '—') return;
        const correctVal = rawCorrect;
        const correctNorm = this.stripStress(rawCorrect);
        const seenForms = new Set([correctNorm]);

        const addDistractor = (target, value) => {
            if (!value || value === '—') return;
            const normalized = this.stripStress(value);
            if (seenForms.has(normalized)) return;
            seenForms.add(normalized);
            target.add(value);
        };

        const sameNounForms = new Set();
        availableCases.forEach((c) => addDistractor(sameNounForms, caseValue(data, c)));
        const otherNounForms = new Set();
        for (const otherNoun of nouns) {
            if (otherNoun === targetNoun) continue;
            addDistractor(otherNounForms, caseValue(this.nounDb[otherNoun], targetCase));
        }

        let distractorList = [
            ...Array.from(sameNounForms).sort(() => 0.5 - Math.random()),
            ...Array.from(otherNounForms).sort(() => 0.5 - Math.random())
        ];

        if (distractorList.length < 3) {
            const cleanStem = /[аяоеь]$/.test(targetNoun) ? targetNoun.slice(0, -1) : targetNoun;
            const syntheticEndings = ['а', 'у', 'ом', 'е', 'ы', 'ов', 'ам', 'ами', 'ах'];
            for (const end of syntheticEndings) {
                const synthVal = cleanStem + end;
                if (!seenForms.has(this.stripStress(synthVal))) {
                    seenForms.add(this.stripStress(synthVal));
                    distractorList.push(synthVal);
                    if (distractorList.length >= 3) break;
                }
            }
        }

        const options = [...new Set([correctVal, ...distractorList.slice(0, 3)])]
            .sort(() => 0.5 - Math.random());

        this.currentQuestion = { noun: targetNoun, caseName: targetCase.name, expected: correctVal, mode: 'cases' };

        document.getElementById('game-noun-prompt').textContent = targetNoun;
        const labelEl = document.getElementById('game-prompt-label');
        if (labelEl) labelEl.textContent = `Форма: ${targetCase.name}`;

        mcGroup.innerHTML = options.map((option) => `
            <button type="button" class="mc-option-btn" data-choice="${this.escapeHtml(option)}" onclick="appEngine.checkCasesChoice(this.dataset.choice)">${this.escapeHtml(option)}</button>
        `).join('');
        this.updateGameStats();
    }

    checkCasesChoice(selected) {
        if (!this.currentQuestion || this.currentQuestion.mode !== 'cases' || this.gameAnswered) return;
        const data = this.nounDb[this.currentQuestion.noun];
        const isCorrect = selected === this.currentQuestion.expected;
        this.markOptions(selected, this.currentQuestion.expected);
        const definition = data && data.definition ? `<span class="feedback-note">${this.escapeHtml(data.definition)}</span>` : '';
        const html = isCorrect
            ? `✅ Верно! <strong>${this.escapeHtml(this.currentQuestion.noun)}</strong> (${this.escapeHtml(this.currentQuestion.caseName)}) → <strong>${this.escapeHtml(selected)}</strong>.${definition}`
            : `❌ Правильно: <strong>${this.escapeHtml(this.currentQuestion.noun)}</strong> (${this.escapeHtml(this.currentQuestion.caseName)}) → <strong>${this.escapeHtml(this.currentQuestion.expected)}</strong>.${definition}`;
        this.showFeedback(isCorrect, html);
        if (this.srsStore) this.srsStore.recordAnswer(`cases:${this.currentQuestion.caseName}:${this.currentQuestion.noun}`, isCorrect);
    }

    checkGameChoice(gender) {
        if (!this.currentQuestion || this.currentQuestion.mode !== 'gender' || this.gameAnswered) return;
        const isCorrect = gender === this.currentQuestion.expectedGender;
        this.markOptions(gender, this.currentQuestion.expectedGender);
        const data = this.nounDb[this.currentQuestion.noun];
        const definition = data && data.definition ? `<span class="feedback-note">${this.escapeHtml(data.definition)}</span>` : '';
        const html = isCorrect
            ? `✅ Верно! <strong>${this.escapeHtml(this.currentQuestion.noun)}</strong> — ${this.genderFeedback(gender).toLowerCase()}${definition}`
            : `❌ Правильно: <strong>${this.escapeHtml(this.currentQuestion.noun)}</strong> — ${this.genderFeedback(this.currentQuestion.expectedGender).toLowerCase()}${definition}`;
        this.showFeedback(isCorrect, html);
        if (this.srsStore) this.srsStore.recordAnswer(`gender:${this.currentQuestion.noun}`, isCorrect);
    }
}

let appEngine;
document.addEventListener('DOMContentLoaded', () => { appEngine = new RussianGenderCasesEngine(); });
