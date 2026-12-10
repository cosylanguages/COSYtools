function foldGreek(value) {
    return typeof COSYGreekSearch !== 'undefined' ? COSYGreekSearch.fold(value) : String(value || '').toLowerCase();
}

class GreekGenderCasesEngine {
    constructor() {
        this.nounDb = {};
        this.isGameActive = false;
        this.gameScore = 0;
        this.gameStreak = 0;
        this.currentQuestion = null;
        this.gamePracticeMode = 'gender';
        this.regularityFilter = 'all';
        this.srsStore = typeof SpacedRepetitionStore !== 'undefined' ? new SpacedRepetitionStore('cosy-el-genos-ptoseis') : null;
        this.emptyStateDefaults = null;
        this.init();
    }

    async init() {
        try {
            const res = await fetch('data/nouns.json');
            this.nounDb = await res.json();
            if (typeof COSYDataLexicon !== 'undefined') {
                this.nounDb = await COSYDataLexicon.apply(this.nounDb, 'cosy-el-genos-ptoseis', ['ending', 'cases', 'gender']);
            }
            this.bindEvents();
            const params = new URLSearchParams(window.location.search);
            const initial = ['noun', 'word', 'q', 'search'].map((key) => params.get(key)).find((v) => v && v.trim());
            const input = document.getElementById('noun-search-input');
            if (initial && input) {
                input.value = initial;
                this.searchNoun(initial);
            }
        } catch (e) { console.error(e); }
    }

