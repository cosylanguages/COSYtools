/**
 * shared/js/daily-board.js
 *
 * The unified Daily Board: one manifest, one date/level/language model and one card
 * language for every COSY daily element. The board never owns content; it resolves the
 * element from the repository that publishes it and links back there.
 *
 * Host:
 *   <link rel="stylesheet" href="shared/css/daily-board.css">
 *   <div data-daily-board data-theme="hub" data-lang="en" data-band="a0-a1"></div>
 *   <script src="shared/js/daily-engine.js"></script>
 *   <script src="shared/js/daily-board.js"></script>
 *
 * Optional host labels: `data-title`, `data-subtitle` and `data-group-title`.
 * `data-elements` narrows the board to a comma-separated element list.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./daily-engine.js'));
    } else {
        root.CosyDailyBoard = factory(root.CosyDaily);
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (engine) {
    'use strict';

    if (!engine) throw new Error('CosyDailyBoard requires CosyDaily');

    var DEFAULT_ELEMENTS = [
        'speaking', 'writing',
        'word', 'idiom', 'verb', 'verb-prep', 'phrasal-verb',
        'tongue-twister',
        'fact', 'celebration', 'science', 'music', 'film',
        'conjugation-drill', 'preposition-drill'
    ];

    var GROUPS = [
        { id: 'speak', icon: '🗣️', title: 'Speak & write', ids: ['speaking', 'writing'] },
        { id: 'words', icon: '📖', title: 'Words & structures', ids: ['word', 'idiom', 'verb', 'verb-prep', 'phrasal-verb'] },
        { id: 'pronounce', icon: '👅', title: 'Pronunciation', ids: ['tongue-twister'] },
        { id: 'culture', icon: '🎉', title: 'Culture & play', ids: ['fact', 'celebration', 'science', 'music', 'film'] },
        { id: 'drills', icon: '🛠️', title: 'Drills', ids: ['conjugation-drill', 'preposition-drill'] }
    ];

    var HOST_URL = {
        COSYlanguages: 'https://cosylanguages.github.io/COSYlanguages/',
        COSYdata: 'https://cosylanguages.github.io/COSYdata/',
        COSYpractice: 'https://cosylanguages.github.io/COSYpractice/#daily-challenge',
        COSYevents: 'https://cosylanguages.github.io/COSYevents/',
        COSYtools: 'https://cosylanguages.github.io/COSYtools/practice/daily/',
        COSYplatform: 'https://cosylanguages.github.io/COSYplatform/profile.html'
    };

    var SPEECH_LANG = {
        en: 'en-US', fr: 'fr-FR', it: 'it-IT', ru: 'ru-RU', el: 'el-GR',
        de: 'de-DE', es: 'es-ES', pt: 'pt-PT', br: 'pt-BR', hy: 'hy-AM',
        ka: 'ka-GE', tt: 'tt-RU', ba: 'ba-RU', cv: 'cv-RU'
    };

    var I18N = {
        en: {
            title: 'Today in COSYlanguages', sub: 'One daily pass across the whole ecosystem. Every card stays in the repository that owns it.',
            language: 'Language', level: 'Level', today: 'Today', previous: 'Previous day', next: 'Next day',
            progress: 'Daily pass', complete: 'Daily pass complete 🎉', done: 'Done', markDone: 'Mark done', listen: 'Listen', open: 'Open in',
            translation: 'Translation', tip: 'Tip', sounds: 'Sounds', followUps: 'Follow-up questions',
            loading: 'Loading today’s cards…', empty: 'No cards for this language and level yet.',
            copied: 'Link copied', copy: 'Copy link', groups: { speak: 'Speak & write', words: 'Words & structures', pronounce: 'Pronunciation', culture: 'Culture & play', drills: 'Drills' }
        },
        fr: {
            title: 'Aujourd’hui dans COSYlanguages', sub: 'Une seule passe quotidienne dans tout l’écosystème. Chaque carte reste dans le dépôt qui la publie.',
            language: 'Langue', level: 'Niveau', today: 'Aujourd’hui', previous: 'Jour précédent', next: 'Jour suivant',
            progress: 'Passe quotidienne', complete: 'Passe quotidienne terminée 🎉', done: 'Fait', markDone: 'Marquer fait', listen: 'Écouter', open: 'Ouvrir dans',
            translation: 'Traduction', tip: 'Conseil', sounds: 'Sons', followUps: 'Questions de suivi',
            loading: 'Chargement des cartes du jour…', empty: 'Pas encore de cartes pour cette langue et ce niveau.',
            copied: 'Lien copié', copy: 'Copier le lien', groups: { speak: 'Parler et écrire', words: 'Mots et structures', pronounce: 'Prononciation', culture: 'Culture et jeu', drills: 'Exercices' }
        },
        it: {
            title: 'Oggi in COSYlanguages', sub: 'Un unico passaggio quotidiano in tutto l’ecosistema. Ogni scheda resta nel repository che la pubblica.',
            language: 'Lingua', level: 'Livello', today: 'Oggi', previous: 'Giorno precedente', next: 'Giorno successivo',
            progress: 'Pass quotidiano', complete: 'Pass quotidiano completato 🎉', done: 'Fatto', markDone: 'Segna fatto', listen: 'Ascolta', open: 'Apri in',
            translation: 'Traduzione', tip: 'Consiglio', sounds: 'Suoni', followUps: 'Domande di follow-up',
            loading: 'Caricamento delle schede di oggi…', empty: 'Nessuna scheda per questa lingua e questo livello.',
            copied: 'Link copiato', copy: 'Copia link', groups: { speak: 'Parlare e scrivere', words: 'Parole e strutture', pronounce: 'Pronuncia', culture: 'Cultura e gioco', drills: 'Esercizi' }
        },
        ru: {
            title: 'Сегодня в COSYlanguages', sub: 'Один ежедневный проход по всей экосистеме. Каждая карточка остаётся в своём репозитории.',
            language: 'Язык', level: 'Уровень', today: 'Сегодня', previous: 'Предыдущий день', next: 'Следующий день',
            progress: 'Дневной прогресс', complete: 'Дневной прогресс завершён 🎉', done: 'Готово', markDone: 'Отметить', listen: 'Слушать', open: 'Открыть в',
            translation: 'Перевод', tip: 'Совет', sounds: 'Звуки', followUps: 'Дополнительные вопросы',
            loading: 'Загрузка карточек на сегодня…', empty: 'Для этого языка и уровня пока нет карточек.',
            copied: 'Ссылка скопирована', copy: 'Копировать ссылку', groups: { speak: 'Говорение и письмо', words: 'Слова и структуры', pronounce: 'Произношение', culture: 'Культура и игра', drills: 'Упражнения' }
        },
        el: {
            title: 'Σήμερα στο COSYlanguages', sub: 'Ένα καθημερινό πέρασμα σε όλο το οικοσύστημα. Κάθε κάρτα μένει στο αποθετήριο που τη δημοσιεύει.',
            language: 'Γλώσσα', level: 'Επίπεδο', today: 'Σήμερα', previous: 'Προηγούμενη ημέρα', next: 'Επόμενη ημέρα',
            progress: 'Ημερήσια πρόοδος', complete: 'Η ημερήσια πρόοδος ολοκληρώθηκε 🎉', done: 'Έτοιμο', markDone: 'Σημείωση', listen: 'Ακρόαση', open: 'Άνοιγμα στο',
            translation: 'Μετάφραση', tip: 'Συμβουλή', sounds: 'Ήχοι', followUps: 'Ερωτήσεις συνέχειας',
            loading: 'Φόρτωση των σημερινών καρτών…', empty: 'Δεν υπάρχουν ακόμη κάρτες για αυτή τη γλώσσα και επίπεδο.',
            copied: 'Ο σύνδεσμος αντιγράφηκε', copy: 'Αντιγραφή συνδέσμου', groups: { speak: 'Ομιλία και γραφή', words: 'Λέξεις και δομές', pronounce: 'Προφορά', culture: 'Πολιτισμός και παιχνίδι', drills: 'Ασκήσεις' }
        }
    };

    function strings(lang) { return I18N[lang] || I18N.en; }
    function esc(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function attr(value) { return esc(value).replace(/`/g, '&#96;'); }

    function manifestUrl() {
        if (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) {
            return new URL('daily-manifest.json', document.currentScript.src).href;
        }
        return 'https://cosylanguages.github.io/COSYtools/shared/js/daily-manifest.json';
    }

    function dateKeyToday() {
        return engine.localDateKey(new Date());
    }

    function shiftDate(key, delta) {
        var d = new Date(key + 'T12:00:00');
        d.setDate(d.getDate() + delta);
        return engine.localDateKey(d);
    }

    function formatDate(key, lang) {
        try {
            return new Intl.DateTimeFormat(lang || 'en', { weekday: 'short', day: 'numeric', month: 'short' })
                .format(new Date(key + 'T12:00:00'));
        } catch (e) { return key; }
    }

    function ownerUrl(card) {
        var render = card.render || {};
        return HOST_URL[render.host] || HOST_URL[card.owner] || '';
    }

    function chip(label, value) {
        if (!value) return '';
        return '<span class="daily-card-chip"><span class="daily-card-chip-label">' + esc(label) + '</span> ' + esc(value) + '</span>';
    }

    function extraChips(card, t) {
        var e = card.extra || {};
        var out = [];
        if (e.pos) out.push(chip('POS', e.pos));
        if (e.transcription) out.push(chip('IPA', e.transcription));
        if (e.preposition && e.preposition !== 'none') out.push(chip('+', e.preposition));
        if (e.preposition === 'none') out.push(chip('+', 'direct object'));
        if (e.pattern) out.push(chip('Pattern', e.pattern));
        if (e.case) out.push(chip('Case', e.case));
        if (e.review) out.push(chip('Review', e.slot_level || ''));
        if (Array.isArray(e.synonyms) && e.synonyms.length) out.push(chip('Similar', e.synonyms.join(', ')));
        if (e.literal_meaning) out.push(chip('Literally', e.literal_meaning));
        if (Array.isArray(card.phonemes) && card.phonemes.length) out.push(chip(t.sounds, card.phonemes.join(' ')));
        if (e.common_mistake) out.push(chip('Watch out', e.common_mistake));
        return out.length ? '<div class="daily-card-chips">' + out.join('') + '</div>' : '';
    }

    function followUps(card, t) {
        var list = card.follow_ups || (card.extra && card.extra.follow_ups) || [];
        if (!Array.isArray(list) || !list.length) return '';
        return '<div class="daily-card-followups"><p>' + esc(t.followUps) + '</p><ul>' +
            list.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul></div>';
    }

    function cardHTML(card, state) {
        var t = strings(state.lang);
        var e = card.extra || {};
        var level = card.level || e.level || '';
        var headword = card.headword || '';
        var body = card.body || '';
        var translation = card.translation || e.translation || '';
        var tip = card.tip || e.tip || '';
        var done = engine.isDone(card.element, state.dateKey);
        var url = ownerUrl(card);
        var linkOwner = (card.render && card.render.host) || card.owner || '';
        var speech = [headword, body].filter(Boolean).join('. ').slice(0, 500);
        return '<article class="daily-card' + (done ? ' is-done' : '') + '" data-element="' + attr(card.element) + '" data-level="' + attr(level) + '">' +
            '<div class="daily-card-top">' +
                '<span class="daily-card-icon" aria-hidden="true">' + esc(card.icon || '•') + '</span>' +
                '<div class="daily-card-heading"><h4>' + esc(card.title || card.element) + '</h4><p>' + esc(card.owner || '') + '</p></div>' +
                (level ? '<span class="daily-card-level">' + esc(level) + '</span>' : '') +
            '</div>' +
            '<div class="daily-card-body">' +
                (headword ? '<p class="daily-card-headword">' + esc(headword) + '</p>' : '') +
                (body ? '<p class="daily-card-copy">' + esc(body) + '</p>' : '') +
                extraChips(card, t) +
                (translation ? '<details class="daily-card-translation"><summary>' + esc(t.translation) + '</summary><p>' + esc(translation) + '</p></details>' : '') +
                (tip ? '<p class="daily-card-tip"><span aria-hidden="true">💡</span> ' + esc(tip) + '</p>' : '') +
                followUps(card, t) +
            '</div>' +
            '<div class="daily-card-actions">' +
                (speech ? '<button type="button" class="daily-card-btn" data-listen data-speak="' + attr(speech) + '">🔊 ' + esc(t.listen) + '</button>' : '') +
                '<button type="button" class="daily-card-btn daily-card-done" data-done aria-pressed="' + String(done) + '">' + (done ? '✓ ' + esc(t.done) : '○ ' + esc(t.markDone)) + '</button>' +
                (url ? '<a class="daily-card-link" href="' + attr(url) + '" target="_blank" rel="noopener">' + esc(t.open) + ' ' + esc(linkOwner) + ' ↗</a>' : '') +
            '</div>' +
        '</article>';
    }

    function groupsFor(cards, state) {
        if (state.customElements) return [{ id: 'today', icon: '🌟', title: state.groupTitle || 'Daily cards', cards: cards }];
        var used = {};
        var out = [];
        GROUPS.forEach(function (g) {
            var list = cards.filter(function (c) { return g.ids.indexOf(c.element) !== -1; });
            if (!list.length) return;
            list.forEach(function (c) { used[c.element] = true; });
            out.push({ id: g.id, icon: g.icon, title: g.title, cards: list });
        });
        var rest = cards.filter(function (c) { return !used[c.element]; });
        if (rest.length) out.push({ id: 'more', icon: '✨', title: 'More today', cards: rest });
        return out;
    }

    function shellHTML(state) {
        var t = strings(state.lang);
        var langOptions = (state.manifest ? state.manifest.languages : ['en']).map(function (code) {
            return '<option value="' + attr(code) + '"' + (code === state.lang ? ' selected' : '') + '>' + esc(code.toUpperCase()) + '</option>';
        }).join('');
        var bandOptions = (state.manifest ? state.manifest.bands : ['a0-a1', 'a2', 'b1-b2', 'c1-c2']).map(function (band) {
            return '<option value="' + attr(band) + '"' + (band === state.band ? ' selected' : '') + '>' + esc(band.toUpperCase()) + '</option>';
        }).join('');
        return '<div class="daily-board-head">' +
                '<div><p class="daily-board-eyebrow">' + esc(formatDate(state.dateKey, state.lang)) + '</p>' +
                '<h2>' + esc(state.title || t.title) + '</h2><p class="daily-board-sub">' + esc(state.subtitle || t.sub) + '</p></div>' +
                '<div class="daily-board-progress" data-daily-progress aria-live="polite"></div>' +
            '</div>' +
            '<div class="daily-board-controls">' +
                '<div class="daily-board-nav">' +
                    '<button type="button" class="daily-board-icon-btn" data-prev aria-label="' + attr(t.previous) + '" title="' + attr(t.previous) + '">←</button>' +
                    '<button type="button" class="daily-board-today" data-today>' + esc(t.today) + '</button>' +
                    '<button type="button" class="daily-board-icon-btn" data-next aria-label="' + attr(t.next) + '" title="' + attr(t.next) + '">→</button>' +
                '</div>' +
                '<label class="daily-board-select"><span>' + esc(t.language) + '</span><select data-lang>' + langOptions + '</select></label>' +
                '<label class="daily-board-select"><span>' + esc(t.level) + '</span><select data-band>' + bandOptions + '</select></label>' +
                '<button type="button" class="daily-board-copy" data-copy>' + esc(t.copy) + '</button>' +
            '</div>' +
            '<div class="daily-board-body" data-daily-cards><p class="daily-board-loading">' + esc(t.loading) + '</p></div>';
    }

    function progressHTML(state) {
        var ids = state.cards.map(function (c) { return c.element; });
        var p = engine.progress(ids, state.dateKey);
        var t = strings(state.lang);
        var complete = p.total > 0 && p.done === p.total;
        return '<div class="daily-board-progress-inner' + (complete ? ' is-complete' : '') + '" style="--daily-progress:' + p.percent + '%">' +
            '<span class="daily-board-progress-label">' + esc(complete ? t.complete : t.progress) + '</span>' +
            '<strong>' + p.done + '/' + p.total + '</strong>' +
            '<span class="daily-board-progress-track"><span></span></span>' +
            '<span class="daily-board-streak">🔥 ' + engine.streak() + '</span>' +
        '</div>';
    }

    function renderCards(host, state) {
        var t = strings(state.lang);
        var body = host.querySelector('[data-daily-cards]');
        if (!body) return;
        if (!state.cards.length) {
            body.innerHTML = '<p class="daily-board-empty">' + esc(t.empty) + '</p>';
            return;
        }
        var groups = groupsFor(state.cards, state);
        body.innerHTML = groups.map(function (g) {
            return '<section class="daily-board-group" data-group="' + attr(g.id) + '">' +
                '<h3><span aria-hidden="true">' + esc(g.icon) + '</span> ' + esc(t.groups[g.id] || g.title) + '</h3>' +
                '<div class="daily-board-grid">' + g.cards.map(function (c) { return cardHTML(c, state); }).join('') + '</div>' +
            '</section>';
        }).join('');
        refreshProgress(host, state);
    }

    function refreshProgress(host, state) {
        var slot = host.querySelector('[data-daily-progress]');
        if (slot) slot.innerHTML = progressHTML(state);
        var ids = state.cards.map(function (c) { return c.element; });
        host.querySelectorAll('.daily-card').forEach(function (card) {
            var id = card.getAttribute('data-element');
            var done = ids.indexOf(id) !== -1 && engine.isDone(id, state.dateKey);
            card.classList.toggle('is-done', done);
            var btn = card.querySelector('[data-done]');
            if (btn) {
                btn.setAttribute('aria-pressed', String(done));
                btn.innerHTML = done ? '✓ ' + esc(strings(state.lang).done) : '○ ' + esc(strings(state.lang).markDone);
            }
        });
    }

    function speak(text, lang) {
        if (typeof window === 'undefined' || !window.speechSynthesis || !text) return;
        window.speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(text);
        u.lang = SPEECH_LANG[lang] || 'en-US';
        u.rate = 0.9;
        window.speechSynthesis.speak(u);
    }

    function updateURL(state) {
        if (typeof window === 'undefined' || !window.history || !window.location) return;
        var url = new URL(window.location.href);
        url.searchParams.set('date', state.dateKey);
        url.searchParams.set('lang', state.lang);
        url.searchParams.set('band', state.band);
        window.history.replaceState(null, '', url.toString());
    }

    function refreshSelects(host, state) {
        if (!state.manifest) return;
        var langSelect = host.querySelector('[data-lang]');
        var bandSelect = host.querySelector('[data-band]');
        if (langSelect) {
            langSelect.innerHTML = state.manifest.languages.map(function (code) {
                return '<option value="' + attr(code) + '"' + (code === state.lang ? ' selected' : '') + '>' + esc(code.toUpperCase()) + '</option>';
            }).join('');
        }
        if (bandSelect) {
            bandSelect.innerHTML = state.manifest.bands.map(function (band) {
                return '<option value="' + attr(band) + '"' + (band === state.band ? ' selected' : '') + '>' + esc(band.toUpperCase()) + '</option>';
            }).join('');
        }
    }

    function load(host, state) {
        var body = host.querySelector('[data-daily-cards]');
        if (body) body.innerHTML = '<p class="daily-board-loading">' + esc(strings(state.lang).loading) + '</p>';
        return engine.loadManifest(state.manifestUrl).then(function (manifest) {
            state.manifest = manifest;
            refreshSelects(host, state);
            var wanted = state.elements.length ? state.elements : DEFAULT_ELEMENTS;
            var selected = manifest.elements.filter(function (e) { return wanted.indexOf(e.id) !== -1; });
            return Promise.all(selected.map(function (element) {
                return engine.resolve(element, {
                    lang: state.lang, band: state.band, date: state.dateKey
                }, manifest).catch(function (err) {
                    return { element: element.id, title: element.title, icon: element.icon, owner: element.owner, status: 'error', body: String(err.message || err) };
                });
            }));
        }).then(function (cards) {
            state.cards = cards.filter(function (c) { return c.status === 'ok' || c.status === 'stale'; });
            renderCards(host, state);
            refreshProgress(host, state);
        }).catch(function (err) {
            if (body) body.innerHTML = '<p class="daily-board-empty">' + esc(String(err.message || err)) + '</p>';
        });
    }

    function mount(host, options) {
        options = options || {};
        var prefs = engine.getPrefs();
        var params = (typeof window !== 'undefined' && window.location) ? new URLSearchParams(window.location.search) : new URLSearchParams();
        var state = {
            manifestUrl: options.manifestUrl || host.getAttribute('data-manifest') || manifestUrl(),
            lang: options.lang || host.getAttribute('data-lang') || params.get('lang') || prefs.lang || 'en',
            band: options.band || host.getAttribute('data-band') || params.get('band') || prefs.band || 'a0-a1',
            dateKey: options.date || host.getAttribute('data-date') || params.get('date') || dateKeyToday(),
            theme: options.theme || host.getAttribute('data-theme') || 'hub',
            title: options.title || host.getAttribute('data-title') || '',
            subtitle: options.subtitle || host.getAttribute('data-subtitle') || '',
            groupTitle: options.groupTitle || host.getAttribute('data-group-title') || '',
            elements: (options.elements || host.getAttribute('data-elements') || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean),
            customElements: Boolean(options.elements || host.getAttribute('data-elements')),
            cards: [],
            manifest: null
        };
        host.classList.add('daily-board');
        host.setAttribute('data-daily-theme', state.theme);
        host.innerHTML = shellHTML(state);
        host.querySelector('[data-prev]').addEventListener('click', function () {
            state.dateKey = shiftDate(state.dateKey, -1); updateURL(state); load(host, state);
        });
        host.querySelector('[data-next]').addEventListener('click', function () {
            state.dateKey = shiftDate(state.dateKey, 1); updateURL(state); load(host, state);
        });
        host.querySelector('[data-today]').addEventListener('click', function () {
            state.dateKey = dateKeyToday(); updateURL(state); load(host, state);
        });
        host.querySelector('[data-lang]').addEventListener('change', function (event) {
            state.lang = event.target.value; engine.setPrefs({ lang: state.lang }); updateURL(state); load(host, state);
        });
        host.querySelector('[data-band]').addEventListener('change', function (event) {
            state.band = event.target.value; engine.setPrefs({ band: state.band }); updateURL(state); load(host, state);
        });
        host.querySelector('[data-copy]').addEventListener('click', function () {
            var button = this;
            var url = window.location.href;
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(url).then(function () {
                    button.textContent = strings(state.lang).copied;
                    setTimeout(function () { button.textContent = strings(state.lang).copy; }, 1800);
                });
            }
        });
        host.addEventListener('click', function (event) {
            var done = event.target.closest('[data-done]');
            if (done) {
                var card = done.closest('.daily-card');
                var id = card && card.getAttribute('data-element');
                if (!id) return;
                var next = !engine.isDone(id, state.dateKey);
                engine.markDone(id, state.dateKey, next);
                refreshProgress(host, state);
                return;
            }
            var listen = event.target.closest('[data-listen]');
            if (listen) {
                speak(listen.getAttribute('data-speak'), state.lang);
            }
        });
        if (typeof document !== 'undefined') {
            document.addEventListener('cosyDailyProgress', function () { refreshProgress(host, state); });
        }
        return load(host, state);
    }

    function initAll() {
        if (typeof document === 'undefined') return [];
        return Array.prototype.map.call(document.querySelectorAll('[data-daily-board]'), function (host) {
            if (host.__cosyDailyBoard) return host.__cosyDailyBoard;
            host.__cosyDailyBoard = mount(host);
            return host.__cosyDailyBoard;
        });
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAll);
        else initAll();
    }

    return {
        mount: mount,
        initAll: initAll,
        cardHTML: cardHTML,
        groupsFor: groupsFor,
        defaultElements: DEFAULT_ELEMENTS
    };
});
