(() => {
    const state = {
        nouns: [],
        filter: 'all',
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

    function matchesFilter(noun) {
        if (state.filter === 'countable') return noun.countability === 'countable';
        if (state.filter === 'uncountable') return noun.countability === 'uncountable';
        if (state.filter === 'both') return noun.countability === 'both';
        if (state.filter === 'tricky') return ['ies', 'ves', 'oes', 'es', 'os', 'irregular', 'same'].includes(noun.plural_type);
        if (state.filter === 'article') return ['a', 'an'].includes(noun.article);
        return true;
    }

    function matchesQuery(noun, query) {
        if (!query) return true;
        return [
            noun.word,
            noun.plural,
            noun.article,
            noun.countability,
            noun.definition,
            noun.example,
            noun.example_plural,
            noun.note
        ].join(' ').toLowerCase().includes(query);
    }

    function render() {
        const grid = document.getElementById('noun-grid');
        const count = document.getElementById('noun-count');
        if (!grid) return;

        const query = state.query.trim().toLowerCase();
        const visible = state.nouns.filter(noun => matchesFilter(noun) && matchesQuery(noun, query));

        grid.innerHTML = visible.length ? visible.map(noun => `
            <article class="noun-card">
                <div class="noun-card-head">
                    <h3>${esc(noun.word)}</h3>
                    <span class="noun-level">${esc(noun.level)}</span>
                </div>
                <div class="noun-badges">
                    <span class="noun-badge">${esc(noun.countability)}</span>
                    <span class="noun-badge">${noun.plural ? `plural: ${esc(noun.plural)}` : 'no plural'}</span>
                    <span class="noun-badge">article: ${esc(noun.article)}</span>
                </div>
                <p class="noun-definition">${esc(noun.definition)}</p>
                <p class="noun-example">${esc(noun.example)}</p>
                ${noun.example_plural ? `<p class="noun-example">${esc(noun.example_plural)}</p>` : ''}
                ${noun.note ? `<p class="noun-note">${esc(noun.note)}</p>` : ''}
            </article>`).join('') : '<p class="noun-empty">No nouns match that search. Try a shorter word.</p>';

        if (count) count.textContent = `${visible.length} noun${visible.length === 1 ? '' : 's'}`;
    }

    function setFilter(filter) {
        state.filter = filter;
        document.querySelectorAll('.noun-tab').forEach(button => {
            const active = button.dataset.filter === filter;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        });
        render();
    }

    function buildQuestions() {
        const questions = [];

        state.nouns.forEach(noun => {
            if (noun.plural && noun.plural !== noun.word) {
                const distractors = [...new Set(state.nouns
                    .map(item => item.plural)
                    .filter(plural => plural && plural !== noun.plural))];
                questions.push({
                    prompt: `What is the plural of "${noun.word}"?`,
                    answer: noun.plural,
                    options: shuffle([noun.plural, ...shuffle(distractors).slice(0, 3)]),
                    explanation: `${noun.word} → ${noun.plural}`
                });
            }

            if (noun.article === 'a' || noun.article === 'an') {
                questions.push({
                    prompt: `Choose the correct article: ___ ${noun.word}`,
                    answer: noun.article,
                    options: ['a', 'an', 'the', '—'],
                    explanation: `${noun.article} ${noun.word}`
                });
            }

            if (noun.countability === 'uncountable' || noun.countability === 'both') {
                questions.push({
                    prompt: `Is "${noun.word}" countable, uncountable, or both?`,
                    answer: noun.countability === 'both' ? 'Both' : 'Uncountable',
                    options: ['Countable', 'Uncountable', 'Both'],
                    explanation: noun.note || `${noun.word} is ${noun.countability}.`
                });
            }
        });

        return shuffle(questions).slice(0, 10);
    }

    function renderQuestion() {
        const card = document.getElementById('noun-quiz-card');
        if (!card) return;

        if (quiz.index >= quiz.questions.length) {
            card.hidden = false;
            card.innerHTML = `
                <p class="quiz-progress">Quiz complete</p>
                <p class="quiz-prompt">You scored ${quiz.score} / ${quiz.questions.length}.</p>
                <p class="quiz-score">${quiz.score === quiz.questions.length ? 'Clean sweep — plurals and articles are solid.' : 'Review the cards above and try again.'}</p>
                <button type="button" class="noun-primary quiz-next" data-restart>Try again</button>`;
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
            <button type="button" class="noun-primary quiz-next" data-next hidden>Next question →</button>
            <p class="quiz-score">Score: ${quiz.score} / ${quiz.index}</p>`;
    }

    function answerQuestion(index) {
        if (quiz.answered) return;
        const card = document.getElementById('noun-quiz-card');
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
                ? `Correct — ${question.explanation}.`
                : `Not quite. ${question.explanation}.`;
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

        const card = document.getElementById('noun-quiz-card');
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
            const response = await fetch('data/nouns.json');
            state.nouns = await response.json();
            render();
        } catch (error) {
            const grid = document.getElementById('noun-grid');
            if (grid) grid.innerHTML = '<p class="noun-empty">The noun data could not be loaded. Please try again.</p>';
            console.error('Failed to load English noun data:', error);
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const params = new URLSearchParams(window.location.search);
        const initialQuery = params.get('q') || params.get('word') || params.get('noun') || params.get('search') || '';
        state.query = initialQuery;

        const search = document.getElementById('noun-search');
        if (search) {
            search.value = initialQuery;
            search.addEventListener('input', event => {
                state.query = event.target.value;
                render();
            });
        }

        document.querySelectorAll('.noun-tab').forEach(button => {
            button.addEventListener('click', () => setFilter(button.dataset.filter));
        });

        const start = document.getElementById('start-noun-quiz');
        if (start) start.addEventListener('click', startQuiz);

        const card = document.getElementById('noun-quiz-card');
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
