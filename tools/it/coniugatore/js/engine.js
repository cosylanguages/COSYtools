class ItalianConjugationEngine extends ConjugatorEngineBase {
    constructor() {
        super({ storeKey: 'cosy-it-coniugatore' });
        this.emptyFilterMessage = 'Nessun verbo corrisponde al filtro selezionato.';
        this.formToInfinitiveMap = {};
        this.currentFormHint = '';
        this.currentVerb = '';
    }

    afterDataLoad() {
        this.buildFormIndex();
    }

    buildFormIndex() {
        const skipped = new Set(['ho', 'hai', 'ha', 'abbiamo', 'avete', 'hanno', 'sono', 'sei', 'è', 'siamo', 'siete', 'si', 'mi', 'ti', 'ci', 'vi']);
        const addForm = (form, infinitive) => {
            const clean = String(form || '').trim().toLowerCase();
            if (clean && !this.formToInfinitiveMap[clean]) this.formToInfinitiveMap[clean] = infinitive;
        };
        for (const [infinitive, data] of Object.entries(this.verbDb)) {
            addForm(infinitive, infinitive);
            for (const forms of Object.values(data.tenses || {})) {
                for (const rawForm of forms) {
                    let clean = String(rawForm).toLowerCase()
                        .replace(/^(che\s+)?(io|tu|lui\/lei|lui|lei|noi|voi|loro)\s+/i, '')
                        .replace(/^(mi|ti|si|ci|vi)\s+/i, '')
                        .trim();
                    addForm(clean, infinitive);
                    const parts = clean.split(/\s+/);
                    if (parts.length > 1) {
                        const rest = parts.slice(1).join(' ');
                        addForm(rest, infinitive);
                        const last = parts[parts.length - 1];
                        if (last.length > 2 && !skipped.has(last)) addForm(last, infinitive);
                    }
                }
            }
        }
    }

    searchVerb(query) {
        const q = query.trim().toLowerCase();
        const box = document.getElementById('search-suggestions');
        if (box) box.style.display = 'none';
        let key = this.verbDb[q] ? q : this.formToInfinitiveMap[q];
        if (key) {
            this.currentFormHint = key !== q ? q : '';
            this.renderVerb(key, this.verbDb[key]);
        } else if (q) {
            this.currentFormHint = '';
            this.renderVerb(q, this.buildFallbackConjugation(q));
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
        for (const key of Object.keys(this.verbDb)) {
            if (key.startsWith(q)) matches.set(key, key);
        }
        const exact = this.formToInfinitiveMap[q];
        if (exact && !matches.has(exact)) matches.set(exact, q);
        for (const [form, infinitive] of Object.entries(this.formToInfinitiveMap)) {
            if (form.startsWith(q) && !matches.has(infinitive)) matches.set(infinitive, form);
        }
        const items = Array.from(matches.entries()).slice(0, 6);
        if (items.length === 0) {
            box.style.display = 'none';
            return;
        }
        box.innerHTML = items.map(([infinitive, form]) => `
            <button type="button" class="suggestion-item" data-key="${esc(infinitive)}">
                <span><strong>${esc(infinitive)}</strong></span>
                <span>${esc(form !== infinitive ? `forma: ${form}` : (this.verbDb[infinitive].group || ''))}</span>
            </button>
        `).join('');
        box.style.display = 'block';
    }

    bindEvents() {
        super.bindEvents();
        const ttsBtn = document.getElementById('speak-verb-btn');
        if (ttsBtn) ttsBtn.addEventListener('click', () => this.speak(this.currentVerb));
    }

    speak(text) {
        if (!text || !('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'it-IT';
        utterance.rate = 0.9;
        window.speechSynthesis.speak(utterance);
    }

    buildGerund(infinitive) {
        const [base, ...restParts] = infinitive.split(' ');
        const rest = restParts.join(' ');
        const finish = gerund => gerund ? `${gerund}${rest ? ` ${rest}` : ''}` : '';
        if (/(arsi|ersi|irsi|orsi)$/.test(base)) {
            const reflexiveInfinitive = base.endsWith('orsi') ? `${base.slice(0, -2)}re` : `${base.slice(0, -2)}e`;
            return finish(this.buildGerund(reflexiveInfinitive) + 'si');
        }
        const irregular = {
            essere: 'essendo', avere: 'avendo', fare: 'facendo', dire: 'dicendo',
            bere: 'bevendo', sapere: 'sapendo', potere: 'potendo', volere: 'volendo',
            dovere: 'dovendo', stare: 'stando', dare: 'dando', andare: 'andando',
            venire: 'venendo', uscire: 'uscendo', morire: 'morendo', salire: 'salendo'
        };
        if (irregular[base]) return finish(irregular[base]);
        if (base.endsWith('porre')) return finish(base.slice(0, -5) + 'ponendo');
        if (base.endsWith('durre')) return finish(base.slice(0, -5) + 'ducendo');
        if (base.endsWith('trarre')) return finish(base.slice(0, -6) + 'traendo');
        if (base.endsWith('muovere')) return finish(base.slice(0, -7) + 'movendo');
        const fareCompounds = ['fare', 'disfare', 'rifare', 'soddisfare', 'contraffare', 'strafare'];
        if (fareCompounds.includes(base)) return finish(base.slice(0, -4) + 'facendo');
        const direCompounds = ['dire', 'benedire', 'maledire', 'ridire', 'contraddire', 'disdire', 'interdire'];
        if (direCompounds.includes(base)) return finish(base.slice(0, -4) + 'dicendo');
        if (base.endsWith('are')) return finish(base.slice(0, -3) + 'ando');
        if (base.endsWith('ere') || base.endsWith('ire')) return finish(base.slice(0, -3) + 'endo');
        return '';
    }

    buildFallbackConjugation(infinitive) {
        const base = infinitive.split(' ')[0].toLowerCase();
        const stem = base.slice(0, -3);
        const endings = {
            are: {
                group: '1ª coniugazione (-are)',
                pres: ['o', 'i', 'a', 'iamo', 'ate', 'ano'],
                imp: ['avo', 'avi', 'ava', 'avamo', 'avate', 'avano'],
                fut: ['erò', 'erai', 'erà', 'eremo', 'erete', 'eranno'],
                cond: ['erei', 'eresti', 'erebbe', 'eremmo', 'ereste', 'erebbero'],
                subj: ['i', 'i', 'i', 'iamo', 'iate', 'ino'],
                subj_imp: ['assi', 'assi', 'asse', 'assimo', 'aste', 'assero'],
                impv: ['a', 'iamo', 'ate'],
                pass_rem: ['ai', 'asti', 'ò', 'ammo', 'aste', 'arono'],
                part: 'ato'
            },
            ere: {
                group: '2ª coniugazione (-ere)',
                pres: ['o', 'i', 'e', 'iamo', 'ete', 'ono'],
                imp: ['evo', 'evi', 'eva', 'evamo', 'evate', 'evano'],
                fut: ['erò', 'erai', 'erà', 'eremo', 'erete', 'eranno'],
                cond: ['erei', 'eresti', 'erebbe', 'eremmo', 'ereste', 'erebbero'],
                subj: ['a', 'a', 'a', 'iamo', 'iate', 'ano'],
                subj_imp: ['essi', 'essi', 'esse', 'essimo', 'este', 'essero'],
                impv: ['i', 'iamo', 'ete'],
                pass_rem: ['ei', 'esti', 'é', 'emmo', 'este', 'erono'],
                part: 'uto'
            },
            ire: {
                group: '3ª coniugazione (-ire)',
                pres: ['o', 'i', 'e', 'iamo', 'ite', 'ono'],
                imp: ['ivo', 'ivi', 'iva', 'ivamo', 'ivate', 'ivano'],
                fut: ['irò', 'irai', 'irà', 'iremo', 'irete', 'iranno'],
                cond: ['irei', 'iresti', 'irebbe', 'iremmo', 'ireste', 'irebbero'],
                subj: ['a', 'a', 'a', 'iamo', 'iate', 'ano'],
                subj_imp: ['issi', 'issi', 'isse', 'issimo', 'iste', 'issero'],
                impv: ['i', 'iamo', 'ite'],
                pass_rem: ['ii', 'isti', 'ì', 'immo', 'iste', 'irono'],
                part: 'ito'
            }
        };
        const e = endings[base.slice(-3)] || endings.are;
        const make = list => list.map(x => stem + x);
        const pp = stem + e.part;
        return {
            group: e.group,
            auxiliary: 'avere',
            definition: `Azione del verbo ${infinitive}.`,
            usage_hint: `${infinitive} + oggetto diretto`,
            antonyms: [],
            tenses: {
                pres: make(e.pres),
                imp: make(e.imp),
                fut: make(e.fut),
                cond: make(e.cond),
                subj: make(e.subj),
                subj_imp: make(e.subj_imp),
                impv: make(e.impv).map(x => x + '!'),
                part: [pp],
                pc: ['ho', 'hai', 'ha', 'abbiamo', 'avete', 'hanno'].map(x => `${x} ${pp}`),
                trap_pass: ['avevo', 'avevi', 'aveva', 'avevamo', 'avevate', 'avevano'].map(x => `${x} ${pp}`),
                fut_ant: ['avrò', 'avrai', 'avrà', 'avremo', 'avrete', 'avranno'].map(x => `${x} ${pp}`),
                cond_pass: ['avrei', 'avresti', 'avrebbe', 'avremmo', 'avreste', 'avrebbero'].map(x => `${x} ${pp}`),
                subj_pass: ['abbia', 'abbia', 'abbia', 'abbiamo', 'abbiate', 'abbiano'].map(x => `${x} ${pp}`),
                subj_trap: ['avessi', 'avessi', 'avesse', 'avessimo', 'aveste', 'avessero'].map(x => `${x} ${pp}`),
                pass_rem: make(e.pass_rem),
                trap_rem: ['ebbi', 'avesti', 'ebbe', 'avemmo', 'aveste', 'ebbero'].map(x => `${x} ${pp}`)
            }
        };
    }

    formatColorCoded(form, isIrregular = false) {
        if (isIrregular) {
            return COSYEscape.escapeHtml(form);
        }
        const endings = ['avamo', 'avate', 'avano', 'eremo', 'erete', 'eranno', 'iamo', 'ate', 'ano', 'avo', 'avi', 'ava', 'erò', 'erai', 'erà', 'ato', 'o', 'i', 'a'];
        let words = form.split(' ');
        let lastWord = words.pop();
        words = words.map(COSYEscape.escapeHtml);
        for (let end of endings) {
            if (lastWord.endsWith(end) && lastWord.length > end.length) {
                let stem = lastWord.slice(0, -end.length);
                words.push(`<span class="stem">${COSYEscape.escapeHtml(stem)}</span><span class="ending">${COSYEscape.escapeHtml(end)}</span>`);
                return words.join(' ');
            }
        }
        words.push(COSYEscape.escapeHtml(lastWord));
        return words.join(' ');
    }

    renderVerb(verb, data) {
        for (const id of ['pres', 'imp', 'pc', 'trap_pass', 'fut', 'fut_ant', 'subj', 'subj_pass', 'subj_imp', 'cond', 'cond_pass', 'impv', 'part']) {
            const list = document.getElementById(`tense-${id}`);
            if (list) list.innerHTML = '';
        }
        document.getElementById('empty-state').style.display = 'none';
        document.getElementById('verb-result-container').style.display = 'block';
        this.currentVerb = verb;
        document.getElementById('verb-infinitive').textContent = verb;
        const transcription = document.getElementById('verb-transcription');
        if (transcription) {
            transcription.textContent = data.transcription || '';
            transcription.style.display = data.transcription ? '' : 'none';
        }
        const formHint = document.getElementById('verb-form-hint');
        if (formHint) {
            formHint.textContent = this.currentFormHint ? `Forma di: ${this.currentFormHint} → ${verb}` : '';
            formHint.style.display = this.currentFormHint ? '' : 'none';
        }
        document.getElementById('verb-group-badge').textContent = data.group;
        const regularity = data.regularity || (data.irregular ? 'irregular' : 'regular');
        document.getElementById('verb-regularity-badge').textContent = regularity === 'irregular' ? 'Irregolare' : 'Regolare';
        document.getElementById('verb-aux-badge').textContent = `Ausiliare: ${data.auxiliary}`;

        let levelBadge = document.getElementById('verb-cefr-badge');
        if (!levelBadge) {
            levelBadge = document.createElement('span');
            levelBadge.id = 'verb-cefr-badge';
            levelBadge.className = 'badge cefr-badge';
            document.getElementById('verb-aux-badge').insertAdjacentElement('afterend', levelBadge);
        }
        levelBadge.textContent = `Livello: ${data.level || 'A1'}`;
        document.getElementById('verb-definition').textContent = data.definition;

        const examplesBox = document.getElementById('verb-examples-container');
        const examplesList = document.getElementById('verb-examples-list');
        if (examplesBox && examplesList) {
            const examples = Array.isArray(data.examples) ? data.examples.filter(Boolean) : [];
            examplesList.innerHTML = examples.map((example) => `<li>${COSYEscape.escapeHtml(example)}</li>`).join('');
            examplesBox.style.display = examples.length ? '' : 'none';
        }

        const usageBox = document.getElementById('usage-container');
        const usageHintEl = document.getElementById('verb-usage-hint');
        if (usageHintEl) {
            const usage = data.usage_hint || `${verb} + oggetto diretto`;
            usageHintEl.textContent = usage;
            if (usageBox) usageBox.style.display = 'flex';
        }

        const ruleBox = document.getElementById('grammar-rule-container');
        const ruleTextEl = document.getElementById('grammar-rule-text');
        if (ruleTextEl && ruleBox) {
            if (data.grammar_rule) {
                ruleTextEl.textContent = data.grammar_rule;
                ruleBox.style.display = 'flex';
            } else {
                ruleBox.style.display = 'none';
            }
        }

        const antonymsBox = document.getElementById('antonyms-pills');
        if (data.antonyms && data.antonyms.length > 0) {
            document.getElementById('antonyms-container').style.display = 'flex';
            antonymsBox.innerHTML = data.antonyms.map(a => `<button class="antonym-pill" onclick="appEngine.searchVerb('${a}')">↔ ${a}</button>`).join('');
        } else {
            document.getElementById('antonyms-container').style.display = 'none';
        }
        this.renderVerbFamily(verb, data);

        const pronouns = ['io', 'tu', 'lui/lei', 'noi', 'voi', 'loro'];
        const tenseIdList = ['pres', 'imp', 'pass_rem', 'pc', 'trap_pass', 'trap_rem', 'fut', 'fut_ant', 'subj', 'subj_pass', 'subj_imp', 'subj_trap', 'cond', 'cond_pass', 'impv', 'part'];

        const tenseAliases = {
            pres: ['pres', 'presente'],
            imp: ['imp', 'imperfetto', 'impf'],
            pass_rem: ['pass_rem', 'passato_remoto', 'pret'],
            pc: ['pc', 'pass_comp', 'passato_prossimo'],
            trap_pass: ['trap_pass', 'trapassato_prossimo'],
            trap_rem: ['trap_rem', 'trapassato_remoto'],
            fut: ['fut', 'futuro_semplice', 'futuro'],
            fut_ant: ['fut_ant', 'futuro_anteriore'],
            subj: ['subj', 'congiuntivo_presente'],
            subj_pass: ['subj_pass', 'congiuntivo_passato'],
            subj_imp: ['subj_imp', 'congiuntivo_imperfetto'],
            subj_trap: ['subj_trap', 'congiuntivo_trapassato'],
            cond: ['cond', 'condizionale_presente'],
            cond_pass: ['cond_pass', 'condizionale_passato'],
            impv: ['impv', 'imperativo'],
            part: ['part', 'participio_passato']
        };

        for (let t of tenseIdList) {
            const list = document.getElementById(`tense-${t}`);
            let forms = null;
            if (data.tenses) {
                for (let alias of (tenseAliases[t] || [t])) {
                    if (data.tenses[alias]) {
                        forms = data.tenses[alias];
                        break;
                    }
                }
            }
            if (!list) continue;
            const card = list.closest('.tense-card');
            if (!forms || forms.length === 0) {
                list.innerHTML = '';
                if (card) card.style.display = 'none';
                continue;
            }
            if (card) card.style.display = '';

            if (t === 'part') {
                const partForms = forms.slice();
                const labels = partForms.map((f, i) => {
                    if (partForms.length === 1) return 'Participio passato';
                    if (i === 0) return /(ando|endo)$/i.test(f) ? 'Gerundio' : 'Participio presente';
                    return 'Participio passato';
                });
                const gerund = this.buildGerund(verb);
                if (gerund && !partForms.some(f => f.toLowerCase() === gerund.toLowerCase())) {
                    partForms.push(gerund);
                    labels.push('Gerundio');
                }
                list.innerHTML = partForms.map((f, i) => {
                    const cleanForm = f.replace(/^(io|tu|lui\/lei|lui|lei|noi|voi|loro|che io|che tu|che lui\/lei|che noi|che voi|che loro)\s+/i, '').trim();
                    return `<li><span class="pronoun">${labels[i]}</span> <span>${this.formatColorCoded(cleanForm, data.irregular)}</span></li>`;
                }).join('');
            } else {
                const formPronouns = t === 'impv' ? ['tu', 'noi', 'voi'] : pronouns;
                list.innerHTML = forms.map((f, i) => {
                    const cleanForm = f.replace(/^(io|tu|lui\/lei|lui|lei|noi|voi|loro|che io|che tu|che lui\/lei|che noi|che voi|che loro)\s+/i, '').trim();
                    return `<li><span class="pronoun">${formPronouns[i] || ''}</span> <span>${this.formatColorCoded(cleanForm, data.irregular)}</span></li>`;
                }).join('');
            }
        }
        for (const id of ['pres', 'imp', 'pc', 'trap_pass', 'fut', 'fut_ant', 'subj', 'subj_pass', 'subj_imp', 'cond', 'cond_pass', 'impv', 'part']) {
            const list = document.getElementById(`tense-${id}`);
            const card = list && list.closest('.tense-card');
            if (card) card.hidden = !list.children.length;
        }
        if (window.COSYVerbFamilies) window.COSYVerbFamilies.render('it', verb, document.getElementById('verb-result-container'), v => this.searchVerb(v));
    }

    setPracticeMode(mode) {
        this.gamePracticeMode = mode;
        const cBtn = document.getElementById('mode-conj-btn');
        const iBtn = document.getElementById('mode-irregular-btn');
        const aBtn = document.getElementById('mode-aux-btn');
        const gBtn = document.getElementById('mode-prep-btn');
        if (cBtn) cBtn.className = mode === 'conjugation' ? 'badge active-mode' : 'badge';
        if (iBtn) iBtn.className = mode === 'irregular' ? 'badge active-mode' : 'badge';
        if (aBtn) aBtn.className = mode === 'auxiliary' ? 'badge active-mode' : 'badge';
        if (gBtn) gBtn.className = mode === 'preposition' ? 'badge active-mode' : 'badge';
        this.nextGameQuestion();
    }

    nextGameQuestion() {
        if (this.gamePracticeMode === 'irregular') {
            this.nextIrregularQuestion();
            return;
        }
        if (this.gamePracticeMode === 'preposition') {
            this.nextPrepositionQuestion();
            return;
        }
        if (this.gamePracticeMode === 'auxiliary') {
            this.nextAuxiliaryQuestion();
            return;
        }
        const gameAnsInput = document.getElementById('game-answer-input');
        const mcGroup = document.getElementById('game-mc-options');
        if (gameAnsInput && gameAnsInput.parentElement) gameAnsInput.parentElement.style.display = 'flex';
        if (mcGroup) mcGroup.style.display = 'none';
        const verbs = Object.keys(this.verbDb);
        const randomVerb = verbs[Math.floor(Math.random() * verbs.length)];
        const data = this.verbDb[randomVerb];
        const pronouns = ['io', 'tu', 'lui/lei', 'noi', 'voi', 'loro'];
        const pIdx = Math.floor(Math.random() * 6);
        const presForms = data.tenses.pres || data.tenses.presente || [];
        const target = presForms[pIdx] ? presForms[pIdx].replace(/^(io|tu|lui\/lei|noi|voi|loro)\s+/i, '') : 'parla';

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
        const tenseOptions = [
            { key: 'pres', label: 'Presente' },
            { key: 'fut', label: 'Futuro' },
            { key: 'part', label: 'Participio passato' }
        ].filter(option => Array.isArray(data.tenses[option.key]) && data.tenses[option.key].length > 0);
        const tense = tenseOptions[Math.floor(Math.random() * tenseOptions.length)];
        const tenseForms = data.tenses[tense.key];
        const forms = tense.key === 'part' ? [tenseForms[tenseForms.length - 1]] : tenseForms;
        const pIdx = Math.floor(Math.random() * forms.length);
        const pronouns = ['io', 'tu', 'lui/lei', 'noi', 'voi', 'loro'];
        const rawTarget = forms[pIdx];
        const target = rawTarget.replace(/^(io|tu|lui\/lei|noi|voi|loro|che io|che tu|che lui\/lei|che noi|che voi|che loro)\s+/i, '').trim();

        this.currentQuestion = { verb, pronoun: tense.key === 'part' ? 'participio' : pronouns[pIdx], expected: target };
        document.getElementById('game-verb-prompt').textContent = verb;
        document.getElementById('game-tense-badge').textContent = tense.label;
        document.getElementById('game-pronoun-prompt').textContent = `${this.irregularFamily(verb)} · ${this.currentQuestion.pronoun}`;
        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
        document.getElementById('game-submit-btn').style.display = 'block';
        const input = document.getElementById('game-answer-input');
        input.value = ''; input.disabled = false; input.focus();
    }

    regularityLabel(value) {
        return value === 'irregular' ? 'Irregolare' : 'Regolare';
    }

    irregularFamily(verb) {
        const families = {
            essere: 'Suppletivo: sono / fui / stato',
            avere: 'Radice alternante: ho / ebbi / avuto',
            andare: 'Radice alternante: vado / andato',
            venire: 'Radice alternante: vengo / venuto',
            fare: 'Radice suppletiva: faccio / fatto',
            dire: 'Participio irregolare: dico / detto',
            potere: 'Radice alternante: posso / potuto',
            volere: 'Radice alternante: voglio / voluto',
            sapere: 'Radice alternante: so / saputo'
        };
        return families[verb] || 'Famiglia irregolare';
    }

    sanitizeUsageHint(hint, verb) {
        if (!hint) return '';
        let clean = hint;

        clean = clean.replace(/\+\s*oggetto\s+diretto\s*\([^)]*\)/gi, '+ oggetto diretto');

        if (verb) {
            const verbEscaped = verb.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
            clean = clean.replace(new RegExp(`^intransitivo:\\s*${verbEscaped}\\s+`, 'i'), '');
            clean = clean.replace(new RegExp(`^${verbEscaped}\\s+`, 'i'), '');
            clean = clean.replace(new RegExp(`^si\\s+${verbEscaped}\\s+`, 'i'), '');
            clean = clean.replace(new RegExp(`\\b${verbEscaped}\\b`, 'gi'), '');
        }

        clean = clean.replace(/^intransitivo:\s*/i, '');
        clean = clean.replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim();

        return clean || hint;
    }

    nextPrepositionQuestion() {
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

        this.currentQuestion = { verb: targetVerb, expected: correctHint, isPreposition: true };

        document.getElementById('game-verb-prompt').textContent = targetVerb;
        document.getElementById('game-tense-badge').textContent = 'Preposizioni & Uso';
        document.getElementById('game-pronoun-prompt').textContent = "Scegli l'uso corretto :";

        mcGroup.innerHTML = options.map(opt => `
            <button class="mc-option-btn" onclick="appEngine.checkPrepositionChoice('${opt.replace(/'/g, "\\'")}')">${opt}</button>
        `).join('');

        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-submit-btn').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
    }

    nextAuxiliaryQuestion() {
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

        const verbs = Object.keys(this.verbDb);
        if (verbs.length === 0) return;

        const dualVerbs = verbs.filter(k => this.verbDb[k].auxiliary === 'both');
        const isDualTest = dualVerbs.length > 0 && Math.random() < 0.4;
        const targetVerb = isDualTest ? dualVerbs[Math.floor(Math.random() * dualVerbs.length)] : verbs[Math.floor(Math.random() * verbs.length)];
        const verbData = this.verbDb[targetVerb];

        if (isDualTest && verbData.dual_auxiliary_rules) {
            const rules = verbData.dual_auxiliary_rules;
            const useAvere = Math.random() < 0.5;
            const chosenAux = useAvere ? 'avere' : 'essere';
            const ruleData = rules[chosenAux];

            this.currentQuestion = {
                verb: targetVerb,
                expected: chosenAux,
                isAuxiliary: true,
                explanation: `<strong>${chosenAux.toUpperCase()}</strong> (${ruleData.condition}). Es: <em>"${ruleData.example}"</em>`
            };

            document.getElementById('game-verb-prompt').textContent = targetVerb;
            document.getElementById('game-tense-badge').textContent = 'Ausiliare al Passato Prossimo';
            document.getElementById('game-pronoun-prompt').textContent = `Contesto: ${ruleData.condition}`;

            mcGroup.innerHTML = `
                <button class="mc-option-btn" onclick="appEngine.checkAuxiliaryChoice('avere')">avere (ho, ha, abbiamo...)</button>
                <button class="mc-option-btn" onclick="appEngine.checkAuxiliaryChoice('essere')">essere (sono, è, siamo...)</button>
                <button class="mc-option-btn" onclick="appEngine.checkAuxiliaryChoice('both')">entrambi (in base al contesto)</button>
            `;
        } else {
            const expectedAux = verbData.auxiliary || 'avere';
            this.currentQuestion = {
                verb: targetVerb,
                expected: expectedAux,
                isAuxiliary: true,
                explanation: expectedAux === 'essere'
                    ? `Verbo di movimento / riflessivo ➔ <strong>ESSERE</strong>`
                    : (expectedAux === 'both' ? `Verbo a doppio ausiliare ➔ <strong>ESSERE / AVERE</strong>` : `Verbo transitivo standard ➔ <strong>AVERE</strong>`)
            };

            document.getElementById('game-verb-prompt').textContent = targetVerb;
            document.getElementById('game-tense-badge').textContent = 'Ausiliare al Passato Prossimo';
            document.getElementById('game-pronoun-prompt').textContent = 'Quale ausiliare usa questo verbo?';

            mcGroup.innerHTML = `
                <button class="mc-option-btn" onclick="appEngine.checkAuxiliaryChoice('avere')">avere (ho, ha, abbiamo...)</button>
                <button class="mc-option-btn" onclick="appEngine.checkAuxiliaryChoice('essere')">essere (sono, è, siamo...)</button>
                <button class="mc-option-btn" onclick="appEngine.checkAuxiliaryChoice('both')">entrambi (in base al contesto)</button>
            `;
        }

        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-submit-btn').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
    }

    checkAuxiliaryChoice(selected) {
        if (!this.currentQuestion) return;
        const isCorrect = selected === this.currentQuestion.expected;
        const feedbackBox = document.getElementById('game-feedback-box');
        feedbackBox.style.display = 'block';

        if (isCorrect) {
            this.gameScore += 10; this.gameStreak += 1;
            feedbackBox.className = 'feedback-card correct';
            feedbackBox.innerHTML = `✅ Esatto! <strong>${this.currentQuestion.verb}</strong> ➔ ${this.currentQuestion.explanation} (+10 pti).`;
        } else {
            this.gameStreak = 0;
            feedbackBox.className = 'feedback-card wrong';
            feedbackBox.innerHTML = `❌ Ops! Risposta corretta: <strong>${this.currentQuestion.expected.toUpperCase()}</strong>. ${this.currentQuestion.explanation}`;
        }

        document.getElementById('game-score').textContent = this.gameScore;
        document.getElementById('game-streak').textContent = this.gameStreak;
        document.getElementById('game-next-btn').style.display = 'block';
    }

    checkPrepositionChoice(selected) {
        if (!this.currentQuestion) return;
        const isCorrect = selected === this.currentQuestion.expected;
        const feedbackBox = document.getElementById('game-feedback-box');
        feedbackBox.style.display = 'block';

        if (isCorrect) {
            this.gameScore += 10; this.gameStreak += 1;
            feedbackBox.className = 'feedback-card correct';
            feedbackBox.innerHTML = `✅ Eccellente! <strong>${this.currentQuestion.verb}</strong> ➔ ${selected} (+10 pti).`;
        } else {
            this.gameStreak = 0;
            feedbackBox.className = 'feedback-card wrong';
            feedbackBox.innerHTML = `❌ Ops! La risposta corretta era: <strong>${this.currentQuestion.verb}</strong> ➔ <strong>${this.currentQuestion.expected}</strong>.`;
        }

        document.getElementById('game-score').textContent = this.gameScore;
        document.getElementById('game-streak').textContent = this.gameStreak;
        document.getElementById('game-next-btn').style.display = 'block';
    }

    checkGameAnswer() {
        if (!this.currentQuestion) return;
        const answer = document.getElementById('game-answer-input').value.trim().toLowerCase();
        const feedback = document.getElementById('game-feedback-box');
        feedback.style.display = 'block';
        if (answer === this.currentQuestion.expected.toLowerCase()) {
            this.gameScore += 10; this.gameStreak += 1;
            feedback.className = 'feedback-card correct';
            feedback.innerHTML = `✅ Perfetto! <strong>${this.currentQuestion.pronoun} ${this.currentQuestion.expected}</strong> (+10 pt).`;
        } else {
            this.gameStreak = 0;
            feedback.className = 'feedback-card wrong';
            feedback.innerHTML = `❌ Errore! La risposta corretta è: <strong>${this.currentQuestion.pronoun} ${this.currentQuestion.expected}</strong>.`;
        }
        document.getElementById('game-score').textContent = this.gameScore;
        document.getElementById('game-streak').textContent = this.gameStreak;
        document.getElementById('game-next-btn').style.display = 'block';
    }
}

if (typeof window !== 'undefined') window.ItalianConjugationEngine = ItalianConjugationEngine;

let appEngine;
document.addEventListener('DOMContentLoaded', () => { appEngine = new ItalianConjugationEngine(); });
