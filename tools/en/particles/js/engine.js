(() => {
    const CATEGORIES = [
        { id: 'prepositions_place', file: 'prepositions_place.json', label: 'Place' },
        { id: 'prepositions_time', file: 'prepositions_time.json', label: 'Time' },
        { id: 'prepositions_direction', file: 'prepositions_direction.json', label: 'Movement' },
        { id: 'dependent_prepositions', file: 'dependent_prepositions.json', label: 'Dependent' }
    ];

    const state = {
        categories: [],
        activeCategory: 'all',
        query: '',
        rules: []
    };

    const quiz = {
        questions: [],
        index: 0,
        score: 0,
        answered: false
    };

    const esc = value => window.COSYEscape ? COSYEscape.escapeHtml(value) : String(value);
    const escapeRegExp = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    function shuffle(items) {
        const copy = [...items];
        for (let i = copy.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    }

    function ruleMatches(rule, query) {
        if (!query) return true;
        const haystack = [
            rule.preposition,
            rule.rule,
            rule.notes,
            rule.example
        ].join(' ').toLowerCase();
        return haystack.includes(query.toLowerCase());
    }

    function render() {
        const grid = document.getElementById('prep-grid');
        const count = document.getElementById('prep-count');
        if (!grid) return;

        const query = state.query.trim().toLowerCase();
        let shownRules = 0;
        let shownCards = 0;

        const cards = state.categories.map(category => {
            if (state.activeCategory !== 'all' && category.id !== state.activeCategory) return '';
            const rules = category.rules.filter(rule => ruleMatches(rule, query));
            if (!rules.length) return '';
            shownCards += 1;
            shownRules += rules.length;
            return `
                <article class="prep-card" data-category="${esc(category.id)}">
                    <div class="prep-card-head">
                        <h3>${esc(category.title)}</h3>
                        <span class="prep-level">${esc(category.level)}</span>
                    </div>
                    <p class="prep-definition">${esc(category.definition)}</p>
                    <ul class="prep-rule-list">
                        ${rules.map(rule => `
                            <li class="prep-rule">
                                <span class="prep-rule-term">${esc(rule.preposition)}</span>
                                <span class="prep-rule-text">${esc(rule.rule)}</span>
                                ${rule.example ? `<span class="prep-rule-example">${esc(rule.example)}</span>` : ''}
                            </li>`).join('')}
                    </ul>
                </article>`;
        }).filter(Boolean);

        grid.innerHTML = cards.length ? cards.join('') : '<p class="prep-empty">No prepositions match that search. Try a shorter word.</p>';
        if (count) {
            count.textContent = `${shownRules} rule${shownRules === 1 ? '' : 's'} in ${shownCards} categor${shownCards === 1 ? 'y' : 'ies'}`;
        }
    }

    function setCategory(category) {
        state.activeCategory = category;
        document.querySelectorAll('.prep-tab').forEach(button => {
            const active = button.dataset.category === category;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        });
        render();
    }

    function buildQuestions() {
        const eligible = state.rules.filter(rule => {
            if (!rule.example || !rule.preposition) return false;
            return new RegExp(`\\b${escapeRegExp(rule.preposition)}\\b`, 'i').test(rule.example);
        });

        return shuffle(eligible).slice(0, 10).map(rule => {
            const prompt = rule.example.replace(new RegExp(`\\b${escapeRegExp(rule.preposition)}\\b`, 'i'), '_____');
            const distractors = [...new Set(state.rules
                .map(item => item.preposition)
                .filter(preposition => preposition !== rule.preposition))];
            const options = shuffle([rule.preposition, ...shuffle(distractors).slice(0, 3)]);
            return { prompt, answer: rule.preposition, options, category: rule.categoryLabel };
        });
    }

    function renderQuestion() {
        const card = document.getElementById('quiz-card');
        if (!card) return;

        if (quiz.index >= quiz.questions.length) {
            card.hidden = false;
            card.innerHTML = `
                <p class="quiz-progress">Quiz complete</p>
                <p class="quiz-prompt">You scored ${quiz.score} / ${quiz.questions.length}.</p>
                <p class="quiz-score">${quiz.score === quiz.questions.length ? 'Clean sweep — the core patterns are solid.' : 'Review the cards above and try again.'}</p>
                <button type="button" class="prep-primary quiz-next" data-restart>Try again</button>`;
            return;
        }

        const question = quiz.questions[quiz.index];
        quiz.answered = false;
        card.hidden = false;
        card.innerHTML = `
            <p class="quiz-progress">Question ${quiz.index + 1} of ${quiz.questions.length}</p>
            <p class="quiz-prompt">${esc(question.prompt)}</p>
            <div class="quiz-options">
                ${question.options.map((option, index) => `<button type="button" class="quiz-option" data-option-index="${index}">${esc(option)}</button>`).join('')}
            </div>
            <p class="quiz-feedback" role="status" aria-live="polite"></p>
            <button type="button" class="prep-primary quiz-next" data-next hidden>Next question →</button>
            <p class="quiz-score">Score: ${quiz.score} / ${quiz.index}</p>`;
    }

    function answerQuestion(index) {
        if (quiz.answered) return;
        const card = document.getElementById('quiz-card');
        const question = quiz.questions[quiz.index];
        if (!card || !question) return;

        quiz.answered = true;
        const correct = question.options[index] === question.answer;
        if (correct) quiz.score += 1;

        card.querySelectorAll('.quiz-option').forEach((button, optionIndex) => {
            button.disabled = true;
            if (question.options[optionIndex] === question.answer) button.classList.add('correct');
            else if (optionIndex === index) button.classList.add('wrong');
        });

        const feedback = card.querySelector('.quiz-feedback');
        if (feedback) {
            feedback.textContent = correct
                ? `Correct — ${question.answer}.`
                : `Not quite. The answer is ${question.answer}.`;
        }
        const next = card.querySelector('[data-next]');
        if (next) next.hidden = false;
        const score = card.querySelector('.quiz-score');
        if (score) score.textContent = `Score: ${quiz.score} / ${quiz.index + 1}`;
    }

    function startQuiz() {
        quiz.questions = buildQuestions();
        quiz.index = 0;
        quiz.score = 0;
        quiz.answered = false;

        const card = document.getElementById('quiz-card');
        if (!quiz.questions.length) {
            if (card) {
                card.hidden = false;
                card.innerHTML = '<p class="quiz-prompt">No quiz questions are available yet.</p>';
            }
            return;
        }
        renderQuestion();
    }

    async function load() {
        try {
            const responses = await Promise.all(CATEGORIES.map(category => fetch(category.file)));
            const data = await Promise.all(responses.map(response => response.json()));
            state.categories = data.map((category, index) => ({
                ...category,
                id: CATEGORIES[index].id,
                label: CATEGORIES[index].label
            }));
            state.rules = state.categories.flatMap(category => (category.rules || []).map(rule => ({
                ...rule,
                category: category.id,
                categoryLabel: category.label
            })));
            render();
        } catch (error) {
            const grid = document.getElementById('prep-grid');
            if (grid) grid.innerHTML = '<p class="prep-empty">The preposition data could not be loaded. Please try again.</p>';
            console.error('Failed to load English preposition data:', error);
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const params = new URLSearchParams(window.location.search);
        const initialQuery = params.get('q') || params.get('word') || params.get('preposition') || params.get('search') || '';
        state.query = initialQuery;

        const search = document.getElementById('prep-search');
        if (search) {
            search.value = initialQuery;
            search.addEventListener('input', event => {
                state.query = event.target.value;
                render();
            });
        }

        document.querySelectorAll('.prep-tab').forEach(button => {
            button.addEventListener('click', () => setCategory(button.dataset.category));
        });

        const start = document.getElementById('start-quiz');
        if (start) start.addEventListener('click', startQuiz);

        const card = document.getElementById('quiz-card');
        if (card) {
            card.addEventListener('click', event => {
                const option = event.target.closest('[data-option-index]');
                if (option) {
                    answerQuestion(Number(option.dataset.optionIndex));
                    return;
                }
                if (event.target.closest('[data-next]')) {
                    quiz.index += 1;
                    renderQuestion();
                    return;
                }
                if (event.target.closest('[data-restart]')) {
                    startQuiz();
                }
            });
        }

        load();
    });
})();
