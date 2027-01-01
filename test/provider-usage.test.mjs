import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { subscribe, unsubscribe } from 'node:diagnostics_channel';
import { PROVIDER_CHANNEL, providerFetch, providerOf } from '../src/provider-usage.mjs';
import { dailyUsage } from '../src/daily-usage.mjs';
import { lookupContractSource } from '../src/abi-sources.mjs';
import { findIndexedExecution } from '../src/execution-index.mjs';
import { safeGet } from '../src/safe-api.mjs';
import { serve } from '../src/server.mjs';

const origin = 'https://lens.example.org';
const plan = { chainId: '1', meta: {}, transactions: [{ to: '0x1111111111111111111111111111111111111111', value: '0', data: '0x' }] };
const address = '0x4444444444444444444444444444444444444444';
const limited = () => new Response('', { status: 429, headers: { 'retry-after': '0' } });
const json = value => new Response(JSON.stringify(value), { status: 200 });

async function recorded(work) {
  const events = [];
  const listener = ({ provider, event }) => events.push(`${provider}.${event}`);
  subscribe(PROVIDER_CHANNEL, listener);
  try { await work(); } finally { unsubscribe(PROVIDER_CHANNEL, listener); }
  return events;
}

async function withDirectory(work) {
  const directory = await mkdtemp(join(tmpdir(), 'safe-daily-'));
  try { await work(directory); } finally { await rm(directory, { recursive: true, force: true }); }
}

test('a provider is named from its host, and any other host is counted as other', () => {
  assert.equal(providerOf('https://api.safe.global/tx-service/eth'), 'safe');
  assert.equal(providerOf('https://safe-client.safe.global/v1/chains/1'), 'safe');
  assert.equal(providerOf('https://api.etherscan.io/v2/api?apikey=secret'), 'etherscan');
  assert.equal(providerOf('https://sourcify.dev/server/v2/contract/1/0x'), 'sourcify');
  assert.equal(providerOf('https://api.4byte.sourcify.dev/signature-database'), 'sourcify');
  assert.equal(providerOf('https://api.tenderly.co/api/v1'), 'tenderly');
  assert.equal(providerOf('https://sourcify.dev.evil.example/'), 'other');
});

test('a provider event carries the provider name and nothing from the request', async () => {
  const messages = [];
  const listener = message => messages.push(message);
  subscribe(PROVIDER_CHANNEL, listener);
  try { await providerFetch(async () => limited(), `https://api.etherscan.io/v2/api?address=${address}&apikey=secret`); }
  finally { unsubscribe(PROVIDER_CHANNEL, listener); }
  assert.deepEqual(messages, [{ provider: 'etherscan', event: 'calls' }, { provider: 'etherscan', event: 'limited' }]);
});

test('source lookups count every request, including the retry and limits Etherscan reports with HTTP 200', async () => {
  const request = async url => String(url).includes('sourcify.dev') ? limited() : json({ status: '0', message: 'NOTOK', result: 'Max calls per sec rate limit reached (5/sec)' });
  const events = await recorded(() => lookupContractSource('eth', address, { request, credentialsReader: async () => ({ ETHERSCAN_API_KEY: 'k' }), useCache: false, sourcifyImport: false }));
  assert.deepEqual(events, ['sourcify.calls', 'sourcify.limited', 'sourcify.calls', 'sourcify.limited', 'etherscan.calls', 'etherscan.limited']);
});

test('Safe and the Etherscan event index are counted too', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () => json({ ok: true });
  try { assert.deepEqual(await recorded(() => safeGet('eth', '/about/', 'daily-usage-key')), ['safe.calls']); }
  finally { globalThis.fetch = original; }
  const fetchImpl = async () => json({ status: '0', message: 'NOTOK', result: 'Max daily rate limit reached' });
  const events = await recorded(() => assert.rejects(findIndexedExecution(`0x${'dd'.repeat(32)}`, 'eth', { apiKey: 'k', fetchImpl })));
  assert.deepEqual(events, ['etherscan.calls', 'etherscan.limited']);
});

