/**
 * Behavioural test: every Russian verb card exposes a family/derivative section.
 * Prefixed forms must be real buttons that open their own card, and ё/е
 * homographs such as сесть must not be treated as derivatives of есть.
 */
require('./lib/ignore-closed-window-errors');
const http = require('http'), fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { pageErrors } = require('./lib/shared-asset-errors');
const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => {
  const f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' }[path.extname(f)] || 'application/octet-stream');
  r.end(fs.readFileSync(f));
}).listen(0);
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };

(async () => {
  const errs = [];
  const vc = new VirtualConsole(); vc.on('jsdomError', e => errs.push(e.message));
  const dom = await JSDOM.fromURL(`http://localhost:${srv.address().port}/tools/ru/spryazhenie/index.html`, {
    runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.fetch = u => fetch(new URL(u, w.location.href).href);
      w.matchMedia = w.matchMedia || (() => ({ matches: false, addListener() {}, addEventListener() {} }));
    }
  });
  const w = dom.window, d = w.document;
  await sleep(1500);
  const search = (verb) => w.eval(`appEngine.searchVerb(${JSON.stringify(verb)})`);
  ok(w.eval('typeof appEngine !== "undefined" && Boolean(appEngine.verbDb)'), 'ru/spryazhenie: engine loaded');

  const family = (verb) => {
    search(verb);
    return {
      note: d.getElementById('verb-family-note').textContent,
      pills: [...d.querySelectorAll('#verb-family-pills .family-pill')]
    };
  };

  const lead = family('вести');
  const leadKeys = lead.pills.map(p => p.dataset.key);
  for (const member of ['вести', 'провести', 'завести', 'перевести', 'навести', 'вывести', 'привести']) {
    ok(leadKeys.includes(member), `вести family includes ${member}`);
  }
  ok(lead.note.includes('вести'), 'вести family names its common base');
  ok(lead.pills.every(p => p.tagName === 'BUTTON' && p.type === 'button' && p.dataset.key), 'family members are real buttons');

  const derived = family('провести');
  ok(derived.note.includes('вести'), 'derived card keeps the common base');
  ok(derived.pills.some(p => p.dataset.key === 'провести' && p.getAttribute('aria-current') === 'true'), 'derived card marks itself as current');

  const target = derived.pills.find(p => p.dataset.key === 'перевести');
  target.click();
  await sleep(80);
  ok(d.getElementById('verb-infinitive').textContent.includes('перевести'), 'family button opens its card');
  ok(d.querySelector('#verb-family-pills .family-pill[aria-current="true"]')?.dataset.key === 'перевести', 'opened card marks itself as current');

  const read = family('читать');
  const readKeys = read.pills.map(p => p.dataset.key);
  for (const member of ['читать', 'прочитать', 'считать', 'посчитать']) {
    ok(readKeys.includes(member), `читать family includes ${member}`);
  }

  const umet = family('уметь');
  ok(umet.pills.some(p => p.dataset.key === 'суметь'), 'уметь family includes суметь');

  const gorditsya = family('гордиться');
  ok(gorditsya.pills.some(p => p.dataset.key === 'загордиться'), 'гордиться family includes загордиться');

  const interesovatsya = family('интересоваться');
  ok(interesovatsya.pills.some(p => p.dataset.key === 'заинтересоваться'), 'интересоваться family includes заинтересоваться');

  const eat = family('есть');
  ok(eat.pills.some(p => p.dataset.key === 'съесть'), 'есть family includes съесть');
  ok(!eat.pills.some(p => p.dataset.key === 'сесть'), 'есть family does not include the homograph сесть');

  const noFamily = family('сесть');
  ok(noFamily.pills.length === 0 && noFamily.note.includes('нет однокоренных'), 'verb without a family gets an explicit note');
  ok(pageErrors(errs).length === 0, `no script errors ${pageErrors(errs).slice(0, 1).join('|')}`);

  w.close(); srv.close();
  console.log(fails ? 'FAILURES: ' + fails : 'ALL RU VERB FAMILY CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
