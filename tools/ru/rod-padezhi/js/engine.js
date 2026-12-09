class RussianGenderCasesEngine {
    constructor() {
        this.nounDb = {};
        this.isGameActive = false;
        this.gameScore = 0;
        this.gameStreak = 0;
        this.currentQuestion = null;
        this.gamePracticeMode = 'gender';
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
                irregular: false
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
        badge.textContent = genderLabels[data.gender] || `${data.gender} род`;
        badge.className = `badge ${data.gender === 'Мужской' ? 'gender-masc' : (data.gender === 'Женский' ? 'gender-fem' : 'gender-neut')}`;
        document.getElementById('animacy-badge').textContent = data.animacy;
        const declBadge = document.getElementById('declension-badge');
        if (declBadge) declBadge.textContent = data.group || '—';
        const regBadge = document.getElementById('regularity-badge');
        if (regBadge) {
            regBadge.textContent = data.regular ? 'Правильное' : 'Неправильное';
            regBadge.className = `badge ${data.regular ? 'regular-badge' : 'irregular-badge'}`;
        }
        const patternBadge = document.getElementById('gender-pattern-badge');
        if (patternBadge) patternBadge.textContent = this.getEndingClass(noun, data).label;

        let levelBadge = document.getElementById('noun-cefr-badge');
        if (!levelBadge) {
            levelBadge = document.createElement('span');
            levelBadge.id = 'noun-cefr-badge';
            levelBadge.className = 'badge cefr-badge';
            const animacyBadge = document.getElementById('animacy-badge');
            if (animacyBadge) animacyBadge.insertAdjacentElement('afterend', levelBadge);
        }
        if (levelBadge) levelBadge.textContent = `Уровень: ${data.level || 'A1'}`;

        document.getElementById('noun-definition').textContent = data.definition;

        const casesCaption = document.getElementById('cases-caption');
        if (casesCaption) {
            if (data.singularOnly) casesCaption.textContent = 'Падежные окончания существительного в единственном числе';
            else if (data.pluralOnly) casesCaption.textContent = 'Падежные окончания существительного во множественном числе';
            else casesCaption.textContent = 'Падежные окончания существительного в единственном и множественном числе';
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
        const gBtn = document.getElementById('mode-gender-btn');
        const eBtn = document.getElementById('mode-ending-btn');
        const cBtn = document.getElementById('mode-cases-btn');
        if (gBtn && cBtn) {
            gBtn.className = mode === 'gender' ? 'badge active-mode' : 'badge';
            cBtn.className = mode === 'cases' ? 'badge active-mode' : 'badge';
        }
        if (eBtn) eBtn.className = mode === 'ending' ? 'badge active-mode' : 'badge';
        this.nextGameQuestion();
    }

    toggleGameMode() {
        this.isGameActive = !this.isGameActive;
        document.getElementById('game-container').style.display = this.isGameActive ? 'block' : 'none';
        document.getElementById('search-section-container').style.display = this.isGameActive ? 'none' : 'block';
        document.getElementById('noun-result-container').style.display = 'none';
        document.getElementById('empty-state').style.display = this.isGameActive ? 'none' : 'block';
        if (this.isGameActive) this.nextGameQuestion();
    }

    nextGameQuestion() {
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
        const nouns = this.filteredNounKeys(true);
        if (!nouns.length) { this.showFilterEmpty(); return; }
        const randomNoun = nouns[Math.floor(Math.random() * nouns.length)];
        this.currentQuestion = { noun: randomNoun, expectedGender: this.nounDb[randomNoun].gender };
        document.getElementById('game-noun-prompt').textContent = randomNoun;
        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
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

    nextEndingQuestion() {
        const choiceGroup = document.querySelector('.game-choice-group');
        let mcGroup = document.getElementById('game-mc-options');
        if (choiceGroup) choiceGroup.style.display = 'none';
        if (!mcGroup) {
            mcGroup = document.createElement('div');
            mcGroup.id = 'game-mc-options';
            mcGroup.className = 'mc-options-grid';
            document.querySelector('.game-prompt-box').insertAdjacentElement('afterend', mcGroup);
        }
        mcGroup.style.display = 'grid';
        const nouns = this.filteredNounKeys(false);
        if (!nouns.length) { this.showFilterEmpty(); return; }
        const noun = nouns[Math.floor(Math.random() * nouns.length)];
        const pattern = this.getEndingClass(noun, this.nounDb[noun]);
        const keys = ['masculine', 'feminine', 'neuter', 'common', 'ambiguous', 'exception'];
        const labels = ['Мужской род', 'Женский род', 'Средний род', 'Общий род', 'Мягкий знак / неоднозначно', 'Исключение'];
        this.currentQuestion = { noun, expectedPattern: pattern.key };
        document.getElementById('game-noun-prompt').textContent = noun;
        const label = document.querySelector('.prompt-label');
        if (label) label.textContent = 'Какой класс окончания?';
        mcGroup.innerHTML = labels.map((option, index) => `<button class="mc-option-btn" onclick="appEngine.checkEndingChoice('${keys[index]}')">${option}</button>`).join('');
        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
    }

    checkEndingChoice(selected) {
        if (!this.currentQuestion) return;
        const data = this.nounDb[this.currentQuestion.noun];
        const expected = this.getEndingClass(this.currentQuestion.noun, data);
        const isCorrect = selected === expected.key;
        const feedback = document.getElementById('game-feedback-box');
        feedback.style.display = 'block';
        feedback.className = `feedback-card ${isCorrect ? 'correct' : 'wrong'}`;
        const genderText = this.genderFeedback(data.gender);
        feedback.innerHTML = isCorrect
            ? `✅ Правильно! ${expected.label}. ${genderText}`
            : `❌ Правильный класс: <strong>${expected.label}</strong>. ${genderText}`;
        this.gameScore += isCorrect ? 10 : 0;
        this.gameStreak = isCorrect ? this.gameStreak + 1 : 0;
        if (this.srsStore) {
            this.srsStore.recordAnswer(`ending:${this.currentQuestion.noun}`, isCorrect);
        }
        document.getElementById('game-score').textContent = this.gameScore;
        document.getElementById('game-streak').textContent = this.gameStreak;
        document.getElementById('game-next-btn').style.display = 'block';
    }

    nextCasesQuestion() {
        const choiceGroup = document.querySelector('.game-choice-group');
        let mcGroup = document.getElementById('game-mc-options');
        if (choiceGroup) choiceGroup.style.display = 'none';
        if (!mcGroup) {
            mcGroup = document.createElement('div');
            mcGroup.id = 'game-mc-options';
            mcGroup.className = 'mc-options-grid';
            document.querySelector('.game-prompt-box').insertAdjacentElement('afterend', mcGroup);
        }
        mcGroup.style.display = 'grid';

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

        const nouns = this.filteredNounKeys(false).filter(n => caseMeta.some(c => {
            const value = caseValue(this.nounDb[n], c);
            return value && value !== '—';
        }));
        if (nouns.length === 0) { this.showFilterEmpty(); return; }

        const targetNoun = nouns[Math.floor(Math.random() * nouns.length)];
        const data = this.nounDb[targetNoun];

        const availableCases = caseMeta.filter(c => {
            const value = caseValue(data, c);
            return value && value !== '—';
        });
        if (availableCases.length === 0) return;

        const targetCase = availableCases[Math.floor(Math.random() * availableCases.length)];
        const rawCorrect = caseValue(data, targetCase);
        if (!rawCorrect || rawCorrect === '—') return;
        const correctVal = rawCorrect.replace(/[\u0300-\u036f]/g, "");

        const distractors = new Set();
        availableCases.forEach(c => {
            let value = caseValue(data, c);
            if (value && value !== '—') {
                value = value.replace(/[\u0300-\u036f]/g, "");
                if (value !== correctVal) distractors.add(value);
            }
        });

        let distractorList = Array.from(distractors).sort(() => 0.5 - Math.random());

        if (distractorList.length < 3) {
            const cleanStem = targetNoun.endsWith('а') || targetNoun.endsWith('я') || targetNoun.endsWith('о') || targetNoun.endsWith('е') || targetNoun.endsWith('ь') ? targetNoun.slice(0, -1) : targetNoun;
            const syntheticEndings = ['а', 'у', 'ом', 'е', 'ы', 'ов', 'ам', 'ами', 'ах'];
            for (let end of syntheticEndings) {
                let synthVal = cleanStem + end;
                if (synthVal !== correctVal && !distractorList.includes(synthVal)) {
                    distractorList.push(synthVal);
                    if (distractorList.length >= 3) break;
                }
            }
        }

        distractorList = distractorList.slice(0, 3);
        const options = [correctVal, ...distractorList].sort(() => 0.5 - Math.random());

        this.currentQuestion = { noun: targetNoun, caseName: targetCase.name, expected: correctVal, isCases: true };

        document.getElementById('game-noun-prompt').textContent = targetNoun;
        let labelEl = document.querySelector('.prompt-label');
        if (labelEl) labelEl.textContent = `Форма: ${targetCase.name}`;

        mcGroup.innerHTML = options.map(opt => `
            <button class="mc-option-btn" onclick="appEngine.checkCasesChoice('${opt.replace(/'/g, "\'")}')">${opt}</button>
        `).join('');

        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
    }

    checkCasesChoice(selected) {
        if (!this.currentQuestion) return;
        const isCorrect = selected === this.currentQuestion.expected;
        const feedback = document.getElementById('game-feedback-box');
        feedback.style.display = 'block';

        if (isCorrect) {
            this.gameScore += 10; this.gameStreak += 1;
            feedback.className = 'feedback-card correct';
            feedback.innerHTML = `✅ Отлично! <strong>${this.currentQuestion.noun}</strong> (${this.currentQuestion.caseName}) ➔ <strong>${selected}</strong> (+10 очков).`;
        } else {
            this.gameStreak = 0;
            feedback.className = 'feedback-card wrong';
            feedback.innerHTML = `❌ Ошибка! Правильно: <strong>${this.currentQuestion.noun}</strong> (${this.currentQuestion.caseName}) ➔ <strong>${this.currentQuestion.expected}</strong>.`;
        }
        if (this.srsStore) {
            this.srsStore.recordAnswer(`cases:${this.currentQuestion.caseName}:${this.currentQuestion.noun}`, isCorrect);
        }
        document.getElementById('game-score').textContent = this.gameScore;
        document.getElementById('game-streak').textContent = this.gameStreak;
        document.getElementById('game-next-btn').style.display = 'block';
    }

    checkGameChoice(gender) {
        if (!this.currentQuestion) return;
        const isCorrect = gender === this.currentQuestion.expectedGender;
        const feedback = document.getElementById('game-feedback-box');
        feedback.style.display = 'block';
        if (isCorrect) {
            this.gameScore += 10; this.gameStreak += 1;
            feedback.className = 'feedback-card correct';
            feedback.innerHTML = `✅ Отлично! Слово <strong>${this.currentQuestion.noun}</strong> — ${this.genderFeedback(gender).toLowerCase()}`;
        } else {
            this.gameStreak = 0;
            feedback.className = 'feedback-card wrong';
            feedback.innerHTML = `❌ Ошибка! Слово <strong>${this.currentQuestion.noun}</strong> — ${this.genderFeedback(this.currentQuestion.expectedGender).toLowerCase()}`;
        }
        if (this.srsStore) {
            this.srsStore.recordAnswer(`gender:${this.currentQuestion.noun}`, isCorrect);
        }
        document.getElementById('game-score').textContent = this.gameScore;
        document.getElementById('game-streak').textContent = this.gameStreak;
        document.getElementById('game-next-btn').style.display = 'block';
    }
}

let appEngine;
document.addEventListener('DOMContentLoaded', () => { appEngine = new RussianGenderCasesEngine(); });
