const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const city = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const measured = { count: 3, actual: 57, volumetric: 45.31, piece: 55, dimensions: [175, 80, 12] };
const routePath = path.join(__dirname, '../app/api/nova-poshta/branches/route.ts');
const compiled = ts.transpileModule(fs.readFileSync(routePath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const items = [{ ref: 'fixture-freight', name: 'Freight', type: 'warehouse' }];

function route(branchRequirements, packedBranchCheckout = true) {
  const calls = { cart: [], directory: [] };
  const modules = {
    'next/server': { NextResponse: { json: (data, options) => ({ data, ...options }) } },
    '@/lib/cart-server': {
      CART_COOKIE: 'bk_cart_token',
      storeRequest: async (...args) => {
        calls.cart.push(args);
        return { data: { extensions: { 'babykangaroo-packaging': { branchRequirements, packedBranchCheckout } } } };
      },
    },
    '@/lib/nova-poshta-server': {
      novaPoshtaSearch: async (...args) => {
        calls.directory.push(args);
        return { items, hasMore: false };
      },
    },
  };
  const exports = {};
  new Function('exports', 'require', compiled)(exports, (specifier) => {
    assert.ok(Object.hasOwn(modules, specifier), `Unexpected dependency ${specifier}`);
    return modules[specifier];
  });
  return { calls, get: (query, token) => exports.GET({
    nextUrl: new URL(`https://fixture.test/api/nova-poshta/branches?city=${city}&${query}`),
    cookies: { get: (key) => key === 'bk_cart_token' && token ? { value: token } : undefined },
  }) };
}

test('checkout reads its authenticated Woo cart and ignores browser measurements', async () => {
  const { calls, get } = route(measured);
  const response = await get('checkout=1&weight=1&place=1&locker=1&packed=forged&query=freight', 'fixture-cart');
  assert.deepEqual(response.data.items, items);
  assert.equal(response.headers['Cache-Control'], 'private, no-store');
  assert.deepEqual(calls.cart, [['', 'fixture-cart']]);
  assert.deepEqual(calls.directory, [['branches', { city, page: '1', query: 'freight', checkout: '1', packed: JSON.stringify(measured) }]]);
});

test('checkout without measured packaging does not query the open directory', async () => {
  const { calls, get } = route(null);
  assert.deepEqual((await get('checkout=1&weight=1', 'fixture-cart')).data.items, []);
  assert.deepEqual(calls.directory, []);
  assert.deepEqual(calls.cart, [['', 'fixture-cart']]);
});

test('checkout without a cart token does not create or read a Woo cart', async () => {
  const { calls, get } = route(measured);
  const response = await get('checkout=1');
  assert.deepEqual(response.data.items, []);
  assert.equal(response.headers['Cache-Control'], 'private, no-store');
  assert.deepEqual(calls, { cart: [], directory: [] });
});

test('public address directory keeps existing browsing and weight-only filters', async () => {
  const { calls, get } = route(null);
  const response = await get('weight=20&place=18&locker=1', 'fixture-cart');
  assert.deepEqual(response.data.items, items);
  assert.equal(response.headers['Cache-Control'], 'public, max-age=600');
  assert.deepEqual(calls.cart, []);
  assert.deepEqual(calls.directory, [['branches', { city, page: '1', query: '', weight: '20', place: '18', locker: '1' }]]);
});

test('an older or disabled Woo backend does not activate packed picker behavior', async () => {
  const { calls, get } = route(measured, false);
  assert.deepEqual((await get('checkout=1', 'fixture-cart')).data.items, []);
  assert.deepEqual(calls.directory, []);
});