test('daily totals are kept per UTC day, survive a restart and ignore unknown names', () => withDirectory(async directory => {
  const file = join(directory, 'daily.json');
  let now = Date.parse('2027-01-02T23:59:00Z');
  const usage = dailyUsage({ file, now: () => now });
  usage.count('web'); usage.count('safe.calls'); usage.count('safe.calls'); usage.count('203.0.113.9'); usage.count('__proto__');
  now = Date.parse('2027-01-03T00:01:00Z');
  usage.count('mcp'); usage.count('limit.ip_daily');
  usage.close();
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), { '2027-01-02': { web: 1, 'safe.calls': 2 }, '2027-01-03': { mcp: 1, 'limit.ip_daily': 1 } });
  const reopened = dailyUsage({ file, now: () => now });
  assert.deepEqual(reopened.snapshot(), { retentionDays: 90, days: [
    { date: '2027-01-03', counts: { mcp: 1, 'limit.ip_daily': 1 } }, { date: '2027-01-02', counts: { web: 1, 'safe.calls': 2 } }] });
  reopened.close();
}));

test('days older than 90 days are deleted from disk and never shown', () => withDirectory(async directory => {
  const file = join(directory, 'daily.json');
  await writeFile(file, JSON.stringify({ '2026-10-04': { web: 7 }, '2026-10-05': { web: 8 } }));
  const usage = dailyUsage({ file, now: () => Date.parse('2027-01-02T12:00:00Z') });
  assert.deepEqual(usage.snapshot().days.map(day => day.date), ['2026-10-05']);
  usage.count('web'); usage.close();
  assert.deepEqual(Object.keys(JSON.parse(await readFile(file, 'utf8'))), ['2026-10-05', '2027-01-02']);
}));

test('a damaged daily file is left alone instead of being replaced by zeros', () => withDirectory(async directory => {
  const file = join(directory, 'daily.json');
  for (const damaged of ['{', '[]', '{"2027-01-02":{"web":-1}}', '{"2027-01-02":{"203.0.113.9":1}}', '{"yesterday":{"web":1}}']) {
    await writeFile(file, damaged);
    const usage = dailyUsage({ file });
    assert.equal(usage.available, false, damaged);
    usage.count('web'); usage.close();
    assert.equal(await readFile(file, 'utf8'), damaged);
  }
}));

test('the service reports reviews, failures, provider use and the limit that fired, without identifying anyone', () => withDirectory(async directory => {
  let fail = false;
  const inspectionResolver = async () => {
    await providerFetch(async () => limited(), 'https://sourcify.dev/server/v2/contract/1/0x');
    if (fail) throw new Error('Safe API 429: authenticated quota or rate limit reached; retry after 5 seconds');
    return { kind: 'builder' };
  };
  const server = await serve({ port: 0, publicOrigin: origin, communityMode: true, communityQuotaFile: join(directory, 'quota.json'), communityClientDailyRequests: 2, inspectionResolver, incidentReporter: () => {}, credentialReader: async () => ({ SAFE_API_KEY: 'test-key' }) });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, data, ip) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', origin, 'x-client-ip': ip }, body: JSON.stringify(data) });
  const mcp = ip => post('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'inspect_json', arguments: { transaction: plan, network: 'eth' } } }, ip);
  try {
    assert.equal((await post('/api/inspect', { input: plan, network: 'eth' }, '203.0.113.10')).status, 200);
    assert.equal((await mcp('203.0.113.11')).status, 200);
    fail = true;
    assert.equal((await post('/api/inspect', { input: plan, network: 'eth' }, '203.0.113.10')).status, 503);
    const failedTool = await (await mcp('203.0.113.11')).text();
    assert.match(failedTool, /"isError":true/);
    assert.match(failedTool, /Safe's transaction service is at its request limit/);
    assert.equal((await post('/api/inspect', { input: plan, network: 'eth' }, '203.0.113.10')).status, 429);
    const response = await fetch(`${base}/api/usage/daily`);
    assert.equal(response.status, 200);
    const { days } = await response.json();
    assert.equal(days.length, 1);
    assert.deepEqual(days[0].counts, { 'sourcify.calls': 4, 'sourcify.limited': 4, web: 1, mcp: 1, failed: 2, 'limit.ip_daily': 1 });
    const page = await fetch(`${base}/usage`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /<script src="\/web\/usage\.js" defer><\/script>/);
    assert.match((await fetch(`${base}/web/usage.js`)).headers.get('content-type'), /javascript/);
  } finally { await new Promise(resolve => server.close(resolve)); }
  assert.doesNotMatch(await readFile(join(directory, 'usage-daily.json'), 'utf8'), /203\.0\.113|0x1111/);
}));

test('a local instance has no daily usage page', async () => {
  const server = await serve({ port: 0, incidentReporter: () => {}, credentialReader: async () => ({}) });
  try {
    for (const path of ['/usage', '/api/usage/daily']) assert.equal((await fetch(`http://127.0.0.1:${server.address().port}${path}`)).status, 404, path);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
