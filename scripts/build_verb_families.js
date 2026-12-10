#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const SEEDS = require('./verb-family-seeds');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'shared/data/verb-families.json');

const SOURCES = {
  ba: 'tools/ba/conjugeur/data/verbs.json',
  br: 'tools/br/conjugeur/data/verbs.json',
  cv: 'tools/cv/conjugeur/data/verbs.json',
  de: 'tools/de/konjugation/data/verbs.json',
  el: 'tools/el/klisi-rimaton/data/verbs.json',
  en: 'tools/en/irregular-verbs/data/verbs.json',
  es: 'tools/es/conjugeur/data/verbs.json',
  fr: 'tools/fr/conjugeur/data/verbs.json',
  hy: 'tools/hy/conjugeur/data/verbs.json',
  it: 'tools/it/coniugatore/data/verbs.json',
  ka: 'tools/ka/conjugeur/data/verbs.json',
  pt: 'tools/pt/conjugeur/data/verbs.json',
  ru: 'tools/ru/spryazhenie/data/verbs.json',
  tt: 'tools/tt/conjugeur/data/verbs.json'
};

// Prefix inventories are deliberately conservative: a family member must be the
// base verb plus one of these prefixes, so unrelated lookalike verbs stay apart.
const PREFIXES = {
  fr: ['re','ré','r','dé','dés','des','pré','sur','sous','contre','inter','par','com','con','ap','ad','a','é','en','em','co','in','im','trans','ex','extra','hyper','mé','mal','for','sou','de','pro','sub','circon','entre','anti','auto','télé','rétro','post'],
  ru: ['вз','вс','воз','вос','вы','до','за','из','ис','на','над','надо','недо','низ','нис','о','об','обо','от','ото','пере','по','под','подо','пред','предо','при','про','раз','разо','рас','с','со','у','произ','сверх','контр','де','ре','экстра','анти','архи','без','бес','вне','внутри','гипер','интер','квази','лже','макро','микро','моно','мульти','не','поли','пост','пра','псевдо','радио','само','спец','суб','супер','теле','транс','ультра','экс','съ','объ','разъ','изъ','отъ','подъ','надъ','предъ','взъ','возъ','безъ'],
  de: ['ab','an','auf','aus','bei','ein','fest','her','hin','los','mit','nach','vor','weg','zu','zurück','zusammen','auseinander','gegen','über','unter','um','wieder','wider','zer','ver','er','be','ent','emp','miss','durch','hinter','neben','statt','teil','voll','zwischen'],
  en: ['un','re','out','over','under','mis','be','fore','with','up','down','in','en','dis','inter','pre','post','sub','super','trans','co','de','anti','auto','back','cross','off','on','through','well'],
  es: ['des','re','con','com','pre','pro','sub','super','inter','trans','ex','in','im','a','en','sobre','contra','entre','mal','bien','anti','auto','co','de','dis','su','ob','man','sos'],
  it: ['ri','re','dis','dé','de','s','pre','pro','con','com','in','im','a','ad','am','ap','en','em','so','sopra','sotto','contro','tra','trans','extra','iper','ipo','post','anti','auto','co','inter','male','bene','contra','ot','sos','appar'],
  pt: ['des','re','con','com','pre','pro','sub','super','inter','trans','ex','in','im','a','en','em','sobre','contra','entre','mal','bem','anti','auto','co','de','dis','su','ob','man','sos','ante','justa'],
  el: ['ανα','κατα','επι','συν','προ','υπο','μετα','παρα','αντι','εξ','εν','δια','απο','εκ','περι','υπερ','αμφι','αυτο','ξανα','ξε','καλο','κακο','μεγαλο','μικρο','τηλε']
};

// Lookalike verbs that share letters with a base but are not derivational family
// members (different etymology or a different irregular pattern).
const BLOCK = {
  ru: ['считать','посчитать','забывать','забыть','сесть','находить','понуждаться'],
  fr: ['regarder','dépenser','comparer','préparer','réparer',"s'emparer",'adorer','avoir','devoir','remédier','médier','aborder','connaître','reconnaître','définir','pardonner','déjouer'],
  de: ['besuchen','versuchen','bestellen','herstellen','übersetzen','verstehen','bekommen'],
  en: ['undergo'],
  es: ['encantar'],
  it: [],
  pt: ['dever'],
  el: ['διαβάζω']
};

