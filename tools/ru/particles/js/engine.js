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
        this.init();
    }

    async init() {
        try {
            this.data = await Promise.all(this.categories.map(async (category) => {
                const response = await fetch(category.file);
                if (!response.ok) throw new Error(`Не удалось загрузить ${category.file}`);
                return { ...(await response.json()), key: category.key, icon: category.icon };
            }));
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
