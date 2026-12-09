/**
 * Practice Manager for it-reggenza
 * Uses PracticeEngine shared base class for 10-item sessions, question formats (fill-in-blank, pick-correct, spot-mistake),
 * contraction-aware grading for preposizioni articolate (al, allo, alla, del, dello, della, nel, sul...),
 * immediate inline feedback, session summary, weak-spot reviews, and cross-family nudges.
 */

class PracticeManager extends PracticeEngine {
    constructor(engine, srsStore) {
        super({
            engine: engine,
            srsStore: srsStore,
            containerId: 'practice-card-content',
            sessionLength: 10,
            onSessionComplete: () => this.renderSessionSummary()
        });

        this.registerFormat('mc', (item, format, container) => this.renderItalianQuestion(item, 'mc', container));
        this.registerFormat('blank', (item, format, container) => this.renderItalianQuestion(item, 'blank', container));
        this.registerFormat('spot_mistake', (item, format, container) => this.renderItalianQuestion(item, 'spot_mistake', container));
    }

    renderItalianQuestion(item, format, container) {
        const data = item.entry || item.data;
        const rawKey = item.key;
        const type = item.type;

        const articulated = {
            a: ['al', 'allo', 'alla', "all'", 'ai', 'agli', 'alle', 'ad'],
            di: ['del', 'dello', 'della', "dell'", 'dei', 'degli', 'delle', "d'"],
            da: ['dal', 'dallo', 'dalla', "dall'", 'dai', 'dagli', 'dalle'],
            in: ['nel', 'nello', 'nella', "nell'", 'nei', 'negli', 'nelle'],
            con: ['col', 'collo', 'colla', "coll'", 'coi', 'cogli', 'colle'],
            su: ['sul', 'sullo', 'sulla', "sull'", 'sui', 'sugli', 'sulle'],
            'davanti a': ['davanti al', 'davanti allo', 'davanti alla', "davanti all'", 'davanti ai', 'davanti agli', 'davanti alle'],
        };

        // Clean prompt word to avoid leaking trailing preposition in key name
        let promptWord = rawKey;
        if (data.prepositions && data.prepositions.length > 0 && data.prepositions[0] !== 'none') {
            for (const p of data.prepositions) {
                if (p === 'none') continue;
                for (const candidate of [p, ...(articulated[p] || [])]) {
                    const reg = new RegExp(`\\s+${candidate.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')}$`, 'i');
                    if (reg.test(promptWord)) {
                        promptWord = promptWord.replace(reg, '');
                        break;
                    }
                }
            }
            promptWord = promptWord.trim();
        }

        const primaryPrep = data.prepositions?.[0] || 'none';
        const acceptedPreps = (data.prepositions?.length ? data.prepositions : ['none']).map(p => String(p).toLowerCase());
        const prepPool = ['a', 'di', 'su', 'in', 'con', 'da', 'per', 'tra', 'fra', 'contro', 'verso', 'none'];

        let choices = [...new Set(acceptedPreps)];
        while (choices.length < 4) {
            const pick = prepPool[Math.floor(Math.random() * prepPool.length)];
            if (!choices.includes(pick)) choices.push(pick);
        }
        choices.sort(() => Math.random() - 0.5);

        this.activeQuestion = {
            item: item,
            format: format,
            expected: primaryPrep,
            choices: choices,
            comparator: (typed) => acceptedPreps.includes(String(typed).trim().toLowerCase())
        };

        let blankSentence = null;
        let blankMatched = null;
        let blankAnswer = null;
        if (format === 'blank' && primaryPrep !== 'none' && data.examples?.length) {
            const escapePrep = p => p.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
            const prepForms = acceptedPreps
                .filter(p => p !== 'none')
                .flatMap(p => [p, ...(articulated[p] || [])])
                .sort((a, b) => b.length - a.length);
            const prepRegex = new RegExp(`\\b(${prepForms.map(escapePrep).join('|')})\\b`, 'i');
            const primaryForms = [primaryPrep, ...(articulated[primaryPrep] || [])];
            const primaryRegex = new RegExp(`\\b(${primaryForms.map(escapePrep).join('|')})\\b`, 'i');
            const example = data.examples.find(ex => primaryRegex.test(ex)) || data.examples.find(ex => prepRegex.test(ex));
            if (example) {
                const matcher = primaryRegex.test(example) ? primaryRegex : prepRegex;
                blankMatched = example.match(matcher)[0];
                blankAnswer = blankMatched.toLowerCase();
                if (!choices.includes(blankMatched)) choices.push(blankMatched);
                this.activeQuestion.choices = choices;
                this.activeQuestion.blankAnswer = blankAnswer;
                this.activeQuestion.comparator = (typed) => String(typed).trim().toLowerCase() === blankAnswer;
                blankSentence = example.replace(matcher, '<strong class="blank-spot">[ ___ ]</strong>');
            }
        }

        let questionPromptHtml = '';

        if (format === 'spot_mistake' && data.common_mistake) {
            questionPromptHtml = `
                <div class="mistake-spot-prompt">
                    <span class="prompt-badge spot-badge">⚠️ Correggi l'errore</span>
                    <h2 style="font-size: 1em;">Identifica la struttura corretta per: <strong class="highlight-word">${promptWord}</strong></h2>
                    <p class="mistake-line">${data.common_mistake.split(/[➜➔]/)[0] || data.common_mistake}</p>
                </div>
            `;
        } else if (blankSentence) {
            questionPromptHtml = `
                <div class="blank-prompt">
                    <span class="prompt-badge blank-badge">💡 Completa la frase</span>
                    <h2 style="font-size: 1.17em;">${promptWord}</h2>
                    <p class="sentence-box">"${blankSentence}"</p>
                </div>
            `;
        } else {
            questionPromptHtml = `
                <div class="mc-prompt">
                    <span class="prompt-badge mc-badge">🎯 Preposizione reggente</span>
                    <h2 style="font-size: 1.17em;">${promptWord}</h2>
                    <p class="definition-hint"><em>${data.definition || ''}</em></p>
                </div>
            `;
        }

        let typeBadgeLabel = type.toUpperCase();
        if (type === 'verbs') typeBadgeLabel = data.pronominal ? 'Verbo pronominale 🪞' : 'Verbo 🏃';
        else if (type === 'nouns') typeBadgeLabel = 'Nome 📦';
        else if (type === 'adjectives') typeBadgeLabel = 'Aggettivo 🎨';

        const choiceButtonsHtml = choices.map(choice => `
            <button class="choice-btn" data-choice="${String(choice).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" onclick="appEngine.practice.checkAnswer(this.dataset.choice)">
                ${choice === 'none' ? 'Diretto (senza prep)' : choice}
            </button>
        `).join('');

        container.innerHTML = `
            <div class="question-header">
                <div class="meta-info">
                    <span class="badge type-badge">${typeBadgeLabel}</span>
                    <span class="badge cefr-badge">Livello: ${data.level}</span>
                    <span class="progress-count">Voce ${this.currentIndex + 1} di ${this.currentSession.length}</span>
                </div>
            </div>

            ${questionPromptHtml}

            <div class="choice-grid">
                ${choiceButtonsHtml}
            </div>

            <div id="practice-feedback-box" class="inline-feedback-card hidden"></div>
            <button id="practice-next-btn" class="game-btn hidden" onclick="appEngine.practice.nextQuestion()">Continua ➔</button>
        `;
    }

