class ItalianGenderEngine extends GenderEngineBase {
    constructor() {
        super({
            storeKey: 'cosy-it-genere',
            strings: {
            genderPrompt: 'Qual è il genere di:',
            genderRight: (noun, gender) => `✅ Bravo! <strong>${noun}</strong> è ${gender}.`,
            genderWrong: (noun, expected) => `❌ Errore! <strong>${noun}</strong> è ${expected}.`,
            endingRight: (label, gender) => `✅ Corretto! ${label}. Genere: <strong>${gender}</strong>.`,
            endingWrong: (label, gender) => `❌ Classe attesa: <strong>${label}</strong>. Genere: ${gender}.`,
            articlesRight: (form, noun) => `✅ Eccellente! <strong>${form} ${noun}</strong> è la forma corretta (+10 pti).`,
            articlesWrong: (expected, noun) => `❌ Ops! La forma corretta era: <strong>${expected} ${noun}</strong>.`,
            pluralRight: (form, noun) => `✅ Esatto! Il plurale di <strong>${noun}</strong> è <strong>${form}</strong>.`,
            pluralWrong: (expected, noun) => `❌ Il plurale corretto di <strong>${noun}</strong> è <strong>${expected}</strong>.`,
            },
        });
        this.practiceTitles = {
            gender: '🎮 Gioco: Il o La?',
            ending: '🎮 Gioco: Desinenze',
            articles: '🎮 Gioco: Articoli & Plurali',
            plural: '🎮 Gioco: Plurali'
        };
        this.gamePracticeMode = 'ending';
        this.emptyFilterMessage = 'Nessun nome corrisponde al filtro selezionato.';
        this.excludeDualGender = true;
        this.formToNounMap = {};
        this.currentFormHint = '';
        this.currentNoun = '';
    }

    afterDataLoad() {
        this.buildNounFormIndex();
    }

    buildNounFormIndex() {
        const add = (form, noun) => {
            const clean = String(form || '').trim().toLowerCase().replace(/\s+/g, ' ');
            if (clean && !this.formToNounMap[clean]) this.formToNounMap[clean] = noun;
        };
        const withArticle = (article, word) => article.endsWith("'") ? `${article}${word}` : `${article} ${word}`;
        for (const [noun, data] of Object.entries(this.nounDb)) {
            add(noun, noun);
            if (data.article) add(withArticle(data.article, noun), noun);
            if (data.indefinite_article) add(withArticle(data.indefinite_article, noun), noun);
            if (data.plural) {
                add(data.plural, noun);
                if (data.plural_article) add(withArticle(data.plural_article, data.plural), noun);
            }
            for (const alias of data.aliases || []) add(alias, noun);
        }
    }

    /** Italian keeps its prefixed spaced-repetition keys so saved progress stays valid. */
    srsKey(kind, question) {
        return kind === 'articles' ? `articles:${question.prep}:${question.noun}` : `${kind}:${question.noun}`;
    }

    searchNoun(query) {
        const q = query.trim().toLowerCase();
        document.getElementById('search-suggestions').style.display = 'none';
        const aliasKey = q ? Object.keys(this.nounDb).find(key => (this.nounDb[key].aliases || []).includes(q)) : null;
        const formKey = q ? this.formToNounMap[q] : null;
        if (this.nounDb[q]) {
            this.currentFormHint = '';
            this.renderNoun(q, this.nounDb[q]);
        } else if (aliasKey) {
            this.currentFormHint = q;
            this.renderNoun(aliasKey, this.nounDb[aliasKey]);
        } else if (formKey) {
            this.currentFormHint = q;
            this.renderNoun(formKey, this.nounDb[formKey]);
        } else if (q) {
            this.currentFormHint = '';
            const isFem = q.endsWith('a');
            const isVowel = /^[aeiouàèéìòù]/i.test(q);
            this.renderNoun(q, {
                gender: isFem ? 'Femminile' : 'Maschile',
                article: isVowel ? "l'" : (isFem ? 'la' : 'il'),
                definition: `Sostantivo (${q}).`,
                antonyms: [],
                plural: isFem ? (q.endsWith('a') ? q.slice(0, -1) + 'e' : q.slice(0, -1) + 'i') : q.slice(0, -1) + 'i'
            });
        }
    }

