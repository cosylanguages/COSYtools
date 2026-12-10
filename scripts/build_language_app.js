#!/usr/bin/env node
/**
 * build_language_app.js — generates one installable language app.
 *
 * Inputs
 *   - COSYdata vocabulary for the language (definitions, examples, level, theme)
 *   - the language's COSYtools datasets (conjugation, gender, prepositions)
 *   - catalog.json and shared/js/languages.js (tool list and language metadata)
 *
 * Outputs
 *   tools/<lang>/index.html
 *   tools/<lang>/manifest.json
 *   tools/<lang>/data/app/word-index.json
 *   tools/<lang>/data/app/cards/index.json
 *   tools/<lang>/data/app/cards/<letter>.json
 *
 * Usage:
 *   node scripts/build_language_app.js --lang de --cosydata ../COSYdata
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const argValue = (name) => {
    const prefix = `--${name}=`;
    const inline = process.argv.find((arg) => arg.startsWith(prefix));
    if (inline) return inline.slice(prefix.length);
    const index = process.argv.indexOf(`--${name}`);
    return index >= 0 ? process.argv[index + 1] : undefined;
};
const COSYDATA = path.resolve(ROOT, process.env.COSYDATA_PATH || argValue('cosydata') || '../COSYdata');
const LANG = argValue('lang') || 'de';

const STATUS_LABELS = { stable: 'Stabil', beta: 'Beta', stub: 'In Entwicklung' };
const TYPE_LABELS = { conjugation: 'Konjugation', gender: 'Genus', 'gender-case': 'Genus & Fälle', case: 'Fälle', nouns: 'Nomen', prepositions: 'Präpositionen', syntax: 'Syntax', speaking: 'Sprechen' };
const PRONOUNS = new Set(['ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr', 'man', 'er/sie/es']);

function readJson(file) {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function readLanguages() {
    const source = fs.readFileSync(path.join(ROOT, 'shared/js/languages.js'), 'utf8');
    const languages = [];
    const re = /\{\s*code:\s*'([a-z]{2})',\s*name:\s*'([^']+)',\s*native:\s*'([^']+)'[^}]*?flag:\s*'([^']+)'/g;
    let match;
    while ((match = re.exec(source))) {
        languages.push({ code: match[1], name: match[2], native: match[3], flag: match[4] });
    }
    return languages;
}

function readEntries(lang) {
    const root = path.join(COSYDATA, 'vocabulary', lang);
    const entries = [];
    const skip = /(?:^|\/)(?:index|search-index|flat-index|themes-index)\.json$/;

    function walk(directory) {
        for (const item of fs.readdirSync(directory, { withFileTypes: true })) {
            const full = path.join(directory, item.name);
            if (item.isDirectory()) {
                walk(full);
            } else if (item.name.endsWith('.json') && !skip.test(full)) {
                const data = readJson(full);
                if (Array.isArray(data)) entries.push(...data.filter((entry) => entry && entry.language === lang));
            }
        }
    }

    walk(root);
    return entries;
}

function readToolData(lang, catalog) {
    const tools = catalog.filter((tool) => tool.language === lang);
    const data = { conjugation: new Map(), gender: new Map(), prepositions: new Map(), tools };

    for (const tool of tools) {
        const files = (tool.data_file_paths || []).map((file) => path.join(ROOT, file));
        const read = (name) => {
            const file = files.find((candidate) => path.basename(candidate) === name);
            return file && fs.existsSync(file) ? readJson(file) : {};
        };

        if (tool.type === 'conjugation') {
            for (const [lemma, record] of Object.entries(read('verbs.json'))) data.conjugation.set(lemma.toLowerCase(), record);
        } else if (['gender', 'gender-case', 'nouns'].includes(tool.type)) {
            for (const [lemma, record] of Object.entries(read('nouns.json'))) data.gender.set(lemma.toLowerCase(), record);
        } else if (['prepositions', 'syntax'].includes(tool.type)) {
            for (const file of ['verbs.json', 'nouns.json', 'adjectives.json']) {
                for (const [lemma, record] of Object.entries(read(file))) {
                    const key = lemma.toLowerCase().replace(/\s*\(sich\)$/i, '').replace(/^sich\s+/i, '').trim();
                    data.prepositions.set(key, record);
                }
            }
        }
    }

    return data;
}

function normalize(value) {
    return String(value || '')
        .normalize('NFC')
        .toLowerCase()
        .replace(/ß/g, 'ss')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function firstLetter(value) {
    const first = String(value || '').trim().charAt(0).toLowerCase();
    return first || '#';
}

function addForm(forms, value) {
    const form = String(value || '').replace(/[!?.,;:]+$/g, '').trim();
    if (form.length < 2) return;
    forms.add(form);
    for (const token of form.split(/\s+/)) {
        if (token.length > 2 && !token.includes('/') && !PRONOUNS.has(token.toLowerCase())) forms.add(token);
    }
}

function buildCard(entry, toolData, toolsByType) {
    const wordKey = entry.word.toLowerCase();
    const prepKey = wordKey.replace(/\s*\(sich\)$/i, '').replace(/^sich\s+/i, '').trim();
    const conjugation = entry.form === 'verb' ? toolData.conjugation.get(wordKey) : null;
    const gender = entry.form === 'noun' ? toolData.gender.get(wordKey) : null;
    const preposition = toolData.prepositions.get(prepKey) || null;
    const forms = new Set();
    const tools = [];
    const grammar = {};

    addForm(forms, entry.word);
    addForm(forms, entry.plural_form);
    addForm(forms, entry.comparative);
    addForm(forms, entry.superlative);
    for (const value of entry.related_forms || []) addForm(forms, value);

    if (conjugation) {
        const present = conjugation.tenses && conjugation.tenses['präsens'];
        for (const tense of Object.values(conjugation.tenses || {})) {
            for (const form of tense || []) addForm(forms, form);
        }
        grammar.conjugation = true;
        grammar.group = conjugation.group;
        grammar.present = Array.isArray(present) ? present : [];
        grammar.note = conjugation.definition || '';
        const tool = toolsByType.conjugation;
        if (tool) tools.push({ label: 'Konjugation öffnen', practiceLabel: 'Konjugation üben', href: `${tool.href}/?verb=${encodeURIComponent(entry.word)}` });
    }

    if (gender) {
        grammar.article = gender.article || entry.article;
        grammar.gender = gender.gender || entry.gender;
        grammar.plural = gender.plural || entry.plural_form;
        const tool = toolsByType.gender;
        if (tool) tools.push({ label: 'Genus öffnen', practiceLabel: 'Genus üben', href: `${tool.href}/?noun=${encodeURIComponent(entry.word)}` });
    } else if (entry.form === 'noun') {
        grammar.article = entry.article;
        grammar.gender = entry.gender;
        grammar.plural = entry.plural_form;
        grammar.countability = entry.countability;
    }

    if (preposition) {
        grammar.preposition = (preposition.prepositions || []).join(', ');
        grammar.case = preposition.case;
        grammar.pattern = preposition.pattern;
        grammar.note = preposition.grammar_rule || preposition.definition || grammar.note;
        const tool = toolsByType.prepositions;
        if (tool) tools.push({ label: 'Präpositionen öffnen', practiceLabel: 'Präpositionen üben', href: `${tool.href}/?q=${encodeURIComponent(entry.word)}` });
    }

    const grammarKeys = Object.keys(grammar).filter((key) => key !== 'conjugation' && key !== 'present');
    const hasGrammar = grammarKeys.length > 0 || (grammar.present && grammar.present.length);

    return {
        id: entry.id,
        word: entry.word,
        form: entry.form,
        level: entry.level,
        transcription: entry.transcription || '',
        definitions: entry.definitions || [],
        examples: entry.examples || [],
        synonyms: entry.synonyms || [],
        antonyms: entry.antonyms || [],
        related_forms: entry.related_forms || [],
        theme: entry.theme || '',
        sub_theme: entry.sub_theme || '',
        grammar: hasGrammar ? grammar : null,
        tools,
        _forms: [...forms],
    };
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function renderToolCards(lang, catalog) {
    return catalog
        .filter((tool) => tool.language === lang)
        .map((tool) => {
            const href = path.relative(`tools/${lang}`, path.dirname(tool.entry_url)).replaceAll(path.sep, '/');
            const type = TYPE_LABELS[tool.type] || tool.type;
            return `                <a class="la-tool" href="${escapeHtml(href)}/">
                    <span class="la-tool-kicker">${escapeHtml(type)}</span>
                    <h3>${escapeHtml(tool.title)}</h3>
                    <p>${escapeHtml(tool.description)}</p>
                    <span class="la-tool-cta">${escapeHtml(STATUS_LABELS[tool.status] || tool.status)} · Öffnen →</span>
                </a>`;
        })
        .join('\n');
}

function renderStrip(lang) {
    const labels = { de: 'Design wechseln' };
    return fs
        .readFileSync(path.join(ROOT, 'shared/templates/strip.html'), 'utf8')
        .replace('{{LANG}}', lang)
        .replace('{{THEME_TOGGLE_LABEL}}', labels[lang] || 'Switch theme')
        .trim();
}

function renderFooter(lang) {
    const text = {
        de: {
            footer: 'Sprachnachschlagewerke für 14 Sprachen. 100% clientseitig & privat.',
            sub: 'Offene Sprachnachschlagewerke.',
        },
    };
    const values = text[lang] || { footer: 'Language reference tools across 14 languages. 100% client-side &amp; private.', sub: 'Open language reference tools.' };
    return fs
        .readFileSync(path.join(ROOT, 'shared/templates/footer.html'), 'utf8')
        .replace('{{FOOTER_TEXT}}', values.footer)
        .replace('{{FOOTER_SUBTEXT}}', values.sub)
        .trim();
}

function renderPage(langInfo, catalog, count, generated, sourceCommit) {
    const template = fs.readFileSync(path.join(ROOT, 'shared/templates/language-app.html.tpl'), 'utf8');
    const locale = { de: 'de_DE', fr: 'fr_FR', it: 'it_IT', es: 'es_ES', pt: 'pt_PT', ru: 'ru_RU', el: 'el_GR', ka: 'ka_GE', hy: 'hy_AM', ba: 'ba_RU', br: 'br_FR', cv: 'cv_RU', tt: 'tt_RU', en: 'en_GB' }[langInfo.code] || `${langInfo.code}_${langInfo.code.toUpperCase()}`;
    return template
        .replaceAll('{{LANG}}', langInfo.code)
        .replaceAll('{{NATIVE}}', langInfo.native)
        .replaceAll('{{NAME}}', langInfo.name)
        .replaceAll('{{TITLE}}', `COSY ${langInfo.native} — Wörterbuch & Grammatik`)
        .replaceAll('{{DESCRIPTION}}', `${langInfo.native}: Wortsuche, Bedeutung, Beispiele und Grammatik. Installierbar und offline nutzbar.`)
        .replaceAll('{{OG_LOCALE}}', locale)
        .replace('{{STRIP}}', renderStrip(langInfo.code))
        .replace('{{FOOTER}}', renderFooter(langInfo.code))
        .replace('{{TOOLS}}', renderToolCards(langInfo.code, catalog))
        .replaceAll('{{COUNT}}', count.toLocaleString('de-DE'))
        .replaceAll('{{GENERATED}}', generated)
        .replaceAll('{{SOURCE_COMMIT}}', sourceCommit);
}

function main() {
    const languages = readLanguages();
    const langInfo = languages.find((language) => language.code === LANG);
    if (!langInfo) throw new Error(`Language ${LANG} is not registered in shared/js/languages.js`);

    const catalog = readJson(path.join(ROOT, 'catalog.json'));
    const entries = readEntries(LANG);
    if (!entries.length) throw new Error(`No COSYdata entries found for ${LANG} at ${COSYDATA}`);

    const toolData = readToolData(LANG, catalog);
    const toolsByType = {};
    for (const tool of catalog.filter((item) => item.language === LANG)) {
        const href = path.relative(`tools/${LANG}`, path.dirname(tool.entry_url)).replaceAll(path.sep, '/');
        if (tool.type === 'conjugation') toolsByType.conjugation = { ...tool, href };
        if (['gender', 'gender-case', 'nouns'].includes(tool.type)) toolsByType.gender = { ...tool, href };
        if (['prepositions', 'syntax'].includes(tool.type)) toolsByType.prepositions = { ...tool, href };
    }

    const cards = entries.map((entry) => buildCard(entry, toolData, toolsByType));
    const seen = new Set();
    for (const card of cards) {
        if (seen.has(card.id)) throw new Error(`Duplicate card id ${card.id}`);
        seen.add(card.id);
    }

    const appDataDir = path.join(ROOT, 'tools', LANG, 'data', 'app');
    const cardsDir = path.join(appDataDir, 'cards');
    const indexEntries = [];
    const shards = new Map();
    for (const card of cards.sort((left, right) => normalize(left.word).localeCompare(normalize(right.word)) || left.id.localeCompare(right.id))) {
        const letter = firstLetter(card.word);
        const forms = card._forms;
        delete card._forms;
        const shard = shards.get(letter) || [];
        shard.push(card);
        shards.set(letter, shard);
        indexEntries.push({
            id: card.id,
            word: card.word,
            norm: normalize(card.word),
            letter,
            form: card.form,
            level: card.level,
            gloss: (card.definitions && card.definitions[0]) || '',
            forms,
        });
    }

    // The newest entry date is deterministic; using today's date would make --check
    // fail every day even when COSYdata has not changed.
    const generated = entries.map((entry) => entry.updated).filter(Boolean).sort().pop() || new Date().toISOString().slice(0, 10);
    let sourceCommit = 'lokal';
    try {
        sourceCommit = execFileSync('git', ['-C', COSYDATA, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
    } catch (error) {
        /* a source checkout is optional when regenerating from an export */
    }

    const outputs = new Map();
    outputs.set(
        path.join(appDataDir, 'word-index.json'),
        `${JSON.stringify({ schema: 1, language: LANG, generated, source: { cosydata: sourceCommit, entries: entries.length }, entries: indexEntries }, null, 2)}\n`
    );
    outputs.set(
        path.join(cardsDir, 'index.json'),
        `${JSON.stringify({ language: LANG, generated, count: cards.length, letters: [...shards.keys()].sort() }, null, 2)}\n`
    );
    for (const [letter, shard] of [...shards.entries()].sort(([left], [right]) => left.localeCompare(right))) {
        outputs.set(
            path.join(cardsDir, `${letter}.json`),
            `${JSON.stringify({ language: LANG, letter, cards: shard }, null, 2)}\n`
        );
    }

    const manifest = {
        id: './',
        name: `COSY ${langInfo.native}`,
        short_name: `COSY ${LANG.toUpperCase()}`,
        description: `${langInfo.native}: Wortsuche, Bedeutung, Beispiele und Grammatik.`,
        start_url: './index.html',
        scope: './',
        display: 'standalone',
        background_color: '#FAF7F2',
        theme_color: '#0ABBB5',
        lang: LANG,
        icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
            { name: 'Wort suchen', short_name: 'Suche', url: './index.html' },
            { name: 'Konjugation', short_name: 'Verben', url: './konjugation/' },
            { name: 'Übungsbereich', short_name: 'Üben', url: '../../practice/index.html' },
        ],
        categories: ['education', 'reference'],
    };
    outputs.set(path.join(ROOT, 'tools', LANG, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    outputs.set(path.join(ROOT, 'tools', LANG, 'index.html'), renderPage(langInfo, catalog, cards.length, generated, sourceCommit));

    if (process.argv.includes('--check')) {
        const stale = [];
        for (const [file, content] of outputs) {
            if (!fs.existsSync(file)) stale.push(`missing ${path.relative(ROOT, file)}`);
            else if (fs.readFileSync(file, 'utf8') !== content) stale.push(`stale ${path.relative(ROOT, file)}`);
        }
        if (fs.existsSync(appDataDir)) {
            const expected = new Set([...outputs.keys()].map((file) => path.relative(appDataDir, file)));
            const walk = (directory) => {
                for (const item of fs.readdirSync(directory, { withFileTypes: true })) {
                    const full = path.join(directory, item.name);
                    if (item.isDirectory()) walk(full);
                    else if (!expected.has(path.relative(appDataDir, full))) stale.push(`unexpected ${path.relative(ROOT, full)}`);
                }
            };
            walk(appDataDir);
        }
        if (stale.length) {
            console.error(`${LANG}: generated language app is out of date:`);
            for (const line of stale) console.error(`  ${line}`);
            process.exit(1);
        }
        console.log(`${LANG}: generated language app is up to date.`);
        return;
    }

    fs.rmSync(appDataDir, { recursive: true, force: true });
    for (const [file, content] of outputs) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, content);
    }

    console.log(`${LANG}: ${cards.length} cards, ${indexEntries.length} search entries, ${shards.size} card shards.`);
    console.log(`Wrote tools/${LANG}/index.html, manifest.json and data/app/.`);
}

main();
