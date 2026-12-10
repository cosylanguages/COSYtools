(() => {
    const state = {
        patterns: [],
        category: 'all',
        query: ''
    };

    const quiz = {
        questions: [],
        index: 0,
        score: 0,
        answered: false
    };

    const esc = value => window.COSYEscape ? COSYEscape.escapeHtml(value) : String(value);

    function shuffle(items) {
        const copy = [...items];
        for (let i = copy.length - 1; i > 0; i -= 1) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    }

    function matches(pattern) {
        if (state.category !== 'all' && pattern.category !== state.category) return false;
        if (!state.query) return true;
        return [
            pattern.id,
            pattern.id.replace(/-/g, ' '),
            pattern.category,
            pattern.pattern,
            pattern.explanation,
            pattern.common_error,
            ...(pattern.examples || [])
        ].join(' ').toLowerCase().includes(state.query);
    }

    function render() {
        const grid = document.getElementById('syntax-grid');
        const count = document.getElementById('syntax-count');
        if (!grid) return;

        const visible = state.patterns.filter(matches);
        grid.innerHTML = visible.length ? visible.map(pattern => `
            <article class="syntax-card">
                <div class="syntax-card-head">
                    <h3>${esc(pattern.category)}</h3>
                    <span class="syntax-level">${esc(pattern.level)}</span>
                </div>
                <div class="syntax-badges">
                    <span class="syntax-badge">${esc(pattern.id.replace(/-/g, ' '))}</span>
                </div>
                <p class="syntax-pattern">${esc(pattern.pattern)}</p>
                <p class="syntax-definition">${esc(pattern.explanation)}</p>
                <ul class="syntax-examples">
                    ${(pattern.examples || []).map(example => `<li>${esc(example)}</li>`).join('')}
                </ul>
                ${pattern.common_error ? `<p class="syntax-error"><strong>Common error:</strong> ${esc(pattern.common_error)}</p>` : ''}
            </article>`).join('') : '<p class="syntax-empty">No patterns match that search. Try a shorter keyword.</p>';

        if (count) count.textContent = `${visible.length} pattern${visible.length === 1 ? '' : 's'}`;
    }

    function setCategory(category) {
        state.category = category;
        document.querySelectorAll('.syntax-tab').forEach(button => {
            const active = button.dataset.category === category;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        });
        render();
    }

    function buildQuestions() {
        return shuffle(state.patterns.filter(pattern => pattern.quiz)).slice(0, 10).map(pattern => {
            const options = shuffle(pattern.quiz.options);
            return {
                prompt: pattern.quiz.prompt,
                options,
                answer: pattern.quiz.options[pattern.quiz.answer],
                explanation: pattern.quiz.explanation
            };
        });
    }

    function renderQuestion() {
        const card = document.getElementById('syntax-quiz-card');
        if (!card) return;

        if (quiz.index >= quiz.questions.length) {
            card.hidden = false;
            card.innerHTML = `
                <p class="quiz-progress">Quiz complete</p>
                <p class="quiz-prompt">You scored ${quiz.score} / ${quiz.questions.length}.</p>
                <p class="quiz-score">${quiz.score === quiz.questions.length ? 'Clean sweep — the patterns are solid.' : 'Review the cards above and try again.'}</p>
                <button type="button" class="syntax-primary quiz-next" data-restart>Try again</button>`;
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
            <button type="button" class="syntax-primary quiz-next" data-next hidden>Next question →</button>
            <p class="quiz-score">Score: ${quiz.score} / ${quiz.index}</p>`;
    }

    function answerQuestion(index) {
        if (quiz.answered) return;
        const card = document.getElementById('syntax-quiz-card');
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
                ? `Correct — ${question.explanation}`
                : `Not quite. ${question.explanation}`;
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

        const card = document.getElementById('syntax-quiz-card');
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
            const response = await fetch('data/patterns.json');
            state.patterns = await response.json();
            render();
        } catch (error) {
            const grid = document.getElementById('syntax-grid');
            if (grid) grid.innerHTML = '<p class="syntax-empty">The syntax data could not be loaded. Please try again.</p>';
            console.error('Failed to load English syntax data:', error);
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const params = new URLSearchParams(window.location.search);
        const initialQuery = params.get('q') || params.get('pattern') || params.get('search') || '';
        state.query = initialQuery.trim().toLowerCase();

        const search = document.getElementById('syntax-search');
        if (search) {
            search.value = initialQuery;
            search.addEventListener('input', event => {
                state.query = event.target.value.trim().toLowerCase();
                render();
            });
        }

        document.querySelectorAll('.syntax-tab').forEach(button => {
            button.addEventListener('click', () => setCategory(button.dataset.category));
        });

        const start = document.getElementById('start-syntax-quiz');
        if (start) start.addEventListener('click', startQuiz);

        const card = document.getElementById('syntax-quiz-card');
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
                if (event.target.closest('[data-restart]')) startQuiz();
            });
        }

        load();
    });
})();
