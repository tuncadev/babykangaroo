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
    URL, URLSearchParams, location: new URL(href), document: { referrer }, navigator: { userAgent: 'Mozilla/5.0' },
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
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 },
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

test('a Google auto-tag counts as a new arrival in a previously direct tab', () => {
  const base = 'https://kangaroo.local/product/fixture';
  const direct = fixture({ href: base });
  direct.trackVisit();
  assert.equal(direct.visitSource().group, 'direct');
  const shopping = fixture({ href: base + '?srsltid=synthetic-google-tag', storage: direct.storage });
  assert.equal(shopping.visitSource().source, 'google-shopping');
  assert.equal(shopping.calls.length, 0);
  shopping.trackVisit();
  shopping.trackVisit();
  assert.equal(shopping.visitSource().group, 'shopping');
  assert.equal(shopping.calls.length, 1);

  const fresh = fixture({ href: base + '?srsltid=synthetic-google-tag' });
  fresh.trackVisit();
  assert.equal(fresh.visitSource().group, 'shopping');
  assert.equal(fresh.calls.length, 1);

  const paid = fixture({ href: base + '?srsltid=synthetic-google-tag&gclid=synthetic-paid', storage: shopping.storage });
  assert.equal(paid.visitSource().group, 'ads');
  paid.trackVisit();
  assert.equal(paid.visitSource().source, 'google-ads');
  assert.equal(paid.calls.length, 1);
});

test('a blank Shopping query does not replace the current source or classify a fresh tab as Shopping', () => {
  const base = 'https://kangaroo.local/product/fixture';
  for (const suffix of ['?srsltid', '?srsltid=', '?srsltid=%20']) {
    const earlier = fixture();
    earlier.trackVisit();
    const repeated = fixture({ href: base + suffix, storage: earlier.storage });
    repeated.trackVisit();
    assert.deepEqual(copy(repeated.visitSource()), first);
    assert.equal(repeated.calls.length, 0);
    const fresh = fixture({ href: base + suffix });
    fresh.trackVisit();
    assert.equal(fresh.visitSource().group, 'direct');
    assert.equal(fresh.calls.length, 1);
  }
});

test('blank campaign and click markers do not replace attribution or create a new tagged arrival', () => {
  const base = 'https://kangaroo.local/product/fixture';
  for (const key of ['utm_source', 'utm_campaign', 'utm_medium', 'utm_content', 'gclid', 'gbraid', 'wbraid', 'fbclid', 'srsltid']) {
    for (const suffix of ['?', '?=', '?=%20%09'].map((mark) => mark.replace('?', '?' + key))) {
      const earlier = fixture();
      earlier.trackVisit();
      const repeat = fixture({ href: base + suffix + '&v=2', storage: earlier.storage });
      assert.deepEqual(copy(repeat.visitSource()), first);
      repeat.trackVisit();
      assert.equal(repeat.calls.length, 0, key + ': no tagged arrival');
      const fresh = fixture({ href: base + suffix, referrer: 'https://www.google.com/' });
      fresh.trackVisit();
      assert.equal(fresh.visitSource().group, 'search', key + ': no false paid/social/Shopping attribution');
      assert.equal(fresh.calls.length, 1, key + ': normal first arrival');
    }
  }
});

test('same landing and campaign across variant navigation and query reorder count only once', () => {
  const base = 'https://kangaroo.local/product/fixture';
  const prior = fixture({ href: base + '?utm_source=instagram&utm_campaign=proof&v=1649' });
  prior.trackVisit();
  const next = fixture({ href: base + '?unused=1&v=1651&utm_campaign=proof&utm_source=instagram#details', storage: prior.storage });
  next.trackVisit();
  const back = fixture({ href: base + '?utm_source=instagram&utm_campaign=proof&v=1649', storage: prior.storage });
  back.trackVisit();
  assert.equal(prior.calls.length, 1);
  assert.equal(next.calls.length, 0);
  assert.equal(back.calls.length, 0);
  const changed = fixture({ href: base + '?utm_source=instagram&utm_campaign=new&v=1651', storage: prior.storage });
  changed.trackVisit();
  assert.equal(changed.calls.length, 1);
  assert.equal(changed.visitSource().campaign, 'new');
});

test('different nonblank Google tags create arrivals while variant-only changes do not', () => {
  const base = 'https://kangaroo.local/product/fixture';
  const prior = fixture({ href: base + '?srsltid=tag-a&v=1649' });
  prior.trackVisit();
  const next = fixture({ href: base + '?v=1651&srsltid=tag-a', storage: prior.storage });
  next.trackVisit();
  assert.equal(next.calls.length, 0);
  const changed = fixture({ href: base + '?srsltid=tag-b&v=1651', storage: prior.storage });
  changed.trackVisit();
  assert.equal(changed.calls.length, 1);
});

test('duplicate marker blanks do not hide the first nonblank value or override explicit and paid precedence', () => {
  const base = 'https://kangaroo.local/product/fixture';
  const paid = fixture({ href: base + '?srsltid=tag&gclid=&gclid=paid' });
  assert.equal(paid.visitSource().source, 'google-ads');
  paid.trackVisit();
  const repeat = fixture({ href: base + '?gclid=paid&srsltid=tag&v=2', storage: paid.storage });
  repeat.trackVisit();
  assert.equal(repeat.calls.length, 0);
  const explicit = fixture({ href: base + '?srsltid=tag&gclid=paid&utm_source=&utm_source=instagram&utm_medium=social' });
  assert.equal(explicit.visitSource().source, 'instagram');
});
