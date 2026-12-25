/**
 * COSYlanguages Shared SRS Store & Progress Persistence Engine
 * Unified spaced-repetition manager handling Leitner box tracking (levels 0-5),
 * due dates, daily streaks, goals, candidate pools, and dashboard statistics.
 *
 * The canonical cross-repository store is cosy_study_v1, owned by COSYpractice
 * (_engine/study/store.js) and vendored here as shared/vendor/practice-kit-*.js.
 * This class keeps the form drills' existing API and reads/writes that store when
 * the practice kit is loaded; it falls back to the old per-tool keys otherwise.
 */

let sharedCanonicalLocal = null;

function canonicalRoot() {
    if (typeof window !== 'undefined') return window;
    if (typeof global !== 'undefined') return global;
    return null;
}

function slugifyFormPart(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[’']/g, '-')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

function canonicalEntryId(context) {
    const entry = context && (context.entry || context.data || context);
    if (!entry || typeof entry !== 'object') return null;
    const candidates = [entry.cosydictionary_id, entry.vocabulary_id, entry.entry_id, entry.id];
    for (const candidate of candidates) {
        if (typeof candidate === 'string' && /^[a-z]{2,3}:[^#]+:[a-z_]+$/.test(candidate)) return candidate;
    }
    return null;
}

const FORM_PREPOSITIONS = new Set([
    'a', 'à', 'about', 'after', 'against', 'at', 'au', 'aux', 'avec', 'by', 'con', 'da', 'de',
    'del', 'della', 'di', 'du', 'en', 'for', 'from', 'in', 'of', 'on', 'per', 'por', 'su',
    'to', 'upon', 'with', 'without'
]);

function splitFormHead(key, entry) {
    const text = String(key || '').trim();
    const parts = text.split(/\s+/);
    const rawPrep = entry && Array.isArray(entry.prepositions) ? String(entry.prepositions[0] || '') : '';
    const entryPrep = /^(?:none|direct|sans)$/i.test(rawPrep) ? '' : rawPrep;
    const last = parts[parts.length - 1] || '';
    const lastLower = last.toLowerCase();
    const hasPrep = parts.length > 1 && (FORM_PREPOSITIONS.has(lastLower) || (entryPrep && lastLower === entryPrep.toLowerCase()));
    if (hasPrep) return { head: parts.slice(0, -1).join(' '), prep: last };
    return { head: text, prep: entryPrep || null };
}

class SpacedRepetitionStore {
    constructor(storagePrefix = 'cosy-srs') {
        this.prefix = storagePrefix;
        this.progressKey = `${this.prefix}-progress`;
        this.streakKey = `${this.prefix}-streak`;
        this.goalKey = `${this.prefix}-goal`;

        this.INTERVALS = [0, 1, 3, 7, 14, 30]; // Level 0-5 in days

        this.canonical = this.createCanonicalBridge();
        this.progress = this.loadProgress();
        this.streakData = this.loadStreak();
        this.dailyGoal = this.loadDailyGoal();

        this.checkStreak();
    }

    createCanonicalBridge() {
        const root = canonicalRoot();
        const ns = root && root.COSYStudy;
        if (!ns || !ns.store || !ns.scheduler) return null;
        if (!sharedCanonicalLocal) {
            sharedCanonicalLocal = ns.store.createLocalStore({ key: 'cosy_study_v1', debounceMs: 0 });
        }
        return { local: sharedCanonicalLocal, sched: ns.scheduler };
    }

    canonicalId(id) {
        return `${this.prefix}:${id}`;
    }

    languageCode() {
        const match = /^cosy-([a-z]{2,3})-/.exec(this.prefix) || /^cosy-top10-([a-z]{2,3})$/.exec(this.prefix);
        return match ? match[1] : null;
    }

    lookupFormEntryId(legacyId) {
        const root = canonicalRoot();
        const map = root && root.COSY_FORM_ENTRY_IDS;
        if (!map) return null;
        const normalized = String(legacyId).toLowerCase();
        const direct = map[`${this.prefix}:${normalized}`];
        if (direct) return direct;
        const parsed = this.parseLegacyId(normalized);
        if (parsed.type === 'conjugate' && parsed.key.includes(':')) {
            const verb = parsed.key.split(':')[0];
            return map[`${this.prefix}:conjugate:${verb}`] || null;
        }
        return null;
    }

    canonicalItemId(type, key, context) {
        const legacyId = type ? `${type}:${key}` : String(key);
        const entry = context && (context.entry || context.data || context);
        const contextEntryId = canonicalEntryId(context);
        const mappedId = this.lookupFormEntryId(legacyId);
        if (!contextEntryId && mappedId && mappedId.includes('#')) return mappedId;
        const entryId = contextEntryId || mappedId;
        const lang = this.languageCode();
        const fallback = (head, pos) => {
            const slug = slugifyFormPart(head);
            return lang && slug && pos ? `${lang}:${slug}:${pos}` : null;
        };

        if (type === 'conjugate' || /(?:conjugeur|coniugatore|spryazhenie|klisi-rimaton|irregular-verbs)/.test(this.prefix)) {
            const [verb, ...tenseParts] = String(key).split(':');
            const base = entryId || fallback(verb, 'verb');
            if (!base) return null;
            const tense = tenseParts.join(':');
            return `${base}#conjugation${tense ? `:${slugifyFormPart(tense)}` : ''}`;
        }

        if (type === 'ending' || /^ending:/.test(String(key))) {
            const head = String(key).replace(/^ending:/, '');
            const base = entryId || fallback(head, 'noun');
            return base ? `${base}#declension` : null;
        }

        if (/^cases:/.test(String(key))) {
            const parts = String(key).split(':');
            const caseName = parts[1] || '';
            const head = parts.slice(2).join(':');
            const base = entryId || fallback(head, 'noun');
            const detail = slugifyFormPart(caseName);
            return base ? `${base}#declension${detail ? `:${detail}` : ''}` : null;
        }

        if (type === 'gender' || /^gender:/.test(String(key)) || /(?:genre|genere|genus)/.test(this.prefix)) {
            const head = String(key).replace(/^gender:/, '');
            const base = entryId || fallback(head, 'noun');
            return base ? `${base}#gender` : null;
        }

        if (/syntaxi/.test(this.prefix) || /case-government/.test(this.prefix)) {
            const pos = type === 'nouns' ? 'noun' : type === 'verbs' ? 'verb' : null;
            const base = entryId || fallback(key, pos);
            if (!base) return null;
            const governed = entry && Array.isArray(entry.government) && entry.government[0]
                ? entry.government[0].case
                : null;
            const detail = slugifyFormPart(governed);
            return `${base}#case-government${detail ? `:${detail}` : ''}`;
        }

        if (type === 'verbs' || type === 'nouns' || type === 'adjectives') {
            const pos = type === 'verbs' ? 'verb' : type === 'nouns' ? 'noun' : 'adjective';
            const text = String(key).replace(/\s*\([^)]*\)\s*/g, ' ').trim();
            const hasSpace = /\s/.test(text);
            const isPhrasal = Boolean(entry && entry.is_phrasal);

            if (type === 'verbs' && hasSpace && isPhrasal) {
                const base = entryId || fallback(text, 'verb');
                return base ? `${base}#phrasal-verb` : null;
            }

            const { head, prep } = splitFormHead(text, entry);
            if (type === 'verbs' && hasSpace && !entryId && (!prep || /\s/.test(head))) {
                const base = fallback(head, 'phrase');
                return base ? `${base}#collocation${prep ? `:${slugifyFormPart(prep)}` : ''}` : null;
            }

            const base = entryId || fallback(head, pos);
            if (!base) return null;
            const entryPos = entryId ? entryId.split(':').pop() : null;
            const facet = type === 'verbs' && entryPos !== 'phrase' ? 'verb-preposition' : 'collocation';
            return `${base}#${facet}${prep ? `:${slugifyFormPart(prep)}` : ''}`;
        }

        return null;
    }

    parseLegacyId(id) {
        if (id.includes(':')) {
            const parts = id.split(':');
            return { type: parts[0], key: parts.slice(1).join(':') };
        }
        return { type: '', key: id };
    }

    stateToLegacy(state, id) {
        const level = Math.max(0, Math.min(5, Number(state.box) || 0));
        const due = Number(state.due) || 0;
        const last = Number(state.last) || 0;
        const parsed = this.parseLegacyId(id);
        return {
            id: id,
            type: parsed.type,
            key: parsed.key,
            masteryLevel: level,
            level: level,
            dueDate: due ? new Date(due).toISOString() : null,
            nextDue: due,
            intervalDays: Number(state.interval) || 0,
            timesCorrect: Number(state.correct) || 0,
            correctCount: Number(state.correct) || 0,
            timesWrong: Number(state.wrong) || 0,
            totalReviews: Number(state.seen) || 0,
            streak: Number(state.reps) || 0,
            lastSeen: last ? new Date(last).toISOString() : null,
            lastReviewed: last
        };
    }

    importLegacyProgress() {
        if (typeof localStorage === 'undefined' || !this.canonical) return;
        const markerKey = `${this.prefix}:legacy-imported`;

        let parsed = null;
        try {
            parsed = JSON.parse(localStorage.getItem(this.progressKey) || 'null');
        } catch (e) {
            parsed = null;
        }
        const items = parsed && typeof parsed === 'object' && parsed.items && !parsed.masteryLevel
            ? parsed.items
            : parsed;

        let imported = false;
        if (items && typeof items === 'object') {
            Object.keys(items).forEach((id) => {
                const parsedId = this.parseLegacyId(id);
                const cid = this.canonicalItemId(parsedId.type, parsedId.key) || this.canonicalId(id);
                const p = items[id] || {};
                const legacyLast = Number(p.lastReviewed) || Date.parse(p.lastSeen) || 0;
                const existing = this.canonical.local.getCard(cid);
                // A stale page can still write the old key after migration. Merge only
                // when the legacy record is newer than the canonical card.
                if (existing && (!legacyLast || legacyLast <= (existing.updated || 0))) return;
                const s = existing ? { ...existing } : this.canonical.sched.newState(cid);
                s.box = Math.max(0, Math.min(5, Number(p.masteryLevel ?? p.level) || 0));
                s.due = Number(p.nextDue) || Date.parse(p.dueDate) || 0;
                s.interval = Number(p.intervalDays) || 0;
                s.correct = Math.max(Number(s.correct) || 0, Number(p.timesCorrect ?? p.correctCount) || 0);
                s.wrong = Math.max(Number(s.wrong) || 0, Number(p.timesWrong) || 0);
                s.seen = Math.max(Number(s.seen) || 0, Number(p.totalReviews) || (s.correct + s.wrong));
                s.reps = Number(p.streak) || 0;
                s.last = legacyLast || Number(s.last) || 0;
                s.updated = legacyLast || Date.now();
                s.legacyId = this.canonicalId(id);
                this.canonical.local.putCard(s);
                imported = true;
            });
        }

        const streakKey = `${this.prefix}:streak`;
        if (!this.canonical.local.getRecord(streakKey)) {
            if (parsed && parsed.items && parsed.streak !== undefined) {
                this.canonical.local.putRecord(streakKey, {
                    streakDays: parsed.streak || 0,
                    lastDate: parsed.lastActiveDate || null,
                    todayCount: parsed.dailyCompletedToday || 0
                }, Date.now());
                imported = true;
            } else {
                try {
                    const raw = localStorage.getItem(this.streakKey);
                    if (raw) {
                        this.canonical.local.putRecord(streakKey, JSON.parse(raw), Date.now());
                        imported = true;
                    }
                } catch (e) { /* ignore malformed legacy streak */ }
            }
        }

        const goalKey = `${this.prefix}:goal`;
        if (!this.canonical.local.getRecord(goalKey)) {
            const rawGoal = localStorage.getItem(this.goalKey);
            if (rawGoal) {
                this.canonical.local.putRecord(goalKey, parseInt(rawGoal, 10) || 10, Date.now());
                imported = true;
            }
        }

        if (imported) this.canonical.local.putRecord(markerKey, true, Date.now());
    }

    loadProgress() {
        if (typeof localStorage === 'undefined') return {};
        if (this.canonical) {
            this.importLegacyProgress();
            const out = {};
            const cards = this.canonical.local.allCards();
            const prefix = `${this.prefix}:`;
            Object.keys(cards).forEach((cid) => {
                const card = cards[cid];
                let id = null;
                if (cid.startsWith(prefix)) id = cid.slice(prefix.length);
                else if (typeof card.legacyId === 'string' && card.legacyId.startsWith(prefix)) {
                    id = card.legacyId.slice(prefix.length);
                }
                if (!id) return;

                const parsed = this.parseLegacyId(id);
                const target = this.canonicalItemId(parsed.type, parsed.key);
                if (!target) {
                    out[id] = this.stateToLegacy(card, id);
                    return;
                }
                let canonicalCard = cards[target];
                if (!canonicalCard) {
                    canonicalCard = { ...card, id: target, legacyId: this.canonicalId(id) };
                    this.canonical.local.putCard(canonicalCard);
                }
                out[id] = this.stateToLegacy(canonicalCard, id);
            });
            return out;
        }
        try {
            const raw = localStorage.getItem(this.progressKey);
            if (!raw) return {};

            const parsed = JSON.parse(raw);
            // Handle legacy fr-regime/de-praepositionen nested object structure if present
            if (parsed && typeof parsed === 'object' && parsed.items && !parsed.masteryLevel) {
                if (parsed.streak !== undefined) {
                    this.streakData = {
                        streakDays: parsed.streak || 0,
                        lastDate: parsed.lastActiveDate || null,
                        todayCount: parsed.dailyCompletedToday || 0
                    };
                }
                return parsed.items || {};
            }
            return parsed || {};
        } catch (e) {
            console.error('Failed to load progress for prefix', this.prefix, e);
            return {};
        }
    }

    saveProgress() {
        if (typeof localStorage === 'undefined' || this.canonical) return;
        try {
            localStorage.setItem(this.progressKey, JSON.stringify(this.progress));
        } catch (e) {
            console.error('Failed to save progress for prefix', this.prefix, e);
        }
    }

    loadStreak() {
        if (typeof localStorage === 'undefined') return { streakDays: 0, lastDate: null, todayCount: 0 };
        if (this.canonical) {
            const rec = this.canonical.local.getRecord(`${this.prefix}:streak`);
            if (rec && rec.value) return { streakDays: 0, lastDate: null, todayCount: 0, ...rec.value };
            return { streakDays: 0, lastDate: null, todayCount: 0 };
        }
        try {
            const raw = localStorage.getItem(this.streakKey);
            return raw ? JSON.parse(raw) : { streakDays: 0, lastDate: null, todayCount: 0 };
        } catch (e) {
            return { streakDays: 0, lastDate: null, todayCount: 0 };
        }
    }

    saveStreak() {
        if (typeof localStorage === 'undefined') return;
        if (this.canonical) {
            this.canonical.local.putRecord(`${this.prefix}:streak`, this.streakData, Date.now());
            return;
        }
        try {
            localStorage.setItem(this.streakKey, JSON.stringify(this.streakData));
        } catch (e) {
            console.error('Failed to save streak for prefix', this.prefix, e);
        }
    }

    loadDailyGoal() {
        if (this.canonical) {
            const rec = this.canonical.local.getRecord(`${this.prefix}:goal`);
            if (rec && rec.value) return parseInt(rec.value, 10) || 10;
        }
        const storedGoal = typeof localStorage !== 'undefined' ? localStorage.getItem(this.goalKey) : null;
        return parseInt(storedGoal || '10', 10);
    }

    getTodayStr() {
        return new Date().toISOString().split('T')[0];
    }

    checkStreak() {
        const today = this.getTodayStr();
        if (!this.streakData.lastDate) {
            this.streakData.todayCount = 0;
            return;
        }

        if (this.streakData.lastDate !== today) {
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            const yestStr = yesterday.toISOString().split('T')[0];

            if (this.streakData.lastDate !== yestStr) {
                this.streakData.streakDays = 0;
            }
            this.streakData.todayCount = 0;
        }
    }

    getItemKey(typeOrKey, wordKey) {
        if (wordKey !== undefined && wordKey !== null) {
            return `${typeOrKey}:${String(wordKey).toLowerCase().trim()}`;
        }
        return String(typeOrKey).toLowerCase().trim();
    }

    getWordProgress(typeOrKey, wordKey) {
        const id = this.getItemKey(typeOrKey, wordKey);
        const item = this.progress[id];

        let type = '';
        let key = id;
        if (wordKey !== undefined && wordKey !== null) {
            type = typeOrKey;
            key = wordKey;
        } else if (id.includes(':')) {
            const parts = id.split(':');
            type = parts[0];
            key = parts.slice(1).join(':');
        }

        const masteryLevel = item ? (item.masteryLevel ?? item.level ?? 0) : 0;
        const timesCorrect = item ? (item.timesCorrect ?? item.correctCount ?? 0) : 0;
        const timesWrong = item ? (item.timesWrong ?? 0) : 0;
        const totalReviews = item ? (item.totalReviews ?? (timesCorrect + timesWrong)) : (timesCorrect + timesWrong);
        const streak = item ? (item.streak ?? 0) : 0;

        let dueDateIso = item?.dueDate || null;
        let nextDueTimestamp = item?.nextDue || 0;
        if (item?.dueDate && !nextDueTimestamp) {
            nextDueTimestamp = new Date(item.dueDate).getTime();
        } else if (item?.nextDue && !dueDateIso) {
            dueDateIso = new Date(item.nextDue).toISOString();
        }

        let lastSeenIso = item?.lastSeen || null;
        let lastReviewedTimestamp = item?.lastReviewed || 0;
        if (item?.lastSeen && !lastReviewedTimestamp) {
            lastReviewedTimestamp = new Date(item.lastSeen).getTime();
        } else if (item?.lastReviewed && !lastSeenIso) {
            lastSeenIso = new Date(item.lastReviewed).toISOString();
        }

        return {
            id: id,
            type: type,
            key: key,
            masteryLevel: masteryLevel,
            level: masteryLevel,
            dueDate: dueDateIso,
            nextDue: nextDueTimestamp,
            intervalDays: item?.intervalDays ?? this.INTERVALS[masteryLevel] ?? 0,
            timesCorrect: timesCorrect,
            correctCount: timesCorrect,
            timesWrong: timesWrong,
            totalReviews: totalReviews,
            streak: streak,
            lastSeen: lastSeenIso,
            lastReviewed: lastReviewedTimestamp
        };
    }

    getItemState(typeOrKey, wordKey) {
        return this.getWordProgress(typeOrKey, wordKey);
    }

    recordAnswer(typeOrKey, keyOrIsCorrect, isCorrectArg, contextArg) {
        let type = '';
        let key = '';
        let isCorrect = false;

        if (typeof isCorrectArg === 'boolean') {
            type = typeOrKey;
            key = keyOrIsCorrect;
            isCorrect = isCorrectArg;
        } else {
            key = typeOrKey;
            isCorrect = Boolean(keyOrIsCorrect);
        }

        const id = this.getItemKey(type ? type : key, type ? key : undefined);
        const current = this.getWordProgress(type ? type : key, type ? key : undefined);
        const now = new Date();
        const nowMs = now.getTime();
        const oldLevel = current.masteryLevel;

        let updatedState;
        let newLevel = oldLevel;

        if (this.canonical) {
            const cid = this.canonicalItemId(type, key, contextArg) || this.canonicalId(id);
            const legacyCard = this.canonical.local.getCard(this.canonicalId(id));
            const prev = this.canonical.local.getCard(cid) || legacyCard || this.canonical.sched.newState(cid);
            const next = this.canonical.sched.review(prev, isCorrect ? 'good' : 'again', nowMs);
            next.id = cid;
            next.legacyId = this.canonicalId(id);
            next.lang = next.lang || this.languageCode();
            next.kind = next.kind || current.type || type || null;
            this.canonical.local.putCard(next);

            updatedState = this.stateToLegacy(next, id);
            updatedState.type = current.type || type;
            updatedState.key = current.key || key;
            newLevel = updatedState.masteryLevel;
        } else {
            let daysToAdd = 1;
            if (isCorrect) {
                newLevel = Math.min(5, oldLevel + 1);
                daysToAdd = this.INTERVALS[newLevel] || 30;
            } else {
                newLevel = Math.max(0, oldLevel - 1);
                daysToAdd = this.INTERVALS[newLevel] || 1;
            }

            const dueDateObj = new Date(nowMs + daysToAdd * 24 * 60 * 60 * 1000);

            updatedState = {
                id: id,
                type: current.type || type,
                key: current.key || key,
                masteryLevel: newLevel,
                level: newLevel,
                intervalDays: daysToAdd,
                dueDate: dueDateObj.toISOString(),
                nextDue: dueDateObj.getTime(),
                timesCorrect: current.timesCorrect + (isCorrect ? 1 : 0),
                correctCount: current.timesCorrect + (isCorrect ? 1 : 0),
                timesWrong: current.timesWrong + (isCorrect ? 0 : 1),
                totalReviews: current.totalReviews + 1,
                streak: isCorrect ? (current.streak + 1) : 0,
                lastSeen: now.toISOString(),
                lastReviewed: nowMs
            };
        }

        this.progress[id] = updatedState;
        if (!this.canonical) this.saveProgress();

        // Update daily activity streak
        const today = this.getTodayStr();
        if (this.streakData.lastDate !== today) {
            if (this.streakData.lastDate) {
                const yesterday = new Date();
                yesterday.setDate(yesterday.getDate() - 1);
                const yestStr = yesterday.toISOString().split('T')[0];

                if (this.streakData.lastDate === yestStr) {
                    this.streakData.streakDays += 1;
                } else {
                    this.streakData.streakDays = 1;
                }
            } else {
                this.streakData.streakDays = 1;
            }
            this.streakData.lastDate = today;
            this.streakData.todayCount = 1;
        } else {
            this.streakData.todayCount += 1;
        }
        this.saveStreak();

        return {
            ...updatedState,
            oldLevel: oldLevel,
            newLevel: newLevel,
            leveledUp: newLevel > oldLevel,
            mastered: newLevel >= 4 && oldLevel < 4
        };
    }

    recordSessionCompletion() {
        const today = this.getTodayStr();
        if (this.streakData.lastDate === today) {
            this.streakData.todayCount += 1;
        } else {
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            const yestStr = yesterday.toISOString().split('T')[0];

            if (this.streakData.lastDate === yestStr) {
                this.streakData.streakDays += 1;
            } else {
                this.streakData.streakDays = 1;
            }
            this.streakData.lastDate = today;
            this.streakData.todayCount = 1;
        }
        this.saveStreak();
    }

    setDailyGoal(goal) {
        this.dailyGoal = goal;
        if (this.canonical) {
            this.canonical.local.putRecord(`${this.prefix}:goal`, goal, Date.now());
            return;
        }
        localStorage.setItem(this.goalKey, goal.toString());
    }

    getStreakInfo() {
        this.checkStreak();
        return {
            streakDays: this.streakData.streakDays || 0,
            todayCount: this.streakData.todayCount || 0,
            goal: this.dailyGoal
        };
    }

    getDueCandidatePool(dbMap, targetLevel = 'all', targetWordTypeOrPatternGroup = 'all') {
        const nowIso = new Date().toISOString();
        const items = [];

        if (!dbMap) return items;

        const isMultiType = Boolean(dbMap.verbs || dbMap.nouns || dbMap.adjectives);

        if (isMultiType) {
            const types = targetWordTypeOrPatternGroup === 'all'
                ? Object.keys(dbMap).filter(k => typeof dbMap[k] === 'object' && !dbMap[k].level)
                : [targetWordTypeOrPatternGroup];

            types.forEach(type => {
                const db = dbMap[type] || {};
                Object.keys(db).forEach(key => {
                    const entry = db[key];
                    if (targetLevel !== 'all' && entry.level !== targetLevel) return;

                    const prog = this.getWordProgress(type, key);
                    const isDue = !prog.dueDate || prog.dueDate <= nowIso;

                    items.push({
                        type: type,
                        key: key,
                        entry: entry,
                        data: entry,
                        progress: prog,
                        state: prog,
                        isDue: isDue,
                        mastery: prog.masteryLevel
                    });
                });
            });
        } else {
            Object.keys(dbMap).forEach(key => {
                const entry = dbMap[key];
                if (targetLevel !== 'all' && entry.level !== targetLevel) return;
                if (targetWordTypeOrPatternGroup !== 'all' && entry.pattern_group !== targetWordTypeOrPatternGroup) return;

                const prog = this.getWordProgress(key);
                const isDue = !prog.dueDate || prog.dueDate <= nowIso;

                items.push({
                    key: key,
                    entry: entry,
                    data: entry,
                    progress: prog,
                    state: prog,
                    isDue: isDue,
                    mastery: prog.masteryLevel
                });
            });
        }

        items.sort((a, b) => {
            if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
            if (a.mastery !== b.mastery) return a.mastery - b.mastery;
            return Math.random() - 0.5;
        });

        return items;
    }

    getWeakCandidates(dbMap) {
        const items = [];
        if (!dbMap) return items;

        const isMultiType = Boolean(dbMap.verbs || dbMap.nouns || dbMap.adjectives);

        if (isMultiType) {
            ['verbs', 'nouns', 'adjectives'].forEach(type => {
                const db = dbMap[type] || {};
                Object.keys(db).forEach(key => {
                    const entry = db[key];
                    const prog = this.getWordProgress(type, key);
                    if (prog.masteryLevel <= 1) {
                        items.push({
                            type: type,
                            key: key,
                            entry: entry,
                            data: entry,
                            progress: prog,
                            state: prog
                        });
                    }
                });
            });
        } else {
            Object.keys(dbMap).forEach(key => {
                const entry = dbMap[key];
                const prog = this.getWordProgress(key);
                if (prog.masteryLevel <= 1) {
                    items.push({
                        key: key,
                        entry: entry,
                        data: entry,
                        progress: prog,
                        state: prog
                    });
                }
            });
        }

        items.sort(() => Math.random() - 0.5);
        return items;
    }

    getDailySessionItems(datasets, filterType = 'mixed', targetCount = 10) {
        const now = Date.now();
        let candidates = [];

        const typesToInclude = (filterType === 'mixed' || filterType === 'weak')
            ? ['verbs', 'nouns', 'adjectives']
            : [filterType];

        for (const type of typesToInclude) {
            const db = datasets[type] || {};
            for (const key of Object.keys(db)) {
                const data = db[key];
                const state = this.getWordProgress(type, key);

                if (filterType === 'weak') {
                    if (state.totalReviews > 0 && state.masteryLevel <= 1) {
                        candidates.push({ type, key, data, entry: data, state, progress: state, priority: 1 });
                    }
                } else {
                    if (state.totalReviews === 0) {
                        candidates.push({ type, key, data, entry: data, state, progress: state, priority: 3 });
                    } else if (state.nextDue <= now) {
                        candidates.push({ type, key, data, entry: data, state, progress: state, priority: 2 });
                    } else {
                        candidates.push({ type, key, data, entry: data, state, progress: state, priority: 4 });
                    }
                }
            }
        }

        candidates.sort((a, b) => {
            if (a.priority !== b.priority) return a.priority - b.priority;
            return Math.random() - 0.5;
        });

        return candidates.slice(0, targetCount);
    }

    getWeakSpots(datasets) {
        let weak = [];
        const isMultiType = Boolean(datasets.verbs || datasets.nouns || datasets.adjectives);
        const types = isMultiType ? ['verbs', 'nouns', 'adjectives'] : [null];

        types.forEach(type => {
            const db = type ? (datasets[type] || {}) : datasets;
            Object.keys(db).forEach(key => {
                const state = type ? this.getWordProgress(type, key) : this.getWordProgress(key);
                if (state.totalReviews > 0 && state.masteryLevel <= 1) {
                    weak.push({ type, key, data: db[key], entry: db[key], state });
                }
            });
        });
        return weak;
    }

    getDashboardStats(datasets) {
        const levels = ['A1', 'A2', 'B1', 'B2', 'B2+'];
        const types = ['verbs', 'nouns', 'adjectives'];
        const matrix = {};

        let totalMastered = 0;
        let totalItems = 0;

        types.forEach(t => {
            matrix[t] = {};
            levels.forEach(l => {
                matrix[t][l] = { total: 0, mastered: 0, reviewing: 0 };
            });
        });

        const isMultiType = Boolean(datasets.verbs || datasets.nouns || datasets.adjectives);

        if (isMultiType) {
            types.forEach(t => {
                const db = datasets[t] || {};
                Object.keys(db).forEach(key => {
                    const item = db[key];
                    const lvl = item.level || 'A1';
                    const state = this.getWordProgress(t, key);

                    totalItems += 1;
                    if (matrix[t] && matrix[t][lvl]) {
                        matrix[t][lvl].total += 1;
                        if (state.masteryLevel >= 4) {
                            matrix[t][lvl].mastered += 1;
                            totalMastered += 1;
                        } else if (state.totalReviews > 0) {
                            matrix[t][lvl].reviewing += 1;
                        }
                    }
                });
            });
        }

        const streakInfo = this.getStreakInfo();

        return {
            matrix,
            totalItems,
            totalMastered,
            streak: streakInfo.streakDays,
            streakDays: streakInfo.streakDays,
            dailyCompletedToday: streakInfo.todayCount,
            todayCount: streakInfo.todayCount,
            dailyGoal: streakInfo.goal,
            goal: streakInfo.goal
        };
    }

    /**
     * Export full SRS progress state as JSON string for backup or transfer.
     */
    exportProgressJSON() {
        const dump = {
            prefix: this.prefix,
            exportedAt: new Date().toISOString(),
            streak: this.streakData,
            goal: this.dailyGoal,
            progress: this.progress
        };
        return JSON.stringify(dump, null, 2);
    }

    /**
     * Export weak spots or reviewed items in standard Anki tab-separated CSV format.
     * @param {Object} [datasets] Optional dataset map to retrieve definitions and examples
     */
    exportAnkiCSV(datasets) {
        const rows = ['Front\tBack\tLevel\tMastery'];
        const isMultiType = datasets && Boolean(datasets.verbs || datasets.nouns || datasets.adjectives);

        Object.keys(this.progress).forEach(id => {
            const item = this.getWordProgress(id);
            if (item.totalReviews === 0) return;

            let front = item.key || id;
            let back = `Level ${item.masteryLevel}/5 - Correct: ${item.timesCorrect}, Wrong: ${item.timesWrong}`;
            let levelTag = 'A1';

            if (datasets) {
                let entry = null;
                if (isMultiType && item.type && datasets[item.type]) {
                    entry = datasets[item.type][item.key];
                } else if (!isMultiType) {
                    entry = datasets[item.key] || datasets[id];
                }

                if (entry) {
                    levelTag = entry.level || 'A1';
                    const def = entry.definition || entry.meaning || '';
                    const ex = entry.examples && entry.examples.length > 0 ? ` (e.g. ${entry.examples[0]})` : '';
                    back = `${def}${ex} [SRS Level ${item.masteryLevel}]`;
                }
            }

            rows.push(`${front.replace(/\t/g, ' ')}\t${back.replace(/\t/g, ' ')}\t${levelTag}\t${item.masteryLevel}`);
        });

        return rows.join('\n');
    }
}

(typeof window !== 'undefined' ? window : global).SpacedRepetitionStore = SpacedRepetitionStore;
if (typeof module !== 'undefined') {
    module.exports = SpacedRepetitionStore;
}
