const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

// Execute the actual cart request callback with a fake queue and network sink,
// without mounting React, launching an app, or sending any requests.
const filename = path.join(__dirname, '..', 'components', 'commerce', 'CommerceProvider.tsx');
const file = ts.createSourceFile(filename, fs.readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
function findRequest(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(file) === 'request') return node.initializer;
  return ts.forEachChild(node, findRequest);
}
const initializer = findRequest(file);
assert.ok(initializer, 'CommerceProvider request callback exists');
const code = ts.transpileModule('const request = ' + initializer.getText(file) + ';', {
  compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.CommonJS },
}).outputText;

function fixture({ stallFirst = false, failFirst = false } = {}) {
  const calls = [], events = [], broadcasts = [];
  let campaign = null, sourceReads = 0, pending = 0;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const context = vm.createContext({
    useCallback: (fn) => fn,
    visitSource: () => { sourceReads++; return campaign === null ? null : { campaign }; },
    queue: { current: Promise.resolve() },
    cartRef: { current: null },
    channel: { current: { postMessage: (message) => broadcasts.push(message) } },
    setPending: (update) => { pending = update(pending); },
    setError: () => {}, setCartReady: () => {}, setCart: () => {},
    adAddToCart: () => { events.push('add'); },
    fetchWithRetry: async (url, init) => {
      assert.equal(url, '/api/cart');
      calls.push({ method: init.method, body: init.body ? JSON.parse(init.body) : null });
      const first = calls.length === 1;
      if (first && stallFirst) await gate;
      return { ok: !(first && failFirst), json: async () => ({ error: 'fixture only' }) };
    },
  });
  const request = vm.runInContext(code + '\nrequest;', context, { filename });
  return {
    request, calls, events, broadcasts, release,
    setCampaign: (value) => { campaign = value; },
    sourceReads: () => sourceReads, pending: () => pending,
  };
}

test('queued add operations keep their exact click-time campaign through a stalled refresh', async () => {
  const f = fixture({ stallFirst: true });
  const refresh = f.request();
  await new Promise(setImmediate);
  assert.deepEqual(f.calls, [{ method: 'GET', body: null }]);
  f.setCampaign('A');
  const a = f.request({ action: 'add', id: 1649, quantity: 1 });
  f.setCampaign('B');
  const b = f.request({ action: 'add', id: 1651, quantity: 1 });
  assert.equal(f.sourceReads(), 2);
  f.release();
  assert.deepEqual(await Promise.all([refresh, a, b]), [true, true, true]);
  assert.deepEqual(f.calls.slice(1).map(({ body }) => [body.id, body.source.campaign]), [[1649, 'A'], [1651, 'B']]);
  assert.equal(f.events.length, 2);
  assert.equal(f.broadcasts.length, 2);
  assert.equal(f.pending(), 0);
});

test('a failed queued operation does not replace the next captured source or emit a false add event', async () => {
  const f = fixture({ stallFirst: true, failFirst: true });
  f.setCampaign('A');
  const a = f.request({ action: 'add', id: 1649, quantity: 1 });
  await new Promise(setImmediate);
  f.setCampaign('B');
  const b = f.request({ action: 'add', id: 1651, quantity: 1 });
  f.setCampaign('C');
  f.release();
  assert.deepEqual(await Promise.all([a, b]), [false, true]);
  assert.deepEqual(f.calls.map(({ body }) => [body.id, body.source.campaign]), [[1649, 'A'], [1651, 'B']]);
  assert.equal(f.events.length, 1);
  assert.equal(f.pending(), 0);
});

test('no source is invented for an untagged add, and non-add operations do not read attribution', async () => {
  const f = fixture();
  assert.equal(await f.request(), true);
  assert.equal(await f.request({ action: 'remove', key: 'fixture-line' }), true);
  assert.equal(f.sourceReads(), 0);
  assert.equal(await f.request({ action: 'add', id: 1649, quantity: 1 }), true);
  assert.equal(f.sourceReads(), 1);
  assert.equal(Object.hasOwn(f.calls[2].body, 'source'), false);
  assert.equal(Object.hasOwn(f.calls[1].body, 'source'), false);
  assert.equal(f.events.length, 1);
});
