const RU_VERB_FAMILY_PREFIXES = [
    'произ', 'противо', 'пере', 'пред', 'под', 'над', 'об', 'от', 'до', 'за',
    'на', 'по', 'при', 'про', 'раз', 'рас', 'воз', 'вос', 'из', 'ис', 'низ',
    'нис', 'без', 'бес', 'вз', 'вс', 'вы', 'у', 'с', 'в', 'о', 'пре', 'сверх',
    'через', 'меж', 'недо', 'полу', 'само', 'взо', 'изо', 'ото', 'подо',
    'разо', 'со', 'во', 'обо', 'надо', 'низо'
].sort((a, b) => b.length - a.length);

const RU_VERB_FAMILY_ALIASES = {
    'пойти': { base: 'идти', prefix: 'по' },
    'прийти': { base: 'идти', prefix: 'при' },
    'уйти': { base: 'идти', prefix: 'у' },
    'войти': { base: 'идти', prefix: 'в' },
    'выйти': { base: 'идти', prefix: 'вы' },
    'дойти': { base: 'идти', prefix: 'до' },
    'зайти': { base: 'идти', prefix: 'за' },
    'перейти': { base: 'идти', prefix: 'пере' },
    'подойти': { base: 'идти', prefix: 'под' },
    'отойти': { base: 'идти', prefix: 'от' },
    'пройти': { base: 'идти', prefix: 'про' },
    'сойти': { base: 'идти', prefix: 'со' },
    'обойти': { base: 'идти', prefix: 'об' },
    'найти': { base: 'идти', prefix: 'на' },
    'разойтись': { base: 'идти', prefix: 'раз' },
    'сойтись': { base: 'идти', prefix: 'со' },
    'загордиться': { base: 'гордиться', prefix: 'за' },
    'заинтересоваться': { base: 'интересоваться', prefix: 'за' }
};

const RU_VERB_FAMILY_FALSE_BASES = new Set(['сесть']);

class RussianConjugationEngine extends ConjugatorEngineBase {
    constructor() {
        super({
            storeKey: 'cosy-ru-spryazhenie',
            practiceOptions: {
                conjugateTenses: ['pres', 'fut', 'past'],
                labels: {
                    typeBadge: 'Спряжение',
                    practiceTitle: 'Практика',
                    level: 'Уровень',
                    round: 'Раунд',
                    of: 'из',
                    conjugatePrompt: '✍️ Проспрягайте глагол',
                    tense: 'Время',
                    placeholder: 'Введите форму...',
                    form: 'форма',
                    submit: 'Проверить все формы ➔',
                    continue: 'Продолжить ➔',
                    correct: 'Верно',
                    incorrectExpected: 'Неверно, ожидалось:',
                    perfect: '🎉 Отлично! Все формы верны!',
                    roundResults: '📊 Результат:',
                    formsCorrect: 'форм верно',
                    mastery: '⭐ Освоение',
                    masteryLevel: 'Уровень',
                    completeTitle: 'Раунд завершён!',
                    completeText: 'Отлично! Верных ответов:',
                    outOf: 'из',
                    correctly: '',
                    points: 'Очки',
                    mastered: 'Освоено',
                    streak: 'Серия дней',
                    reviewWeak: '🔁 Повторить слабые места',
                    done: '✅ На сегодня всё',
                    tenseNames: {
                        pres: 'Настоящее время',
                        past: 'Прошедшее время',
                        fut: 'Будущее время',
                        cond: 'Условное наклонение',
                        impv: 'Повелительное наклонение',
                        part: 'Причастие',
                        ger: 'Деепричастие'
                    },
                    pronouns: {
                        6: ['я', 'ты', 'он/она', 'мы', 'вы', 'они'],
                        4: ['он', 'она', 'оно', 'они']
                    }
                }
            }
        });
        this.verbFilters = { conjugation: 'all', aspect: 'all', tense: 'all' };
        this.emptyFilterMessage = 'Нет глаголов с выбранными фильтрами. Измените спряжение, вид или время.';
        this.familyRootCache = new Map();
        const basePoolProvider = this.practice && this.practice.poolProvider;
        if (basePoolProvider) {
            this.practice.poolProvider = (level, type, weakSpot, extra) => {
                this.practice.disableSrsFallback = this.verbFilters.tense !== 'all';
                return basePoolProvider(level, type, weakSpot, extra).filter((item) =>
                    this.matchesVerbFilters(item.entry || item.data) &&
                    (this.verbFilters.tense === 'all' || item.tenseName === this.verbFilters.tense)
                );
            };
        }
    }

