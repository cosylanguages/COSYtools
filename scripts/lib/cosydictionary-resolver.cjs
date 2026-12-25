/**
 * Resolves COSYtools form keys to COSYdictionary vocabulary entries.
 *
 * The resolver is intentionally conservative: it accepts an exact normalized
 * headword, a headword plus the governed preposition, or a headword with a
 * trailing preposition removed. A miss is reported instead of guessed.
 */
const fs = require('fs');
const path = require('path');

const TYPE_TO_FORM = {
    verbs: 'verb',
    nouns: 'noun',
    adjectives: 'adjective',
    conjugate: 'verb'
};

const PREPOSITIONS = new Set([
    'a', 'à', 'about', 'after', 'against', 'an', 'at', 'auf', 'aus', 'au', 'aux', 'avec',
    'away', 'back', 'bei', 'between', 'by', 'con', 'contra', 'contro', 'da', 'dal', 'dalla',
    'dallo', 'dai', 'dagli', 'dalle', 'de', 'del', 'della', 'dello', 'dei', 'degli', 'delle',
    'des', 'di', 'down', 'du', 'durante', 'en', 'for', 'fra', 'from', 'für', 'gegen', 'in',
    'into', 'mit', 'nach', 'nel', 'nella', 'nello', 'nei', 'negli', 'nelle', 'of', 'off',
    'ohne', 'on', 'onto', 'out', 'over', 'per', 'por', 'senza', 'seit', 'sopra', 'sotto',
    'su', 'sul', 'sulla', 'sullo', 'sui', 'sugli', 'sulle', 'through', 'to', 'toward', 'towards', 'tra', 'trotz',
    'über', 'um', 'under', 'until', 'up', 'upon', 'verso', 'von', 'vor', 'wegen', 'with',
    'without', 'zu', 'κατά', 'κατα', 'με', 'μετά', 'μετα', 'μέχρι', 'μεχρι', 'πάνω', 'πανω',
    'προς', 'σε', 'στη', 'στην', 'στης', 'στο', 'στον', 'στους', 'στις', 'στα', 'χωρίς', 'χωρις',
    'ως', 'έως', 'εως', 'για', 'από', 'απο', 'αντί', 'αντι', 'λόγω', 'λογω', 'χάρη', 'χαρη'
]);

const ARTICLES = new Set([
    'a', 'an', 'the', 'le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de',
    'il', 'lo', 'i', 'gli', 'uno', 'una', 'der', 'die', 'das', 'den', 'dem', 'ein',
    'eine', 'einen', 'einem', 'einer', 'eines', 'ο', 'η', 'το', 'οι', 'τα', 'τον',
    'την', 'τους', 'τις', 'των', 'ενας', 'ενα', 'εναν', 'μια', 'μιαν'
]);

const REFLEXIVES = new Set(['se', 's', 'si', 'sich']);
const ITALIAN_REFLEXIVE_ENDINGS = { arsi: 'are', ersi: 'ere', irsi: 'ire', orsi: 'orre', ursi: 'urre' };

const LEMMA_ALIASES = {
    de: new Map([['vergleiche', 'vergleich']])
};

function normalize(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[’']/g, '-')
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '');
}

function stripParentheticals(value) {
    return String(value || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
}

function findRoot() {
    const candidates = [
        process.env.COSYDICTIONARY_ROOT,
        path.resolve(__dirname, '../../../COSYdictionary'),
        path.resolve(__dirname, '../../COSYdictionary')
    ].filter(Boolean);
    return candidates.find((candidate) => fs.existsSync(path.join(candidate, 'vocabulary'))) || null;
}

function walkJson(dir) {
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return walkJson(full);
        return entry.isFile() && entry.name.endsWith('.json') ? [full] : [];
    });
}

