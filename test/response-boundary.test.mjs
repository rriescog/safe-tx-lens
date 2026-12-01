import test from 'node:test';
import assert from 'node:assert/strict';
import { readJsonResponse, readJsonResponseWithout } from '../src/response-boundary.mjs';

test('upstream JSON is bounded by declared and actual byte length', async () => {
  assert.deepEqual(await readJsonResponse(new Response('{"ok":true}'), 64), { ok: true });
  await assert.rejects(readJsonResponse(new Response('{"long":"123456789"}', { headers: { 'content-length': '100' } }), 32), /exceeded/);
  await assert.rejects(readJsonResponse(new Response('{"long":"123456789"}'), 10), /exceeded/);
  await assert.rejects(readJsonResponse(new Response('bad'), 32), SyntaxError);
  await assert.rejects(readJsonResponse(new Response('{}'), 0), /Invalid response limit/);
});

const without = (body, options = {}, init) => readJsonResponseWithout(typeof body === 'string' ? new Response(body, init) : body, { keepBytes: 1000, streamBytes: 100000, skip: [['contracts'], ['transaction', 'info', 'calls'], ['transaction', 'trace']], ...options });
const chunked = (text, size) => ({ body: new ReadableStream({ start(controller) { const bytes = new TextEncoder().encode(text); for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size)); controller.close(); } }) });

test('unused parts of a large response are dropped while it streams in', async () => {
  const value = {
    contracts: [{ source: 'x'.repeat(5000), nested: { contracts: [1, { a: '}]"' }] } }],
    transaction: { status: true, trace: 'y'.repeat(3000), info: { calls: [{ calls: [{ input: 'z'.repeat(4000) }] }], state_diff: [{ contracts: 'kept', calls: ['kept'] }], logs: [{ name: 'a "quoted" \\\\ name, with } and ]' }] }, output: '0x01' },
    simulation: { id: 'abc', 'k:ey': 1 },
    'tricky ": {': { contracts: 'kept: not at the root' },
  };
  const expected = structuredClone(value);
  expected.contracts = null; expected.transaction.trace = null; expected.transaction.info.calls = null;
  const text = JSON.stringify(value);
  assert.ok(text.length > 12000);
  assert.deepEqual(await without(text), expected);
  assert.deepEqual(await without(JSON.stringify(value, null, 2), { streamBytes: 200000 }), expected);
  for (const size of [1, 2, 3, 7, 64, 4096]) assert.deepEqual(await without(chunked(text, size)), expected);
  assert.deepEqual(await without({ text: async () => text }), expected);
});

test('skipped values of every JSON kind leave valid JSON behind', async () => {
  for (const item of ['"text, with } inside"', '12.5e3', 'true', 'null', '[]', '{}', '[[1,{"a":[2]}],"]"]']) {
    assert.deepEqual(await without(`{"a":1,"contracts":${item},"b":[2]}`), { a: 1, contracts: null, b: [2] });
    assert.deepEqual(await without(`{"contracts" : ${item} }`), { contracts: null });
    assert.deepEqual(await without(`{"transaction":{"trace":${item}},"contracts":${item}}`), { transaction: { trace: null }, contracts: null });
  }
  assert.deepEqual(await without('[{"contracts":[1]}]'), [{ contracts: [1] }]);
  assert.deepEqual(await without('"contracts"'), 'contracts');
});

test('both size budgets of the filtering reader are enforced', async () => {
  const bulk = JSON.stringify({ contracts: 'x'.repeat(5000), kept: 'y'.repeat(500) });
  assert.equal((await without(bulk)).kept.length, 500);
  await assert.rejects(without(bulk, { keepBytes: 400 }), /exceeded the review limit/);
  await assert.rejects(without(bulk, { streamBytes: 5000 }), /exceeded the review limit/);
  await assert.rejects(without(chunked(bulk, 512), { streamBytes: 5000 }), /exceeded the review limit/);
  await assert.rejects(without('{}', {}, { headers: { 'content-length': '100001' } }), /exceeded the review limit/);
  await assert.rejects(without('{"contracts":', {}), SyntaxError);
  await assert.rejects(without('{}', { keepBytes: 0 }), /Invalid response limit/);
});
