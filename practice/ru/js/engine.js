(function () {
    const CASE_LABELS = {
        nom_sing: 'именительном падеже единственного числа',
        gen_sing: 'родительном падеже единственного числа',
        dat_sing: 'дательном падеже единственного числа',
        acc_sing: 'винительном падеже единственного числа',
        ins_sing: 'творительном падеже единственного числа',
        pre_sing: 'предложном падеже единственного числа',
        nom_plur: 'именительном падеже множественного числа',
        gen_plur: 'родительном падеже множественного числа',
        dat_plur: 'дательном падеже множественного числа',
        acc_plur: 'винительном падеже множественного числа',
        ins_plur: 'творительном падеже множественного числа',
        pre_plur: 'предложном падеже множественного числа'
    };
    const GENDERS = { 'Мужской': 'Мужской', 'Женский': 'Женский', 'Средний': 'Средний' };
    const CASE_KEYS = Object.keys(CASE_LABELS);

    let nouns = {};
    let score = 0;
    let total = 0;
    let current = null;
    let answered = false;

    function esc(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function shuffle(items) {
        return items.map((item) => ({ item, order: Math.random() }))
            .sort((left, right) => left.order - right.order)
            .map((entry) => entry.item);
    }

    function pick(list) {
        return list[Math.floor(Math.random() * list.length)];
    }

    function makeQuestion() {
        const lemmas = Object.keys(nouns).filter((lemma) => nouns[lemma].cases && !lemma.includes(' '));
        if (!lemmas.length) return null;
        const lemma = pick(lemmas);
        const data = nouns[lemma];
        if (Math.random() < 0.25) {
            const answer = GENDERS[data.gender] || data.gender;
            const options = shuffle(Object.values(GENDERS).filter((value) => value !== answer).slice(0, 3).concat(answer));
            return {
                topic: 'Род',
                question: `Какого рода слово «${lemma}»?`,
                answer,
                options
            };
        }
        const filled = CASE_KEYS.filter((key) => data.cases[key] && data.cases[key] !== '—');
        if (!filled.length) return null;
        const key = pick(filled);
        const answer = data.cases[key];
        const wrong = shuffle([...new Set(filled.map((item) => data.cases[item]).filter((form) => form && form !== answer))]).slice(0, 3);
        if (wrong.length < 3) {
            const allForms = Object.values(nouns).flatMap((entry) => Object.values(entry.cases || {}))
                .filter((form) => form && form !== '—' && form !== answer);
            wrong.push(...shuffle([...new Set(allForms)]).slice(0, 3 - wrong.length));
        }
        return {
            topic: 'Падежи',
            question: `Какая форма у слова «${lemma}» в ${CASE_LABELS[key]}?`,
            answer,
            options: shuffle([answer, ...wrong.slice(0, 3)])
        };
    }

    function render() {
        current = makeQuestion();
        answered = false;
        const question = document.getElementById('drill-question');
        const options = document.getElementById('drill-options');
        const feedback = document.getElementById('drill-feedback');
        const next = document.getElementById('drill-next');
        const topic = document.getElementById('drill-topic');
        if (!current) {
            question.textContent = 'Не удалось загрузить данные. Обновите страницу.';
            options.innerHTML = '';
            feedback.style.display = 'none';
            next.style.display = 'none';
            return;
        }
        question.textContent = current.question;
        topic.textContent = current.topic;
        feedback.style.display = 'none';
        feedback.textContent = '';
        next.style.display = 'none';
        options.innerHTML = current.options.map((option) => `
            <button type="button" class="ref-btn ref-btn-secondary" data-answer="${esc(option)}">${esc(option)}</button>
        `).join('');
        options.querySelectorAll('button').forEach((button) => {
            button.addEventListener('click', () => check(button.dataset.answer));
        });
    }

    function check(selected) {
        if (answered || !current) return;
        answered = true;
        total += 1;
        const correct = selected === current.answer;
        if (correct) score += 1;
        const feedback = document.getElementById('drill-feedback');
        feedback.style.display = 'inline-block';
        feedback.style.background = correct ? '#dcfce7' : '#fee2e2';
        feedback.style.color = correct ? '#166534' : '#991b1b';
        feedback.textContent = correct ? '✅ Правильно!' : `❌ Ошибка. Правильный ответ: ${current.answer}`;
        document.querySelectorAll('#drill-options button').forEach((button) => { button.disabled = true; });
        const next = document.getElementById('drill-next');
        next.style.display = 'inline-block';
        next.focus();
        document.getElementById('drill-score').textContent = `Правильно: ${score} из ${total}`;
    }

    async function init() {
        try {
            const response = await fetch('../../tools/ru/rod-padezhi/data/nouns.json');
            if (!response.ok) throw new Error('nouns');
            nouns = await response.json();
            render();
            document.getElementById('drill-next').addEventListener('click', render);
        } catch (error) {
            const question = document.getElementById('drill-question');
            if (question) question.textContent = 'Не удалось загрузить данные. Обновите страницу.';
        }
    }

    window.addEventListener('DOMContentLoaded', init);
})();
