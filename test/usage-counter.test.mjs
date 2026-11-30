import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { usageCounter } from '../src/usage-counter.mjs';
import { serve } from '../src/server.mjs';

const origin = 'https://lens.example.org';
const plan = { chainId: '1', meta: {}, transactions: [{ to: '0x1111111111111111111111111111111111111111', value: '0', data: '0x' }] };

test('usage totals persist as three whole numbers and a start date, nothing else', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'safe-usage-'));
  const file = join(directory, 'usage.json');
  try {
    const counter = usageCounter({ file, now: () => Date.parse('2026-11-28T10:00:00Z') });
    counter.count('pageLoads'); counter.count('pageLoads'); counter.count('reviews'); counter.count('mcpReviews'); counter.count('ip');
    counter.close();
    const stored = JSON.parse(await readFile(file, 'utf8'));
    assert.deepEqual(stored, { since: '2026-11-28', pageLoads: 2, reviews: 1, mcpReviews: 1 });
    const reopened = usageCounter({ file });
    assert.deepEqual(reopened.snapshot(), { since: '2026-11-28', pageLoads: 2, reviews: 2, mcpReviews: 1 });
    reopened.close();
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('a damaged totals file disables counting instead of resetting the published numbers', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'safe-usage-bad-'));
  const file = join(directory, 'usage.json');
  try {
    await writeFile(file, '{"since":"2026-11-28","pageLoads":-1}');
    const counter = usageCounter({ file });
    assert.equal(counter.available, false);
    counter.count('pageLoads'); counter.close();
    assert.equal(await readFile(file, 'utf8'), '{"since":"2026-11-28","pageLoads":-1}');
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('the community service publishes running totals of page loads and completed reviews', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'safe-usage-server-'));
  const server = await serve({ port: 0, publicOrigin: origin, communityMode: true, communityQuotaFile: join(directory, 'quota.json'), credentialReader: async () => ({ SAFE_API_KEY: 'test-key' }) });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, data, ip) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', origin, 'x-client-ip': ip }, body: JSON.stringify(data) });
  try {
    await (await fetch(`${base}/`)).text();
    await (await fetch(`${base}/?hash=0xabc`)).text();
    // A monitor's HEAD check is answered but is not a visit.
    assert.equal((await fetch(`${base}/`, { method: 'HEAD' })).status, 200);
    assert.equal((await post('/api/inspect', { input: plan, network: 'eth' }, '203.0.113.10')).status, 200);
    assert.equal((await post('/api/inspect', { input: 'not a transaction', network: 'eth' }, '203.0.113.11')).status >= 400, true);
    assert.equal((await post('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }, '203.0.113.12')).status, 200);
    assert.equal((await post('/mcp', { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'inspect_json', arguments: { transaction: plan, network: 'eth' } } }, '203.0.113.13')).status, 200);
    const response = await fetch(`${base}/api/usage`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const usage = await response.json();
    assert.deepEqual(Object.keys(usage).sort(), ['mcpReviews', 'pageLoads', 'reviews', 'since']);
    assert.equal(usage.pageLoads, 2);
    assert.equal(usage.reviews, 2);
    assert.equal(usage.mcpReviews, 1);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
  try {
    const stored = await readFile(join(directory, 'usage-counters.json'), 'utf8');
    assert.doesNotMatch(stored, /203\.0\.113|0x1111|0xabc/);
    assert.deepEqual(Object.keys(JSON.parse(stored)).sort(), ['mcpReviews', 'pageLoads', 'reviews', 'since']);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('a local instance does not publish usage totals', async () => {
  const server = await serve({ port: 0, credentialReader: async () => ({}) });
  try {
    assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/api/usage`)).status, 404);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('the page explains the totals and keeps them hidden until the service publishes them', async () => {
  const html = await readFile(new URL('../web/index.html', import.meta.url), 'utf8');
  assert.match(html, /<p class="lp-hero-note lp-usage-note" id="usage-hero" hidden><\/p>/);
  assert.match(html, /<div class="usage-figures" id="usage-figures" hidden>/);
  assert.match(html, /Nothing that identifies a visitor or what they reviewed/);
  const app = await readFile(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.match(app, /fetch\('\/api\/usage'\)/);
});
