#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const familyPath = path.join(ROOT, 'shared/data/verb-families.json');
const families = JSON.parse(fs.readFileSync(familyPath, 'utf8'));

const sources = {
  fr: 'tools/fr/conjugeur/data/verbs.json',
  ru: 'tools/ru/spryazhenie/data/verbs.json',
  de: 'tools/de/konjugation/data/verbs.json',
  en: 'tools/en/irregular-verbs/data/verbs.json',
  es: 'tools/es/conjugeur/data/verbs.json',
  it: 'tools/it/coniugatore/data/verbs.json',
  pt: 'tools/pt/conjugeur/data/verbs.json',
  el: 'tools/el/klisi-rimaton/data/verbs.json'
};

function normalise(verb) {
  return String(verb).replace(/^se\s+/i, '').replace(/^s['’]/i, '').trim();
}

let familyCount = 0;
for (const [lang, entries] of Object.entries(families)) {
  const sourcePath = sources[lang];
  assert(sourcePath, `unexpected family language: ${lang}`);
  const source = JSON.parse(fs.readFileSync(path.join(ROOT, sourcePath), 'utf8'));
  const seenBases = new Set();
  for (const [key, family] of Object.entries(entries)) {
    assert(family && family.base, `${lang}/${key}: missing base`);
    assert(Array.isArray(family.members) && family.members.length >= 2, `${lang}/${key}: needs at least two members`);
    const memberNames = family.members.map(member => member.verb);
    assert(new Set(memberNames).size === memberNames.length, `${lang}/${key}: duplicate members`);
    assert(memberNames.includes(family.base), `${lang}/${key}: base is not a member`);
    assert(memberNames.includes(key), `${lang}/${key}: key is not a member`);
    for (const name of memberNames) assert(source[name], `${lang}/${key}: unknown verb ${name}`);
    for (const member of family.members) {
      if (member.verb === family.base) continue;
      assert(member.prefix, `${lang}/${key}: ${member.verb} has no prefix`);
      const suffix = normalise(member.verb).slice(-normalise(family.base).length);
      assert(suffix === normalise(family.base), `${lang}/${key}: ${member.verb} does not end in ${family.base}`);
    }
    if (!seenBases.has(family.base)) {
      seenBases.add(family.base);
      familyCount += 1;
    }
  }
}

const ru = JSON.parse(fs.readFileSync(path.join(ROOT, sources.ru), 'utf8'));
const fr = JSON.parse(fs.readFileSync(path.join(ROOT, sources.fr), 'utf8'));

for (const verb of ['провести', 'завести', 'перевести', 'навести']) {
  assert(families.ru.вести.members.some(member => member.verb === verb), `вести family is missing ${verb}`);
}
assert(families.ru.читать.members.every(member => member.verb !== 'считать'), 'читать family must not include считать');
assert(families.fr.voir.members.every(member => member.verb !== 'avoir'), 'voir family must not include avoir');
if (families.de.suchen) assert(families.de.suchen.members.every(member => member.verb !== 'besuchen'), 'suchen family must not include besuchen');

assert(ru['провести'].tenses.past[0].includes('провёл'), 'провести past must be провёл');
assert(!ru['сварить'].tenses.past[0].includes('сввари'), 'сварить must not double the prefix');
assert(!ru['расцвести'].tenses.past[0].includes('расццве'), 'расцвести must not double the prefix');
assert(!ru['помыть'].tenses.past[0].includes('поммол'), 'помыть must not double the prefix');
assert(ru['мыть'].tenses.past[0].includes('мы́л') || ru['мыть'].tenses.past[0].includes('мыл'), 'мыть past must be мыл');
assert(ru['вести'].tenses.impv[0].startsWith('веди'), 'вести imperative must be веди');

const malformedPrefixes = ['повв','завв','перевв','навв','привв','увв','отвв','довв','ввв','вывв','подвв','свв','развв','обвв','возвв','произвв','сввар','расцц','помм'];
for (const [verb, entry] of Object.entries(ru)) {
  for (const forms of Object.values(entry.tenses || {})) {
    if (!Array.isArray(forms)) continue;
    for (const form of forms) {
      assert(!malformedPrefixes.some(bad => form.includes(bad)), `${verb}: doubled prefix in ${form}`);
    }
  }
}

assert(fr.refaire && fr.refaire.tenses.indicatif_present[0] === 'je refais', 'refaire present is wrong');
assert(fr.surprendre && fr.surprendre.tenses.part[1] === 'surpris', 'surprendre participle is wrong');

console.log(`Verb family checks passed: ${familyCount} families across ${Object.keys(families).length} languages.`);
