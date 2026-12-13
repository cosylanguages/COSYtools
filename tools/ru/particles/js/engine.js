class RussianPrepositionsEngine {
    constructor() {
        this.categories = [
            { key: 'place', file: 'prepositions_place.json', icon: '📍' },
            { key: 'time', file: 'prepositions_time.json', icon: '🕒' },
            { key: 'direction', file: 'prepositions_direction.json', icon: '➡️' },
            { key: 'dependent', file: 'dependent_prepositions.json', icon: '🔗' }
        ];
        this.data = [];
        this.activeFilter = 'all';
        this.query = '';
        this.quiz = { active: false, score: 0, answered: 0, correct: 0, current: null, locked: false };
        this.quizExamples = [];
        this.quizPreps = [];
        this.init();
    }

    async init() {
        try {
            this.data = await Promise.all(this.categories.map(async (category) => {
                const response = await fetch(category.file);
                if (!response.ok) throw new Error(`Не удалось загрузить ${category.file}`);
                return { ...(await response.json()), key: category.key, icon: category.icon };
            }));
            this.prepareQuiz();
            this.bindEvents();
            this.readInitialQuery();
            this.render();
        } catch (error) {
            this.showError();
            console.error('Не удалось загрузить данные предлогов:', error);
        }
    }

    bindEvents() {
        const input = document.getElementById('prep-search-input');
        if (input) input.addEventListener('input', () => { this.query = input.value; this.render(); });
        document.querySelectorAll('[data-filter]').forEach((button) => {
            button.addEventListener('click', () => this.setFilter(button.dataset.filter));
        });
        const quizToggle = document.getElementById('prep-quiz-toggle');
        if (quizToggle) quizToggle.addEventListener('click', () => this.toggleQuiz());
        document.addEventListener('keydown', (event) => this.handleQuizKey(event));
    }

    prepareQuiz() {
        const examples = [];
        for (const category of this.data) {
            for (const example of category.examples || []) {
                const sentence = String(example.sentence || '');
                const used = String(example.preposition_used || '');
                if (!sentence || !used) continue;
                const preposition = this.quizPhrase(sentence, used);
                if (!preposition) continue;
                const blanked = this.blankWord(sentence, preposition);
                if (blanked === sentence) continue;
                examples.push({
                    sentence,
                    blanked,
                    preposition,
                    translation: example.translation || '',
                    category: category.title || ''
                });
            }
        }
        this.quizExamples = examples;
        this.quizPreps = [...new Set(examples.map((example) => example.preposition))];
    }

    quizPhrase(sentence, used) {
        const raw = String(used || '').trim();
        if (!raw || raw.includes('…')) return null;
        const alternatives = raw.split(/\s*\/\s*/).map((part) => part.trim()).filter(Boolean);
        const exact = alternatives.find((part) => this.hasWord(sentence, part));
        if (exact) return exact;
        return raw.split(/\s+/).slice(1).find((token) => this.hasWord(sentence, token)) || null;
    }

    hasWord(text, word) {
        const escaped = String(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(^|[^а-яё])${escaped}([^а-яё]|$)`, 'i').test(text);
    }

    blankWord(text, word) {
        const escaped = String(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return text.replace(new RegExp(`(^|[^а-яё])${escaped}([^а-яё]|$)`, 'i'), (match, before, after) => `${before}___${after}`);
    }

    toggleQuiz() {
        this.quiz.active = !this.quiz.active;
        const box = document.getElementById('prep-quiz');
        const button = document.getElementById('prep-quiz-toggle');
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
        const box = document.getElementById('prep-quiz');
        if (!box) return;
        if (!this.quizExamples.length) {
            box.hidden = false;
            box.innerHTML = '<div class="prep-quiz-empty">Для выбранных данных не удалось собрать вопросы.</div>';
            return;
        }
        this.quiz.locked = false;
        const example = this.quizExamples[Math.floor(Math.random() * this.quizExamples.length)];
        const distractors = this.quizPreps
            .filter((preposition) => preposition !== example.preposition)
            .sort(() => 0.5 - Math.random())
            .slice(0, 3);
        const options = [example.preposition, ...distractors].sort(() => 0.5 - Math.random());
        this.quiz.current = { ...example, options };
        this.renderQuizQuestion();
    }

    renderQuizQuestion() {
        const box = document.getElementById('prep-quiz');
        if (!box || !this.quiz.current) return;
        const question = this.quiz.current;
        const accuracy = this.quiz.answered ? Math.round((this.quiz.correct / this.quiz.answered) * 100) : 0;
        box.hidden = false;
        box.innerHTML = `
            <div class="prep-quiz-head">
                <div>
                    <span class="prep-quiz-kicker">🎮 Быстрый тренажёр</span>
                    <h2>Вставьте предлог</h2>
                    <p class="prep-quiz-category">${this.escapeHtml(question.category)}</p>
                </div>
                <div class="prep-quiz-stats">
                    <span>Вопрос: <strong>${this.quiz.answered + 1}</strong></span>
                    <span>Верно: <strong>${this.quiz.correct}</strong> из <strong>${this.quiz.answered}</strong></span>
                    <span>Точность: <strong>${this.quiz.answered ? `${accuracy}%` : '—'}</strong></span>
                    <span>Счёт: <strong>${this.quiz.score}</strong></span>
                </div>
            </div>
            <p class="prep-quiz-sentence">${this.escapeHtml(question.blanked)}</p>
            <div class="prep-quiz-options" role="group" aria-label="Варианты предлога">
                ${question.options.map((option, index) => `
                    <button type="button" class="prep-quiz-option" data-choice="${this.escapeHtml(option)}" onclick="appEngine.checkQuizAnswer(this.dataset.choice)">
                        <span class="prep-quiz-number">${index + 1}</span>${this.escapeHtml(option)}
                    </button>`).join('')}
            </div>
            <div id="prep-quiz-feedback" class="prep-quiz-feedback" role="status" aria-live="polite" hidden></div>
            <button type="button" id="prep-quiz-next" class="ref-btn" style="display:none;" onclick="appEngine.nextQuizQuestion()">Следующий вопрос ➔</button>
            <p class="prep-quiz-hint">Клавиши 1–4 выбирают ответ, «Ввод» открывает следующий вопрос.</p>
        `;
    }

    checkQuizAnswer(selected) {
        if (!this.quiz.current || this.quiz.locked) return;
        this.quiz.locked = true;
        const correct = selected === this.quiz.current.preposition;
        this.quiz.answered += 1;
        if (correct) {
            this.quiz.correct += 1;
            this.quiz.score += 10;
        }
        document.querySelectorAll('.prep-quiz-option').forEach((button) => {
            const choice = button.dataset.choice;
            if (choice === this.quiz.current.preposition) button.classList.add('is-correct');
            if (choice === selected && !correct) button.classList.add('is-wrong');
            button.disabled = true;
        });
        const feedback = document.getElementById('prep-quiz-feedback');
        if (feedback) {
            feedback.hidden = false;
            feedback.className = `prep-quiz-feedback ${correct ? 'correct' : 'wrong'}`;
            const translation = this.quiz.current.translation
                ? `<span class="prep-quiz-translation">${this.escapeHtml(this.quiz.current.translation)}</span>`
                : '';
            feedback.innerHTML = correct
                ? `✅ Верно! <strong>${this.escapeHtml(this.quiz.current.sentence)}</strong>${translation}`
                : `❌ Правильный предлог: <strong>${this.escapeHtml(this.quiz.current.preposition)}</strong>. ${this.escapeHtml(this.quiz.current.sentence)}${translation}`;
        }
        const next = document.getElementById('prep-quiz-next');
        if (next) {
            next.style.display = 'inline-flex';
            next.focus();
        }
        const stats = document.querySelector('.prep-quiz-stats');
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
        const options = [...document.querySelectorAll('.prep-quiz-option')];
        const index = Number(event.key) - 1;
        if (Number.isInteger(index) && index >= 0 && index < options.length) {
            event.preventDefault();
            options[index].click();
        }
    }

    readInitialQuery() {
        const params = new URLSearchParams(window.location.search);
        const query = params.get('q') || params.get('search') || '';
        const input = document.getElementById('prep-search-input');
        if (query && input) { input.value = query; this.query = query; }
    }

    setFilter(filter) {
        this.activeFilter = filter;
        document.querySelectorAll('[data-filter]').forEach((button) => {
            const active = button.dataset.filter === filter;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        });
        this.render();
    }

    normalize(value) {
        return String(value || '').toLowerCase().replace(/ё/g, 'е');
    }

    searchText(item) {
        return this.normalize([
            item.title,
            item.definition,
            ...(item.rules || []).flatMap((rule) => [rule.preposition, rule.rule, rule.notes]),
            ...(item.examples || []).flatMap((example) => [example.sentence, example.translation, example.preposition_used])
        ].join(' '));
    }

    render() {
        const container = document.getElementById('prep-rules-container');
        const count = document.getElementById('prep-result-count');
        if (!container) return;
        const query = this.normalize(this.query.trim());
        const items = this.data.filter((item) => {
            const categoryMatch = this.activeFilter === 'all' || item.key === this.activeFilter;
            const queryMatch = !query || this.searchText(item).includes(query);
            return categoryMatch && queryMatch;
        });
        if (count) count.textContent = items.length ? `Найдено разделов: ${items.length}` : 'Ничего не найдено';
        if (!items.length) {
            container.innerHTML = '<div class="prep-empty">Ничего не найдено. Попробуйте другой запрос или выберите другую категорию.</div>';
            return;
        }
        container.innerHTML = items.map((item) => this.renderCard(item)).join('');
    }

    renderCard(item) {
        const esc = this.escapeHtml;
        const rules = (item.rules || []).map((rule) => `
            <div class="prep-rule">
                <h3>${esc(rule.preposition)}</h3>
                <p>${esc(rule.rule)}</p>
                ${rule.notes ? `<p class="prep-note">${esc(rule.notes)}</p>` : ''}
            </div>`).join('');
        const examples = (item.examples || []).map((example) => `
            <li><span lang="ru">${esc(example.sentence)}</span>${example.translation ? ` — <em>${esc(example.translation)}</em>` : ''}</li>`).join('');
        return `
            <article class="prep-card result-card">
                <div class="prep-card-header">
                    <h2>${item.icon || ''} ${esc(item.title)}</h2>
                    <div class="prep-card-actions"><button type="button" class="speak-btn" data-speak="${esc(item.title)}" aria-label="Прослушать ${esc(item.title)}">🔊</button><span class="prep-level">Уровень ${esc(item.level || 'A1')}</span></div>
                </div>
                <p class="prep-definition">${esc(item.definition)}</p>
                <div class="prep-rules">${rules}</div>
                ${examples ? `<div class="prep-examples"><h3>Примеры</h3><ul>${examples}</ul></div>` : ''}
            </article>`;
    }

    escapeHtml(value) {
        return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    showError() {
        const container = document.getElementById('prep-rules-container');
        if (container) container.innerHTML = '<div class="prep-empty">Не удалось загрузить справочник. Обновите страницу.</div>';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.appEngine = new RussianPrepositionsEngine();
});