    handleInput(query) {
        const q = query.trim().toLowerCase();
        const box = document.getElementById('search-suggestions');
        if (!box) return;
        if (!q) {
            box.style.display = 'none';
            return;
        }
        const esc = COSYEscape.escapeHtml;
        const matches = new Map();
        for (const key of Object.keys(this.nounDb)) {
            if (key.startsWith(q)) matches.set(key, key);
        }
        const exact = this.formToNounMap[q];
        if (exact && !matches.has(exact)) matches.set(exact, q);
        for (const [form, noun] of Object.entries(this.formToNounMap)) {
            if (form.startsWith(q) && !matches.has(noun)) matches.set(noun, form);
        }
        const items = Array.from(matches.entries()).slice(0, 8);
        if (items.length === 0) {
            box.style.display = 'none';
            return;
        }
        box.innerHTML = items.map(([noun, form]) => `
            <button type="button" class="suggestion-item" data-key="${esc(noun)}">
                <span><strong>${esc(noun)}</strong></span>
                <span>${esc(form !== noun ? `forma: ${form}` : (this.nounDb[noun].gender || ''))}</span>
            </button>
        `).join('');
        box.style.display = 'block';
    }

    bindEvents() {
        super.bindEvents();
        const ttsBtn = document.getElementById('speak-noun-btn');
        if (ttsBtn) ttsBtn.addEventListener('click', () => this.speak(this.currentNoun));
    }