    async init() {
        await super.init();
        this.bindVerbFilters();
    }

    matchesVerbFilters(data) {
        if (!data) return false;
        if (this.verbFilters.conjugation !== 'all' && data.conjugation !== this.verbFilters.conjugation) return false;
        if (this.verbFilters.aspect !== 'all' && data.aspect !== this.verbFilters.aspect) return false;
        return true;
    }

    matchesPracticeFilter(data) {
        return this.matchesVerbFilters(data);
    }

    bindVerbFilters() {
        const bind = (id, key) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.value = this.verbFilters[key];
            el.addEventListener('change', () => {
                this.verbFilters[key] = el.value;
                if (this.isGameActive && this.practice) this.practice.startSession();
            });
        };
        bind('verb-conjugation-filter', 'conjugation');
        bind('verb-aspect-filter', 'aspect');
        bind('verb-tense-filter', 'tense');
    }

    handleInput(query) {
        const norm = (value, foldYo = true) => {
            const text = value.trim().toLowerCase().replace(/[\u0300-\u036f]/g, '');
            return foldYo ? text.replace(/ё/g, 'е') : text;
        };
        const normForm = (value, foldYo = true) => norm(String(value).replace(/^(я|ты|он\/она|он|она|оно|мы|вы|они)\s+/i, '').replace(/!$/, ''), foldYo);
        const foldYo = !norm(query, false).includes('ё');
        const q = norm(query, foldYo);
        const box = document.getElementById('search-suggestions');
        if (!q) { box.innerHTML = ''; box.style.display = 'none'; return; }
        const keys = Object.keys(this.verbDb);
        const match = (value) => {
            const text = norm(value, foldYo);
            return text.startsWith(q) || (!foldYo && text.includes(q));
        };
        const matchForm = (value) => {
            const text = normForm(value, foldYo);
            return text.startsWith(q) || (!foldYo && text.includes(q));
        };
        const baseMatches = keys.filter(match);
        const formMatches = baseMatches.length ? [] : keys.filter((v) =>
            Object.values(this.verbDb[v].tenses || {}).flat().some(matchForm));
        const matches = [...new Set([...baseMatches, ...formMatches])].slice(0, 6);
        if (!matches.length) { box.innerHTML = ''; box.style.display = 'none'; return; }
        const esc = COSYEscape.escapeHtml;
        box.innerHTML = matches.map((v) => `
                <button type="button" class="suggestion-item" data-key="${esc(v)}">
                    <span><strong>${esc(v)}</strong></span>
                    <span>${esc(this.formatGroup(this.verbDb[v].group))}</span>
                </button>
            `).join('');
        box.style.display = 'block';
    }

    searchVerb(query) {
        const norm = (value, foldYo = true) => {
            const text = value.trim().toLowerCase().replace(/[\u0300-\u036f]/g, '');
            return foldYo ? text.replace(/ё/g, 'е') : text;
        };
        const normForm = (value, foldYo = true) => norm(String(value).replace(/^(я|ты|он\/она|он|она|оно|мы|вы|они)\s+/i, '').replace(/!$/, ''), foldYo);
        const foldYo = !norm(query, false).includes('ё');
        const q = norm(query, foldYo);
        const box = document.getElementById('search-suggestions');
        if (box) box.style.display = 'none';
        const keys = Object.keys(this.verbDb);
        const key = keys.find((v) => norm(v, foldYo) === q)
            || keys.find((v) => Object.values(this.verbDb[v].tenses || {}).flat().some((form) => normForm(form, foldYo) === q))
            || keys.find((v) => norm(v, foldYo).startsWith(q));
        if (key) {
            this.renderVerb(key, this.verbDb[key]);
        } else if (q) {
            this.renderVerb(q, {
                group: 'не найден',
                pair: '—',
                level: '—',
                definition: `Глагол «${q}» отсутствует в базе. Проверьте написание или выберите вариант из подсказок.`,
                usage_hint: '',
                antonyms: [],
                tenses: {},
                irregular: false,
                notFound: true
            });
        }
    }

    formatColorCoded(form, isIrregular = false) {
        if (isIrregular) {
            return COSYEscape.escapeHtml(form);
        }
        const endings = ['ешь', 'ет', 'ем', 'ете', 'ют', 'ит', 'им', 'ите', 'ат', 'ят', 'ла', 'ло', 'ли', 'ю', 'у', 'л'];
        let words = form.split(' ');
        let lastWord = words.pop();
        words = words.map(COSYEscape.escapeHtml);
        for (let end of endings) {
            let clean = lastWord.replace(/[\u0300-\u036f]/g, "");
            if (clean.endsWith(end) && clean.length > end.length) {
                let stem = lastWord.slice(0, -end.length);
                let actualEnd = lastWord.slice(-end.length);
                words.push(`<span class="stem">${COSYEscape.escapeHtml(stem)}</span><span class="ending">${COSYEscape.escapeHtml(actualEnd)}</span>`);
                return words.join(' ');
            }
        }
        words.push(COSYEscape.escapeHtml(lastWord));
        return words.join(' ');
    }

    familyBaseInfo(verb) {
        if (RU_VERB_FAMILY_ALIASES[verb]) return RU_VERB_FAMILY_ALIASES[verb];
        if (RU_VERB_FAMILY_FALSE_BASES.has(verb)) return null;
        const bare = verb.endsWith('ся') ? verb.slice(0, -2) : verb;
        for (const prefix of RU_VERB_FAMILY_PREFIXES) {
            for (const variant of [prefix, `${prefix}ъ`]) {
                if (!bare.startsWith(variant) || bare.length <= variant.length) continue;
                const candidate = bare.slice(variant.length);
                if (candidate === verb || !Object.prototype.hasOwnProperty.call(this.verbDb, candidate)) continue;
                // Prefixes ending in a consonant take ъ before е/ё/ю/я (съесть, въехать).
                if (/^[еёюя]/i.test(candidate) && /[бвгджзклмнпрстфхцчшщ]$/i.test(variant.replace(/ъ$/, '')) && !variant.endsWith('ъ')) continue;
                return { base: candidate, prefix: variant.replace(/ъ$/, '') };
            }
        }
        return null;
    }

    familyRoot(verb) {
        if (this.familyRootCache.has(verb)) return this.familyRootCache.get(verb);
        const seen = new Set([verb]);
        let current = verb;
        while (true) {
            const info = this.familyBaseInfo(current);
            if (!info || seen.has(info.base)) break;
            current = info.base;
            seen.add(current);
        }
        const root = current === verb ? '' : current;
        this.familyRootCache.set(verb, root);
        return root;
    }

    familyMembers(root) {
        return Object.keys(this.verbDb)
            .filter((verb) => verb !== root && this.familyRoot(verb) === root)
            .sort((a, b) => a.localeCompare(b, 'ru'));
    }

    familyPrefix(verb, root) {
        const info = this.familyBaseInfo(verb);
        if (info && info.prefix) return info.prefix;
        const bare = verb.endsWith('ся') ? verb.slice(0, -2) : verb;
        if (bare.endsWith(root)) return bare.slice(0, bare.length - root.length).replace(/ъ$/, '');
        return '';
    }

    renderVerbFamily(verb, data) {
        const container = document.getElementById('verb-family-container');
        const note = document.getElementById('verb-family-note');
        const pills = document.getElementById('verb-family-pills');
        if (!container || !note || !pills) return;

        let root = this.familyRoot(verb);
        if (!root) {
            const derived = this.familyMembers(verb);
            if (derived.length) root = verb;
        }

        if (!root) {
            note.textContent = 'В базе пока нет однокоренных глаголов с приставками.';
            pills.innerHTML = '';
            container.style.display = 'flex';
            return;
        }

        const members = [root, ...this.familyMembers(root)];
        const rootGroup = this.verbDb[root]?.group ? ` — ${this.formatGroup(this.verbDb[root].group)}` : '';
        note.textContent = `Общая основа: «${root}»${rootGroup}. Приставки меняют значение, но спряжение сохраняется.`;
        const esc = COSYEscape.escapeHtml;
        pills.innerHTML = members.map((member) => {
            const current = member === verb;
            const prefix = member === root ? 'основа' : `${this.familyPrefix(member, root)}-`;
            return `<button type="button" class="family-pill${current ? ' is-current' : ''}" data-key="${esc(member)}" aria-current="${current ? 'true' : 'false'}" onclick="appEngine.searchVerb(this.dataset.key)">
                <span class="family-prefix">${esc(prefix)}</span>
                <span class="family-form">${esc(member)}</span>
            </button>`;
        }).join('');
        container.style.display = 'flex';
    }

    formatRoman(text) {
        return String(text || '').replace(/\bII\b/g, '2-е').replace(/\bI\b/g, '1-е');
    }

    formatGroup(group) {
        return this.formatRoman(group);
    }

    defaultGrammarRule(data) {
        const rules = {
            '1-е': '1-е спряжение: окончания -у/-ю, -ешь, -ет, -ем, -ете, -ут/-ют.',
            '2-е': '2-е спряжение: окончания -у/-ю, -ишь, -ит, -им, -ите, -ат/-ят.',
            'разноспрягаемое': 'Разноспрягаемый глагол: формы сочетают окончания 1-го и 2-го спряжения, их нужно запомнить.',
            'особое': 'Особое спряжение: формы образуются от особой основы или имеют архаичные окончания.'
        };
        const base = rules[data.conjugation] || 'Обратите внимание на окончания: они показывают лицо, число и время.';
        if (data.aspect === 'СВ') {
            return `${base} Совершенный вид не имеет настоящего времени; будущее образуется простой формой.`;
        }
        if (data.aspect === 'НСВ') {
            return `${base} Несовершенный вид образует будущее с помощью «буду + инфинитив».`;
        }
        return base;
    }

    renderVerb(verb, data) {
        for (const id of ['pres', 'past', 'fut', 'cond', 'impv', 'part']) {
            const list = document.getElementById(`tense-${id}`);
            if (list) list.innerHTML = '';
        }
        document.getElementById('empty-state').style.display = 'none';
        document.getElementById('verb-result-container').style.display = 'block';
        document.getElementById('verb-infinitive').textContent = data.infinitive || verb;
        const verbSpeak = document.getElementById('verb-speak-btn');
        if (verbSpeak) verbSpeak.dataset.speak = data.infinitive || verb;
        document.getElementById('verb-group-badge').textContent = data.notFound ? '—' : this.formatGroup(data.group);
        document.getElementById('verb-aspect-badge').textContent = data.notFound ? '' : `Пара: ${data.pair_infinitive || data.pair || '—'}`;

        let regBadge = document.getElementById('verb-regularity-badge');
        if (!regBadge) {
            regBadge = document.createElement('span');
            regBadge.id = 'verb-regularity-badge';
            document.getElementById('verb-aspect-badge').insertAdjacentElement('afterend', regBadge);
        }
        regBadge.textContent = data.notFound ? '—' : (data.irregular ? 'Неправильный' : 'Правильный');
        regBadge.className = `badge ${data.irregular ? 'irregular-badge' : 'regular-badge'}`;

        let levelBadge = document.getElementById('verb-cefr-badge');
        if (!levelBadge) {
            levelBadge = document.createElement('span');
            levelBadge.id = 'verb-cefr-badge';
            levelBadge.className = 'badge cefr-badge';
            document.getElementById('verb-aspect-badge').insertAdjacentElement('afterend', levelBadge);
        }
        levelBadge.textContent = data.notFound ? '—' : `Уровень: ${data.level || 'A1'}`;
        document.getElementById('verb-definition').textContent = data.definition;

        const usageBox = document.getElementById('usage-container');
        const usageHintEl = document.getElementById('verb-usage-hint');
        if (usageHintEl && usageBox) {
            const hint = this.sanitizeUsageHint(data.usage_hint, verb);
            if (hint) {
                usageHintEl.textContent = hint;
                usageBox.style.display = 'flex';
            } else {
                usageBox.style.display = 'none';
            }
        }

        const ruleBox = document.getElementById('grammar-rule-container');
        const ruleTextEl = document.getElementById('grammar-rule-text');
        if (ruleTextEl && ruleBox) {
            const rule = this.formatRoman(data.grammar_rule || this.defaultGrammarRule(data));
            if (rule) {
                ruleTextEl.textContent = rule;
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
                const exists = Object.keys(this.verbDb).some((v) => norm(v) === norm(a));
                return exists
                    ? `<button class="antonym-pill" onclick="appEngine.searchVerb('${a}')">↔ ${a}</button>`
                    : `<span class="antonym-pill">↔ ${a}</span>`;
            }).join('');
        } else document.getElementById('antonyms-container').style.display = 'none';
        if (!data.notFound) {
            this.renderVerbFamily(verb, data);
        } else {
            const familyBox = document.getElementById('verb-family-container');
            if (familyBox) familyBox.style.display = 'none';
        }

        const pronounsPres = ['я', 'ты', 'он/она́', 'мы', 'вы', 'они́'];
        const pronounsPast = ['он', 'она́', 'оно́', 'они́'];
        const showCard = (list, visible) => {
            if (!list) return;
            const card = list.closest('.tense-card');
            if (card) card.style.display = visible ? '' : 'none';
        };
        const stripPronoun = (f, re) => f.replace(re, '').trim();

        const listPres = document.getElementById('tense-pres');
        const pres = data.tenses.pres || [];
        if (listPres) {
            if (pres.length) {
                listPres.innerHTML = pres.map((f, i) => {
                    const cleanForm = stripPronoun(f, /^(я|ты|он\/она́?|он|она|мы|вы|они́|они)\s+/i);
                    return `<li><span class="pronoun">${pronounsPres[i] || ''}</span> <span>${this.formatColorCoded(cleanForm, data.irregular)}</span></li>`;
                }).join('');
            } else listPres.innerHTML = '';
            showCard(listPres, pres.length > 0);
        }

        const listPast = document.getElementById('tense-past');
        const past = data.tenses.past || [];
        if (listPast) {
            if (past.length) {
                listPast.innerHTML = past.map((f, i) => {
                    const cleanForm = stripPronoun(f, /^(он|она́|она|оно́|оно|они́|они)\s+/i);
                    return `<li><span class="pronoun">${pronounsPast[i] || ''}</span> <span>${this.formatColorCoded(cleanForm, data.irregular)}</span></li>`;
                }).join('');
            } else listPast.innerHTML = '';
            showCard(listPast, past.length > 0);
        }

        const listFut = document.getElementById('tense-fut');
        const fut = data.tenses.fut || [];
        if (listFut) {
            if (fut.length) {
                listFut.innerHTML = fut.map((f, i) => {
                    const cleanForm = stripPronoun(f, /^(я|ты|он\/она́?|он|она|мы|вы|они́|они)\s+/i);
                    return `<li><span class="pronoun">${pronounsPres[i] || ''}</span> <span>${COSYEscape.escapeHtml(cleanForm)}</span></li>`;
                }).join('');
            } else listFut.innerHTML = '';
            showCard(listFut, fut.length > 0);
        }

        const listCond = document.getElementById('tense-cond');
        const cond = data.tenses.cond || [];
        if (listCond) {
            if (cond.length) {
                const condRows = [];
                cond.forEach((f, i) => {
                    const parts = f.includes(' / ') ? f.split(' / ') : [f];
                    parts.forEach((part) => {
                        const match = part.match(/^(он|она́|она|оно́|оно|они́|они)\s+/i);
                        condRows.push({
                            pronoun: match ? match[1] : (pronounsPres[i] || ''),
                            form: stripPronoun(part, /^(я|ты|он\/она́?|он|она|мы|вы|они́|они)\s+/i)
                        });
                    });
                });
                listCond.innerHTML = condRows.map(({ pronoun, form }) =>
                    `<li><span class="pronoun">${pronoun}</span> <span>${COSYEscape.escapeHtml(form)}</span></li>`
                ).join('');
            } else listCond.innerHTML = '';
            showCard(listCond, cond.length > 0);
        }

        const listImpv = document.getElementById('tense-impv');
        const impv = data.tenses.impv || [];
        if (listImpv) {
            listImpv.innerHTML = impv.length === 1 && impv[0] === '—'
                ? '<li><span>—</span></li>'
                : impv.map((f, i) => `
                <li><span class="pronoun">${i === 0 ? '(ты)' : '(вы)'}</span> <span>${COSYEscape.escapeHtml(f)}</span></li>
            `).join('');
            showCard(listImpv, impv.length > 0);
        }

        const listPart = document.getElementById('tense-part');
        const part = data.tenses.part || [];
        const ger = data.tenses.ger || [];
        const partItems = [];
        if (part[0]) partItems.push(['наст. прич.', part[0]]);
        if (part[1]) partItems.push(['прош. прич.', part[1]]);
        if (ger[0]) partItems.push(['деепр. наст.', ger[0]]);
        if (ger[1]) partItems.push(['деепр. прош.', ger[1]]);
        if (listPart) {
            listPart.innerHTML = partItems.map(([label, form]) => `
                <li><span class="pronoun">${label}</span> <span>${COSYEscape.escapeHtml(form)}</span></li>
            `).join('');
            showCard(listPart, partItems.length > 0);
        }
        for (const id of ['pres', 'past', 'fut', 'cond', 'impv', 'part']) {
            const list = document.getElementById(`tense-${id}`);
            const card = list && list.closest('.tense-card');
            if (card) card.hidden = !list.children.length;
        }
        if (!data.notFound && window.COSYVerbFamilies) window.COSYVerbFamilies.render('ru', verb, document.getElementById('verb-result-container'), v => this.searchVerb(v));
    }

    setPracticeMode(mode) {
        this.gamePracticeMode = mode;
        const cBtn = document.getElementById('mode-conj-btn');
        const iBtn = document.getElementById('mode-irregular-btn');
        const gBtn = document.getElementById('mode-gov-btn');
        if (cBtn) cBtn.className = mode === 'conjugation' ? 'badge active-mode' : 'badge';
        if (gBtn) gBtn.className = mode === 'government' ? 'badge active-mode' : 'badge';
        if (iBtn) iBtn.className = mode === 'irregular' ? 'badge active-mode' : 'badge';
        this.nextGameQuestion();
    }

    nextGameQuestion() {
        if (this.gamePracticeMode === 'irregular') {
            this.nextIrregularQuestion();
            return;
        }
        if (this.gamePracticeMode === 'government') {
            this.nextGovernmentQuestion();
            return;
        }
        const inputGroup = document.querySelector('.game-input-group');
        const mcGroup = document.getElementById('game-mc-options');
        if (inputGroup) inputGroup.style.display = 'flex';
        if (mcGroup) mcGroup.style.display = 'none';
        const verbs = Object.keys(this.verbDb).filter(v => {
            const t = this.verbDb[v].tenses;
            return t && Array.isArray(t.pres) && t.pres.length > 0;
        });
        if (verbs.length === 0) return;
        const randomVerb = verbs[Math.floor(Math.random() * verbs.length)];
        const data = this.verbDb[randomVerb];
        const pronouns = ['я', 'ты', 'он/она', 'мы', 'вы', 'они'];
        const pIdx = Math.floor(Math.random() * 6);
        const presForms = data.tenses.pres || [];
        const rawTarget = presForms[pIdx];
        if (!rawTarget) return;
        const target = rawTarget.replace(/[\u0300-\u036f]/g, "").replace(/^(я|ты|он\/она́?|мы|вы|они́)\s+/i, '').trim();

        this.currentQuestion = { verb: randomVerb, pronoun: pronouns[pIdx], expected: target };
        document.getElementById('game-verb-prompt').textContent = randomVerb;
        document.getElementById('game-pronoun-prompt').textContent = pronouns[pIdx];
        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
        const inp = document.getElementById('game-answer-input');
        inp.value = ''; inp.disabled = false; inp.focus();
    }

    nextIrregularQuestion() {
        const inputGroup = document.querySelector('.game-input-group');
        const mcGroup = document.getElementById('game-mc-options');
        if (inputGroup) inputGroup.style.display = 'flex';
        if (mcGroup) mcGroup.style.display = 'none';

        const verbs = Object.keys(this.verbDb).filter(verb => this.verbDb[verb].irregular === true);
        if (verbs.length === 0) return;

        const verb = verbs[Math.floor(Math.random() * verbs.length)];
        const data = this.verbDb[verb];
        const tenseKeys = ['pres', 'past'].filter(k => Array.isArray(data.tenses[k]) && data.tenses[k].length > 0);
        if (tenseKeys.length === 0) return;
        const tenseKey = tenseKeys[Math.floor(Math.random() * tenseKeys.length)];
        const forms = data.tenses[tenseKey] || [];
        const pIdx = Math.floor(Math.random() * forms.length);
        const pronouns = tenseKey === 'past' ? ['он', 'она', 'оно', 'они'] : ['я', 'ты', 'он/она', 'мы', 'вы', 'они'];
        const target = (forms[pIdx] || '')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/^(я|ты|он\/она́?|он|она́|она|оно́|оно|мы|вы|они́|они)\s+/i, '')
            .trim();

        this.currentQuestion = { verb, pronoun: pronouns[pIdx] || 'они', expected: target };
        document.getElementById('game-verb-prompt').textContent = verb;
        document.getElementById('game-tense-badge').textContent = tenseKey === 'pres' ? 'Настоящее время' : 'Прошедшее время';
        document.getElementById('game-pronoun-prompt').textContent = `${this.irregularFamily(data)} · ${this.currentQuestion.pronoun}`;
        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
        const input = document.getElementById('game-answer-input');
        input.value = ''; input.disabled = false; input.focus();
    }

    irregularFamily(data) {
        if (data.conjugation === 'разноспрягаемое') return `Разноспрягаемый · вид: ${data.pair_infinitive || data.pair || '—'}`;
        if (data.conjugation === 'особое') return `Особое спряжение · вид: ${data.pair_infinitive || data.pair || '—'}`;
        return `Неправильный глагол · вид: ${data.pair_infinitive || data.pair || '—'}`;
    }

    sanitizeUsageHint(hint, verb) {
        if (!hint) return '';
        let clean = hint;

        if (verb) {
            const verbEscaped = verb.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
            clean = clean.replace(new RegExp(`^${verbEscaped}\\s+`, 'i'), '');
            clean = clean.replace(new RegExp(`\\b${verbEscaped}\\b`, 'gi'), '');
        }

        clean = clean.replace(/^\+\s*/, '').replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim();
        return clean || hint.replace(/^\+\s*/, '');
    }

    nextGovernmentQuestion() {
        const inputGroup = document.querySelector('.game-input-group');
        let mcGroup = document.getElementById('game-mc-options');
        if (inputGroup) inputGroup.style.display = 'none';
        if (!mcGroup) {
            mcGroup = document.createElement('div');
            mcGroup.id = 'game-mc-options';
            mcGroup.className = 'mc-options-grid';
            document.querySelector('.game-prompt-box').insertAdjacentElement('afterend', mcGroup);
        }
        mcGroup.style.display = 'grid';

        const verbsWithHints = Object.keys(this.verbDb).filter(k => this.verbDb[k].usage_hint);
        if (verbsWithHints.length === 0) return;

        const targetVerb = verbsWithHints[Math.floor(Math.random() * verbsWithHints.length)];
        const correctRawHint = this.verbDb[targetVerb].usage_hint;
        const correctHint = this.sanitizeUsageHint(correctRawHint, targetVerb);

        const allSanitizedHints = [];
        for (const v of verbsWithHints) {
            const sanitized = this.sanitizeUsageHint(this.verbDb[v].usage_hint, v);
            if (sanitized && sanitized !== correctHint && !allSanitizedHints.includes(sanitized)) {
                allSanitizedHints.push(sanitized);
            }
        }

        allSanitizedHints.sort(() => 0.5 - Math.random());
        const distractors = allSanitizedHints.slice(0, 3);
        const options = [correctHint, ...distractors].sort(() => 0.5 - Math.random());

        this.currentQuestion = { verb: targetVerb, expected: correctHint, isGovernment: true };

        document.getElementById('game-verb-prompt').textContent = targetVerb;
        document.getElementById('game-tense-badge').textContent = 'Управление и предлоги';
        document.getElementById('game-pronoun-prompt').textContent = 'Выберите верный вариант:';

        mcGroup.innerHTML = options.map(opt => `
            <button class="mc-option-btn" onclick="appEngine.checkGovernmentChoice('${opt.replace(/'/g, "\\'")}')">${opt}</button>
        `).join('');

        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
    }

    checkGovernmentChoice(selected) {
        if (!this.currentQuestion) return;
        const isCorrect = selected === this.currentQuestion.expected;
        const feedback = document.getElementById('game-feedback-box');
        feedback.style.display = 'block';

        if (isCorrect) {
            this.gameScore += 10; this.gameStreak += 1;
            feedback.className = 'feedback-card correct';
            feedback.innerHTML = `✅ Отлично! <strong>${this.currentQuestion.verb}</strong> ➔ ${selected} (+10 очков).`;
        } else {
            this.gameStreak = 0;
            feedback.className = 'feedback-card wrong';
            feedback.innerHTML = `❌ Ошибка! Правильно: <strong>${this.currentQuestion.verb}</strong> ➔ <strong>${this.currentQuestion.expected}</strong>.`;
        }
        document.getElementById('game-score').textContent = this.gameScore;
        document.getElementById('game-streak').textContent = this.gameStreak;
        document.getElementById('game-next-btn').style.display = 'block';
    }

    normalizeGameAnswer(value) {
        return String(value || '')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/ё/g, 'е')
            .replace(/^(я|ты|он\/она́?|он|она|оно|мы|вы|они́|они)\s+/i, '')
            .trim();
    }

    checkGameAnswer() {
        if (!this.currentQuestion) return;
        const answer = document.getElementById('game-answer-input').value.trim();
        const feedback = document.getElementById('game-feedback-box');
        feedback.style.display = 'block';
        if (this.normalizeGameAnswer(answer) === this.normalizeGameAnswer(this.currentQuestion.expected)) {
            this.gameScore += 10; this.gameStreak += 1;
            feedback.className = 'feedback-card correct';
            feedback.innerHTML = `✅ Отлично! <strong>${this.currentQuestion.pronoun} ${this.currentQuestion.expected}</strong> (+10 очков).`;
        } else {
            this.gameStreak = 0;
            feedback.className = 'feedback-card wrong';
            feedback.innerHTML = `❌ Ошибка! Правильно: <strong>${this.currentQuestion.pronoun} ${this.currentQuestion.expected}</strong>.`;
        }
        document.getElementById('game-score').textContent = this.gameScore;
        document.getElementById('game-streak').textContent = this.gameStreak;
        document.getElementById('game-next-btn').style.display = 'block';
    }
}

let appEngine;
document.addEventListener('DOMContentLoaded', () => { appEngine = new RussianConjugationEngine(); });
