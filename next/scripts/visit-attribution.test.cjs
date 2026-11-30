const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const tag = (content) => `https://kangaroo.local/product/fixture?utm_source=instagram&utm_medium=social&utm_campaign=proof&utm_content=${content}`;
const first = {
  group: 'social', source: 'instagram', campaign: 'proof', content: 'reel-42',
  landing: '/product/fixture', device: 'desktop',
};

function fixture({ href = tag('reel-42'), referrer = '', fetch = async () => ({ ok: true }), storage = new Map() } = {}) {
  const calls = [];
  const state = vm.createContext({
    URL, location: new URL(href), document: { referrer }, navigator: { userAgent: 'Mozilla/5.0' },
    window: { sessionStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => { storage.set(key, value); },
    } },
    fetch: (...args) => { calls.push(args); return fetch(...args); },
  });
  const modules = new Map();
  function load(name) {
    if (modules.has(name)) return modules.get(name);
    const file = path.join(__dirname, '..', 'lib', name + '.ts');
    const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText;
    const exports = {};
    modules.set(name, exports);
    vm.runInContext(`(function (exports, require) { ${source}\n})`, state, { filename: file })(exports, (specifier) => load(specifier.replace(/^\.\//, '')));
    return exports;
  }
  return { ...load('tracking'), calls, storage };
}

const copy = (value) => JSON.parse(JSON.stringify(value));

test('a tagged cart receives attribution before the analytics effect and during its request', async () => {
  let resolve;
  const visit = fixture({ fetch: () => new Promise((done) => { resolve = done; }) });
  assert.deepEqual(copy(visit.visitSource()), first);
  assert.equal(visit.calls.length, 0);
  visit.trackVisit();
  assert.deepEqual(copy(visit.visitSource()), first);
  assert.equal(visit.calls.length, 1);
  // A late response may contain a different classification; no response mutates the tab’s cart attribution.
  resolve({ ok: true, json: async () => ({ ...first, content: 'late' }) });
  await new Promise(setImmediate);
  assert.deepEqual(copy(visit.visitSource()), first);
});

test('a failed request does not clear attribution or duplicate the visit attempt', async () => {
  const visit = fixture({ fetch: async () => { throw new Error('offline'); } });
  visit.trackVisit();
  await new Promise(setImmediate);
  visit.trackVisit();
  assert.deepEqual(copy(visit.visitSource()), first);
  assert.equal(visit.calls.length, 1);
});

test('an untagged return in the same tab keeps its stored source', () => {
  const visit = fixture();
  visit.trackVisit();
  const returnVisit = fixture({ href: 'https://kangaroo.local/cart', referrer: 'https://www.monobank.ua/', storage: visit.storage });
  returnVisit.trackVisit();
  assert.deepEqual(copy(returnVisit.visitSource()), first);
  assert.equal(returnVisit.calls.length, 0);
});

test('an internal or payment return in a fresh tab is not a new acquisition source', () => {
  for (const referrer of ['https://kangaroo.local/product/fixture', 'https://monobank.ua/pay']) {
    const visit = fixture({ href: 'https://kangaroo.local/cart', referrer });
    assert.equal(visit.visitSource(), null);
    visit.trackVisit();
    assert.equal(visit.visitSource(), null);
  }
});

test('a new tagged landing can replace the tab source, but not before it arrives', () => {
  const visit = fixture();
  visit.trackVisit();
  const next = fixture({ href: tag('reel-43'), storage: visit.storage });
  assert.equal(next.visitSource().content, 'reel-43');
  next.trackVisit();
  next.trackVisit();
  assert.equal(next.visitSource().content, 'reel-43');
  assert.equal(next.calls.length, 1);
});
