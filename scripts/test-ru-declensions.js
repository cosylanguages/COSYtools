const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'tools/ru/sklonenie/data/declensions.json'), 'utf8'));
const cases = ['nom', 'gen', 'dat', 'acc', 'ins', 'pre'];
const genders = ['masc', 'fem', 'neut', 'plur'];
let failed = 0;

function check(condition, message) {
    if (!condition) {
        console.error('FAIL:', message);
        failed += 1;
    }
}

check(Array.isArray(data.adjectives) && data.adjectives.length >= 10, 'adjective dataset is present');
check(Array.isArray(data.pronouns) && data.pronouns.length >= 15, 'pronoun dataset is present');
check(Array.isArray(data.numerals?.rules) && data.numerals.rules.length >= 4, 'numeral rules are present');

for (const adjective of data.adjectives || []) {
    for (const gender of genders) {
        check(adjective.forms?.[gender], `${adjective.lemma}: missing ${gender} forms`);
        for (const key of cases) {
            const value = adjective.forms?.[gender]?.[key];
            check(typeof value === 'string' && value.trim() && !value.includes('undefined'), `${adjective.lemma}: missing ${gender}/${key}`);
        }
    }
}

for (const pronoun of data.pronouns || []) {
    const forms = pronoun.forms || {};
    if (forms.masc) {
        for (const gender of genders) {
            for (const key of cases) {
                check(typeof forms[gender]?.[key] === 'string' && forms[gender][key].trim(), `${pronoun.lemma}: missing ${gender}/${key}`);
            }
        }
    } else {
        for (const key of cases) {
            check(typeof forms[key] === 'string' && forms[key].trim(), `${pronoun.lemma}: missing ${key}`);
        }
    }
}

const byLemma = (list, lemma) => list.find((item) => item.lemma === lemma);
check(byLemma(data.adjectives, 'но́вый')?.forms.masc.gen === 'но́вого', 'новый genitive is correct');
check(byLemma(data.adjectives, 'большо́й')?.forms.fem.nom === 'больша́я', 'большой feminine is correct');
check(byLemma(data.adjectives, 'си́ний')?.forms.neut.nom === 'си́нее', 'синий neuter is correct');
check(byLemma(data.pronouns, 'э́тот')?.forms.masc.nom === 'э́тот', 'этот nominative is correct');

if (failed) {
    console.error(`\nRussian declension checks failed: ${failed}`);
    process.exit(1);
}
console.log('Russian declension checks passed: adjectives, pronouns and numerals are complete.');