    speak(text) {
        if (!text || !('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'it-IT';
        utterance.rate = 0.9;
        window.speechSynthesis.speak(utterance);
    }

    renderNoun(noun, data) {
        this.currentNoun = noun;
        document.getElementById('empty-state').style.display = 'none';
        document.getElementById('noun-result-container').style.display = 'block';
        document.getElementById('noun-title').textContent = noun;
        const transcription = document.getElementById('noun-transcription');
        if (transcription) {
            transcription.textContent = data.transcription || '';
            transcription.style.display = data.transcription ? '' : 'none';
        }
        const formHint = document.getElementById('noun-form-hint');
        if (formHint) {
            formHint.textContent = this.currentFormHint ? `Forma di: ${this.currentFormHint} → ${noun}` : '';
            formHint.style.display = this.currentFormHint ? '' : 'none';
        }
        const badge = document.getElementById('gender-badge');
        const pluralOnlyBadge = data.indefinite_article === '' && ['i', 'gli', 'le'].includes(data.article);
        const genderLabel = pluralOnlyBadge
            ? `${data.gender === 'Femminile' ? '♀️ Femminile' : data.gender === 'Maschile' ? '♂️ Maschile' : `⚥ ${data.gender}`} (${data.article})`
            : data.gender === 'Maschile'
                ? '♂️ Maschile (Il / Un)'
                : data.gender === 'Femminile'
                    ? '♀️ Femminile (La / Una)'
                    : `⚥ ${data.gender} (Il/La / Un/Una)`;
        badge.textContent = genderLabel;
        badge.className = `badge ${data.gender === 'Femminile' ? 'gender-fem' : 'gender-masc'}`;
        const patternBadge = document.getElementById('gender-pattern-badge');
        if (patternBadge) patternBadge.textContent = this.getEndingClass(noun, data).label;
        const regularityBadge = document.getElementById('noun-regularity-badge');
        if (regularityBadge) regularityBadge.textContent = (data.regularity === 'irregular' || data.irregular) ? 'Irregolare' : 'Regolare';

        let levelBadge = document.getElementById('noun-cefr-badge');
        if (!levelBadge) {
            levelBadge = document.createElement('span');
            levelBadge.id = 'noun-cefr-badge';
            levelBadge.className = 'badge cefr-badge';
            if (badge) badge.insertAdjacentElement('afterend', levelBadge);
        }
        if (levelBadge) levelBadge.textContent = `Livello : ${data.level || 'A1'}`;

        document.getElementById('noun-definition').textContent = data.definition;

        const examplesBox = document.getElementById('noun-examples-container');
        const examplesList = document.getElementById('noun-examples-list');
        if (examplesBox && examplesList) {
            const examples = Array.isArray(data.examples) ? data.examples.filter(Boolean) : [];
            examplesList.innerHTML = examples.map((example) => `<li>${COSYEscape.escapeHtml(example)}</li>`).join('');
            examplesBox.style.display = examples.length ? '' : 'none';
        }

        const ruleBox = document.getElementById('grammar-rule-container');
        const ruleTextEl = document.getElementById('grammar-rule-text');
        if (ruleTextEl && ruleBox) {
            if (data.grammar_rule) {
                ruleTextEl.textContent = data.grammar_rule;
                ruleBox.style.display = 'flex';
            } else {
                ruleTextEl.textContent = '';
                ruleBox.style.display = 'none';
            }
        }

        const isFem = data.gender === 'Femminile';
        const isVowel = /^[aeiouàèéìòù]/i.test(noun);
        const defaultArt = isVowel ? "l'" : (isFem ? 'la' : 'il');
        const singArt = data.article || defaultArt;
        const articleSep = singArt.endsWith("'") ? '' : ' ';
        const pluralOnly = data.indefinite_article === '' && ['i', 'gli', 'le'].includes(singArt);

        let stem = noun.length > 1 ? noun.slice(0, -1) : noun;
        let ending = noun.length > 1 ? noun.slice(-1) : '';
        const indArt = data.indefinite_article ? `<span class="indefinite-art"> (${COSYEscape.escapeHtml(data.indefinite_article)})</span>` : '';
        const singForm = document.getElementById('sing-form');
        if (pluralOnly) {
            singForm.innerHTML = '<span><em>Solo plurale</em></span>';
        } else {
            singForm.innerHTML = `<span class="article">${COSYEscape.escapeHtml(singArt)}</span>${articleSep}<span class="stem">${COSYEscape.escapeHtml(stem)}</span><span class="ending">${COSYEscape.escapeHtml(ending)}</span>${indArt}`;
        }

        const defaultPlur = isFem
            ? (noun.endsWith('a') ? noun.slice(0, -1) + 'e' : noun.endsWith('e') ? noun.slice(0, -1) + 'i' : noun + 'i')
            : (noun.slice(0, -1) + 'i');
        const pluralForm = data.plural !== undefined ? data.plural : defaultPlur;
        let plurArticle = data.plural_article || (isFem ? 'le' : (singArt === 'lo' || singArt === 'gli' || (isVowel && !isFem) ? 'gli' : 'i'));
        const plurSep = plurArticle.endsWith("'") ? '' : ' ';

        if (!pluralForm) {
            document.getElementById('plur-form').innerHTML = '<span><em>Non usato al plurale</em></span>';
        } else if (data.irregular) {
            document.getElementById('plur-form').innerHTML = `<span class="article">${COSYEscape.escapeHtml(plurArticle)}</span>${plurSep}<span>${COSYEscape.escapeHtml(pluralForm)}</span>`;
        } else {
            let plurEnding = pluralForm.length > 1 ? pluralForm.slice(-1) : '';
            let plurStem = pluralForm.length > 1 ? pluralForm.slice(0, -1) : pluralForm;
            document.getElementById('plur-form').innerHTML = `<span class="article">${COSYEscape.escapeHtml(plurArticle)}</span>${plurSep}<span class="stem">${COSYEscape.escapeHtml(plurStem)}</span><span class="ending">${COSYEscape.escapeHtml(plurEnding)}</span>`;
        }

        const antonymsBox = document.getElementById('antonyms-pills');
        if (data.antonyms && data.antonyms.length > 0) {
            document.getElementById('antonyms-container').style.display = 'flex';
            antonymsBox.innerHTML = data.antonyms.map(a => `<button class="antonym-pill" onclick="appEngine.searchNoun('${a}')">↔ ${a}</button>`).join('');
        } else {
            document.getElementById('antonyms-container').style.display = 'none';
            antonymsBox.innerHTML = '';
        }
    }

    getEndingClass(noun, data) {
        if (data.irregular) return { key: 'exception', label: 'Eccezione da memorizzare' };
        const endingRules = [
            { key: 'feminine', suffixes: ['zione', 'sione', 'ità', 'ezza', 'anza', 'enza', 'ice'], label: 'Desinenza tipicamente femminile' },
            { key: 'masculine', suffixes: ['mento', 'ore', 'one', 'ismo', 'aggio'], label: 'Desinenza tipicamente maschile' }
        ];
        const rule = endingRules.find(candidate => candidate.suffixes.some(suffix => noun.endsWith(suffix)));
        if (rule) return rule;
        if (noun.endsWith('a')) return { key: 'feminine', label: 'Finale -a: tipicamente femminile' };
        if (noun.endsWith('o')) return { key: 'masculine', label: 'Finale -o: tipicamente maschile' };
        return { key: 'ambiguous', label: 'Desinenza ambigua: imparare con l’articolo' };
    }

    nextPluralQuestion() {
        const choiceGroup = document.querySelector('.game-choice-group');
        let mcGroup = document.getElementById('game-mc-options');
        if (choiceGroup) choiceGroup.style.display = 'none';
        if (!mcGroup) {
            mcGroup = document.createElement('div');
            mcGroup.id = 'game-mc-options';
            mcGroup.className = 'mc-options-grid';
            document.querySelector('.game-prompt-box').insertAdjacentElement('afterend', mcGroup);
        }
        mcGroup.style.display = 'grid';

        const nouns = this.getFilteredNouns().filter((noun) => this.nounDb[noun].plural !== '');
        if (nouns.length === 0) { this.showEmptyFilter(); return; }

        const noun = nouns[Math.floor(Math.random() * nouns.length)];
        const data = this.nounDb[noun];
        const isFem = data.gender === 'Femminile';
        const stem = noun.length > 1 ? noun.slice(0, -1) : noun;
        const correct = data.plural || (isFem
            ? (noun.endsWith('a') ? stem + 'e' : noun.endsWith('e') ? stem + 'i' : noun + 'i')
            : stem + 'i');
        if (!correct) { this.nextPluralQuestion(); return; }

        const candidates = new Set();
        const add = (form) => {
            if (form && form !== correct && !candidates.has(form)) candidates.add(form);
        };
        if (noun.endsWith('a')) { add(stem + 'i'); add(noun); add(stem + 'o'); }
        else if (noun.endsWith('o')) { add(stem + 'a'); add(stem + 'e'); add(noun + 'i'); }
        else if (noun.endsWith('e')) { add(stem + 'a'); add(stem + 'o'); add(stem + 'i'); }
        else { add(noun + 'i'); add(noun + 'e'); add(stem + 'i'); }

        if (candidates.size < 3) {
            const pool = Object.values(this.nounDb)
                .map((entry) => entry.plural)
                .filter((plural) => plural && plural !== correct);
            while (candidates.size < 3 && pool.length) {
                const index = Math.floor(Math.random() * pool.length);
                add(pool.splice(index, 1)[0]);
            }
        }

        const options = [correct, ...Array.from(candidates).slice(0, 3)].sort(() => 0.5 - Math.random());
        this.currentQuestion = { noun, expected: correct, accepted: [correct, ...(data.plural_alternatives || [])] };
        const label = document.querySelector('.prompt-label');
        if (label) label.textContent = 'Qual è il plurale di:';
        document.getElementById('game-noun-prompt').textContent = noun;
        mcGroup.innerHTML = options.map((form) => `<button class="mc-option-btn" data-value="${COSYEscape.escapeHtml(form)}" onclick="appEngine.checkPluralChoice(this.dataset.value)">${COSYEscape.escapeHtml(form)}</button>`).join('');
        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
    }

    nextEndingQuestion() {
        const choiceGroup = document.querySelector('.game-choice-group');
        let mcGroup = document.getElementById('game-mc-options');
        if (choiceGroup) choiceGroup.style.display = 'none';
        if (!mcGroup) {
            mcGroup = document.createElement('div');
            mcGroup.id = 'game-mc-options';
            mcGroup.className = 'mc-options-grid';
            document.querySelector('.game-prompt-box').insertAdjacentElement('afterend', mcGroup);
        }
        mcGroup.style.display = 'grid';
        const nouns = this.getFilteredNouns();
        if (nouns.length === 0) { this.showEmptyFilter(); return; }
        const noun = nouns[Math.floor(Math.random() * nouns.length)];
        const pattern = this.getEndingClass(noun, this.nounDb[noun]);
        const keys = ['feminine', 'masculine', 'ambiguous', 'exception'];
        const labels = ['Desinenza tipicamente femminile', 'Desinenza tipicamente maschile', 'Desinenza ambigua', 'Eccezione da memorizzare'];
        this.currentQuestion = { noun, expectedPattern: pattern.key };
        document.getElementById('game-noun-prompt').textContent = noun;
        const label = document.querySelector('.prompt-label');
        if (label) label.textContent = 'Quale classe suggerisce la desinenza?';
        mcGroup.innerHTML = labels.map((option, index) => `<button class="mc-option-btn" onclick="appEngine.checkEndingChoice('${keys[index]}')">${option}</button>`).join('');
        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
    }

    nextArticlesQuestion() {
        const choiceGroup = document.querySelector('.game-choice-group');
        let mcGroup = document.getElementById('game-mc-options');
        if (choiceGroup) choiceGroup.style.display = 'none';
        if (!mcGroup) {
            mcGroup = document.createElement('div');
            mcGroup.id = 'game-mc-options';
            mcGroup.className = 'mc-options-grid';
            document.querySelector('.game-prompt-box').insertAdjacentElement('afterend', mcGroup);
        }
        mcGroup.style.display = 'grid';

        const nouns = this.getFilteredNouns();
        if (nouns.length === 0) { this.showEmptyFilter(); return; }

        const targetNoun = nouns[Math.floor(Math.random() * nouns.length)];
        const data = this.nounDb[targetNoun];

        const prepPatterns = [
            { prep: 'in', combines: { 'il': 'nel', 'lo': 'nello', 'la': 'nella', "l'": "nell'", 'i': 'nei', 'gli': 'negli', 'le': 'nelle' } },
            { prep: 'a', combines: { 'il': 'al', 'lo': 'allo', 'la': 'alla', "l'": "all'", 'i': 'ai', 'gli': 'agli', 'le': 'alle' } },
            { prep: 'da', combines: { 'il': 'dal', 'lo': 'dallo', 'la': 'dalla', "l'": "dall'", 'i': 'dai', 'gli': 'dagli', 'le': 'dalle' } },
            { prep: 'di', combines: { 'il': 'del', 'lo': 'dello', 'la': 'della', "l'": "dell'", 'i': 'dei', 'gli': 'degli', 'le': 'delle' } },
            { prep: 'su', combines: { 'il': 'sul', 'lo': 'sullo', 'la': 'sulla', "l'": "sull'", 'i': 'sui', 'gli': 'sugli', 'le': 'sulle' } },
        ];

        const pat = prepPatterns[Math.floor(Math.random() * prepPatterns.length)];
        const art = data.article || (data.gender === 'Maschile' ? 'il' : 'la');
        const combined = pat.combines[art] || `${pat.prep} ${art}`;
        const correctVal = combined;

        const distractors = new Set();
        const artKeys = ["il", "lo", "la", "l'", "i", "gli", "le"];
        for (let a of artKeys) {
            let comb = pat.combines[a] || `${pat.prep} ${a}`;
            if (comb !== correctVal) distractors.add(comb);
        }

        const options = [correctVal, ...Array.from(distractors).slice(0, 3)].sort(() => 0.5 - Math.random());

        this.currentQuestion = { noun: targetNoun, prep: pat.prep, art: art, expected: correctVal };

        document.getElementById('game-noun-prompt').textContent = `${pat.prep} + ${art} (${targetNoun})`;
        let labelEl = document.querySelector('.prompt-label');
        if (labelEl) labelEl.textContent = 'Forma la preposizione articolata:';

        mcGroup.innerHTML = options.map(opt => `
            <button class="mc-option-btn" onclick="appEngine.checkArticlesChoice('${opt.replace(/'/g, "\\'")}')">${opt}</button>
        `).join('');

        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
    }

}

if (typeof window !== 'undefined') window.ItalianGenderEngine = ItalianGenderEngine;

let appEngine;
document.addEventListener('DOMContentLoaded', () => { appEngine = new ItalianGenderEngine(); });