    checkAnswer(userChoice) {
        if (!this.activeQuestion) return;

        const result = super.checkAnswer(userChoice);
        if (!result) return;

        const { isCorrect, expected, newProg, item } = result;

        const feedbackBox = document.getElementById('practice-feedback-box');
        const nextBtn = document.getElementById('practice-next-btn');
        const choiceGrid = document.querySelector('.choice-grid');

        const entry = item.entry || item.data;
        const formatPrep = value => value === 'none' ? 'Diretto (senza preposizione)' : value;
        const acceptedLabel = this.activeQuestion.blankAnswer
            ? formatPrep(this.activeQuestion.blankAnswer)
            : (entry.prepositions?.length ? entry.prepositions : [expected]).map(formatPrep).join(' / ');

        if (isCorrect) {
            feedbackBox.className = 'inline-feedback-card feedback-correct';
            feedbackBox.innerHTML = `
                <div class="feedback-title">✅ Esatto! (${formatPrep(userChoice)})</div>
                <div class="feedback-srs-info" style="margin: 0.25rem 0; font-weight: 600; font-size: 0.9rem;">⭐ Livello di maestria: ${newProg.masteryLevel}/5</div>
                <div class="feedback-rule">📌 Regola: ${entry.grammar_rule}</div>
            `;
        } else {
            feedbackBox.className = 'inline-feedback-card feedback-wrong';
            feedbackBox.innerHTML = `
                <div class="feedback-title">❌ Errato! Risposta corretta: <strong>${acceptedLabel}</strong></div>
                <div class="feedback-srs-info" style="margin: 0.25rem 0; font-weight: 600; font-size: 0.9rem;">⭐ Livello di maestria: ${newProg.masteryLevel}/5</div>
                <div class="feedback-rule">📌 Regola: ${entry.grammar_rule}</div>
                ${entry.common_mistake ? `<div class="feedback-mistake">⚠️ Errore da evitare: ${entry.common_mistake}</div>` : ''}
            `;
        }

        feedbackBox.style.display = 'block';
        if (choiceGrid) choiceGrid.style.pointerEvents = 'none';
        if (nextBtn) nextBtn.style.display = 'block';
    }

