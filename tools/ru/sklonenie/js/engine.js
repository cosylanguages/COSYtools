class RussianDeclensionEngine {
    constructor() {
        this.cases = [
            ['nom', 'Именительный'],
            ['gen', 'Родительный'],
            ['dat', 'Дательный'],
            ['acc', 'Винительный'],
            ['ins', 'Творительный'],
            ['pre', 'Предложный']
        ];
        this.genders = [
            ['masc', 'Мужской'],
            ['fem', 'Женский'],
            ['neut', 'Средний'],
            ['plur', 'Множественное']
        ];
        this.tab = 'adjectives';
        this.query = '';
        this.data = null;
        this.quiz = { active: false, score: 0, answered: 0, correct: 0, current: null, locked: false };
        this.init();
    }

    async init() {
        try {
            const response = await fetch('data/declensions.json');
            if (!response.ok) throw new Error('Не удалось загрузить данные склонения');
            this.data = await response.json();
            this.bindEvents();
            this.readInitialQuery();
            this.render();
        } catch (error) {
            this.showError();
            console.error('Не удалось загрузить данные склонения:', error);
        }
    }

    bindEvents() {
        const input = document.getElementById('decl-search-input');
        if (input) input.addEventListener('input', () => { this.query = input.value; this.render(); });
        document.querySelectorAll('[data-tab]').forEach((button) => {
            button.addEventListener('click', () => this.setTab(button.dataset.tab));
        });
        const quizToggle = document.getElementById('decl-quiz-toggle');
        if (quizToggle) quizToggle.addEventListener('click', () => this.toggleQuiz());
        document.addEventListener('keydown', (event) => this.handleQuizKey(event));
    }

    readInitialQuery() {
        const params = new URLSearchParams(window.location.search);
        const query = params.get('q') || params.get('search') || '';
        const input = document.getElementById('decl-search-input');
        if (query && input) { input.value = query; this.query = query; }
    }

    setTab(tab) {
        this.tab = tab;
        document.querySelectorAll('[data-tab]').forEach((button) => {
            const active = button.dataset.tab === tab;
            button.classList.toggle('active', active);
            button.setAttribute('aria-selected', String(active));
        });
        this.render();
        if (this.quiz.active) this.nextQuizQuestion();
    }

    normalize(value) {
        return String(value || '').toLowerCase().replace(/ё/g, 'е').replace(/[\u0300-\u036f]/g, '');
    }

    matches(item) {
        const query = this.normalize(this.query.trim());
        if (!query) return true;
        const values = [item.lemma, item.type, item.meaning];
        for (const forms of Object.values(item.forms || {})) {
            if (typeof forms === 'string') values.push(forms);
            else if (forms && typeof forms === 'object') values.push(...Object.values(forms));
        }
        return values.some((value) => this.normalize(value).includes(query));
    }

    quizItems() {
        if (!this.data) return [];
        if (this.tab === 'adjectives') return this.data.adjectives || [];
        if (this.tab === 'pronouns') return this.data.pronouns || [];
        return [];
    }

    toggleQuiz() {
        this.quiz.active = !this.quiz.active;
        const box = document.getElementById('decl-quiz');
        const button = document.getElementById('decl-quiz-toggle');
        if (button) button.textContent = this.quiz.active ? '✕ Скрыть тренажёр' : '🎮 Быстрый тренажёр';
        if (!box) return;
        if (!this.quiz.active) {
            box.hidden = true;
            box.innerHTML = '';
            return;
        }
        this.quiz.score = 0;
        this.quiz.answered = 0;
        this.quiz.correct = 0;
        this.quiz.current = null;
        this.quiz.locked = false;
        this.nextQuizQuestion();
    }

    nextQuizQuestion() {
        if (!this.quiz.active) return;
        const box = document.getElementById('decl-quiz');
        if (!box) return;
        const items = this.quizItems();
        if (!items.length) {
            box.hidden = false;
            box.innerHTML = '<div class="decl-quiz-empty">Тренажёр доступен для прилагательных и местоимений. Выберите одну из этих вкладок.</div>';
            return;
        }
        this.quiz.locked = false;
        const question = this.pickQuizQuestion(items);
        if (!question) {
            box.hidden = false;
            box.innerHTML = '<div class="decl-quiz-empty">Не удалось подобрать вопрос. Попробуйте другую вкладку.</div>';
            return;
        }
        this.quiz.current = question;
        this.renderQuizQuestion(question);
    }

    pickQuizQuestion(items) {
        for (let attempt = 0; attempt < 60; attempt += 1) {
            const item = items[Math.floor(Math.random() * items.length)];
            if (!item || !item.forms) continue;
            const gendered = Boolean(item.forms.masc);
            const genderKey = gendered ? this.genders[Math.floor(Math.random() * this.genders.length)][0] : null;
            const [caseKey, caseLabel] = this.cases[Math.floor(Math.random() * this.cases.length)];
            const form = gendered ? item.forms[genderKey]?.[caseKey] : item.forms[caseKey];
            if (!form || form === '—') continue;

            const sameItem = [];
            if (gendered) {
                Object.values(item.forms).forEach((forms) => Object.values(forms || {}).forEach((value) => {
                    if (value && value !== '—') sameItem.push(value);
                }));
            } else {
                Object.values(item.forms).forEach((value) => {
                    if (value && value !== '—') sameItem.push(value);
                });
            }
            const distractors = [...new Set(sameItem)].filter((value) => value !== form);
            for (const other of items) {
                if (other === item || !other.forms) continue;
                const value = gendered ? other.forms[genderKey]?.[caseKey] : other.forms[caseKey];
                if (value && value !== '—' && value !== form) distractors.push(value);
            }
            const unique = [...new Set(distractors)].sort(() => 0.5 - Math.random());
            if (unique.length < 3) continue;

            const genderLabel = gendered
                ? (genderKey === 'plur' ? 'множественное число' : `${this.genders.find(([key]) => key === genderKey)?.[1] || ''} род`)
                : '';
            const label = gendered ? `${genderLabel}, ${caseLabel.toLowerCase()} падеж` : `${caseLabel} падеж`;
            const options = [form, ...unique.slice(0, 3)].sort(() => 0.5 - Math.random());
            return { item, form, label, options };
        }
        return null;
    }

    renderQuizQuestion(question) {
        const box = document.getElementById('decl-quiz');
        if (!box) return;
        box.hidden = false;
        const accuracy = this.quiz.answered ? Math.round((this.quiz.correct / this.quiz.answered) * 100) : 0;
        box.innerHTML = `
            <div class="decl-quiz-head">
                <div>
                    <span class="decl-quiz-kicker">🎮 Быстрый тренажёр</span>
                    <h2>${this.esc(question.item.lemma)}</h2>
                    <p>Выберите форму: <strong>${this.esc(question.label)}</strong></p>
                </div>
                <div class="decl-quiz-stats">
                    <span>Вопрос: <strong>${this.quiz.answered + 1}</strong></span>
                    <span>Верно: <strong>${this.quiz.correct}</strong> из <strong>${this.quiz.answered}</strong></span>
                    <span>Точность: <strong>${this.quiz.answered ? `${accuracy}%` : '—'}</strong></span>
                    <span>Счёт: <strong>${this.quiz.score}</strong></span>
                </div>
            </div>
            <div class="decl-quiz-options" role="group" aria-label="Варианты формы">
                ${question.options.map((option, index) => `
                    <button type="button" class="decl-quiz-option" data-choice="${this.esc(option)}" onclick="appEngine.checkQuizAnswer(this.dataset.choice)">
                        <span class="decl-quiz-number">${index + 1}</span>${this.esc(option)}
                    </button>`).join('')}
            </div>
            <div id="decl-quiz-feedback" class="decl-quiz-feedback" role="status" aria-live="polite" hidden></div>
            <button type="button" id="decl-quiz-next" class="ref-btn" style="display:none;" onclick="appEngine.nextQuizQuestion()">Следующий вопрос ➔</button>
            <p class="decl-quiz-hint">Клавиши 1–4 выбирают ответ, «Ввод» открывает следующий вопрос.</p>
        `;
    }

    checkQuizAnswer(selected) {
        if (!this.quiz.current || this.quiz.locked) return;
        this.quiz.locked = true;
        const correct = selected === this.quiz.current.form;
        this.quiz.answered += 1;
        if (correct) {
            this.quiz.correct += 1;
            this.quiz.score += 10;
        }
        document.querySelectorAll('.decl-quiz-option').forEach((button) => {
            const choice = button.dataset.choice;
            if (choice === this.quiz.current.form) button.classList.add('is-correct');
            if (choice === selected && !correct) button.classList.add('is-wrong');
            button.disabled = true;
        });
        const feedback = document.getElementById('decl-quiz-feedback');
        if (feedback) {
            feedback.hidden = false;
            feedback.className = `decl-quiz-feedback ${correct ? 'correct' : 'wrong'}`;
            feedback.innerHTML = correct
                ? `✅ Верно! <strong>${this.esc(this.quiz.current.form)}</strong> — ${this.esc(this.quiz.current.label)}.`
                : `❌ Правильная форма: <strong>${this.esc(this.quiz.current.form)}</strong> (${this.esc(this.quiz.current.label)}).`;
        }
        const next = document.getElementById('decl-quiz-next');
        if (next) {
            next.style.display = 'inline-flex';
            next.focus();
        }
        const stats = document.querySelector('.decl-quiz-stats');
        if (stats) {
            const accuracy = Math.round((this.quiz.correct / this.quiz.answered) * 100);
            stats.innerHTML = `<span>Вопрос: <strong>${this.quiz.answered}</strong></span>
                <span>Верно: <strong>${this.quiz.correct}</strong> из <strong>${this.quiz.answered}</strong></span>
                <span>Точность: <strong>${accuracy}%</strong></span>
                <span>Счёт: <strong>${this.quiz.score}</strong></span>`;
        }
    }

    handleQuizKey(event) {
        if (!this.quiz.active || event.target.matches('input, select, textarea')) return;
        if (event.key === 'Enter' && this.quiz.locked) {
            event.preventDefault();
            this.nextQuizQuestion();
            return;
        }
        if (this.quiz.locked) return;
        const options = [...document.querySelectorAll('.decl-quiz-option')];
        const index = Number(event.key) - 1;
        if (Number.isInteger(index) && index >= 0 && index < options.length) {
            event.preventDefault();
            options[index].click();
        }
    }

    render() {
        if (!this.data) return;
        const count = document.getElementById('decl-result-count');
        const content = document.getElementById('decl-content');
        if (!content) return;
        if (this.tab === 'adjectives') {
            const items = this.data.adjectives.filter((item) => this.matches(item));
            if (count) count.textContent = `Найдено прилагательных: ${items.length}`;
            content.innerHTML = items.length ? items.map((item) => this.adjectiveCard(item)).join('') : this.empty();
        } else if (this.tab === 'pronouns') {
            const items = this.data.pronouns.filter((item) => this.matches(item));
            if (count) count.textContent = `Найдено местоимений: ${items.length}`;
            content.innerHTML = items.length ? this.pronounSection(items) : this.empty();
        } else {
            if (count) count.textContent = 'Правила для числительных';
            content.innerHTML = this.numeralsSection();
        }
    }

    adjectiveCard(item) {
        return `
            <article class="decl-card result-card">
                <div class="decl-card-header">
                    <div class="decl-card-title"><h2>${this.esc(item.lemma)}</h2><button type="button" class="speak-btn" data-speak="${this.esc(item.lemma)}" aria-label="Прослушать ${this.esc(item.lemma)}">🔊</button></div>
                    <span class="decl-type">${this.esc(item.type)}</span>
                </div>
                <p class="decl-meaning">${this.esc(item.meaning || '')}</p>
                ${this.grammarNote(item)}
                ${this.formsTable(item)}
            </article>`;
    }

    grammarNote(item) {
        const rules = {
            'твёрдая основа': 'Твёрдая основа: окончания -ый/-ий, -ая, -ое; в родительном падеже -ого.',
            'мягкая основа': 'Мягкая основа: окончания -ий/-яя/-ее; в родительном падеже -его.',
            'ударение на окончании': 'Ударение на окончании: окончания -ой/-ая/-ое; в родительном падеже -ого.',
            'притяжательное': 'Притяжательное прилагательное склоняется как прилагательное: -ин/-а/-о.',
            'Притяжательное местоимение': 'Притяжательное местоимение изменяется по родам, числам и падежам.',
            'Возвратно-притяжательное местоимение': 'Возвратно-притяжательное местоимение изменяется по родам, числам и падежам.',
            'Указательное местоимение': 'Указательное местоимение изменяется по родам, числам и падежам.',
            'Вопросительное местоимение': 'Вопросительное местоимение изменяется по родам, числам и падежам.',
            'Отрицательное местоимение': 'Отрицательное местоимение изменяется по родам, числам и падежам.'
        };
        const text = item.grammar_rule || rules[item.type] || '';
        return text ? `<p class="decl-rule-note">💡 ${this.esc(text)}</p>` : '';
    }

    formsTable(item) {
        const rows = this.cases.map(([key, label]) => {
            const cells = this.genders.map(([gender]) => `<td>${this.esc(item.forms[gender]?.[key] || '—')}</td>`).join('');
            return `<tr><td>${label}</td>${cells}</tr>`;
        }).join('');
        return `
            <div class="decl-table-wrap">
                <table class="decl-table">
                    <thead><tr><th>Падеж</th>${this.genders.map(([, label]) => `<th>${label}</th>`).join('')}</tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>`;
    }

    pronounSection(items) {
        const personal = items.filter((item) => !item.forms.masc);
        const adjectival = items.filter((item) => item.forms.masc);
        let html = '';
        if (personal.length) {
            html += '<h2 class="decl-subhead">Личные, возвратные и отрицательные</h2>';
            html += this.personalTable(personal);
        }
        if (adjectival.length) {
            html += '<h2 class="decl-subhead">Притяжательные, указательные и вопросительные</h2>';
            html += adjectival.map((item) => `
                <article class="decl-card result-card">
                    <div class="decl-card-header">
                        <div class="decl-card-title"><h2>${this.esc(item.lemma)}</h2><button type="button" class="speak-btn" data-speak="${this.esc(item.lemma)}" aria-label="Прослушать ${this.esc(item.lemma)}">🔊</button></div>
                        <span class="decl-type">${this.esc(item.type)}</span>
                    </div>
                    ${this.grammarNote(item)}
                    ${this.formsTable(item)}
                </article>`).join('');
        }
        return html;
    }

    personalTable(items) {
        const rows = this.cases.map(([key, label]) => {
            const cells = items.map((item) => `<td>${this.esc(item.forms[key] || '—')}</td>`).join('');
            return `<tr><td>${label}</td>${cells}</tr>`;
        }).join('');
        return `
            <div class="decl-table-wrap">
                <table class="decl-table">
                    <thead><tr><th>Падеж</th>${items.map((item) => `<th>${this.esc(item.lemma)}</th>`).join('')}</tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
            <p class="decl-note">После предлогов у местоимений 3-го лица появляется начальное «н-»: у него, к ней, с ними.</p>`;
    }

    numeralsSection() {
        const query = this.normalize(this.query.trim());
        const ruleMatches = (rule) => !query || this.normalize(JSON.stringify(rule)).includes(query);
        const numberMatches = (item) => !query || this.normalize(`${item.value} ${item.word}`).includes(query);
        const rules = this.data.numerals.rules.filter(ruleMatches).map((rule) => `
            <div class="decl-rule">
                <h3>${this.esc(rule.range)}</h3>
                <p>${this.esc(rule.rule)}</p>
                <ul>${(rule.examples || []).map((example) => `<li>${this.esc(example)}</li>`).join('')}</ul>
            </div>`).join('');
        const numbers = this.data.numerals.numbers.filter(numberMatches).map((item) => `<span class="decl-number">${this.esc(item.value)} — ${this.esc(item.word)}</span>`).join('');
        if (!rules && !numbers) return this.empty();
        return `
            <article class="decl-card result-card">
                <div class="decl-card-header"><h2>Числительные и форма существительного</h2><span class="decl-type">A1–A2</span></div>
                ${rules}
                ${numbers ? `<h3 class="decl-subhead">Числа</h3><div class="decl-numbers">${numbers}</div>` : ''}
            </article>`;
    }

    empty() {
        return '<div class="decl-empty">Ничего не найдено. Попробуйте другое слово или другой раздел.</div>';
    }

    showError() {
        const content = document.getElementById('decl-content');
        if (content) content.innerHTML = '<div class="decl-empty">Не удалось загрузить справочник. Обновите страницу.</div>';
    }

    esc(value) {
        return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.appEngine = new RussianDeclensionEngine();
});
