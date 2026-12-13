(function () {
    'use strict';

    const scriptUrl = document.currentScript ? document.currentScript.src : '';
    const DATA_URL = scriptUrl
        ? new URL('../data/verb-families.json', scriptUrl).href
        : '/shared/data/verb-families.json';

    const LABELS = {
        fr: {
            title: 'Famille du verbe',
            intro: 'Ces verbes partagent la même base. Le préfixe change le sens, mais la conjugaison suit souvent le même modèle.',
            prefix: 'préfixe',
            level: 'niveau',
            current: 'verbe affiché'
        },
        ru: {
            title: 'Семья глагола',
            intro: 'Эти глаголы образованы от одной основы. Приставка меняет значение, но спряжение часто идёт по тому же образцу.',
            prefix: 'приставка',
            level: 'уровень',
            current: 'открытый глагол'
        },
        de: {
            title: 'Verbfamilie',
            intro: 'Diese Verben teilen dieselbe Basis. Das Präfix ändert die Bedeutung, die Konjugation folgt aber oft demselben Muster.',
            prefix: 'Präfix',
            level: 'Niveau',
            current: 'angezeigtes Verb'
        },
        en: {
            title: 'Verb family',
            intro: 'These verbs share the same base. The prefix changes the meaning, but the conjugation often follows the same pattern.',
            prefix: 'prefix',
            level: 'level',
            current: 'current verb'
        },
        es: {
            title: 'Familia del verbo',
            intro: 'Estos verbos comparten la misma base. El prefijo cambia el significado, pero la conjugación suele seguir el mismo modelo.',
            prefix: 'prefijo',
            level: 'nivel',
            current: 'verbo mostrado'
        },
        it: {
            title: 'Famiglia del verbo',
            intro: 'Questi verbi condividono la stessa base. Il prefisso cambia il significato, ma la coniugazione segue spesso lo stesso modello.',
            prefix: 'prefisso',
            level: 'livello',
            current: 'verbo mostrato'
        },
        pt: {
            title: 'Família do verbo',
            intro: 'Estes verbos partilham a mesma base. O prefixo muda o sentido, mas a conjugação segue muitas vezes o mesmo modelo.',
            prefix: 'prefixo',
            level: 'nível',
            current: 'verbo apresentado'
        },
        el: {
            title: 'Οικογένεια ρήματος',
            intro: 'Αυτά τα ρήματα μοιράζονται την ίδια βάση. Το πρόθεμα αλλάζει τη σημασία, αλλά η κλίση συχνά ακολουθεί το ίδιο μοτίβο.',
            prefix: 'πρόθεμα',
            level: 'επίπεδο',
            current: 'τρέχον ρήμα'
        },
        br: {
            title: 'Familh ar verb',
            intro: "Ar verboù-mañ a rann ar memes diazez. Ar rakger a cheñch ar ster, met an anvlazh a heul alies ar memes patrom.",
            prefix: 'rakger',
            level: 'live',
            current: 'verb diskouezet'
        },
        ba: {
            title: 'Ҡылым ғаиләһе',
            intro: 'Был ҡылымдар уртаҡ нигеҙҙән яһалған. Префикс мәғәнәне үҙгәртә, әммә ҡалып йыш ҡына шул уҡ схема буйынса бара.',
            prefix: 'префикс',
            level: 'кимәл',
            current: 'күрһәтелгән ҡылым'
        },
        cv: {
            title: 'Глагол çемйи',
            intro: 'Ку глаголсем пĕр никĕсрен пулнă. Префикс пĕлтерĕшне улăштара, анчах сăпăрлану час-часах çавнах схемапа пырать.',
            prefix: 'префикс',
            level: 'шай',
            current: 'кăтартнă глагол'
        },
        hy: {
            title: 'Բայի ընտանիք',
            intro: 'Այս բայերը կազմված են նույն հիմքից։ Նախածանցը փոխում է իմաստը, սակայն խոնարհումը հաճախ հետևում է նույն ձևին։',
            prefix: 'նախածանց',
            level: 'մակարդակ',
            current: 'ցուցադրված բայ'
        },
        ka: {
            title: 'ზმნის ოჯახი',
            intro: 'ეს ზმნები ერთი და იმავე ფუძიდანაა წარმოებული. პრეფიქსი ცვლის მნიშვნელობას, მაგრამ უღვლილება ხშირად იმავე ნიმუშს მიჰყვება.',
            prefix: 'პრეფიქსი',
            level: 'დონე',
            current: 'ნაჩვენები ზმნა'
        },
        tt: {
            title: 'Фигыль гаиләсе',
            intro: 'Бу фигыльләр бер үк нигездән ясалган. Префикс мәгънәне үзгәртә, әмма затланыш еш кына шул ук схема буенча бара.',
            prefix: 'префикс',
            level: 'дәрәҗә',
            current: 'күрсәтелгән фигыль'
        }
    };

    let dataPromise = null;

    function load() {
        if (!dataPromise) {
            dataPromise = fetch(DATA_URL, { credentials: 'same-origin' })
                .then(response => response.ok ? response.json() : {})
                .catch(() => ({}));
        }
        return dataPromise;
    }

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function labelsFor(lang) {
        return LABELS[lang] || LABELS.en;
    }

    function aspectLabel(lang, aspect) {
        if (!aspect) return '';
        const a = String(aspect).toLowerCase();
        const ASPECT = {
            ru: ['несов.', 'сов.'],
            fr: ['imperfectif', 'perfectif'],
            de: ['imperfektiv', 'perfektiv'],
            br: ['imperfectif', 'perfectif'],
            ba: ['тамамланмаған', 'тамамланған'],
            cv: ['тулă мар', 'тулă'],
            hy: ['անկատար', 'կատարյալ'],
            ka: ['უსრული', 'სრული'],
            tt: ['тәмамланмаган', 'тәмамланган']
        };
        if (/impf|imperfect|несоверш/.test(a)) {
            return (ASPECT[lang] || ['imperfective', 'perfective'])[0];
        }
        if (/perf|perfect|соверш/.test(a)) {
            return (ASPECT[lang] || ['imperfective', 'perfective'])[1];
        }
        return '';
    }

    const SUPPORTED = new Set(['fr', 'ru', 'de', 'en', 'es', 'it', 'pt', 'el']);

    async function render(lang, verb, container, onSelect) {
        if (!SUPPORTED.has(lang)) return;
        const host = container || document.getElementById('verb-result-container') || document.getElementById('result-display');
        if (!host || !verb) return;
        const old = host.querySelector('#verb-family-block');
        if (old) old.remove();

        const data = await load();
        const family = data && data[lang] && data[lang][verb];
        if (!family || !Array.isArray(family.members) || family.members.length < 2) return;

        const duplicate = host.querySelector('#verb-family-block');
        if (duplicate) duplicate.remove();

        const labels = labelsFor(lang);
        const section = document.createElement('section');
        section.id = 'verb-family-block';
        section.className = 'verb-family-block';
        section.setAttribute('aria-labelledby', 'verb-family-title');

        const members = family.members.map(member => {
            const current = member.verb === verb;
            const meta = [
                member.prefix,
                aspectLabel(lang, member.aspect),
                member.level
            ].filter(Boolean).join(' · ');
            return `<button type="button" class="verb-family-pill${current ? ' is-current' : ''}" data-verb="${escapeHtml(member.verb)}"${current ? ' aria-current="true"' : ''} title="${escapeHtml(member.gloss || member.verb)}">
                <span class="verb-family-pill-verb">${escapeHtml(member.verb)}</span>
                ${meta ? `<span class="verb-family-pill-meta">${escapeHtml(meta)}</span>` : ''}
            </button>`;
        }).join('');

        section.innerHTML = `
            <div class="verb-family-head">
                <span class="verb-family-kicker" id="verb-family-title">🌿 ${escapeHtml(labels.title)}</span>
                <span class="verb-family-base">${escapeHtml(labels.prefix)} + <strong>${escapeHtml(family.base)}</strong></span>
            </div>
            <p class="verb-family-intro">${escapeHtml(labels.intro)}</p>
            <div class="verb-family-list" role="group">${members}</div>
        `;

        section.querySelectorAll('.verb-family-pill').forEach(button => {
            if (button.classList.contains('is-current')) return;
            button.addEventListener('click', () => {
                const next = button.getAttribute('data-verb');
                if (!next) return;
                if (typeof onSelect === 'function') {
                    onSelect(next);
                } else if (window.appEngine && typeof window.appEngine.searchVerb === 'function') {
                    window.appEngine.searchVerb(next);
                } else {
                    window.dispatchEvent(new CustomEvent('cosy:select-verb', { detail: { verb: next } }));
                }
            });
        });

        host.appendChild(section);
    }

    window.COSYVerbFamilies = { load, render };
})();