    renderSessionSummary() {
        const practiceContainer = this.getContainer();
        if (!practiceContainer) return;

        // Check for cross-family nudge
        let nudgeHtml = '';
        if (this.masteredThisSession.length > 0) {
            const masteredItem = this.masteredThisSession[0];
            const entry = masteredItem.entry || masteredItem.data;
            const contrastText = entry.related_forms || entry.noun_parallel;
            if (contrastText) {
                const crossRefs = this.engine.extractCrossReferences(contrastText, masteredItem.type);
                if (crossRefs.length > 0) {
                    const ref = crossRefs[0];
                    nudgeHtml = `
                        <div class="nudge-card">
                            <span class="nudge-icon">💡</span>
                            <div>
                                <strong>Lo sapevi?</strong>
                                <p>Hai padroneggiato <em>${masteredItem.key}</em>! Scopri la forma correlata:</p>
                                <button class="xref-chip" onclick="appEngine.practice.triggerNudge('${ref.type}', '${ref.key.replace(/'/g, "\\'")}')">
                                    ${ref.label}
                                </button>
                            </div>
                        </div>
                    `;
                }
            }
        }

        const streakInfo = this.srsStore ? this.srsStore.getStreakInfo() : { streakDays: 0, todayCount: 0, goal: 10 };

        practiceContainer.innerHTML = `
            <div class="session-summary-box">
                <span class="summary-icon">🎉</span>
                <h2 style="font-size: 1.17em;">Sessione completata!</h2>
                <p>Ottimo lavoro! Hai risposto correttamente a ${this.sessionCorrectItems.length} su ${this.currentSession.length} voci.</p>

                <div class="summary-stats-grid">
                    <div class="stat-box">
                        <span class="stat-num">${this.sessionScore}</span>
                        <span class="stat-lbl">Punti guadagnati</span>
                    </div>
                    <div class="stat-box">
                        <span class="stat-num">${this.masteredThisSession.length}</span>
                        <span class="stat-lbl">Voci assimilate</span>
                    </div>
                    <div class="stat-box">
                        <span class="stat-num">${streakInfo.streakDays}🔥</span>
                        <span class="stat-lbl">Giorni di fila</span>
                    </div>
                </div>

                ${nudgeHtml}

                <div class="summary-actions">
                    <button class="game-btn secondary-btn" onclick="appEngine.practice.startSession('all', 'all', true)">
                        🔁 Ripassa i punti deboli
                    </button>
                    <button class="game-btn" onclick="appEngine.setAppMode('practice')">
                        ✅ Fatto per oggi
                    </button>
                </div>
            </div>
        `;
    }

    triggerNudge(targetType, targetKey) {
        this.engine.setAppMode('lookup');
        this.engine.navigateToCrossReference(targetType, targetKey);
    }
}

window.PracticeManager = PracticeManager;
