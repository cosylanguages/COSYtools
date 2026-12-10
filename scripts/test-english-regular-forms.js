const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const source = fs.readFileSync(path.join(__dirname, '..', 'tools', 'en', 'irregular-verbs', 'js', 'engine.js'), 'utf-8');
const context = {
    console,
    window: {},
    document: { addEventListener() {} }
};
vm.createContext(context);
vm.runInContext(source, context);

const Engine = vm.runInContext('EnglishIrregularVerbsEngine', context);
const engine = Object.create(Engine.prototype);

const cases = {
    prefer: ['prefers', 'preferred'],
    panic: ['panics', 'panicked'],
    picnic: ['picnics', 'picnicked'],
    travel: ['travels', 'travelled'],
    cancel: ['cancels', 'cancelled'],
    occur: ['occurs', 'occurred'],
    refer: ['refers', 'referred'],
    plan: ['plans', 'planned'],
    stop: ['stops', 'stopped'],
    visit: ['visits', 'visited'],
    open: ['opens', 'opened'],
    offer: ['offers', 'offered'],
    play: ['plays', 'played'],
    study: ['studies', 'studied'],
    live: ['lives', 'lived'],
    fix: ['fixes', 'fixed']
};

for (const [verb, [third, past]] of Object.entries(cases)) {
    const forms = engine.getRegularForms(verb);
    assert.strictEqual(forms.third, third, `${verb}: third person`);
    assert.strictEqual(forms.past, past, `${verb}: past simple`);
}

const verbs = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools', 'en', 'irregular-verbs', 'data', 'verbs.json'), 'utf-8'));
const variants = {
    learn: 'learnt/learned',
    burn: 'burnt/burned',
    get: 'got/gotten',
    prove: 'proved/proven',
    saw: 'sawed/sawn',
    dive: 'dove/dived',
    light: 'lit/lighted'
};
for (const [verb, expected] of Object.entries(variants)) {
    const actual = verb === 'get' || verb === 'prove' || verb === 'saw' ? verbs[verb].past_participle : verbs[verb].past_simple;
    assert.strictEqual(actual, expected, `${verb}: variant form`);
}

console.log(`English regular spelling and variant checks passed: ${Object.keys(cases).length} spelling cases, ${Object.keys(variants).length} variant cases.`);
