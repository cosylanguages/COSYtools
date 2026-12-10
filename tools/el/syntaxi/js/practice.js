/**
 * Practice Manager for el-syntaxi
 * Uses PracticeEngine for session management and adds Greek-specific
 * multiple-choice and typed government questions.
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

        this.registerFormat('mc', (item, format, container) => this.renderGreekQuestion(item, 'mc', container));
        this.registerFormat('blank', (item, format, container) => this.renderGreekQuestion(item, 'blank', container));
        this.registerFormat('type', (item, format, container) => this.renderGreekQuestion(item, 'type', container));
        this.registerFormat('spot_mistake', (item, format, container) => this.renderGreekQuestion(item, 'spot_mistake', container));
    }

    escape(value) {
        if (typeof COSYEscape !== 'undefined') return COSYEscape.escapeHtml(value);
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    formatGovPattern(data) {
        if (!data || !data.government) return 'αιτιατική';
        const govStrings = data.government.map(g => {
            const caseGreek = g.case === 'γενική' ? 'Γενική' : (g.case === 'αιτιατική' ? 'Αιτιατική' : (g.case === 'ονομαστική' ? 'Ονομαστική' : g.case));
            return g.preposition ? `${g.preposition} + ${caseGreek}` : `${caseGreek} (χωρίς πρόθεση)`;
        });
        return govStrings.join(' / ');
    }

    normalizeGovernment(value) {
        return String(value || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/\+/g, ' ')
            .replace(/[()]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    governmentMatches(typed, expected) {
        const typedNorm = this.normalizeGovernment(typed);
        if (!typedNorm) return false;

        return String(expected || '').split('/').some((variant) => {
            const expectedNorm = this.normalizeGovernment(variant);
            if (!expectedNorm) return false;
            if (typedNorm === expectedNorm) return true;

            const directCase = expectedNorm.replace(/χωρις\s+προθεση/g, '').trim();
            if (directCase && typedNorm === directCase) return true;

            if (expectedNorm.includes('υποτακτικη') && ['να', 'υποτακτικη'].includes(typedNorm)) return true;
            if (expectedNorm.includes('προταση') && ['οτι', 'πως', 'να', 'προταση'].includes(typedNorm)) return true;
            return false;
        });
    }

    renderGreekQuestion(item, format, container) {
        const data = item.entry || item.data;
        const promptWord = item.key || data.base || '';
        const expected = this.formatGovPattern(data);
        const typedAnswer = format !== 'mc';

        this.activeQuestion = {
            item: item,
            format: format,
            expected: expected,
            comparator: (typed, exp) => this.governmentMatches(typed, exp)
        };

        let questionPromptHtml = '';

        if (format === 'spot_mistake' && data.common_mistake) {
            questionPromptHtml = `
                <div class="mistake-spot-prompt">
                    <span class="prompt-badge spot-badge">⚠️ Διορθώστε το λάθος</span>
                    <h2 style="font-size: 1em;">Εντοπίστε τη σωστή σύνταξη για το ρήμα: <strong class="highlight-word">${this.escape(promptWord)}</strong></h2>
                    <p class="mistake-line">${this.escape(data.common_mistake.split('➜')[0] || data.common_mistake)}</p>
                </div>
            `;
        } else if ((format === 'blank' || format === 'type') && data.examples?.[0]) {
            const ex = data.examples[0];
            questionPromptHtml = `
                <div class="blank-prompt">
                    <span class="prompt-badge blank-badge">💡 Ποια σύνταξη ταιριάζει;</span>
                    <h3>${this.escape(promptWord)}</h3>
                    <p class="sentence-box">Παράδειγμα: "${this.escape(ex)}"</p>
                </div>
            `;
        } else {
            questionPromptHtml = `
                <div class="mc-prompt">
                    <span class="prompt-badge mc-badge">🎯 Σύνταξη Ρήματος</span>
                    <h3>${this.escape(promptWord)}</h3>
                    <p class="definition-hint"><em>${this.escape(data.definition || '')}</em></p>
                </div>
            `;
        }

        let answerHtml = '';
        if (typedAnswer) {
            answerHtml = `
                <div class="game-input-group">
                    <input type="text" id="type-answer-input" class="sprint-input-group" style="flex: 1; padding: 0.8rem 1rem; border-radius: 12px; border: 2px solid var(--border-color); font-size: 1.1rem;" placeholder="Γράψε τη σύνταξη..." autocomplete="off" autofocus onkeydown="if(event.key==='Enter') appEngine.practice.checkGreekTypedAnswer()" aria-label="Γράψε τη σωστή σύνταξη">
                    <button class="game-btn" style="width: auto; padding: 0.8rem 1.5rem;" onclick="appEngine.practice.checkGreekTypedAnswer()">Έλεγχος ➔</button>
                </div>
            `;
        } else {
            const choices = [
                expected,
                'Αιτιατική (χωρίς πρόθεση)',
                'σε + Αιτιατική',
                'με + Αιτιατική',
                'για + Αιτιατική',
                'από + Αιτιατική',
                'Γενική'
            ].filter((val, idx, self) => self.indexOf(val) === idx).slice(0, 4);

            choices.sort(() => Math.random() - 0.5);

            answerHtml = `
                <div class="choice-grid">
                    ${choices.map(choice => `
                        <button class="choice-btn" data-choice="${this.escape(choice)}" onclick="appEngine.practice.checkAnswer(this.dataset.choice)">
                            ${this.escape(choice)}
                        </button>
                    `).join('')}
                </div>
            `;
        }

        container.innerHTML = `
            <div class="question-header">
                <div class="meta-info">
                    <span class="badge type-badge">ΡΗΜΑ 🇬🇷</span>
                    <span class="badge cefr-badge">Επίπεδο: ${this.escape(data.level || 'A1')}</span>
                    <span class="progress-count">Ρήμα ${this.currentIndex + 1} από ${this.currentSession.length}</span>
                </div>
            </div>

            ${questionPromptHtml}

            ${answerHtml}

            <div id="practice-feedback-box" class="inline-feedback-card hidden" style="display:none;" role="status" aria-live="polite"></div>
            <button id="practice-next-btn" class="game-btn hidden" style="display:none;" onclick="appEngine.practice.nextQuestion()">Συνέχεια ➔</button>
        `;
    }

    checkAnswer(userChoice) {
        if (!this.activeQuestion) return;
        const result = super.checkAnswer(userChoice);
        if (result) this.showGreekFeedback(result);
    }

    checkGreekTypedAnswer() {
        const input = document.getElementById('type-answer-input');
        if (!input || !this.activeQuestion) return;
        const result = PracticeEngine.prototype.checkAnswer.call(this, input.value);
        if (!result) return;
        input.disabled = true;
        this.showGreekFeedback(result);
    }

    showGreekFeedback({ isCorrect, expected, newProg, item }) {
        const feedbackBox = document.getElementById('practice-feedback-box');
        const nextBtn = document.getElementById('practice-next-btn');
        const choiceGrid = document.querySelector('.choice-grid');
        if (!feedbackBox) return;

        const entry = item.entry || item.data;
        const mastery = newProg.masteryLevel ?? newProg.level ?? 0;

        if (isCorrect) {
            feedbackBox.className = 'inline-feedback-card feedback-correct';
            feedbackBox.innerHTML = `
                <div class="feedback-title">✅ Σωστά! (${this.escape(expected)})</div>
                <div class="feedback-srs-info" style="margin: 0.25rem 0; font-weight: 600; font-size: 0.9rem;">⭐ Επίπεδο κατάκτησης: ${mastery}/5</div>
                ${entry.grammar_rule ? `<div class="feedback-rule">📌 Κανόνας: ${this.escape(entry.grammar_rule)}</div>` : ''}
            `;
        } else {
            feedbackBox.className = 'inline-feedback-card feedback-wrong';
            feedbackBox.innerHTML = `
                <div class="feedback-title">❌ Λάθος! Αναμενόμενη σύνταξη: <strong>${this.escape(expected)}</strong></div>
                <div class="feedback-srs-info" style="margin: 0.25rem 0; font-weight: 600; font-size: 0.9rem;">⭐ Επίπεδο κατάκτησης: ${mastery}/5</div>
                ${entry.grammar_rule ? `<div class="feedback-rule">📌 Κανόνας: ${this.escape(entry.grammar_rule)}</div>` : ''}
                ${entry.common_mistake ? `<div class="feedback-mistake">⚠️ Συχνό λάθος: ${this.escape(entry.common_mistake)}</div>` : ''}
            `;
        }

        feedbackBox.style.display = 'block';
        if (choiceGrid) {
            choiceGrid.querySelectorAll('button').forEach((btn) => { btn.disabled = true; });
        }
        if (nextBtn) {
            nextBtn.style.display = 'block';
            nextBtn.focus();
        }
    }

    renderSessionSummary() {
        const practiceContainer = this.getContainer();
        if (!practiceContainer) return;

        const streakInfo = this.srsStore ? this.srsStore.getStreakInfo() : { streakDays: 0, todayCount: 0, goal: 10 };

        practiceContainer.innerHTML = `
            <div class="session-summary-box">
                <span class="summary-icon">🎉</span>
                <h3>Η συνεδρία ολοκληρώθηκε!</h3>
                <p>Μπράβο! Απαντήσατε σωστά σε ${this.sessionCorrectItems.length} από τα ${this.currentSession.length} ρήματα.</p>

                <div class="summary-stats-grid">
                    <div class="stat-box">
                        <span class="stat-num">${this.sessionScore}</span>
                        <span class="stat-lbl">Πόντοι</span>
                    </div>
                    <div class="stat-box">
                        <span class="stat-num">${this.masteredThisSession.length}</span>
                        <span class="stat-lbl">Ρήματα που κατακτήθηκαν</span>
                    </div>
                    <div class="stat-box">
                        <span class="stat-num">${streakInfo.streakDays}🔥</span>
                        <span class="stat-lbl">Συνεχόμενες ημέρες</span>
                    </div>
                </div>

                <div class="summary-actions">
                    <button class="game-btn secondary-btn" onclick="appEngine.practice.startSession('all', 'all', true)">
                        🔁 Επανάληψη αδύναμων σημείων
                    </button>
                    <button class="game-btn" onclick="appEngine.setAppMode('lookup')">
                        ✅ Ολοκλήρωση για σήμερα
                    </button>
                </div>
            </div>
        `;
    }
}

window.PracticeManager = PracticeManager;