    bindEvents() {
        const input = document.getElementById('noun-search-input');
        if (input) {
            input.addEventListener('input', (e) => this.handleInput(e.target.value));
            input.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.searchNoun(input.value); });
        }
        this.attachRegularityFilter();
        this.captureEmptyState();

        const clearBtn = document.getElementById('clear-search-btn');
        if (clearBtn && clearBtn.dataset.bound !== 'true') {
            clearBtn.dataset.bound = 'true';
            clearBtn.addEventListener('click', () => {
                if (input) {
                    input.value = '';
                    this.handleInput('');
                    input.focus();
                }
                this.resetDisplay();
            });
        }

        const ttsBtn = document.getElementById('speak-noun-btn');
        if (ttsBtn && ttsBtn.dataset.bound !== 'true') {
            ttsBtn.dataset.bound = 'true';
            ttsBtn.addEventListener('click', () => this.speakCurrentNoun());
        }
    }

    captureEmptyState() {
        const empty = document.getElementById('empty-state');
        if (!empty) return;
        const title = empty.querySelector('h2, h3');
        const body = empty.querySelector('p');
        this.emptyStateDefaults = {
            title: title ? title.textContent : '',
            body: body ? body.innerHTML : ''
        };
    }

    restoreEmptyState() {
        const empty = document.getElementById('empty-state');
        if (!empty || !this.emptyStateDefaults) return;
        const title = empty.querySelector('h2, h3');
        const body = empty.querySelector('p');
        if (title) title.textContent = this.emptyStateDefaults.title;
        if (body) body.innerHTML = this.emptyStateDefaults.body;
    }

    resetDisplay() {
        const result = document.getElementById('noun-result-container');
        const empty = document.getElementById('empty-state');
        if (result) result.style.display = 'none';
        if (empty) empty.style.display = this.isGameActive ? 'none' : 'block';
        this.restoreEmptyState();
    }

    showNotFound(term) {
        const result = document.getElementById('noun-result-container');
        const empty = document.getElementById('empty-state');
        if (result) result.style.display = 'none';
        if (empty) {
            empty.style.display = 'block';
            const title = empty.querySelector('h2, h3');
            const body = empty.querySelector('p');
            if (title) title.textContent = `Δεν βρέθηκε ουσιαστικό «${term}»`;
            if (body) body.textContent = 'Δοκιμάστε άλλη γραφή ή επιλέξτε ένα από τα προτεινόμενα ουσιαστικά.';
        }
    }

    normalizeNounQuery(query) {
        return String(query || '').trim().replace(/^(ο\/η|τους|τις|των|του|της|τον|την|ο|η|το|οι|τα)\s+/i, '').trim();
    }

    findNounKey(query) {
        const target = foldGreek(this.normalizeNounQuery(query));
        return Object.keys(this.nounDb).find(key => foldGreek(key) === target) || null;
    }

    speak(text) {
        if (!text || !('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'el-GR';
        utterance.rate = 0.9;
        window.speechSynthesis.speak(utterance);
    }

    speakCurrentNoun() {
        const title = document.getElementById('noun-title');
        this.speak(title ? title.textContent.trim() : '');
    }

    getFilteredNouns() {
        const keys = Object.keys(this.nounDb);
        if (this.regularityFilter === 'all') return keys;
        return keys.filter((noun) => {
            const data = this.nounDb[noun] || {};
            const regularity = data.regularity || (data.irregular ? 'irregular' : 'regular');
            return regularity === this.regularityFilter;
        });
    }

    attachRegularityFilter() {
        const select = document.getElementById('regularity-filter');
        if (!select || select.dataset.bound === 'true') return;
        select.dataset.bound = 'true';
        let regular = 0;
        let irregular = 0;
        for (const data of Object.values(this.nounDb)) {
            if (data && (data.regularity === 'irregular' || data.irregular)) irregular += 1;
            else regular += 1;
        }
        const allLabel = select.dataset.allLabel || 'All nouns';
        select.innerHTML = `
            <option value="all">${allLabel} (${regular + irregular})</option>
            <option value="regular">Ομαλά (${regular})</option>
            <option value="irregular">Ανώμαλα (${irregular})</option>`;
        select.value = 'all';
        select.addEventListener('change', () => {
            this.regularityFilter = select.value;
            const input = document.getElementById('noun-search-input');
            if (input && input.value) this.handleInput(input.value);
            if (this.isGameActive) this.nextGameQuestion();
        });
    }

    handleInput(query) {
        const clearBtn = document.getElementById('clear-search-btn');
        if (clearBtn) clearBtn.style.display = query ? 'block' : 'none';
        const q = foldGreek(this.normalizeNounQuery(query));
        const box = document.getElementById('search-suggestions');
        if (!q) { box.style.display = 'none'; return; }
        const matches = this.getFilteredNouns().filter(n => foldGreek(n).startsWith(q));
        if (matches.length > 0) {
            box.innerHTML = matches.map(n => `
                <button type="button" class="suggestion-item" data-key="${String(n).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;')}" onclick="appEngine.searchNoun(this.dataset.key)">
                    <span><strong>${n}</strong></span>
                    <span>${this.nounDb[n].gender} · ${this.nounDb[n].regularity === 'irregular' ? 'Ανώμαλο' : 'Ομαλό'}</span>
                </button>
            `).join('');
            box.style.display = 'block';
        } else box.style.display = 'none';
    }

    searchNoun(query) {
        const clearBtn = document.getElementById('clear-search-btn');
        if (clearBtn) clearBtn.style.display = query ? 'block' : 'none';
        const q = query.trim().toLowerCase();
        document.getElementById('search-suggestions').style.display = 'none';
        const key = this.findNounKey(q);
        if (key) {
            this.renderNoun(key, this.nounDb[key]);
        } else if (q) {
            this.showNotFound(q);
        }
    }

    formatColorCoded(phrase, isIrregular = false) {
        if (isIrregular) {
            return phrase;
        }
        const endings = ['ους', 'ων', 'ες', 'οι', 'ου', 'ος', 'ης', 'ας', 'ια', 'α', 'η', 'ο'];
        let words = phrase.split(' ');
        let lastWord = words.pop();
        for (let end of endings) {
            if (lastWord.endsWith(end) && lastWord.length > end.length) {
                let stem = lastWord.slice(0, -end.length);
                words.push(`<span class="stem">${stem}</span><span class="ending">${end}</span>`);
                return words.join(' ');
            }
        }
        words.push(lastWord);
        return words.join(' ');
    }

    renderNoun(noun, data) {
        this.restoreEmptyState();
        document.getElementById('empty-state').style.display = 'none';
        document.getElementById('noun-result-container').style.display = 'block';
        document.getElementById('noun-title').textContent = noun;

        const badge = document.getElementById('gender-badge');
        const dualGender = String(data.gender || '').includes('/');
        const artDisplay = (data.article || (dualGender ? 'ο/η' : (data.gender === 'Αρσενικό' ? 'ο' : (data.gender === 'Θηλυκό' ? 'η' : 'το')))).toUpperCase();
        badge.textContent = `${data.gender} (${artDisplay})`;
        badge.className = `badge ${dualGender ? 'gender-dual' : (data.gender === 'Αρσενικό' ? 'gender-masc' : (data.gender === 'Θηλυκό' ? 'gender-fem' : 'gender-neut'))}`;
        const patternBadge = document.getElementById('gender-pattern-badge');
        if (patternBadge) patternBadge.textContent = this.getEndingClass(noun, data).label;

        const regularityBadge = document.getElementById('regularity-badge');
        if (regularityBadge) {
            const irregular = data.regularity === 'irregular' || data.irregular === true;
            regularityBadge.textContent = irregular ? 'Ανώμαλο' : 'Ομαλό';
            regularityBadge.className = `badge ${irregular ? 'regularity-irregular' : 'regularity-regular'}`;
        }

        let levelBadge = document.getElementById('noun-cefr-badge');
        if (!levelBadge) {
            levelBadge = document.createElement('span');
            levelBadge.id = 'noun-cefr-badge';
            levelBadge.className = 'badge cefr-badge';
            if (badge) badge.insertAdjacentElement('afterend', levelBadge);
        }
        if (levelBadge) levelBadge.textContent = `Επίπεδο : ${data.level || 'A1'}`;

        document.getElementById('noun-definition').textContent = data.definition;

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
            antonymsBox.innerHTML = data.antonyms.map(a => `<button class="antonym-pill" onclick="appEngine.searchNoun('${a}')">↔ ${a}</button>`).join('');
        } else document.getElementById('antonyms-container').style.display = 'none';

        const caseMeta = [
            { sing: 'nom_sing', plur: 'nom_plur', legacy: 'nom', name: 'Ονομαστική' },
            { sing: 'gen_sing', plur: 'gen_plur', legacy: 'gen', name: 'Γενική' },
            { sing: 'acc_sing', plur: 'acc_plur', legacy: 'acc', name: 'Αιτιατική' },
            { sing: 'voc_sing', plur: 'voc_plur', legacy: 'voc', name: 'Κλητική' }
        ];

        const tbody = document.getElementById('cases-table-body');
        tbody.innerHTML = caseMeta.map(c => {
            const singVal = (data.cases && (data.cases[c.sing] || (data.cases[c.legacy] ? data.cases[c.legacy][0] : ''))) || '';
            const plurVal = (data.cases && (data.cases[c.plur] || (data.cases[c.legacy] ? data.cases[c.legacy][1] : ''))) || '';
            return `
            <tr>
                <td><strong>${c.name}</strong></td>
                <td>${this.formatColorCoded(singVal, data.irregular)}</td>
                <td>${this.formatColorCoded(plurVal, data.irregular)}</td>
            </tr>
            `;
        }).join('');
    }

    setPracticeMode(mode) {
        this.gamePracticeMode = mode;
        const gBtn = document.getElementById('mode-gender-btn');
        const eBtn = document.getElementById('mode-ending-btn');
        const cBtn = document.getElementById('mode-cases-btn');
        if (gBtn && cBtn) {
            gBtn.className = mode === 'gender' ? 'badge active-mode' : 'badge';
            cBtn.className = mode === 'cases' ? 'badge active-mode' : 'badge';
        }
        if (eBtn) eBtn.className = mode === 'ending' ? 'badge active-mode' : 'badge';
        this.nextGameQuestion();
    }

    toggleGameMode() {
        this.isGameActive = !this.isGameActive;
        document.getElementById('game-container').style.display = this.isGameActive ? 'block' : 'none';
        document.getElementById('search-section-container').style.display = this.isGameActive ? 'none' : 'block';
        document.getElementById('noun-result-container').style.display = 'none';
        document.getElementById('empty-state').style.display = this.isGameActive ? 'none' : 'block';
        if (this.isGameActive) this.nextGameQuestion();
    }

    lockChoices() {
        document.querySelectorAll('.game-choice-group .choice-btn, #game-mc-options .mc-option-btn').forEach((btn) => {
            btn.disabled = true;
        });
    }

    unlockChoices() {
        document.querySelectorAll('.game-choice-group .choice-btn, #game-mc-options .mc-option-btn').forEach((btn) => {
            btn.disabled = false;
        });
    }

    nextGameQuestion() {
        this.unlockChoices();
        if (this.gamePracticeMode === 'ending') {
            this.nextEndingQuestion();
            return;
        }
        if (this.gamePracticeMode === 'cases') {
            this.nextCasesQuestion();
            return;
        }
        const choiceGroup = document.querySelector('.game-choice-group');
        const mcGroup = document.getElementById('game-mc-options');
        if (choiceGroup) choiceGroup.style.display = 'flex';
        if (mcGroup) mcGroup.style.display = 'none';
        const promptLabel = document.querySelector('.game-prompt-box .prompt-label');
        if (promptLabel) promptLabel.textContent = 'Ποιο είναι το γένος της λέξης:';
        const nouns = this.getFilteredNouns();
        if (nouns.length === 0) return;
        const randomNoun = nouns[Math.floor(Math.random() * nouns.length)];
        this.currentQuestion = { noun: randomNoun, expectedGender: this.nounDb[randomNoun].gender };
        document.getElementById('game-noun-prompt').textContent = randomNoun;
        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
    }

    getEndingClass(noun, data) {
        if (data.irregular) return { key: 'exception', label: 'Εξαίρεση: απομνημόνευση' };
        const plain = noun.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const gender = data.gender;
        if (String(gender).includes('/')) return { key: 'dual', label: 'Κοινό γένος: αρσενικό ή θηλυκό' };
        if (gender === 'Αρσενικό' && ['ος', 'ης', 'ας', 'ους', 'ες'].some(suffix => plain.endsWith(suffix))) return { key: 'masculine', label: 'Αρσενικό: τυπική κατάληξη -ος/-ης/-ας/-ούς' };
        if (gender === 'Θηλυκό' && ['α', 'η', 'ση', 'ξη', 'ψη', 'ωση', 'ις'].some(suffix => plain.endsWith(suffix))) return { key: 'feminine', label: 'Θηλυκό: τυπική κατάληξη -α/-η/-ίς' };
        if (gender === 'Ουδέτερο' && ['ο', 'ι', 'μα', 'ως', 'ος', 'ης', 'ε'].some(suffix => plain.endsWith(suffix))) return { key: 'neuter', label: 'Ουδέτερο: τυπική κατάληξη -ο/-ι/-μα/-ως' };
        return { key: 'ambiguous', label: 'Αμφίβολη κατάληξη: μάθε το άρθρο' };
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
        if (nouns.length === 0) return;
        const noun = nouns[Math.floor(Math.random() * nouns.length)];
        const pattern = this.getEndingClass(noun, this.nounDb[noun]);
        const keys = ['masculine', 'feminine', 'neuter', 'dual', 'ambiguous', 'exception'];
        const labels = ['Τυπικά αρσενική', 'Τυπικά θηλυκή', 'Τυπικά ουδέτερη', 'Κοινό γένος (αρσενικό ή θηλυκό)', 'Αμφίβολη κατάληξη', 'Εξαίρεση'];
        this.currentQuestion = { noun, expectedPattern: pattern.key };
        document.getElementById('game-noun-prompt').textContent = noun;
        const label = document.querySelector('.prompt-label');
        if (label) label.textContent = 'Ποια κλάση υποδηλώνει η κατάληξη;';
        mcGroup.innerHTML = labels.map((option, index) => `<button class="mc-option-btn" onclick="appEngine.checkEndingChoice('${keys[index]}')">${option}</button>`).join('');
        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
    }

    checkEndingChoice(selected) {
        if (!this.currentQuestion) return;
        const data = this.nounDb[this.currentQuestion.noun];
        const expected = this.getEndingClass(this.currentQuestion.noun, data);
        const isCorrect = selected === expected.key;
        this.lockChoices();
        const feedback = document.getElementById('game-feedback-box');
        feedback.style.display = 'block';
        feedback.className = `feedback-card ${isCorrect ? 'correct' : 'wrong'}`;
        feedback.innerHTML = isCorrect
            ? `✅ Σωστά! ${expected.label}. Γένος: <strong>${data.gender}</strong>.`
            : `❌ Σωστή κλάση: <strong>${expected.label}</strong>. Γένος: ${data.gender}.`;
        this.gameScore += isCorrect ? 10 : 0;
        this.gameStreak = isCorrect ? this.gameStreak + 1 : 0;
        if (this.srsStore) {
            this.srsStore.recordAnswer(`ending:${this.currentQuestion.noun}`, isCorrect, null, this.currentQuestion.data || this.currentQuestion);
        }
        document.getElementById('game-score').textContent = this.gameScore;
        document.getElementById('game-streak').textContent = this.gameStreak;
        document.getElementById('game-next-btn').style.display = 'block';
    }

    nextCasesQuestion() {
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
        if (nouns.length === 0) return;

        const targetNoun = nouns[Math.floor(Math.random() * nouns.length)];
        const data = this.nounDb[targetNoun];

        const caseMeta = [
            { key: 'gen_sing', name: 'Γενική ενικού' },
            { key: 'acc_sing', name: 'Αιτιατική ενικού' },
            { key: 'nom_plur', name: 'Ονομαστική πληθυντικού' },
            { key: 'gen_plur', name: 'Γενική πληθυντικού' },
            { key: 'acc_plur', name: 'Αιτιατική πληθυντικού' }
        ];

        const availableCases = caseMeta.filter(c => data.cases && data.cases[c.key] && data.cases[c.key] !== '—');
        const targetCase = availableCases[Math.floor(Math.random() * availableCases.length)] || caseMeta[0];
        let correctVal = data.cases ? data.cases[targetCase.key] : targetNoun;

        const distractors = new Set();
        if (data.cases) {
            Object.values(data.cases).forEach(val => {
                if (typeof val === 'string' && val && val !== correctVal) {
                    distractors.add(val);
                } else if (Array.isArray(val)) {
                    val.forEach(v => { if (v && v !== correctVal) distractors.add(v); });
                }
            });
        }

        let distractorList = Array.from(distractors).sort(() => 0.5 - Math.random());

        if (distractorList.length < 3) {
            const cleanStem = targetNoun.endsWith('ος') || targetNoun.endsWith('ης') || targetNoun.endsWith('ας') || targetNoun.endsWith('ιο') ? targetNoun.slice(0, -2) : (targetNoun.endsWith('α') || targetNoun.endsWith('η') || targetNoun.endsWith('ο') ? targetNoun.slice(0, -1) : targetNoun);
            const syntheticEndings = ['ου', 'ο', 'οι', 'ων', 'ους', 'ες', 'α'];
            for (let end of syntheticEndings) {
                let synthVal = cleanStem + end;
                if (synthVal !== correctVal && !distractorList.includes(synthVal)) {
                    distractorList.push(synthVal);
                    if (distractorList.length >= 3) break;
                }
            }
        }

        distractorList = distractorList.slice(0, 3);
        const options = [correctVal, ...distractorList].sort(() => 0.5 - Math.random());

        this.currentQuestion = { noun: targetNoun, caseName: targetCase.name, expected: correctVal, isCases: true };

        document.getElementById('game-noun-prompt').textContent = targetNoun;
        let labelEl = document.querySelector('.prompt-label');
        if (labelEl) labelEl.textContent = `Πτώση: ${targetCase.name}`;

        mcGroup.innerHTML = options.map(opt => `
            <button class="mc-option-btn" onclick="appEngine.checkCasesChoice('${opt.replace(/'/g, "\'")}')">${opt}</button>
        `).join('');

        document.getElementById('game-feedback-box').style.display = 'none';
        document.getElementById('game-next-btn').style.display = 'none';
    }

    checkCasesChoice(selected) {
        if (!this.currentQuestion) return;
        const isCorrect = selected === this.currentQuestion.expected;
        this.lockChoices();
        const feedback = document.getElementById('game-feedback-box');
        feedback.style.display = 'block';

        if (isCorrect) {
            this.gameScore += 10; this.gameStreak += 1;
            feedback.className = 'feedback-card correct';
            feedback.innerHTML = `✅ Μπράβο! <strong>${this.currentQuestion.noun}</strong> (${this.currentQuestion.caseName}) ➔ <strong>${selected}</strong> (+10 πόντοι).`;
        } else {
            this.gameStreak = 0;
            feedback.className = 'feedback-card wrong';
            feedback.innerHTML = `❌ Λάθος! Η σωστή απάντηση είναι: <strong>${this.currentQuestion.noun}</strong> (${this.currentQuestion.caseName}) ➔ <strong>${this.currentQuestion.expected}</strong>.`;
        }
        if (this.srsStore) {
            this.srsStore.recordAnswer(`cases:${this.currentQuestion.caseName}:${this.currentQuestion.noun}`, isCorrect, null, this.currentQuestion.data || this.currentQuestion);
        }
        document.getElementById('game-score').textContent = this.gameScore;
        document.getElementById('game-streak').textContent = this.gameStreak;
        document.getElementById('game-next-btn').style.display = 'block';
    }

    checkGameChoice(gender) {
        if (!this.currentQuestion) return;
        const expected = String(this.currentQuestion.expectedGender || '');
        const isCorrect = expected.includes('/') ? expected.includes(gender) : gender === expected;
        this.lockChoices();
        const feedback = document.getElementById('game-feedback-box');
        feedback.style.display = 'block';
        if (isCorrect) {
            this.gameScore += 10; this.gameStreak += 1;
            feedback.className = 'feedback-card correct';
            feedback.innerHTML = `✅ Μπράβο! Η λέξη <strong>${this.currentQuestion.noun}</strong> είναι ${gender}.`;
        } else {
            this.gameStreak = 0;
            feedback.className = 'feedback-card wrong';
            feedback.innerHTML = `❌ Λάθος! Η λέξη <strong>${this.currentQuestion.noun}</strong> είναι ${this.currentQuestion.expectedGender}.`;
        }
        if (this.srsStore) {
            this.srsStore.recordAnswer(`gender:${this.currentQuestion.noun}`, isCorrect, null, this.currentQuestion.data || this.currentQuestion);
        }
        document.getElementById('game-score').textContent = this.gameScore;
        document.getElementById('game-streak').textContent = this.gameStreak;
        document.getElementById('game-next-btn').style.display = 'block';
    }
}

let appEngine;
document.addEventListener('DOMContentLoaded', () => { appEngine = new GreekGenderCasesEngine(); });