function normaliseVerb(lemma) {
  return String(lemma)
    .replace(/^se\s+/i, '')
    .replace(/^s['’]/i, '')
    .trim();
}

function normaliseKey(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ё/g, 'е')
    .toLowerCase()
    .trim();
}

function aspectOf(entry) {
  const group = String(entry.group || '');
  const rawAspect = String(entry.aspect || group);
  const perfective = /Совершенный|perfective|\bperf\b/i.test(rawAspect) ||
    (rawAspect.includes('СВ') && !rawAspect.includes('НСВ'));
  return perfective && !/НСВ|несоверш|imperfective|impf/i.test(rawAspect)
    ? 'perfective'
    : (/НСВ|несоверш|imperfective|impf/i.test(rawAspect) ? 'imperfective' : null);
}

function payloadMember(entries, base, member, curated = false) {
  const verb = typeof member === 'string' ? member : member.verb;
  const entry = entries[verb] || {};
  const relation = typeof member === 'object' ? member.relation || null : (verb === base ? null : 'prefix');
  const affix = typeof member === 'object' ? member.affix || null : null;
  return {
    verb,
    prefix: relation === 'prefix' ? affix : null,
    affix,
    relation,
    gloss: String(entry.definition || entry.en_lemma || '').trim(),
    aspect: aspectOf(entry),
    pair: entry.pair || null,
    level: entry.level || null,
    ...(member.clickable === false ? { clickable: false } : {}),
    ...(curated ? { curated: true } : {})
  };
}

function addFamily(out, entries, base, members, curated = false) {
  const payload = members.map(member => payloadMember(entries, base, member, curated));
  const family = { base, members: payload };
  for (const member of payload) out[member.verb] = family;
}

function familyOf(entries, lang) {
  const prefixes = PREFIXES[lang];
  if (!prefixes) return {};
  const blocked = new Set(BLOCK[lang] || []);
  const keys = Object.keys(entries).filter(k => !blocked.has(k));
  const norm = new Map(keys.map(k => [k, normaliseVerb(k)]));
  const parent = new Map(keys.map(k => [k, k]));

  function find(x) {
    while (parent.get(x) !== x) {
      parent.set(x, parent.get(parent.get(x)));
      x = parent.get(x);
    }
    return x;
  }
  function union(a, b) {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  }

  const prefixSet = new Set(prefixes);
  for (const verb of keys) {
    const nv = norm.get(verb);
    for (const base of keys) {
      if (verb === base) continue;
      const nb = norm.get(base);
      if (!nb || !nv.endsWith(nb)) continue;
      const prefix = nv.slice(0, -nb.length);
      if (prefix && prefixSet.has(prefix)) union(verb, base);
    }
  }

  const groups = new Map();
  for (const key of keys) {
    const root = find(key);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(key);
  }

  const out = {};
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const base = members.reduce((a, b) => (norm.get(b).length < norm.get(a).length ? b : a));
    const nb = norm.get(base);
    const payload = members
      .map(verb => {
        const nv = norm.get(verb);
        const prefix = verb === base || !nv.endsWith(nb) ? null : nv.slice(0, -nb.length);
        const entry = entries[verb] || {};
        const group = String(entry.group || '');
        const rawAspect = String(entry.aspect || group);
        const aspect = /Совершенный|perfective|\bperf\b|СВ/i.test(rawAspect) && !/НСВ|несоверш|imperfective|impf/i.test(rawAspect)
          ? 'perfective'
          : (/НСВ|несоверш|imperfective|impf/i.test(rawAspect) ? 'imperfective' : null);
        return {
          verb,
          relation: prefix ? 'prefix' : null,
          affix: prefix ? `${prefix}-` : null
        };
      })
      .sort((a, b) => (a.verb === base ? -1 : b.verb === base ? 1 : a.verb.localeCompare(b.verb, 'ru')));
    addFamily(out, entries, base, payload);
  }
  return out;
}

function applySeeds(out, entries, lang) {
  for (const group of SEEDS[lang] || []) {
    const missing = group.members.map(member => member.verb).filter(verb => !entries[verb]);
    if (missing.length) throw new Error(`${lang}/${group.base}: missing seeded verbs: ${missing.join(', ')}`);
    const existingBases = new Set(group.members.map(member => out[member.verb] && out[member.verb].base).filter(Boolean));
    if (existingBases.size && (existingBases.size > 1 || !existingBases.has(group.base))) {
      console.warn(`skip seed ${lang}/${group.base}: already belongs to ${[...existingBases].join(', ')}`);
      continue;
    }
    if (existingBases.has(group.base)) {
      const family = out[group.base];
      const known = new Set(family.members.map(member => member.verb));
      for (const member of group.members) {
        if (!known.has(member.verb)) family.members.push(payloadMember(entries, group.base, member, true));
        out[member.verb] = family;
      }
      family.members.sort((a, b) => (a.verb === family.base ? -1 : b.verb === family.base ? 1 : a.verb.localeCompare(b.verb, lang)));
      continue;
    }
    addFamily(out, entries, group.base, group.members, true);
  }
}

// Russian aspect pairs are not always prefix-derived, but they are the most
// useful comparison for a learner opening a verb whose family is otherwise
// absent. Add them only when neither verb already belongs to a family.
function addRussianAspectFamilies(out, entries) {
  const byNorm = new Map(Object.keys(entries).map(key => [normaliseKey(key), key]));
  for (const [key, entry] of Object.entries(entries)) {
    if (out[key]) continue;
    const pairKey = byNorm.get(normaliseKey(String(entry.pair || '').split('/')[0]));
    if (!pairKey || pairKey === key || out[pairKey]) continue;
    const pairEntry = entries[pairKey];
    const keyImperfective = aspectOf(entry) === 'imperfective';
    const pairImperfective = aspectOf(pairEntry) === 'imperfective';
    const base = keyImperfective && !pairImperfective ? key : (!keyImperfective && pairImperfective ? pairKey : key);
    const other = base === key ? pairKey : key;
    addFamily(out, entries, base, [
      { verb: base },
      { verb: other, relation: 'aspect' }
    ]);
  }
}

const result = {};
for (const [lang, rel] of Object.entries(SOURCES)) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) continue;
  const entries = JSON.parse(fs.readFileSync(p, 'utf8'));
  const families = familyOf(entries, lang);
  applySeeds(families, entries, lang);
  if (lang === 'ru') addRussianAspectFamilies(families, entries);
  if (Object.keys(families).length) result[lang] = families;
}

fs.writeFileSync(OUT, JSON.stringify(result, null, 2) + '\n', 'utf8');
for (const [lang, families] of Object.entries(result)) {
  const bases = new Set(Object.values(families).map(f => f.base));
  console.log(`${lang}: ${bases.size} families, ${Object.keys(families).length} verbs`);
}
