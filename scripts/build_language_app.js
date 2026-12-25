#!/usr/bin/env node
/**
 * build_language_app.js — generates one installable language app.
 *
 * Inputs
 *   - COSYdictionary vocabulary for the language (definitions, examples, level, theme)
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
 *   node scripts/build_language_app.js --lang de --cosydictionary ../COSYdictionary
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
const COSYDICTIONARY = path.resolve(ROOT, process.env.COSYDICTIONARY_PATH || argValue('cosydictionary') || '../COSYdictionary');
const LANG = argValue('lang') || 'de';

const PRONOUNS = new Set(['ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr', 'man', 'er/sie/es']);

function readJson(file) {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function readUi(lang) {
    const all = readJson(path.join(ROOT, 'shared/data/language-app-ui.json'));
    return all[lang] || all.en;
}

function format(template, values) {
    return String(template || '').replace(/\{(\w+)\}/g, (match, key) => (values[key] === undefined ? match : values[key]));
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
    const root = path.join(COSYDICTIONARY, 'vocabulary', lang);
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
            for (const [lemma, record] of Object.entries(read('verbs.json'))) data.conjugation.set(foldKey(lemma), record);
        } else if (['gender', 'gender-case', 'nouns'].includes(tool.type)) {
            const records = read('nouns.json');
            const pairs = Array.isArray(records)
                ? records.filter((record) => record && record.word).map((record) => [record.word, record])
                : Object.entries(records);
            for (const [lemma, record] of pairs) data.gender.set(foldKey(lemma), record);
        } else if (['prepositions', 'syntax'].includes(tool.type)) {
            for (const file of ['verbs.json', 'nouns.json', 'adjectives.json']) {
                for (const [lemma, record] of Object.entries(read(file))) {
                    const key = foldKey(lemma).replace(/\s*\(sich\)$/i, '').replace(/^sich\s+/i, '').trim();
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
        .replace(/[ӑă]/g, 'a')
        .replace(/[ӗĕ]/g, 'e')
        .replace(/[ҫç]/g, 'c')
        .replace(/ß/g, 'ss')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
}

function foldKey(value) {
    return String(value || '')
        .normalize('NFC')
        .toLowerCase()
        .replace(/[ӑă]/g, 'a')
        .replace(/[ӗĕ]/g, 'e')
        .replace(/[ҫç]/g, 'c')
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

function visibleValues(values) {
    return (Array.isArray(values) ? values : []).filter((value) => typeof value === 'string' && !/^COSYtools:/i.test(value));
}

function buildCard(entry, toolData, toolsByType, ui) {
    const wordKey = foldKey(entry.word);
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
    for (const value of visibleValues(entry.related_forms)) addForm(forms, value);

    if (conjugation) {
        const presentKey = Object.keys(conjugation.tenses || {}).find((key) => /^(präsens|present|presente|pres|indicatif_present|indicatif_présent)$/i.test(key));
        const present = presentKey ? conjugation.tenses[presentKey] : null;
        for (const tense of Object.values(conjugation.tenses || {})) {
            for (const form of tense || []) addForm(forms, form);
        }
        grammar.conjugation = true;
        grammar.group = conjugation.group;
        grammar.present = Array.isArray(present) ? present : [];
        grammar.note = conjugation.definition || '';
        const tool = toolsByType.conjugation;
        if (tool) tools.push({ label: ui.openConjugation, practiceLabel: ui.practiceConjugation, href: `${tool.href}/?verb=${encodeURIComponent(entry.word)}` });
    }

    if (gender) {
        grammar.article = gender.article || entry.article;
        grammar.gender = gender.gender || entry.gender;
        grammar.plural = gender.plural || entry.plural_form;
        addForm(forms, grammar.plural);
        const tool = toolsByType.gender;
        if (tool) tools.push({ label: ui.openGender, practiceLabel: ui.practiceGender, href: `${tool.href}/?noun=${encodeURIComponent(entry.word)}` });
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
        if (tool) tools.push({ label: ui.openPrepositions, practiceLabel: ui.practicePrepositions, href: `${tool.href}/?q=${encodeURIComponent(entry.word)}` });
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
        synonyms: visibleValues(entry.synonyms),
        antonyms: visibleValues(entry.antonyms),
        related_forms: visibleValues(entry.related_forms),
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

function renderToolCards(lang, catalog, ui) {
    return catalog
        .filter((tool) => tool.language === lang)
        .map((tool) => {
            const href = path.relative(`tools/${lang}`, path.dirname(tool.entry_url)).replaceAll(path.sep, '/');
            const type = (ui.toolTypes && ui.toolTypes[tool.type]) || tool.type;
            const status = (ui.statusLabels && ui.statusLabels[tool.status]) || tool.status;
            return `                <a class="la-tool" href="${escapeHtml(href)}/">
                    <span class="la-tool-kicker">${escapeHtml(type)}</span>
                    <h3>${escapeHtml(tool.title)}</h3>
                    <p>${escapeHtml(tool.description)}</p>
                    <span class="la-tool-cta">${escapeHtml(status)} · ${escapeHtml(ui.open)}</span>
                </a>`;
        })
        .join('\n');
}

function renderStrip(lang, ui) {
    const shellLanguages = new Set(['en', 'de', 'fr', 'es', 'it', 'pt', 'ru', 'el']);
    return fs
        .readFileSync(path.join(ROOT, 'shared/templates/strip.html'), 'utf8')
        .replace('{{LANG}}', shellLanguages.has(lang) ? lang : 'en')
        .replace('{{THEME_TOGGLE_LABEL}}', ui.themeToggle)
        .trim();
}

function renderFooter(lang, ui) {
    return fs
        .readFileSync(path.join(ROOT, 'shared/templates/footer.html'), 'utf8')
        .replace('{{FOOTER_TEXT}}', ui.footer)
        .replace('{{FOOTER_SUBTEXT}}', ui.footerSub)
        .trim();
}

function renderPage(langInfo, catalog, count, generated, sourceCommit, ui) {
    const template = fs.readFileSync(path.join(ROOT, 'shared/templates/language-app.html.tpl'), 'utf8');
    const locale = { de: 'de_DE', fr: 'fr_FR', it: 'it_IT', es: 'es_ES', pt: 'pt_PT', ru: 'ru_RU', el: 'el_GR', ka: 'ka_GE', hy: 'hy_AM', ba: 'ba_RU', br: 'br_FR', cv: 'cv_RU', tt: 'tt_RU', en: 'en_GB' }[langInfo.code] || `${langInfo.code}_${langInfo.code.toUpperCase()}`;
    const numberLocale = locale.replace('_', '-');
    const quickChips = (ui.quickWords || []).map((word) => `                <button type="button" class="la-chip" data-la-query="${escapeHtml(word)}">${escapeHtml(word)}</button>`).join('\n');
    const practiceTool = catalog.filter((tool) => tool.language === langInfo.code).find((tool) => tool.type === 'conjugation');
    const practiceHref = practiceTool ? `${path.relative(`tools/${langInfo.code}`, path.dirname(practiceTool.entry_url)).replaceAll(path.sep, '/')}/` : '../../practice/index.html';
    const practiceAllHref = `https://cosylanguages.github.io/COSYpractice/practice/${langInfo.code}/`;
    const meta = format(ui.meta, {
        count: count.toLocaleString(numberLocale),
        date: generated,
        commit: sourceCommit,
    });
    return template
        .replaceAll('{{LANG}}', langInfo.code)
        .replaceAll('{{NATIVE}}', escapeHtml(langInfo.native))
        .replaceAll('{{TITLE}}', escapeHtml(`COSY ${langInfo.native} — ${ui.tagline}`))
        .replaceAll('{{DESCRIPTION}}', escapeHtml(`${langInfo.native}: ${ui.tagline}.`))
        .replaceAll('{{OG_LOCALE}}', locale)
        .replaceAll('{{UI_TAGLINE}}', escapeHtml(ui.tagline))
        .replaceAll('{{UI_INSTALL}}', escapeHtml(ui.install))
        .replaceAll('{{UI_ALL_TOOLS_SHORT}}', escapeHtml(ui.allToolsShort))
        .replaceAll('{{UI_KICKER}}', escapeHtml(ui.kicker))
        .replaceAll('{{UI_HERO_TITLE}}', ui.heroTitle)
        .replaceAll('{{UI_HERO_LEDE}}', escapeHtml(ui.heroLede))
        .replaceAll('{{UI_SEARCH_LABEL}}', escapeHtml(ui.searchLabel))
        .replaceAll('{{UI_SEARCH_PLACEHOLDER}}', escapeHtml(ui.searchPlaceholder))
        .replaceAll('{{UI_LOADING}}', escapeHtml(ui.loading))
        .replaceAll('{{UI_QUICK}}', escapeHtml(ui.quick))
        .replaceAll('{{UI_QUICK_CHIPS}}', quickChips)
        .replaceAll('{{UI_RECENT}}', escapeHtml(ui.recent))
        .replaceAll('{{UI_MEANING}}', escapeHtml(ui.meaning))
        .replaceAll('{{UI_EXAMPLES}}', escapeHtml(ui.examples))
        .replaceAll('{{UI_GRAMMAR}}', escapeHtml(ui.grammar))
        .replaceAll('{{UI_RELATED}}', escapeHtml(ui.related))
        .replaceAll('{{UI_TOOLS_KICKER}}', escapeHtml(ui.toolsKicker))
        .replaceAll('{{UI_TOOLS_TITLE}}', escapeHtml(ui.toolsTitle))
        .replaceAll('{{UI_ALL_TOOLS}}', escapeHtml(ui.allTools))
        .replaceAll('{{UI_PRACTICE_KICKER}}', escapeHtml(ui.practiceKicker))
        .replaceAll('{{UI_PRACTICE_TITLE}}', escapeHtml(ui.practiceTitle))
        .replaceAll('{{UI_PRACTICE_BODY}}', escapeHtml(ui.practiceBody))
        .replaceAll('{{UI_PRACTICE_CTA}}', escapeHtml(ui.practiceCta))
        .replaceAll('{{UI_PRACTICE_ALL}}', escapeHtml(ui.practiceAll))
        .replaceAll('{{PRACTICE_TOOL_HREF}}', escapeHtml(practiceHref))
        .replaceAll('{{PRACTICE_ALL_HREF}}', escapeHtml(practiceAllHref))
        .replaceAll('{{UI_META}}', escapeHtml(meta))
        .replaceAll('{{UI_JSON}}', JSON.stringify(ui).replace(/</g, '\\u003c'))
        .replace('{{STRIP}}', renderStrip(langInfo.code, ui))
        .replace('{{FOOTER}}', renderFooter(langInfo.code, ui))
        .replace('{{TOOLS}}', renderToolCards(langInfo.code, catalog, ui));
}

function main() {
    const languages = readLanguages();
    const langInfo = languages.find((language) => language.code === LANG);
    if (!langInfo) throw new Error(`Language ${LANG} is not registered in shared/js/languages.js`);

    const catalog = readJson(path.join(ROOT, 'catalog.json'));
    const ui = readUi(LANG);
    const entries = readEntries(LANG);
    if (!entries.length) throw new Error(`No COSYdictionary entries found for ${LANG} at ${COSYDICTIONARY}`);

    const toolData = readToolData(LANG, catalog);
    const toolsByType = {};
    for (const tool of catalog.filter((item) => item.language === LANG)) {
        const href = path.relative(`tools/${LANG}`, path.dirname(tool.entry_url)).replaceAll(path.sep, '/');
        if (tool.type === 'conjugation') toolsByType.conjugation = { ...tool, href };
        if (['gender', 'gender-case', 'nouns'].includes(tool.type)) toolsByType.gender = { ...tool, href };
        if (['prepositions', 'syntax'].includes(tool.type)) toolsByType.prepositions = { ...tool, href };
    }

    const cards = entries.map((entry) => buildCard(entry, toolData, toolsByType, ui));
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
    // fail every day even when COSYdictionary has not changed.
    const generated = entries.map((entry) => entry.updated).filter(Boolean).sort().pop() || new Date().toISOString().slice(0, 10);
    let sourceCommit = 'lokal';
    try {
        sourceCommit = execFileSync('git', ['-C', COSYDICTIONARY, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
    } catch (error) {
        /* a source checkout is optional when regenerating from an export */
    }

    const outputs = new Map();
    outputs.set(
        path.join(appDataDir, 'word-index.json'),
        `${JSON.stringify({ schema: 1, language: LANG, generated, source: { cosydictionary: sourceCommit, entries: entries.length }, entries: indexEntries }, null, 2)}\n`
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
        description: `${langInfo.native}: ${ui.tagline}.`,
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
        shortcuts: ui.manifestShortcuts,
        categories: ['education', 'reference'],
    };
    outputs.set(path.join(ROOT, 'tools', LANG, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    outputs.set(path.join(ROOT, 'tools', LANG, 'index.html'), renderPage(langInfo, catalog, cards.length, generated, sourceCommit, ui));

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