function loadIndex(root) {
    const byLang = {};
    const byId = {};
    if (!root) return { byLang, byId };

    const vocabulary = path.join(root, 'vocabulary');
    for (const lang of fs.readdirSync(vocabulary)) {
        if (lang.startsWith('_')) continue;
        const dir = path.join(vocabulary, lang);
        if (!fs.statSync(dir).isDirectory()) continue;
        byLang[lang] = new Map();
        for (const file of walkJson(dir)) {
            if (/flat-index|search-index|index\.json$/.test(file)) continue;
            let entries;
            try {
                entries = JSON.parse(fs.readFileSync(file, 'utf8'));
            } catch (e) {
                continue;
            }
            if (!Array.isArray(entries)) continue;
            for (const entry of entries) {
                if (!entry || !entry.id || !entry.word) continue;
                if (!byId[entry.id]) byId[entry.id] = entry;
                const key = normalize(entry.word);
                if (!key) continue;
                if (!byLang[lang].has(key)) byLang[lang].set(key, []);
                byLang[lang].get(key).push(entry);
            }
        }
    }
    return { byLang, byId };
}

function stripLeading(text, words) {
    const tokens = String(text || '').split(/\s+/).filter(Boolean);
    while (tokens.length > 1 && words.has(normalize(tokens[0]))) tokens.shift();
    return tokens.join(' ');
}

function stripArticle(text) {
    return stripLeading(text, ARTICLES);
}

