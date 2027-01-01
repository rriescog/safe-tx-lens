import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { analyze } from '../src/analyze.mjs';
import { lookupContractSource } from '../src/abi-sources.mjs';
import { resolve } from '../src/resolve.mjs';
import { explainFailure, limitNotice } from '../src/provider-usage.mjs';

const address = '0x4444444444444444444444444444444444444444';
const runtimeCode = '0x6001600255';
const zero = `0x${'0'.repeat(40)}`;
const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', value: '1', data: '0x', operation: 0, safeTxGas: '0', baseGas: '0', gasPrice: '0', gasToken: zero, refundReceiver: zero, nonce: '1', confirmations: [] };
const json = value => new Response(JSON.stringify(value), { status: 200 });
const limited = (headers = { 'retry-after': '0' }) => new Response('{}', { status: 429, headers });

async function withFetch(fetchImpl, env, work) {
  const previous = { fetch: globalThis.fetch, env: Object.fromEntries(Object.keys(env).map(name => [name, process.env[name]])) };
  globalThis.fetch = fetchImpl;
  Object.assign(process.env, env);
  try { return await work(); }
  finally {
    globalThis.fetch = previous.fetch;
    for (const [name, value] of Object.entries(previous.env)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
}

test('a provider limit says who set it and that the rest of the review stands', async () => {
  const request = async url => String(url).includes('sourcify.dev') ? limited() : json({ status: '0', message: 'NOTOK', result: 'Max calls per sec rate limit reached (5/sec)' });
  const { evidence } = await lookupContractSource('eth', address, { runtimeCode, request, credentialsReader: async () => ({ ETHERSCAN_API_KEY: 'k' }), useCache: false, sourcifyImport: false });
  const [sourcify, etherscan] = evidence;
  assert.match(sourcify.detail, /^Sourcify is at its request limit \(HTTP 429\)\. That limit is set by Sourcify, not by Safe Tx Lens\. Only this check is missing; the rest of the review still stands\.$/);
  assert.match(etherscan.detail, /^Etherscan is at its request limit\. That limit is set by Etherscan, not by Safe Tx Lens\./);
  assert.match(etherscan.detail, /Max calls per sec rate limit reached/, 'the provider\'s own words are kept');
});

test('a network outside Etherscan\'s free plan is not reported as a used-up limit', async () => {
  const request = async url => String(url).includes('sourcify.dev') ? new Response('', { status: 404 }) : json({ status: '0', message: 'NOTOK', result: 'Free API access is not supported for this chain. Please upgrade your api plan for full chain coverage.' });
  const { evidence } = await lookupContractSource('base', address, { runtimeCode, request, credentialsReader: async () => ({ ETHERSCAN_API_KEY: 'k' }), useCache: false, sourcifyImport: false });
  const etherscan = evidence.find(item => item.provider === 'etherscan');
  assert.equal(etherscan.outcome, 'error');
  assert.match(etherscan.detail, /^Etherscan's free plan does not cover this network\. Only this check is missing; the rest of the review still stands\./);
  assert.doesNotMatch(etherscan.detail, /request limit/);
});

test('a refused Sourcify import is described as Sourcify\'s allowance, not the reader\'s', async () => {
  const request = async (url, init) => {
    if (init?.method === 'POST') return limited();
    if (String(url).includes('sourcify.dev')) return new Response('', { status: 404 });
    return json({ status: '1', result: [{ ABI: '[]', SourceCode: 'contract A {}', ContractName: 'A' }] });
  };
  const { evidence } = await lookupContractSource('eth', address, { runtimeCode, request, credentialsReader: async () => ({ ETHERSCAN_API_KEY: 'k' }), useCache: false });
  const refused = evidence.find(item => item.provider === 'sourcify_import');
  assert.equal(refused.outcome, 'rate_limited');
  assert.match(refused.detail, /Sourcify's own allowance with the block explorer is used up for now \(HTTP 429\)/);
  assert.match(refused.detail, /not by Safe Tx Lens\. Only this check is missing; the rest of the review still stands\./);
});

test('a Tenderly limit names Tenderly and leaves the review standing', () => withFetch(async () => limited(), { TENDERLY_ACCESS_KEY: 'test-only-key', TENDERLY_ACCOUNT: 'test-account', TENDERLY_PROJECT: 'test-project' }, async () => {
  const signed = { ...tx, confirmations: [{ owner: address, signature: `0x${'11'.repeat(65)}`, signatureType: 'EOA' }] };
  const report = await analyze(signed, 'eth', { simulate: true, safeInfo: { nonce: 1, threshold: 1, owners: [address], source: 'test' } });
  assert.equal(report.simulation.unavailable, limitNotice('tenderly', ' (HTTP 429)'));
  assert.match(report.simulation.unavailable, /^Tenderly is at its request limit/);
}));

test('the notice at the top of a report explains a Safe limit instead of printing the raw API error', () => withFetch(async () => limited({ 'retry-after': '7' }), { SAFE_API_KEY: 'limit-message-key' }, async () => {
  const report = await analyze(tx, 'eth', {});
  const warning = report.warnings.find(item => item.startsWith('Safe state unavailable'));
  assert.equal(warning, "Safe state unavailable: Safe's transaction service is at its request limit. That limit is set by Safe, not by Safe Tx Lens. Try again in 7 seconds.");
}));

test('a limited Safe state names both sources when the RPC fails too', () => withFetch(async () => limited({ 'retry-after': '7' }), { SAFE_API_KEY: 'limit-both-key' }, async () => {
  const report = await analyze(tx, 'eth', { rpcUrl: 'http://127.0.0.1:9' });
  assert.match(report.warnings.find(item => item.startsWith('Safe state unavailable')), /^Safe state unavailable: API Safe's transaction service is at its request limit\. .* in 7 seconds; RPC \S/);
}));

test('a limited Safe queue is explained in its warning', () => withFetch(async () => limited({ 'retry-after': '7' }), { SAFE_API_KEY: 'limit-queue-key', ETHERSCAN_API_KEY: '' }, async () => {
  const queue = await resolve(tx.safe, 'eth', { scope: 'pending', fetchState: false });
  const text = queue.warnings.join(' ');
  assert.match(text, /Safe's transaction service is at its request limit/);
  assert.doesNotMatch(text, /Safe API 429/);
}));

test('failures that are not limits keep their original text', () => {
  assert.equal(explainFailure('Safe API 500: request failed'), 'Safe API 500: request failed');
  assert.match(explainFailure('Safe API rate limit or quota is cooling down; retry after the limit resets'), /at its request limit\. That limit is set by Safe, not by Safe Tx Lens\.$/);
});

test('the summary line separates a provider at its limit from one that failed', async () => {
  const source = await readFile(new URL('../web/app.js', import.meta.url), 'utf8');
  const headline = vm.runInNewContext(`${source.match(/function evidenceHeadline[\s\S]*?\n\}/)[0]}; evidenceHeadline`);
  assert.equal(headline({ sourceEvidence: [{ outcome: 'rate_limited', label: 'Sourcify' }, { outcome: 'error', label: 'Blockscout' }] }), 'Sourcify at its request limit, so not checked there; Blockscout unavailable');
});

test('the usage page lists each day, marks limited providers and names the limit that fired', async () => {
  const source = await readFile(new URL('../web/usage.js', import.meta.url), 'utf8');
  const make = tag => ({ tag, textContent: '', hidden: true, children: [], append(...items) { this.children.push(...items); } });
  const elements = { 'usage-days': make('tbody'), 'usage-table': make('div'), 'usage-state': make('p') };
  const run = async reply => {
    vm.runInNewContext(source, { document: { getElementById: id => elements[id], createElement: make }, Intl, fetch: async path => { assert.equal(path, '/api/usage/daily'); return reply; } });
    await new Promise(done => setImmediate(done));
  };
  await run({ ok: true, json: async () => ({ retentionDays: 90, days: [{ date: '2027-01-02', counts: { web: 3, mcp: 1, failed: 1, 'sourcify.calls': 12, 'sourcify.limited': 2, 'limit.ip_daily': 4 } }] }) });
  assert.deepEqual(elements['usage-days'].children[0].children.map(cell => cell.textContent), ['2027-01-02', '3', '1', '1', '0', '0', '12 (2 limited)', '0', '0', 'Daily limit per IP: 4']);
  assert.equal(elements['usage-table'].hidden, false);
  await run({ ok: true, json: async () => ({ retentionDays: 90, days: [] }) });
  assert.match(elements['usage-state'].textContent, /No activity recorded yet/);
  await run({ ok: false });
  assert.match(elements['usage-state'].textContent, /could not be loaded/);
});

test('the privacy text and the MCP guide describe the daily totals', async () => {
  const html = await readFile(new URL('../web/index.html', import.meta.url), 'utf8');
  assert.match(html, /Daily totals kept for 90 days/);
  assert.match(html, /href="\/usage"/);
  assert.match(await readFile(new URL('../docs/MCP.md', import.meta.url), 'utf8'), /daily totals kept for 90 days/);
});
