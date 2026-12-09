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
    }

    normalize(value) {
        return String(value || '').toLowerCase().replace(/ё/g, 'е').replace(/[\u0300-\u036f]/g, '');
    }

    matches(item) {
        const query = this.normalize(this.query.trim());
        return !query || this.normalize(JSON.stringify(item)).includes(query);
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
                ${this.formsTable(item)}
            </article>`;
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
        const rules = this.data.numerals.rules.map((rule) => `
            <div class="decl-rule">
                <h3>${this.esc(rule.range)}</h3>
                <p>${this.esc(rule.rule)}</p>
                <ul>${(rule.examples || []).map((example) => `<li>${this.esc(example)}</li>`).join('')}</ul>
            </div>`).join('');
        const numbers = this.data.numerals.numbers.map((item) => `<span class="decl-number">${this.esc(item.value)} — ${this.esc(item.word)}</span>`).join('');
        return `
            <article class="decl-card result-card">
                <div class="decl-card-header"><h2>Числительные и форма существительного</h2><span class="decl-type">A1–A2</span></div>
                ${rules}
                <h3 class="decl-subhead">Числа</h3>
                <div class="decl-numbers">${numbers}</div>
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