function stripReflexive(text) {
    return String(text || '')
        .replace(/^(?:se|s[’'])\s*/i, '')
        .replace(/^(?:si|sich)\s+/i, '');
}

function stripLeadingPreposition(text) {
    return stripLeading(text, PREPOSITIONS);
}

function stripTrailingPrepositions(text) {
    const tokens = String(text || '').split(/\s+/).filter(Boolean);
    while (tokens.length > 1 && PREPOSITIONS.has(normalize(tokens[tokens.length - 1]))) tokens.pop();
    return tokens.join(' ');
}

function reflexiveBase(text) {
    const value = String(text || '').trim();
    const match = /^(.*?)(arsi|ersi|irsi|orsi|ursi)$/i.exec(value);
    if (!match) return value;
    return match[1] + ITALIAN_REFLEXIVE_ENDINGS[match[2].toLowerCase()];
}

function variants(text, { stripTrailing = true } = {}) {
    const out = [];
    const queue = [text];
    while (queue.length) {
        const value = queue.shift();
        if (!value || out.includes(value)) continue;
        out.push(value);
        for (const next of [
            stripArticle(value),
            stripReflexive(value),
            stripLeadingPreposition(value),
            stripTrailing ? stripTrailingPrepositions(value) : value,
            reflexiveBase(value)
        ]) {
            if (next && next !== value && !out.includes(next)) queue.push(next);
        }
    }
    return out;
}

function candidates(key, entry) {
    const text = stripParentheticals(key);
    const tokens = text.split(/\s+/).filter(Boolean);
    const last = tokens[tokens.length - 1] || '';
    const rawPrep = entry && Array.isArray(entry.prepositions) ? String(entry.prepositions[0] || '') : '';
    const prep = rawPrep && !/^(?:none|direct|sans)$/i.test(rawPrep) ? rawPrep : '';
    const out = [];
    const add = (value) => {
        const clean = String(value || '').trim();
        if (clean && !out.includes(clean)) out.push(clean);
    };

    const stripTrailing = !(entry && entry.is_phrasal && entry.particle);
    for (const variant of variants(text, { stripTrailing })) {
        add(variant);
        if (prep && normalize(prep) !== normalize(last)) add(`${variant} ${prep}`);
    }
    return out;
}

// COSYdictionary entries carry their grammatical form in `form`; adjectives and most function words
// carry it in `pos` only. Prefer `form` where it exists, so existing matches do not change.
function formOf(candidate) {
    return candidate.form || candidate.pos;
}

// normalize() folds accents, so "zählen" (to count) and "zahlen" (to pay) share one bucket.
// Entries whose own spelling equals the wanted spelling go first.
function exactSpellingFirst(matches, name) {
    const wanted = String(name || '').normalize('NFC').toLowerCase();
    const exact = matches.filter((candidate) => String(candidate.word || '').normalize('NFC').toLowerCase() === wanted);
    return exact.length ? [...exact, ...matches.filter((candidate) => !exact.includes(candidate))] : matches;
}

function resolve(index, lang, key, entry, type) {
    const table = index.byLang[lang];
    if (!table) return null;
    const declared = entry && (entry.id || entry.vocabulary_id || entry.cosydictionary_id);
    if (declared && index.byId && index.byId[declared]) return index.byId[declared];
    const wanted = TYPE_TO_FORM[type] || null;
    const aliases = LEMMA_ALIASES[lang];
    const alias = aliases && aliases.get(normalize(key));
    const names = candidates(alias || key, entry);

    for (const name of names) {
        const bucket = table.get(normalize(name));
        if (!bucket || !bucket.length) continue;
        const matches = exactSpellingFirst(bucket, name);
        if (wanted) {
            const exact = matches.find((candidate) => formOf(candidate) === wanted);
            if (exact) return exact;
            if (wanted === 'verb') {
                const phrasal = matches.find((candidate) => formOf(candidate) === 'phrasal_verb');
                if (phrasal) return phrasal;
            }
            const declaredForm = entry && entry.word_type;
            if (declaredForm && declaredForm !== wanted) {
                const typed = matches.find((candidate) => formOf(candidate) === declaredForm);
                if (typed) return typed;
            }
        }
        const phrase = matches.find((candidate) => formOf(candidate) === 'phrase');
        if (phrase && type !== 'conjugate') return phrase;
    }
    return null;
}

const LEXICAL_FIELDS = [
    'word', 'form', 'pos', 'unit_type', 'level', 'definitions', 'examples', 'transcription',
    'synonyms', 'antonyms', 'transitivity', 'valency', 'governs_case', 'gender', 'plural',
    'emoji', 'domain', 'theme', 'sub_theme'
];

const LEVEL_ORDER = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

// COSYdictionary keeps definitions and examples inside entry.cefr_views[level]. Use the view of the
// entry's own level, then the level it was introduced at, then the lowest view that exists.
function levelView(entry) {
    const views = entry && entry.cefr_views;
    if (!views || typeof views !== 'object') return null;
    const names = Object.keys(views).sort((a, b) => LEVEL_ORDER.indexOf(a) - LEVEL_ORDER.indexOf(b));
    if (!names.length) return null;
    const own = [entry.level, entry.introduced_at].find((level) => level && views[level]);
    return views[own || names[0]] || null;
}

// COSYdictionary stores relations as ids plus a list of words that did not resolve to an entry.
// The tools show words, so turn the ids back into words and keep the unresolved ones.
function relatedWords(entry, idField, unresolvedField, byId) {
    const words = [];
    for (const id of entry[idField] || []) {
        const target = byId && byId[id];
        if (target && target.word) words.push(target.word);
    }
    for (const word of entry[unresolvedField] || []) {
        if (word) words.push(word);
    }
    return [...new Set(words)];
}

function lexicalEntry(entry, byId) {
    const view = levelView(entry);
    const source = { ...entry };
    if (view) {
        if (!source.definitions && view.definitions) source.definitions = view.definitions;
        if (!source.examples && view.examples) source.examples = view.examples;
    }
    if (!source.synonyms) source.synonyms = relatedWords(entry, 'synonym_ids', 'unresolved_synonyms', byId);
    if (!source.antonyms) source.antonyms = relatedWords(entry, 'antonym_ids', 'unresolved_antonyms', byId);

    const out = { id: entry.id };
    for (const field of LEXICAL_FIELDS) {
        const value = source[field];
        if (value === undefined || value === null) continue;
        if (Array.isArray(value) && value.length === 0) continue;
        if (typeof value === 'string' && !value.trim()) continue;
        out[field] = value;
    }
    return out;
}

module.exports = {
    ARTICLES,
    LEXICAL_FIELDS,
    PREPOSITIONS,
    TYPE_TO_FORM,
    candidates,
    findRoot,
    lexicalEntry,
    loadIndex,
    normalize,
    resolve,
    stripParentheticals
};
