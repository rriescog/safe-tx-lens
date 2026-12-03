import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve as pathResolve } from 'node:path';
import vm from 'node:vm';
import { Interface } from 'ethers';
import { analyze } from '../src/analyze.mjs';
import { analyzeBuilderExport } from '../src/builder.mjs';

const sourcePath = pathResolve('web/app.js');
const source = await readFile(sourcePath, 'utf8');

test('recommended projects appear only in the dark footer', async () => {
  const html = await readFile(pathResolve('web/index.html'), 'utf8');
  const css = await readFile(pathResolve('web/style.css'), 'utf8');
  const [main, footer] = html.split('</main>');
  assert.doesNotMatch(main, /pcaversaccio|external-panel|independent-checks/);
  assert.match(footer, /<footer class="lp-site-footer lp">/);
  assert.match(footer, /Other recommended projects/);
  assert.match(footer, /github\.com\/pcaversaccio\/safe-tx-hashes-util/);
  for (const skin of ['retro', 'modern']) assert.match(await readFile(pathResolve(`web/skins/${skin}.css`), 'utf8'), /footer\.lp\{[^}]*(background|border-top)/, skin);
  assert.match(main, /Free independent tx review/);
  assert.match(main, /Before signing · while queued · after execution/);
  assert.match(main, /Ask about sponsorship on X/);
  assert.match(main, /Help keep reviews free/);
  assert.match(main, /hosting, bandwidth, monitoring/);
  assert.match(main, /tier-diamond[\s\S]*tier-gold[\s\S]*tier-silver[\s\S]*tier-bronze/);
  assert.match(main, /Infrastructure support also counts/);
  assert.match(main, /data-network="sep"/);
  assert.match(main, /data-network="amoy"/);
  assert.match(main, /data-network="imx"/);
  assert.match(main, /Polygon Amoy · onchain and JSON only/);
  assert.match(main, /Choose JSON file/);
  assert.match(main, /drag and drop one JSON file/);
  assert.match(footer, /All rights reserved except as granted under the MIT License/);
  assert.match(main, /deploy your own instance/);
  assert.match(main, /report it on GitHub/);
  assert.match(html, /\/web\/vendor\/cytoscape\.min\.js/);
  assert.match(footer, /Sponsor inquiries on X/);
  assert.match(footer, /href="https:\/\/github\.com\/rriescog\/safe-tx-lens\/blob\/main\/docs\/MCP\.md"[^>]*>Use the MCP server/);
  assert.match(main, /github\.com\/rriescog\/safe-tx-lens/);
  assert.doesNotMatch(html, /github\.com\/web3security\/safe-tx-lens/);
  assert.doesNotMatch(main, /Safe queue \+ history|RPC available/);
  assert.match(main, /Amoy and Immutable zkEVM currently need an execution hash or supplied JSON/);
});

test('How it works distinguishes independent calculation from Safe-supplied transaction fields', async () => {
  const html = await readFile(pathResolve('web/index.html'), 'utf8');
  assert.match(html, /id="how-it-works"/);
  for (const mode of ['safe-hash', 'execution-hash', 'safe-address', 'transaction-json']) {
    assert.match(html, new RegExp(`id="how-mode-${mode}"`));
    assert.match(html, new RegExp(`id="how-route-${mode}"`));
  }
  assert.match(html, /EIP-712/);
  assert.match(html, /without calling Safe Transaction Service/);
  assert.match(html, /matching hash proves consistency, not that Safe supplied truthful fields/i);
  assert.match(html, /compare.*signing device/i);
  assert.match(html, /pending.*proposal source/i);
  assert.match(html, /RPC.*execution.*calldata/i);
});

test('the inspection form and live example precede the detailed process map', async () => {
  const html = await readFile(pathResolve('web/index.html'), 'utf8');
  assert.ok(html.indexOf('id="try-example"') < html.indexOf('id="inspect-form"'));
  assert.ok(html.indexOf('id="inspect-form"') < html.indexOf('id="how-it-works"'));
  assert.ok(html.indexOf('id="how-it-works"') < html.indexOf('id="examples"'));
  assert.match(html, /href="#inspect-form"[^>]*>Start a review/);
  assert.match(html, /Independent project; not affiliated with Safe or the Safe Ecosystem Foundation/);
  assert.match(html, /not affiliated with or endorsed by Safe or the Safe Ecosystem Foundation/);
  assert.doesNotMatch(html.match(/<div class="lp-cta-row lp-intro-actions">[\s\S]*?<\/div>/)?.[0] ?? '', /Safe Ecosystem Foundation|nonce 60|Example source/);
});

test('How it works switches its route when the user chooses another input', () => {
  const page = ui();
  page.elements.get('how-mode-execution-hash').on_click();
  assert.equal(page.elements.get('how-route-execution-hash').hidden, false);
  assert.equal(page.elements.get('how-route-safe-hash').hidden, true);
  assert.equal(page.elements.get('how-mode-execution-hash').attributes['aria-pressed'], 'true');
  page.elements.get('how-mode-transaction-json').on_click();
  assert.equal(page.elements.get('how-route-transaction-json').hidden, false);
  assert.equal(page.elements.get('how-route-execution-hash').hidden, true);
  page.elements.get('input-mode').value = 'url';
  page.elements.get('input-mode').on_change();
  assert.equal(page.elements.get('how-route-safe-address').hidden, false);
  assert.equal(page.elements.get('how-mode-safe-address').attributes['aria-pressed'], 'true');
});

test('home and every network example remain reachable from a result', async () => {
  const html = await readFile(pathResolve('web/index.html'), 'utf8');
  assert.match(html, /<a class="lp-brand" href="\/" aria-label="Safe Tx Lens home">/);
  const nav = html.match(/<nav class="lp-primary-nav"[\s\S]*?<\/nav>/)?.[0] ?? '';
  for (const target of ['#inspect-form', '#how-it-works', '#examples', '#community-support']) assert.match(nav, new RegExp(`href="${target}"`));
  assert.match(html, /<section id="examples" class="example-browser"/);
  const catalog = {
    networks: [
      { network: 'eth', examples: [
        { label: 'First call', nonce: 1, hash: `0x${'1'.repeat(64)}` },
        { label: 'Second call', nonce: 2, hash: `0x${'2'.repeat(64)}` },
      ] },
      { network: 'amoy', examples: [] },
    ],
  };
  const page = ui({ exampleCatalog: catalog });
  await new Promise(resolve => setImmediate(resolve));
  const cards = page.elements.get('example-catalog').children;
  assert.equal(cards.length, 2);
  assert.equal(cards[0].children.filter(child => child.tag === 'button').length, 2);
  assert.match(cards[1].children[1].textContent, /No public transaction example yet/);
  cards[0].children[2].on_click();
  assert.equal(page.elements.get('input').value, catalog.networks[0].examples[1].hash);
  assert.equal(page.elements.get('network').value, 'eth');
  cards[1].children[2].on_click();
  assert.equal(page.elements.get('network').value, 'amoy');
});

test('the published Amoy execution example opens with its network selected', async () => {
  const catalog = JSON.parse(await readFile(pathResolve('web/network-examples.json'), 'utf8'));
  const amoy = catalog.networks.find(row => row.network === 'amoy');
  assert.equal(amoy.examples[0].kind, 'execution');
  const page = ui({ exampleCatalog: catalog });
  await new Promise(resolve => setImmediate(resolve));
  const card = page.elements.get('example-catalog').children[catalog.networks.indexOf(amoy)];
  card.children.find(child => child.tag === 'button').on_click();
  assert.equal(page.elements.get('input').value, amoy.examples[0].hash);
  assert.equal(page.elements.get('network').value, 'amoy');
});

test('network badges describe only the checks performed by the probe', () => {
  const page = ui();
  const full = page.evaluate("networkCoverageText({ pending: 'available', history: 'available', rpc: 'available', indexing: 'available' })");
  assert.equal(full, 'Safe list endpoints responded · RPC chain ID matched');
  assert.doesNotMatch(full, /queue \+ history|RPC available/);
  const limited = page.evaluate("networkCoverageText({ pending: 'not_available', history: 'not_available', rpc: 'available', indexing: 'not_available' })");
  assert.equal(limited, 'Safe queue/history unavailable via configured API · RPC chain ID matched');
  const lagging = page.evaluate("networkCoverageText({ pending: 'available', history: 'available', rpc: 'timeout', indexing: 'indexer_lagging' })");
  assert.match(lagging, /RPC chain ID not confirmed · Indexer behind/);
});

test('call graph builds a Safe root and call edges while the text path stays available', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const review = await analyze(tx, 'eth', { fetchState: false });
  review.call.children = [{ ...review.call, to: tx.safe, operation: 1, children: [] }];
  page.context.sample = review;
  const graph = page.evaluate('graphElements(sample)');
  assert.equal(graph.elements.length, 5);
  assert.equal(graph.elements[0].data.id, 'safe');
  assert.equal(graph.elements[2].data.source, 'safe');
  assert.equal(graph.elements[4].data.source, '1');
  assert.equal(graph.elements[3].data.kind, 'delegatecall');
  const reportHtmlValue = page.evaluate('reportHtml(sample)');
  assert.match(reportHtmlValue, /Explore this call tree as an interactive graph/);
  assert.ok(reportHtmlValue.indexOf('class="flow-map"') < reportHtmlValue.indexOf('class="graph-extra"'));
});

test('queue separates stale unexecuted records from the current nonce', async () => {
  const page = ui();
  const base = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', value: '0', data: '0x', operation: 0 };
  const old = await analyze({ ...base, nonce: '7' }, 'eth', { fetchState: false });
  const current = await analyze({ ...base, nonce: '8' }, 'eth', { fetchState: false });
  page.context.sample = { kind: 'queue', scope: 'pending', safe: base.safe, network: 'eth', source: 'safe_api', availability: 'available', safeState: { nonce: '8', threshold: 2 }, reports: [old, current] };
  const html = page.evaluate('queueHtml(sample)');
  assert.match(html, /1 at or above reported Safe nonce 8 · 1 obsolete in this page/);
  assert.match(html, /1 obsolete proposals in this page · nonce below 8/);
  assert.match(html, /Unexecuted · obsolete nonce/);
  assert.match(html, /Pending · not executed/);
  assert.match(html, /data-index="0"/);
  assert.match(html, /data-index="1"/);
  assert.match(html, /potential impact if executed, not whether a proposal is malicious/);
});

test('a queue row sums up a large batch instead of listing every call', async () => {
  const page = ui();
  const batch = new Interface(['function multicall(bytes[] data)', 'function execute(address target, bytes data)', 'function transfer(address to, uint256 amount)']);
  const inner = '0x3333333333333333333333333333333333333333';
  const unknown = selector => batch.encodeFunctionData('execute', [inner, `${selector}${'00'.repeat(32)}`]);
  const named = batch.encodeFunctionData('execute', [inner, batch.encodeFunctionData('transfer', [inner, 5n])]);
  const data = batch.encodeFunctionData('multicall', [[...Array(16).fill(unknown('0xc7e6d61c')), ...Array(9).fill(unknown('0x9210db2c')), named, named]]);
  const report = await analyze({ safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', value: '0', data, operation: 0, nonce: '14' }, 'eth', { fetchState: false });
  page.context.sample = { kind: 'queue', scope: 'pending', safe: report.transaction.safe, network: 'eth', source: 'safe_api', availability: 'available', safeState: { nonce: '14', threshold: 5 }, reports: [report] };
  const html = page.evaluate('queueHtml(sample)');
  assert.match(html, /multicall with 27 calls: 2 × transfer\(/);
  assert.match(html, /25 calls not named in this preview, open it to decode them/);
  assert.doesNotMatch(html, /Unknown call/);
  const allUnknown = await analyze({ ...report.transaction, data: batch.encodeFunctionData('multicall', [Array(29).fill(unknown('0x9210db2c'))]) }, 'eth', { fetchState: false });
  page.context.sample = { ...page.context.sample, reports: [allUnknown] };
  assert.match(page.evaluate('queueHtml(sample)'), /multicall with 29 calls, not named in this preview, open it to decode them ·/);
});

test('an official Safe MultiSend batch is shown as routine, any other delegatecall as a danger', () => {
  const page = ui();
  const call = { method: 'multiSend(bytes)', selector: '0x8d80ff0a', to: '0xA238CBeb142c10Ef7Ad8442C6D1f9E89e07e7761', value: '0', data: '0x8d80ff0a', operation: 1, args: [], children: [] };
  page.context.sample = { ...call, library: { name: 'MultiSend', version: '1.3.0', status: 'code_match' } };
  assert.match(page.evaluate('callHtml(sample)'), /<span class="pill info">Official Safe MultiSend 1\.3\.0<\/span>/);
  assert.doesNotMatch(page.evaluate('callHtml(sample)'), /DELEGATECALL/);
  for (const library of [undefined, { name: 'MultiSend', version: '1.3.0', status: 'address_match' }, { name: 'MultiSend', version: '1.3.0', status: 'code_mismatch' }]) {
    page.context.sample = { ...call, library };
    assert.match(page.evaluate('callHtml(sample)'), /<span class="pill delegatecall">DELEGATECALL<\/span>/);
  }
});

test('an undeployed Safe URL shows a chain-specific explanation', () => {
  const page = ui();
  page.context.sample = { kind: 'queue', scope: 'pending', safe: '0x1111111111111111111111111111111111111111', network: 'kat', source: 'unavailable', availability: 'absent', reports: [], warnings: ['No contract is deployed on kat'] };
  const html = page.evaluate('queueHtml(sample)');
  assert.match(html, /No Safe contract on kat/);
  assert.match(html, /will not silently switch chains/);
  assert.doesNotMatch(html, /Queue source unavailable/);
});

test('unsigned 1/1 Safe records are visibly distinguished from approved proposals', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: 0, value: '0', data: '0x', operation: 0 };
  const report = await analyze(tx, 'eth', { fetchState: false, verifyTargets: false });
  report.evidence = { source: 'safe_api_untrusted', retrievedAt: 'now' };
  const queue = { kind: 'queue', scope: 'pending', source: 'safe_api_untrusted', network: 'eth', safe: tx.safe, reports: [report], warnings: ['Unsigned 1/1 record'] };
  page.context.sample = queue;
  assert.match(page.evaluate('queueHtml(sample)'), /Unsigned record/);
  assert.match(page.evaluate('queueHtml(sample)'), /Unsigned 1\/1 record/);
  page.context.sample = report;
  assert.match(page.evaluate('verificationHtml(sample)'), /unsigned, untrusted record/);
  assert.match(page.evaluate('reportHtml(sample)'), /Fetched live from Safe Transaction Service \(unsigned record\)/);
  assert.match(page.evaluate('reportHtml(sample)'), /Unsigned record/);
});

test('lifecycle status separates Safe success, Safe failure, unknown outcome and unexecuted data', async () => {
  const page = ui();
  const base = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: 1, value: '0', data: '0x', operation: 0 };
  const report = await analyze(base, 'eth', { fetchState: false });
  page.context.sample = { ...report, evidence: { source: 'safe_api' } };
  assert.equal(page.evaluate('lifecycleStatus(sample).label'), 'Pending · not executed');
  assert.match(page.evaluate('reportHtml(sample)'), /Pending · not executed/);
  page.context.sample = { ...report, evidence: { source: 'onchain_execution' }, transaction: { ...report.transaction, isExecuted: true, isSuccessful: true } };
  assert.equal(page.evaluate('lifecycleStatus(sample).label'), 'Executed successfully');
  assert.match(page.evaluate('lifecycleStatus(sample).detail'), /Safe ExecutionSuccess event/);
  page.context.sample.transaction.isSuccessful = false;
  assert.equal(page.evaluate('lifecycleStatus(sample).label'), 'Executed · Safe call failed');
  assert.match(page.evaluate('reportHtml(sample)'), /Executed · Safe call failed/);
  assert.match(page.evaluate('lifecycleStatus(sample).detail'), /outer Ethereum transaction may still have succeeded/);
  page.context.sample.transaction.isSuccessful = null;
  assert.equal(page.evaluate('lifecycleStatus(sample).label'), 'Executed · outcome unknown');
  assert.doesNotMatch(page.evaluate('reportHtml(sample)'), /Executed · Safe call failed/);
  page.context.sample = report;
  assert.equal(page.evaluate('lifecycleStatus(sample).label'), 'Execution not established');
});

function ui({ publicMode = false, search = '', hostname = '127.0.0.1', installed = null, exampleCatalog = null } = {}) {
  const elements = new Map();
  const selectors = new Map();
  const make = () => ({ value: '', textContent: '', innerHTML: '', checked: false, disabled: false, dataset: {}, attributes: {}, children: [], classList: { add() {}, remove() {} }, addEventListener(name, handler) { this[`on_${name}`] = handler; }, setAttribute(name, value) { this.attributes[name] = value; }, append(...nodes) { this.children.push(...nodes); }, scrollIntoView() {}, querySelector() { return make(); }, querySelectorAll() { return []; }, insertAdjacentHTML(_position, value) { this.innerHTML += value; }, focus() { this.focused = true; } });
  const document = { body: make(), createElement(tag) { return { ...make(), tag }; }, getElementById(id) { if (!elements.has(id)) elements.set(id, make()); return elements.get(id); }, querySelector(selector) { if (!selectors.has(selector)) selectors.set(selector, make()); return selectors.get(selector); }, querySelectorAll() { return []; } };
  if (exampleCatalog) { const select = make(); select.options = exampleCatalog.networks.map(row => ({ value: row.network })); elements.set('network', select); }
  document.body.dataset.publicMode = String(publicMode);
  const browser = installed === null ? {} : {
    navigator: { standalone: false },
    window: {
      location: { reload() { this.reloaded = true; } },
      matchMedia: () => ({ matches: installed, addEventListener() {} }),
      addEventListener() {},
    },
  };
  const context = vm.createContext({ document, URL, TextEncoder, location: { search, hostname }, setInterval: () => 1, clearInterval: () => {}, console, fetch: async path => { if (path === '/api/network-examples' && exampleCatalog) return { ok: true, json: async () => exampleCatalog }; throw new Error('Unexpected network call'); }, ...browser });
  vm.runInContext(source, context, { filename: sourcePath });
  return { context, elements, selectors, document, evaluate: expression => vm.runInContext(expression, context) };
}

test('installed app shows a refresh button that reloads the page', async () => {
  const html = await readFile(pathResolve('web/index.html'), 'utf8');
  assert.match(html, /id="refresh-app"[^>]*hidden[^>]*>↻ Refresh<\/button>/);
  const installed = ui({ installed: true });
  assert.equal(installed.elements.get('refresh-app').hidden, false);
  assert.equal(installed.elements.get('install-app').hidden, true);
  installed.elements.get('refresh-app').on_click();
  assert.equal(installed.context.window.location.reloaded, true);
  const browserTab = ui({ installed: false });
  assert.equal(browserTab.elements.get('refresh-app').hidden, true);
});

test('web renderer escapes untrusted calldata and addresses', () => {
  const page = ui();
  assert.equal(page.evaluate('esc(`<script>"&`)'), '&lt;script&gt;&quot;&amp;');
  assert.match(page.evaluate('callHtml({to:"<img>",value:"0",operation:0,data:"0x",children:[]})'), /&lt;img&gt;/);
  assert.doesNotMatch(page.evaluate('callHtml({to:"<img>",value:"0",operation:0,data:"0x",children:[]})'), /<img>/);
});

test('4byte candidate appears as a tentative decode in the call tree', () => {
  const page = ui();
  const node = { to: '0x2222222222222222222222222222222222222222', value: '0', operation: 0, data: '0x12345678', selector: '0x12345678', method: 'setDelay(uint256)', args: [{ name: 'arg0', value: '60' }], decodeBasis: 'selector_candidate', children: [], stage: 'schedule' };
  page.context.sample = node;
  const html = page.evaluate('callHtml(sample)');
  assert.match(html, /Candidate signature/);
  assert.match(html, /not verified against the called contract/);
  assert.match(page.evaluate('flowHtml(sample, "1", new Map())'), /Possible function name/);
});

test('4byte fallback names its actual signature source in technical evidence', () => {
  const page = ui();
  page.context.sample = { to: '0x2222222222222222222222222222222222222222', value: '0', operation: 0, data: '0x12345678', selector: '0x12345678', method: 'foo(uint256)', args: [{ name: 'arg0', value: '1' }], decodeBasis: 'selector_candidate', decodeCandidateSource: '4byte.directory', children: [] };
  const html = page.evaluate('callHtml(sample)');
  assert.match(html, /Candidate signature from 4byte\.directory/);
  assert.match(html, /not verified against the called contract/);
});

test('call tree leads with the decoded function and arguments, not a hand-written interpretation', () => {
  const page = ui();
  const node = { to: '0x2222222222222222222222222222222222222222', value: '0', operation: 0, data: '0x12345678', selector: '0x12345678', method: 'forceUnstake(uint256)', args: [{ name: 'validatorId', value: '106' }], decodeBasis: 'known_signature', children: [] };
  page.context.sample = node;
  const html = page.evaluate('flowHtml(sample, "1", new Map([["1", "Force unstake validator #106"]]))');
  assert.match(html, /<strong class="flow-expression">forceUnstake\(validatorId: 106\)<\/strong>/);
  assert.match(html, /Function signature: <code>forceUnstake\(uint256\)<\/code>/);
  assert.match(html, /Likely meaning: Force unstake validator #106/);
  assert.ok(html.indexOf('flow-expression') < html.indexOf('Likely meaning:'));
  assert.match(html, /Function format recognized; contract unchecked/);
  assert.match(html, /A built-in ABI decoded the calldata/);
  assert.match(html, /<span>validatorId<\/span><code>106<\/code>/);
  const generic = { ...node, method: 'setWithdrawalDelay(uint256)', args: [{ name: 'newDelay', value: '7200' }] };
  page.context.sample = generic;
  assert.match(page.evaluate('flowHtml(sample, "1", new Map())'), /setWithdrawalDelay\(newDelay: 7200\)/);
  page.context.sample = { ...node, method: null, args: null };
  assert.match(page.evaluate('flowHtml(sample, "1", new Map())'), /Unknown selector 0x12345678/);
  assert.match(page.evaluate('flowHtml(sample, "1", new Map())'), /Function unknown/);
});

test('a nested governance example renders its ABI call separately from the human summary', async () => {
  const page = ui();
  const transaction = JSON.parse(await readFile(pathResolve('examples/safe-executed.json'), 'utf8'));
  page.context.sample = await analyze(transaction, 'eth', { fetchState: false });
  const html = page.evaluate('reportHtml(sample)');
  assert.match(html, /<strong class="flow-expression">forceUnstake\(validatorId: 106\)<\/strong>/);
  assert.match(html, /Function signature: <code>forceUnstake\(uint256\)<\/code>/);
  assert.match(html, /Likely meaning: Force unstake validator #106/);
  assert.match(html, /Each call shows decoded calldata, its likely meaning, and how its function name was checked/);
  assert.doesNotMatch(html, /forceUnstakeValidator/);
});

test('a nested Safe hash approval shows the linked transaction and separate execution proof', () => {
  const page = ui();
  page.context.approval = { network: 'eth', status: 'rpc_matched', approvedHash: `0x${'a'.repeat(64)}`, onchainApproval: 'observed', transaction: { hash: `0x${'a'.repeat(64)}`, safe: '0x1111111111111111111111111111111111111111', nonce: '244', to: '0x2222222222222222222222222222222222222222', calculatedHash: `0x${'a'.repeat(64)}`, source: 'safe_api' }, rpc: { status: 'pass', blockTag: 100 } };
  const html = page.evaluate('approvedHashHtml(approval, "eth")');
  assert.match(html, /Hash matches recovered fields and RPC contract response/);
  assert.match(html, /nonce 244/);
  assert.match(html, /Matching ApproveHash event observed/);
  assert.match(html, /Review the approved transaction/);
  assert.match(html, /Approving a hash does not execute/);
  page.context.approvalCall = { approval: page.context.approval };
  assert.equal(page.evaluate('callSource(approvalCall).label'), 'Approval event confirmed onchain');
  page.context.approval = { ...page.context.approval, status: 'mismatch', reason: 'different Safe' };
  const mismatch = page.evaluate('approvedHashHtml(approval, "eth")');
  assert.match(mismatch, /Hash mismatch/);
  assert.doesNotMatch(mismatch, /data-approved-hash=/);
});

test('an arbitrary verified ABI function flows through analysis into the UI', async () => {
  const page = ui();
  const safe = '0x1111111111111111111111111111111111111111';
  const target = '0x2222222222222222222222222222222222222222';
  const abi = ['function rotateTreasury(address newTreasury,uint256 epoch,bool freeze)'];
  const data = new Interface(abi).encodeFunctionData('rotateTreasury', [safe, 42, true]);
  const provider = { getNetwork: async () => ({ chainId: 1n }), getCode: async () => '0x60016000', getStorage: async () => '0x' };
  const sourceLookup = async () => ({ runtimeMatch: 'exact_match', runtimeBytecode: { onchainBytecode: '0x60016000' }, abi });
  page.context.sample = await analyze({ safe, to: target, nonce: 1, value: '0', data, operation: 0 }, 'eth', { fetchState: false, verifyTargets: true, targetProvider: provider, sourceLookup });
  const html = page.evaluate('reportHtml(sample)');
  assert.match(html, /rotateTreasury\(newTreasury: 0x11111111…111111, epoch: 42, freeze: true\)/);
  assert.match(html, /<span>newTreasury<\/span><code>&quot;0x1111111111111111111111111111111111111111&quot;<\/code>/);
  assert.match(html, /Function signature: <code>rotateTreasury\(address,uint256,bool\)<\/code>/);
  assert.match(html, /ABI matches checked code/);
  assert.match(html, /ABI evidence: verified bytecode at inspected block/);
});

test('call source labels distinguish historical, current, explorer, proxy and database evidence', () => {
  const page = ui();
  const base = { method: 'foo(uint256)', data: '0x12345678' };
  page.context.sample = base;
  assert.equal(page.evaluate('callSource(sample).label'), 'ABI source unconfirmed');
  for (const [basis, source, expected] of [
    ['verified_abi', 'verified bytecode at inspected block', 'ABI matches checked code'],
    ['verified_abi', 'verified current bytecode (historical code unavailable)', 'ABI matches current code'],
    ['explorer_abi', 'Etherscan ABI', 'Explorer ABI only'],
    ['proxy_candidate_abi', 'verified implementation ABI', 'Proxy route unconfirmed'],
    ['verified_proxy_abi', 'verified proxy delegatecall fallback', 'Proxy route checked at this block'],
    ['selector_candidate', undefined, 'Possible function name'],
  ]) {
    page.context.sample = { ...base, decodeBasis: basis, decodeSource: source };
    assert.equal(page.evaluate('callSource(sample).label'), expected);
  }
  page.context.sample = { ...base, method: null, data: '0x' };
  assert.equal(page.evaluate('callSource(sample).label'), 'No function call');
});

test('bytecode panel distinguishes checked proxy forwarding from an inferred route', () => {
  const page = ui();
  const check = { address: '0x2222222222222222222222222222222222222222', status: 'verified', reason: 'Runtime matched', blockTag: 99, proxy: { standard: 'implementation() fallback', implementation: '0x3333333333333333333333333333333333333333', implementationCode: { status: 'verified' }, forwarding: { status: 'verified_at_block', pattern: 'reviewed delegatecall fallback', source: 'https://repo.sourcify.dev/1/0x2222222222222222222222222222222222222222', blockTag: 99 } } };
  page.context.sample = { targetVerificationAttempted: true, targetChecks: [check], transaction: { isExecuted: true } };
  const checked = page.evaluate('targetChecksHtml(sample)');
  assert.match(checked, /Proxy route checked/);
  assert.match(checked, /reviewed proxy fallback/);
  assert.doesNotMatch(checked, /Check call path/);
  page.context.sample.targetChecks[0].proxy.forwarding = undefined;
  const inferred = page.evaluate('targetChecksHtml(sample)');
  assert.match(inferred, /Check call path/);
  assert.doesNotMatch(inferred, /reviewed proxy fallback/);
});

test('bytecode panel shows an observed executed upgrade without hiding the old ABI', () => {
  const page = ui();
  page.context.sample = { targetVerificationAttempted: true, transaction: { isExecuted: true }, targetChecks: [{
    address: '0x2222222222222222222222222222222222222222', status: 'verified', reason: 'Runtime matched', blockTag: 99,
    proxy: { standard: 'implementation() fallback', implementation: '0x3333333333333333333333333333333333333333', implementationCode: { status: 'verified', abiSelectors: [{ selector: '0x63c7b0f9', present: false }] } },
    plannedImplementation: '0x5555555555555555555555555555555555555555',
    plannedImplementationCode: { status: 'verified', abiSelectors: [{ selector: '0x63c7b0f9', present: true }] },
    plannedImplementationObservation: { status: 'observed_at_execution_block', before: '0x3333333333333333333333333333333333333333', after: '0x5555555555555555555555555555555555555555', blockNumber: 100 },
  }] };
  const html = page.evaluate('targetChecksHtml(sample)');
  assert.match(html, /Upgrade observed in block 100/);
  assert.match(html, /old implementation ABI/);
  assert.match(html, /new verified ABI/);
  assert.match(html, /execution trace/);
});

test('source links reject unsafe schemes in both views', () => {
  const page = ui();
  page.context.sample = { to: '0x2222222222222222222222222222222222222222', value: '0', operation: 0, data: '0x12345678', selector: '0x12345678', method: 'foo(uint256)', args: [{ name: 'arg0', value: '1' }], decodeBasis: 'verified_abi', decodeSource: 'verified bytecode at inspected block', decodeSourceUrl: 'javascript:alert(1)', children: [] };
  assert.doesNotMatch(page.evaluate('flowHtml(sample, "1", new Map())'), /href="javascript:/);
  assert.doesNotMatch(page.evaluate('callHtml(sample)'), /href="javascript:/);
});

test('public UI disables wallet monitoring and labels its owner-key limitations', () => {
  const page = ui({ publicMode: true });
  assert.equal(page.elements.get('network').value, 'eth');
  assert.equal(page.selectors.get('.watch-control').hidden, true);
  assert.match(page.selectors.get('.local-note').textContent, /no owner API keys/);
  assert.equal(page.selectors.get('#network option[value="auto"]').disabled, true);
  page.elements.get('watch').checked = true;
  page.elements.get('watch').on_change();
  assert.equal(page.elements.get('watch').checked, false);
  assert.doesNotMatch(page.evaluate('targetChecksHtml({})'), /id="verify-targets"/);
});

test('monitoring is hidden on a non-loopback hostname even in local mode', () => {
  const page = ui({ hostname: 'example.org' });
  assert.equal(page.selectors.get('.watch-control').hidden, true);
  page.evaluate('watch.checked = true');
  page.elements.get('watch').on_change();
  assert.equal(page.elements.get('watch').checked, false);
});

test('deep link prefills only a valid transaction hash without fetching data', () => {
  const hash = `0x${'a'.repeat(64)}`;
  const page = ui({ search: `?hash=${hash}` });
  assert.equal(page.elements.get('input').value, hash);
  assert.match(page.elements.get('status').textContent, /Select Review transaction/);
  const invalid = ui({ search: '?hash=%3Cscript%3E' });
  assert.equal(invalid.elements.get('input').value, '');
});

test('one-click community rewards example runs the live Ethereum inspection path and RPC checks', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const review = await analyze(tx, 'eth', { fetchState: false });
  review.hash = '0x53de3b97560824bbe774b2290e70bfdc37c5b9c502ac5e62d652e5f24190dc2a';
  review.checks.push({ name: 'Safe contract hash', method: 'onchain_rpc', status: 'pass', detail: review.hash });
  review.targetVerificationAttempted = true;
  review.targetChecks = [{ address: tx.to, status: 'verified', reason: 'matched', blockTag: 'latest' }];
  review.evidence = { source: 'safe_api', requestedHash: '0x53de3b97560824bbe774b2290e70bfdc37c5b9c502ac5e62d652e5f24190dc2a', retrievedAt: 'now' };
  const requests = [];
  page.context.fetch = async (url, options) => { requests.push({ url, options }); return { ok: true, json: async () => review }; };
  await page.elements.get('try-example').on_click();
  assert.equal(page.elements.get('input').value, '0x53de3b97560824bbe774b2290e70bfdc37c5b9c502ac5e62d652e5f24190dc2a');
  assert.equal(page.elements.get('network').value, 'eth');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, '/api/inspect');
  assert.equal(JSON.parse(requests[0].options.body).network, 'eth');
  assert.equal(JSON.parse(requests[0].options.body).verifyTargets, true);
  assert.match(page.elements.get('report').innerHTML, /Safe Transaction Service/);
  assert.match(page.elements.get('report').innerHTML, /About this example/);
  assert.match(page.elements.get('report').innerHTML, /not a partnership or endorsement/);
  assert.match(page.elements.get('report').innerHTML, /forum\.safefoundation\.org/);
  assert.match(page.elements.get('report').innerHTML, /Safe contract calculation by RPC/);
  assert.match(page.elements.get('report').innerHTML, /Verified bytecode/);
  assert.equal(page.elements.get('status').textContent, 'Inspection complete');
});

test('request limits offer donation and sponsorship without claiming a bypass', async () => {
  const page = ui();
  page.elements.get('input').value = `0x${'a'.repeat(64)}`;
  page.context.fetch = async () => ({ ok: false, status: 429, json: async () => ({ error: 'Usage limit reached. Please try again in 60 seconds.', code: 'USAGE_LIMIT' }) });
  await page.evaluate('inspect()');
  const html = page.elements.get('report').innerHTML;
  assert.match(html, /Request limit reached/);
  assert.match(html, /Donations open when a wallet is configured/);
  assert.doesNotMatch(html, /href="#community-support"/);
  assert.match(html, /Sponsor the service/);
  assert.match(html, /do not bypass this limit/);
  assert.match(html, /60 seconds/);

  page.evaluate('donationWalletsAvailable = true');
  await page.evaluate('inspect()');
  assert.match(page.elements.get('report').innerHTML, /href="#community-support">Donate to support capacity/);

  page.context.fetch = async () => ({ ok: false, status: 429, json: async () => ({ error: 'Service is busy', code: 'SERVICE_BUSY' }) });
  await page.evaluate('inspect()');
  assert.doesNotMatch(page.elements.get('report').innerHTML, /Donation options/);
});

test('simulation limit explains the daily cap and leaves inspection available', async () => {
  const page = ui();
  page.elements.get('input').value = `0x${'a'.repeat(64)}`;
  page.context.fetch = async () => ({ ok: false, status: 429, json: async () => ({ error: 'You have used all 3 simulation requests for this IP today. Inspect without simulation or retry tomorrow.', code: 'SIMULATION_LIMIT' }) });
  await page.evaluate('inspect({ simulate: true })');
  const html = page.elements.get('report').innerHTML;
  assert.match(html, /Daily simulation limit reached/);
  assert.match(html, /Inspect without simulation/);
  assert.equal(page.elements.get('status').textContent, 'Daily simulation limit reached');
});

test('a simulation quota error keeps the transaction review on screen', async () => {
  const page = ui();
  page.elements.get('input').value = `0x${'a'.repeat(64)}`;
  page.elements.get('report').innerHTML = '<section>Existing transaction review</section>';
  page.evaluate('activeReportInput = { safeTxHash: "0x' + 'a'.repeat(64) + '" }');
  page.context.fetch = async () => ({ ok: false, status: 429, json: async () => ({ error: 'Daily simulation limit reached. Inspect without simulation.', code: 'SIMULATION_LIMIT', simulationScope: 'daily' }) });
  await page.evaluate('inspect({ simulate: true })');
  const html = page.elements.get('report').innerHTML;
  assert.match(html, /Existing transaction review/);
  assert.match(html, /Daily simulation limit reached/);
});

test('verification panel distinguishes supplied data, a user hash, local calculation, and RPC', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const report = await analyze(tx, 'eth', { fetchState: false });
  report.evidence = { source: 'safe_api', requestedHash: report.hash };
  report.checks[0].status = 'pass';
  report.checks.push({ name: 'Safe contract hash', status: 'pass', detail: report.hash });
  page.context.sample = report;
  const html = page.evaluate('verificationHtml(sample)');
  assert.match(html, /Transaction Service/);
  assert.match(html, /Hash supplied by you/);
  assert.match(html, /Local EIP-712 calculation/);
  assert.match(html, /Safe contract calculation by RPC/);
  assert.match(html, /consistency, not an independent source/);
  assert.match(html, /API confirmations are not independently verified/);
  page.context.sample = { ...report, safeState: { source: 'safe_api' } };
  assert.match(page.evaluate('verificationHtml(sample)'), /does not independently validate every API confirmation/);
  page.context.sample = { ...report, evidence: undefined, checks: [report.checks[0]], safeState: null };
  assert.match(page.evaluate('verificationHtml(sample)'), /No hash was independently supplied/);
  assert.match(page.evaluate('verificationHtml(sample)'), /no usable RPC was available/);
  page.context.sample = { ...report, evidence: { source: 'onchain_execution', executionHash: report.hash }, transaction: { ...report.transaction, safeTxHash: report.hash, isExecuted: true }, checks: [{ name: 'Local EIP-712 hash', status: 'pass', detail: report.hash }, { name: 'Safe contract hash at pre-execution block', status: 'unavailable', detail: 'historical state unavailable' }] };
  assert.match(page.evaluate('verificationHtml(sample)'), /Hash in the onchain Safe event/);
  assert.match(page.evaluate('verificationHtml(sample)'), /historical state unavailable/);
  assert.match(page.evaluate('verificationHtml(sample)'), /archive-capable RPC/);
});

test('bytecode status and RPC provenance distinguish completed, partial, and unrun checks', () => {
  const page = ui();
  const target = '0x2222222222222222222222222222222222222222';
  const base = { network: 'eth', targetVerificationAttempted: false, targetChecks: [] };
  page.context.sample = base;
  assert.match(page.evaluate('targetChecksHtml(sample)'), /Bytecode check not run/);
  assert.match(page.evaluate('targetChecksHtml(sample)'), /Check target bytecode/);
  page.context.sample = { ...base, targetVerificationAttempted: true, targetChecks: [{ address: target, status: 'verified', reason: 'matched', blockTag: 'latest' }] };
  assert.match(page.evaluate('targetChecksHtml(sample)'), /Verified bytecode · 1\/1/);
  assert.doesNotMatch(page.evaluate('targetChecksHtml(sample)'), /id="verify-targets"/);
  page.context.sample = { ...base, targetVerificationAttempted: true, targetChecks: [{ address: target, status: 'verified_current', reason: 'current only', blockTag: 'latest' }] };
  assert.match(page.evaluate('targetChecksHtml(sample)'), /Current bytecode matches/);
  assert.match(page.evaluate('targetChecksHtml(sample)'), /To verify code at execution time/);
  assert.doesNotMatch(page.evaluate('targetChecksHtml(sample)'), /id="verify-targets"/);
  page.context.sample = { ...base, targetVerificationAttempted: true, targetChecks: [{ address: target, status: 'verified', reason: 'matched', blockTag: 'latest', abiSelectors: [{ selector: '0x12345678', present: false }] }] };
  assert.match(page.evaluate('targetChecksHtml(sample)'), /Verified bytecode · 1\/1/);
  assert.match(page.evaluate('targetChecksHtml(sample)'), /1 call selector absent from the matched ABI/);
  assert.doesNotMatch(page.evaluate('targetChecksHtml(sample)'), /id="verify-targets"/);
  page.context.sample = { ...base, targetVerificationAttempted: true, targetChecks: [{ address: target, status: 'mismatch', reason: 'different bytecode', blockTag: 'latest' }] };
  assert.match(page.evaluate('targetChecksHtml(sample)'), /Bytecode mismatch/);
  const rpc = { checks: [], evidence: {}, transaction: {}, rpc: { kind: 'public', label: 'PublicNode (ethereum.publicnode.com)' } };
  page.context.sample = rpc;
  assert.match(page.evaluate('verificationHtml(sample)'), /PublicNode \(ethereum\.publicnode\.com\)/);
  assert.match(page.evaluate('verificationHtml(sample)'), /no personal RPC key was provided/);
  assert.match(page.evaluate('verificationHtml(sample)'), /Not run/);
  page.context.sample = { ...rpc, rpc: { kind: 'configured', label: 'RPC configured for eth' } };
  assert.doesNotMatch(page.evaluate('verificationHtml(sample)'), /provider\.example|secret/);
});

test('simulation display does not fabricate empty native balance values', async () => {
  const page = ui();
  page.context.sample = { severity: 'warning', kind: 'native_balance', address: '0x1111111111111111111111111111111111111111', before: '', after: '' };
  const row = page.evaluate('effectHtml(sample)');
  assert.match(row, /Before\/after values unavailable/);
  assert.doesNotMatch(row, /<div class="raw mono">Before:/);
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const report = await analyze(tx, 'eth', { fetchState: false, verifyTargets: false });
  page.context.sample = { ...report, simulation: { balanceDataIncompleteCount: 2, stateDiffAvailable: false }, effects: [] };
  assert.match(page.evaluate('reportHtml(sample)'), /2 native balance diff record\(s\) lacked before\/after values/);
});

test('Tenderly asset and mapped storage effects show readable amounts without false warnings', () => {
  const page = ui();
  const tokenAddress = '0x6b175474e89094c44da98b954eedeac495271d0f';
  const holder = '0x1111111111111111111111111111111111111111';
  const recipient = '0x2222222222222222222222222222222222222222';
  page.context.tokens = new Map([[tokenAddress, { address: tokenAddress, symbol: 'DAI', decimals: 18 }]]);
  page.context.sample = { kind: 'asset_transfer', severity: 'warning', label: 'Transfer', address: tokenAddress, before: holder, after: recipient, amount: '12.5' };
  const movement = page.evaluate('effectHtml(sample, tokens)');
  assert.match(movement, /Token transfer/);
  assert.match(movement, /12.5 <span>DAI<\/span>/);
  assert.doesNotMatch(movement, /pill warning|Transfer transfer/);
  page.context.sample = { kind: 'storage', severity: 'info', label: 'balanceOf', address: tokenAddress, before: JSON.stringify({ [holder]: '12500000000000000000', [recipient]: '0' }), after: JSON.stringify({ [holder]: '0', [recipient]: '12500000000000000000' }) };
  const storage = page.evaluate('effectHtml(sample, tokens)');
  assert.match(storage, /12.5 DAI → 0 DAI/);
  assert.match(storage, /Raw before and after values/);
  page.context.sample = { simulation: { balanceSummaryCount: 4 }, call: { children: [] }, effects: [] };
  const summary = page.evaluate('measuredEffectsHtml(sample, "No measured changes")');
  assert.match(summary, /4 additional Tenderly balance summaries/);
  assert.doesNotMatch(summary, /class="notice"/);
});

test('public report opens without requesting bulk target verification', async () => {
  const page = ui({ publicMode: true });
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const review = await analyze(tx, 'eth', { fetchState: false });
  page.elements.get('input').value = review.hash;
  page.elements.get('safe-address').value = tx.safe;
  page.elements.get('safe-hash').value = `0x${'ff'.repeat(32)}`;
  let requested;
  page.context.fetch = async (_url, options) => { requested = JSON.parse(options.body); return { ok: true, json: async () => review }; };
  await page.evaluate('inspect()');
  assert.equal(requested.verifyTargets, false);
  assert.equal(requested.safeAddress, undefined);
  assert.equal(requested.safeHash, undefined);
  assert.match(page.elements.get('report').innerHTML, /Evidence and hash checks/);
  assert.doesNotMatch(page.elements.get('report').innerHTML, /pcaversaccio/);
  assert.doesNotMatch(page.elements.get('report').innerHTML, /id="verify-targets"/);
});

test('input wizard shows only the fields for the selected input and auto-detects pasted values', () => {
  const page = ui();
  const mode = page.elements.get('input-mode');
  const input = page.elements.get('input');
  mode.value = 'safe';
  mode.on_change();
  assert.equal(page.elements.get('scope-group').hidden, false);
  assert.equal(page.elements.get('safe-actions').hidden, false);
  assert.equal(page.elements.get('json-options').hidden, true);
  mode.value = 'json';
  mode.on_change();
  assert.equal(page.elements.get('json-import').hidden, false);
  assert.equal(page.elements.get('json-options').hidden, false);
  assert.equal(page.elements.get('scope-group').hidden, true);
  assert.match(page.elements.get('network-help').textContent, /EVM chain ID inside the JSON/);
  mode.value = 'url';
  mode.on_change();
  assert.equal(page.elements.get('network-group').hidden, true);
  mode.value = 'auto';
  input.value = '0x1111111111111111111111111111111111111111';
  input.on_input();
  assert.equal(page.elements.get('safe-actions').hidden, false);
  input.value = `0x${'ab'.repeat(32)}`;
  input.on_input();
  assert.equal(page.elements.get('scope-group').hidden, true);
  assert.match(page.elements.get('mode-help').textContent, /recalculates the Safe hash/);
  input.value = '{"chainId":"1"}';
  input.on_input();
  assert.equal(page.elements.get('json-import').hidden, false);
});

test('argument summaries keep large bytes collapsed and render structured arguments', () => {
  const page = ui();
  page.context.sample = { children: [{}] };
  assert.match(page.evaluate('argValue({name:"datas",value:["0x12","0x34"]},sample)'), /2 payloads/);
  assert.match(page.evaluate(`argValue({name:"payload",value:"0x${'12'.repeat(80)}"},sample)`), /80 bytes/);
  assert.equal(page.evaluate('argValue({name:"amount",value:7},sample)'), '7');
});

test('nested call and flow renderers distinguish scheduling, execution, delegatecall and decode failure', () => {
  const page = ui();
  page.context.sample = {
    to: '0x2222222222222222222222222222222222222222', value: '1', data: '0x12345678', selector: '0x12345678', method: 'schedule(address)',
    operation: 1, stage: 'schedule', via: 'batch call', decodeError: 'bad bytes', args: [{ name: 'payload', value: '0x1234' }],
    children: [{ to: '0x3333333333333333333333333333333333333333', value: '0', data: '0x', selector: '0x', method: null, operation: 0, stage: 'call', children: [] }],
  };
  const rendered = page.evaluate('callHtml(sample)');
  for (const value of ['DELEGATECALL', 'scheduled', 'batch call', 'Decode error', 'call-children']) assert.match(rendered, new RegExp(value));
  assert.match(page.evaluate('flowHtml(sample,"1",new Map())'), /Schedule/);
  page.context.sample = { ...page.context.sample, method: 'execute(address)', stage: 'call', operation: 0, children: [] };
  assert.match(page.evaluate('flowHtml(sample,"1",new Map())'), /Execute/);
  page.context.sample = { ...page.context.sample, method: null, operation: 1, data: '0x12345678' };
  assert.match(page.evaluate('flowHtml(sample,"1",new Map())'), /Delegatecall/);
});

test('render helpers handle absent optional fields and long values', () => {
  const page = ui();
  assert.equal(page.evaluate('esc(null)'), '');
  assert.equal(page.evaluate('short(null)'), '');
  page.context.longValue = `0x${'ab'.repeat(80)}`;
  assert.match(page.evaluate('short(longValue)'), /…/);
  assert.match(page.evaluate('argValue({name:"datas",value:["0x12"]},{})'), /inspect raw calldata/);
  assert.match(page.evaluate(`argValue({name:"payload",value:"0x${'ab'.repeat(80)}"},{})`), /inspect raw calldata/);
  page.context.sample = { to: '0x1', value: '0', data: '0xdeadbeef', selector: '0xdeadbeef', operation: 0, children: [] };
  assert.match(page.evaluate('callHtml(sample)'), /Unknown 0xdeadbeef/);
  assert.match(page.evaluate('targetChecksHtml({})'), /Bytecode check not run/);
});

test('web inspector opens a report, handles unavailable queues and shows API errors', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const review = await analyze(tx, 'eth', { fetchState: false });
  page.elements.get('input').value = review.hash;
  page.context.fetch = async () => ({ ok: true, json: async () => review });
  await page.evaluate('inspect()');
  assert.match(page.elements.get('report').innerHTML, /Safe nonce 7/);
  assert.equal(page.elements.get('status').textContent, 'Inspection complete');
  assert.equal(page.elements.get('submit').disabled, false);
  const queue = { kind: 'queue', scope: 'pending', safe: tx.safe, network: 'eth', source: 'unavailable', availability: 'unavailable', truncated: false, warnings: ['quota exhausted'], reports: [] };
  page.context.fetch = async () => ({ ok: true, json: async () => queue });
  await page.evaluate('inspect()');
  assert.equal(page.elements.get('status').textContent, 'Queue source unavailable');
  page.context.fetch = async () => ({ ok: false, json: async () => ({ error: '<unsafe>' }) });
  await page.evaluate('inspect()');
  assert.match(page.elements.get('report').innerHTML, /&lt;unsafe&gt;/);
  assert.equal(page.elements.get('status').textContent, 'Sorry, we could not complete the inspection');
  page.context.fetch = async () => ({ ok: false, json: async () => ({ code: 'SERVICE_ERROR', error: 'Temporary failure', incidentId: '<private-ref>' }) });
  await page.evaluate('inspect()');
  assert.match(page.elements.get('report').innerHTML, /Reference:/);
  assert.match(page.elements.get('report').innerHTML, /&lt;private-ref&gt;/);
  assert.doesNotMatch(page.elements.get('report').innerHTML, /<private-ref>/);
});

test('web form handles empty input, malformed JSON and an API error without a message', async () => {
  const page = ui();
  await page.evaluate('inspect()');
  assert.equal(page.elements.get('report').innerHTML, '');
  const file = page.elements.get('json-file');
  await file.on_change();
  file.files = [{ size: 2, name: 'broken.json', text: async () => '{' }];
  await file.on_change();
  assert.match(page.elements.get('status').textContent, /Could not import JSON/);
  page.elements.get('input').value = '0x123';
  page.context.fetch = async () => ({ ok: false, json: async () => ({}) });
  await page.evaluate('inspect({verifyTargets:false})');
  assert.match(page.elements.get('report').innerHTML, /Sorry, something went wrong/);
  page.elements.get('input').value = 'https://app.safe.global/home';
  page.elements.get('load-pending').on_click();
  assert.match(page.elements.get('status').textContent, /Enter a Safe multisig address/);
});

test('web inspect renders a Builder response and preserves evidence on a rerun of the same hash', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const builder = await analyzeBuilderExport({ chainId: '1', meta: { name: 'Plan' }, transactions: [{ to: tx.to, value: '0', data: '0x' }] }, 'eth');
  page.elements.get('input').value = 'plan';
  page.context.fetch = async () => ({ ok: true, json: async () => builder });
  await page.evaluate('inspect()');
  assert.equal(page.elements.get('status').textContent, 'Builder JSON decoded');
  const report = await analyze(tx, 'eth', { fetchState: false });
  report.transaction.safeTxHash = report.hash;
  report.evidence = { source: 'safe_api', retrievedAt: 'now' };
  report.targetChecks = [{ address: tx.to, status: 'unverified', blockTag: 'latest', reason: 'unknown' }];
  page.context.fetch = async () => ({ ok: true, json: async () => report });
  await page.evaluate('inspect()');
  const rerun = { ...report, evidence: undefined, targetChecks: [] };
  page.context.fetch = async () => ({ ok: true, json: async () => rerun });
  await page.evaluate('inspect({simulate:true,overrideInput:activeReportInput,overrideNetwork:activeReportNetwork})');
  assert.match(page.elements.get('report').innerHTML, /Fetched live from Safe Transaction Service/);
  assert.match(page.elements.get('report').innerHTML, /Bytecode check incomplete/);
});

test('web buttons select a Safe, import JSON, and reject oversized files', async () => {
  const page = ui();
  const safe = '0x1111111111111111111111111111111111111111';
  const tx = { safe, to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const review = await analyze(tx, 'eth', { fetchState: false });
  page.context.fetch = async () => ({ ok: true, json: async () => ({ kind: 'queue', scope: 'pending', safe, network: 'eth', source: 'safe_api', availability: 'available', truncated: false, warnings: [], reports: [review] }) });
  page.elements.get('input').value = safe;
  page.elements.get('load-pending').on_click();
  await new Promise(done => setImmediate(done));
  assert.equal(page.elements.get('scope').value, 'pending');
  page.elements.get('input').value = '';
  page.elements.get('safe-address').value = '';
  page.elements.get('load-history').on_click();
  assert.equal(page.elements.get('safe-address').focused, true);
  const jsonFile = page.elements.get('json-file');
  jsonFile.files = [{ size: 5000001, name: 'huge.json', text: async () => '{}' }];
  await jsonFile.on_change();
  assert.match(page.elements.get('status').textContent, /exceeds 5 MB/);
  jsonFile.files = [{ size: 200, name: 'safe.json', text: async () => JSON.stringify({ ...tx, meta: { createdFromSafeAddress: safe } }) }];
  await jsonFile.on_change();
  assert.equal(page.elements.get('safe-address').value, safe);
  assert.match(page.elements.get('input').value, /Imported safe.json/);
});

test('JSON drop accepts one bounded data file and renders an attacker filename as text', async () => {
  const page = ui();
  const drop = page.elements.get('json-drop');
  const status = page.elements.get('status');
  let prevented = false;
  const event = files => ({ preventDefault() { prevented = true; }, stopPropagation() {}, dataTransfer: { files } });
  drop.on_drop(event([]));
  assert.equal(prevented, true);
  assert.match(status.textContent, /exactly one/);
  const name = '<img src=x onerror=alert(1)>.json';
  await drop.on_drop(event([{ name, size: 6, text: async () => '"bad"' }]));
  await new Promise(done => setImmediate(done));
  assert.match(status.textContent, /Expected a JSON object/);
  await drop.on_drop(event([{ name, size: 2, text: async () => '{}' }]));
  await new Promise(done => setImmediate(done));
  assert.equal(page.elements.get('json-drop-hint').textContent, name);
  assert.equal(page.elements.get('json-drop-hint').innerHTML, '');
});

test('external source and simulation links reject scripts, credentials, and plain HTTP', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const report = await analyze(tx, 'eth', { fetchState: false });
  report.targetChecks = [{ address: tx.to, status: 'verified', reason: 'matched', blockTag: 'latest', source: 'javascript:alert(1)', proxy: { forwarding: { status: 'verified_at_block', source: 'http://unsafe.test/code', pattern: 'reviewed', blockTag: 'latest' } } }];
  report.simulation = { success: true, blockNumber: 1, url: 'https://user:pass@dashboard.tenderly.co/trace' };
  page.context.sample = report;
  const html = page.evaluate('reportHtml(sample)');
  assert.doesNotMatch(html, /href="(?:javascript:|http:|https:\/\/user:pass@)/);
  report.targetChecks[0].source = 'https://repo.sourcify.dev/verified';
  report.simulation.url = 'https://dashboard.tenderly.co/trace';
  const good = page.evaluate('reportHtml(sample)');
  assert.match(good, /href="https:\/\/repo\.sourcify\.dev\/verified"/);
  assert.match(good, /href="https:\/\/dashboard\.tenderly\.co\/trace"/);
});

test('watch keeps the execution notice visible when a proposal leaves the queue', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const review = await analyze(tx, 'eth', { fetchState: false });
  const queue = reports => ({ kind: 'queue', scope: 'pending', safe: tx.safe, network: 'eth', source: 'safe_api', availability: 'available', truncated: false, warnings: [], reports });
  page.elements.get('input').value = tx.safe;
  page.context.fetch = async () => ({ ok: true, json: async () => queue([review]) });
  await page.evaluate('inspect()');
  let calls = 0;
  page.context.fetch = async () => ({ ok: true, json: async () => ++calls === 1 ? queue([]) : { ...review, transaction: { ...review.transaction, isExecuted: true, isSuccessful: true } } });
  await page.evaluate('inspect({silent:true})');
  assert.match(page.elements.get('report').innerHTML, /Executed successfully/);
  assert.match(page.elements.get('status').textContent, /Executed successfully/);
});

test('queue rows and network choices open the selected Safe transaction', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const review = await analyze(tx, 'eth', { fetchState: false });
  const queue = { kind: 'queue', scope: 'pending', safe: tx.safe, network: 'multiple', networks: ['eth', 'pol'], source: 'safe_api', availability: 'available', truncated: false, warnings: [], reports: [review] };
  const networkButton = { dataset: { network: 'eth' }, addEventListener(name, handler) { this[name] = handler; } };
  const row = { dataset: { index: '0' }, addEventListener(name, handler) { this[name] = handler; } };
  const reportElement = page.elements.get('report');
  reportElement.querySelectorAll = selector => selector === '[data-network]' ? [networkButton] : selector === '.queue-row' ? [row] : [];
  page.elements.get('input').value = tx.safe;
  page.context.fetch = async (_url, options) => ({ ok: true, json: async () => typeof JSON.parse(options.body).input === 'object' ? review : queue });
  await page.evaluate('inspect()');
  assert.equal(typeof networkButton.click, 'function');
  assert.equal(typeof row.click, 'function');
  networkButton.click();
  await new Promise(done => setImmediate(done));
  assert.equal(page.elements.get('network').value, 'eth');
  row.keydown({ key: 'Enter', preventDefault() {} });
  await new Promise(done => setImmediate(done));
  assert.match(reportElement.innerHTML, /Safe nonce 7/);
});

test('selecting a queue row waits for the first RPC review before showing a report', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const preview = await analyze(tx, 'eth', { fetchState: false, verifyTargets: false });
  const completed = { ...preview, targetVerificationAttempted: true, targetChecks: [{ address: tx.to, status: 'verified', reason: 'matched', blockTag: 'latest' }] };
  const queue = { kind: 'queue', scope: 'pending', safe: tx.safe, network: 'eth', source: 'safe_api', availability: 'available', truncated: false, warnings: [], reports: [preview] };
  const row = { dataset: { index: '0' }, addEventListener(name, handler) { this[name] = handler; } };
  const reportElement = page.elements.get('report');
  reportElement.querySelectorAll = selector => selector === '.queue-row' ? [row] : [];
  page.elements.get('input').value = tx.safe;
  let finishRpc;
  const requests = [];
  page.context.fetch = async (_url, options) => {
    const request = JSON.parse(options.body);
    requests.push(request);
    if (typeof request.input === 'object') return new Promise(resolve => { finishRpc = () => resolve({ ok: true, json: async () => completed }); });
    return { ok: true, json: async () => queue };
  };
  await page.evaluate('inspect()');
  assert.match(reportElement.innerHTML, /This list is a preview/);
  row.click();
  assert.match(reportElement.innerHTML, /Checking this transaction/);
  assert.doesNotMatch(reportElement.innerHTML, /Bytecode check not run/);
  assert.equal(requests[1].verifyTargets, true);
  finishRpc();
  await new Promise(done => setImmediate(done));
  assert.match(reportElement.innerHTML, /Verified bytecode/);
});

test('Safe URL buttons preserve the chain and choose the requested scope', async () => {
  const page = ui();
  const safe = '0x1111111111111111111111111111111111111111';
  const requests = [];
  page.context.fetch = async (_url, options) => { requests.push(JSON.parse(options.body)); return { ok: true, json: async () => ({ kind: 'queue', scope: 'history', safe, network: 'eth', source: 'safe_api', availability: 'available', truncated: false, warnings: [], reports: [] }) }; };
  page.elements.get('input').value = `https://app.safe.global/transactions/tx?safe=eth:${safe}&id=multisig_${safe}_0x${'1'.repeat(64)}`;
  page.elements.get('load-history').on_click();
  await new Promise(done => setImmediate(done));
  assert.equal(page.elements.get('scope').value, 'history');
  assert.equal(requests[0].input, `https://app.safe.global/home?safe=eth%3A${safe}`);
});

test('report actions can rerun simulation and target verification for the selected transaction', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const review = await analyze(tx, 'eth', { fetchState: false });
  const buttons = new Map();
  page.elements.get('report').querySelector = selector => {
    if (!buttons.has(selector)) buttons.set(selector, { addEventListener(name, handler) { this[name] = handler; } });
    return buttons.get(selector);
  };
  const pendingButtons = ['simulate', 'verify'].map(pendingAction => ({ dataset: { pendingAction }, addEventListener(name, handler) { this[name] = handler; } }));
  page.elements.get('report').querySelectorAll = selector => selector === '[data-pending-action]' ? pendingButtons : [];
  page.elements.get('input').value = review.hash;
  const requests = [];
  page.context.fetch = async (_url, options) => { requests.push(JSON.parse(options.body)); return { ok: true, json: async () => review }; };
  await page.evaluate('inspect()');
  for (const selector of ['#run-simulation', '#verify-targets']) {
    const button = buttons.get(selector);
    button.click({ currentTarget: button });
    await new Promise(done => setImmediate(done));
    assert.equal(button.disabled, true);
  }
  assert.equal(requests[1].simulate, true);
  assert.equal(requests[2].verifyTargets, true);
  for (const button of pendingButtons) {
    button.click({ currentTarget: button });
    await new Promise(done => setImmediate(done));
    assert.equal(button.disabled, true);
  }
  assert.equal(requests[3].simulate, true);
  assert.equal(requests[4].verifyTargets, true);
  assert.match(page.elements.get('report').innerHTML, /Checked again: no new bytecode evidence/);
});

test('web report renders transaction evidence, target verification, effects, and technical details', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const review = await analyze(tx, 'eth', { fetchState: false, verifyTargets: false });
  review.evidence = { source: 'safe_api', retrievedAt: 'now' };
  review.targetChecks = [{ address: tx.to, status: 'verified', reason: 'exact match', blockTag: 'latest', bytecodeHash: review.hash, source: 'https://repo.sourcify.dev/1/test', abiSelectors: [{ selector: '0x12345678', present: true }] }];
  review.effects = [{ severity: 'warning', kind: 'asset_transfer', label: 'ERC20', address: tx.to, before: '0', after: '100', amount: '100' }];
  review.simulation = { success: true, blockNumber: 1, url: 'https://dashboard.tenderly.co/test', stateDiffAvailable: true };
  page.context.sample = review;
  const html = page.evaluate('reportHtml(sample)');
  for (const phrase of ['Safe nonce 7', 'Safe Transaction Service', 'Target bytecode and verified source', 'Verified bytecode · 1/1', 'ERC20 transfer', 'Safe execution succeeded in simulation', 'Technical details']) assert.match(html, new RegExp(phrase));
  assert.ok(html.indexOf('Technical details: decoded arguments') < html.indexOf('3 · Changes encoded'));
  assert.match(html, /pending checks|Pending check:/);
  assert.match(html, /Compare the Safe hash/);
  assert.doesNotMatch(html, /evidence points still missing|<strong>−[0-9]/);
  assert.match(html, /href="#evidence-checks"/);
  assert.match(html, /href="#target-code"|data-pending-action="verify"/);
  assert.match(html, /data-pending-action="simulate"/);
  assert.match(html, /<strong>Ethereum<\/strong><span class="network-tag-id mono">chain ID 1<\/span><\/div><div class="safe-identity"><span>SAFE MULTISIG<\/span>/);
  assert.match(html, /https:\/\/app\.safe\.global\/home\?safe=eth%3A0x1111111111111111111111111111111111111111/);
  page.context.sample = { ...review, network: 'xlayer' };
  assert.match(page.evaluate('reportHtml(sample)'), /safe=okb%3A0x1111111111111111111111111111111111111111/);
  page.context.sample = { ...review, network: 'pol' };
  assert.match(page.evaluate('reportHtml(sample)'), /safe=matic%3A0x1111111111111111111111111111111111111111/);
  page.context.evidenceCheck = { address: '0x0000000000000000000000000000000000001010', status: 'explorer_abi', sourceEvidence: [
    { provider: 'sourcify', label: 'Sourcify', outcome: 'different_bytecode', detail: 'Has a verified source (MRC20, 0.5.11), but for different runtime bytecode: 7851 bytes versus 5315 bytes returned by the RPC.', url: 'https://repo.sourcify.dev/137/0x0000000000000000000000000000000000001010' },
    { provider: 'etherscan', label: 'PolygonScan (Etherscan API)', outcome: 'abi_only', detail: 'Verified source and ABI available, but this API does not return compiled bytecode.' },
    { provider: 'sourcify_import', label: 'sourcify_import', outcome: 'rejected', detail: 'Sourcify already holds a verified version <script>' },
  ] };
  const evidence = page.evaluate('evidenceHtml(evidenceCheck.sourceEvidence)');
  assert.match(evidence, /What each source returned/);
  assert.match(evidence, /Verified, but different bytecode/);
  assert.match(evidence, /7851 bytes versus 5315 bytes/);
  assert.match(evidence, /Import rejected/);
  assert.doesNotMatch(evidence, /<script>/);
  assert.match(page.evaluate('evidenceHeadline(evidenceCheck)'), /Sourcify verified different bytecode; PolygonScan \(Etherscan API\) has source and ABI but no bytecode to compare; Sourcify import of the explorer source did not verify it/);
  assert.match(page.evaluate('targetVerificationSummary({ targetVerificationAttempted: true, targetChecks: [evidenceCheck] }).detail'), /0x0000000000000000000000000000000000001010: Sourcify verified different bytecode/);
  page.context.sample = { ...review, network: 'kat' };
  assert.match(page.evaluate('reportHtml(sample)'), /katanascan\.com\/address\//);
  page.context.sample = review;
  assert.doesNotMatch(html, /id="verify-targets"/);
  assert.match(html, /project access required/);
  const publicPage = ui({ publicMode: true });
  publicPage.context.sample = review;
  assert.doesNotMatch(publicPage.evaluate('reportHtml(sample)'), /Open Tenderly trace/);
  review.evidence = { source: 'onchain_execution', blockNumber: 1, blockTime: 'now', executionHash: review.hash, discoveredBy: 'etherscan_index' };
  page.context.sample = review;
  assert.match(page.evaluate('reportHtml(sample)'), /Verified from eth onchain execution/);
});

test('review priority explains the strongest transaction-specific signal', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const review = await analyze(tx, 'eth', { fetchState: false });
  review.risk = { ...review.risk, reviewPriority: 'high', impactLevel: 'high', level: 'high', basis: 'decoded calldata only', reasons: [
    { score: 75, level: 'high', message: 'Called: transfer to 0x3333. Moves tokens; value and recipient need independent review.' },
    { score: 75, level: 'high', message: 'Scheduled: transfer to 0x3333. Moves tokens; value and recipient need independent review.' },
    { score: 50, level: 'medium', message: 'Called: unrelated custom call.' },
  ] };
  page.context.sample = review;
  const html = page.evaluate('reportHtml(sample)');
  assert.match(html, /Why high priority/);
  assert.match(html, /transfer to 0x3333/);
  assert.match(html, /Moves tokens; value and recipient need independent review/);
  assert.match(html, /Scheduled and called: transfer to 0x3333/);
  assert.equal((html.match(/Moves tokens; value and recipient need independent review/g) ?? []).length, 1);
  assert.doesNotMatch(html, /unrelated custom call/);
  assert.match(html, /Based on decoded calldata only/);
});

test('one pending check names the action in its heading', () => {
  const page = ui();
  page.context.sample = { score: 9, color: 'green', reasons: [], gaps: [{ kind: 'simulation', title: 'Measure state changes', label: 'Run a simulation.' }] };
  const html = page.evaluate('confidenceHtml(sample)');
  assert.match(html, /Pending check: Measure state changes/);
  assert.match(html, /data-pending-action="simulate"/);
  assert.doesNotMatch(html, /1 to review/);
});

test('web report marks unavailable verification and simulation outcomes explicitly', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const base = await analyze(tx, 'eth', { fetchState: false });
  const variants = [
    { ...base, network: '1101', hashComponents: null, evidence: { source: 'safe_gateway', retrievedAt: 'now' }, simulation: { unavailable: 'quota' }, effects: [], targetChecks: [], findings: [] },
    { ...base, transaction: { ...base.transaction, isExecuted: true, isSuccessful: false, operation: 1 }, simulation: { success: false, blockNumber: 7, error: 'revert', stateDiffAvailable: false }, effects: [], targetChecks: [{ address: tx.to, status: 'unverified', reason: 'missing', blockTag: 'latest', abiWarning: 'no ABI' }] },
    { ...base, transaction: { ...base.transaction, isExecuted: true, isSuccessful: true }, simulation: { success: null, blockNumber: 7, stateDiffAvailable: true }, effects: [], targetChecks: [{ address: tx.to, status: 'verified_current', reason: 'matched', blockTag: 7, proxy: { implementation: tx.safe, implementationCode: { status: 'unverified' } } }] },
  ];
  const html = variants.map(variant => { page.context.sample = variant; return page.evaluate('reportHtml(sample)'); });
  assert.match(html[0], /Safe Client Gateway/);
  assert.match(html[0], /Simulation unavailable: quota/);
  assert.match(html[0], /No hash was independently supplied/);
  assert.match(html[1], /Safe execution failed in simulation/);
  assert.match(html[1], /storage diff/);
  assert.match(html[1], /no ABI/);
  assert.match(html[2], /EVM completed; Safe inner result unverified/);
  assert.match(html[2], /ERC-1967 implementation/);
});

test('web renderers show scheduled actions, proxy uncertainty and missing queue coverage', async () => {
  const page = ui({ publicMode: true });
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const review = await analyze(tx, 'eth', { fetchState: false });
  review.risk.actionRatings[0].stage = 'schedule';
  review.targetChecks = [{ address: tx.to, status: 'verified_current', reason: 'current only', blockTag: 7, proxy: { implementation: tx.safe, implementationCode: { status: 'verified', bytecodeHash: review.hash } } }];
  review.effects = [{ severity: 'info', kind: 'storage', address: tx.to, before: '0', after: '1' }];
  page.context.sample = review;
  assert.match(page.evaluate('reportHtml(sample)'), /Encoded to schedule/);
  assert.match(page.evaluate('reportHtml(sample)'), /Simulation is available in the local tool/);
  assert.match(page.evaluate('reportHtml(sample)'), /ERC-1967 implementation/);
  page.context.sample = { ...review, targetChecks: [{ address: tx.to, status: 'unverified', reason: 'no source', blockTag: 7, proxy: { implementation: tx.safe } }] };
  assert.match(page.evaluate('targetChecksHtml(sample)'), /Bytecode check incomplete/);
  page.context.sample = { kind: 'queue', scope: 'history', safe: tx.safe, network: 'eth', source: 'tenderly_storage', availability: 'unavailable', reports: [] };
  assert.match(page.evaluate('queueHtml(sample)'), /monitor JSON did not contain complete/);
  page.context.sample = { kind: 'queue', scope: 'history', safe: tx.safe, network: 'eth', source: 'safe_api', availability: 'available', reports: [{ ...review, actions: [] }] };
  assert.match(page.evaluate('queueHtml(sample)'), /Executed history/);
});

test('report variants expose absent onchain metadata and optional Builder comparison', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const report = await analyze(tx, 'eth', { fetchState: false });
  report.evidence = { source: 'onchain_execution', blockNumber: 7, executionHash: report.hash };
  report.risk.actionRatings = [];
  report.findings = [];
  report.targetChecks = [{ address: tx.to, status: 'unverified', blockTag: 7, reason: 'unknown', abiSelectors: [] }];
  page.context.sample = report;
  const html = page.evaluate('reportHtml(sample)');
  assert.match(html, /No decoded action available/);
  assert.doesNotMatch(html, /Located through an indexed Safe event/);
  const builder = await analyzeBuilderExport({ chainId: '1', meta: { name: 'Plan' }, transactions: [{ to: tx.to, value: '0', data: '0x' }] }, 'eth');
  builder.risk.actionRatings[0].stage = 'schedule';
  builder.comparison = { status: 'match', detail: 'same', safeHash: report.hash, nonce: '7' };
  page.context.sample = builder;
  assert.match(page.evaluate('builderHtml(sample)'), /Would schedule/);
  assert.match(page.evaluate('builderHtml(sample)'), /Verified hash/);
});

test('web queue and Builder renderers distinguish choices, absence and unavailable sources', async () => {
  const page = ui();
  const tx = { safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 };
  const review = await analyze(tx, 'eth', { fetchState: false });
  const queue = { kind: 'queue', scope: 'both', safe: tx.safe, network: 'multiple', networks: ['eth', 'pol'], source: 'safe_api', availability: 'available', truncated: true, warnings: ['review warning'], reports: [review] };
  page.context.sample = queue;
  const html = page.evaluate('queueHtml(sample)');
  assert.match(html, /Choose a network/);
  assert.match(html, /review warning/);
  assert.match(html, /queue-row/);
  page.context.sample = { ...queue, reports: [], availability: 'unavailable' };
  assert.match(page.evaluate('queueHtml(sample)'), /Queue source unavailable/);
  page.context.sample = { ...queue, reports: [], availability: 'available' };
  assert.match(page.evaluate('queueHtml(sample)'), /No pending and executed/);
  const builder = await analyzeBuilderExport({ chainId: '1', meta: { name: 'Review' }, transactions: [{ to: tx.to, value: '0', data: '0x' }] }, 'eth');
  page.context.sample = builder;
  assert.match(page.evaluate('builderHtml(sample)'), /Builder plan|Review/);
});

test('every failed inspection says what stopped it and when to retry', async () => {
  const page = ui();
  page.elements.get('input').value = `0x${'a'.repeat(64)}`;
  const reply = (status, text, headers = {}) => async () => ({ ok: false, status, text: async () => text, headers: { get: name => headers[name.toLowerCase()] ?? null } });
  const run = async fetchImpl => { page.context.fetch = fetchImpl; await page.evaluate('inspect()'); return { html: page.elements.get('report').innerHTML, status: page.elements.get('status').textContent }; };

  let view = await run(reply(429, JSON.stringify({ error: 'You have used all 20 inspection requests allowed per IP address today. Try again in 5 h 3 min (UTC daily reset).', code: 'USAGE_LIMIT', limitScope: 'ip_daily', retryAfterSeconds: 18185 })));
  assert.match(view.html, /Your daily request limit is used up/);
  assert.match(view.html, /all 20 inspection requests allowed per IP address today/);
  assert.match(view.html, /Available again in 5 h 3 min 5 s /);
  assert.match(view.html, /do not bypass this limit/);
  assert.equal(view.status, 'Your daily request limit is used up');

  view = await run(reply(429, JSON.stringify({ error: 'The shared service has used its daily capacity for all users.', code: 'USAGE_LIMIT', limitScope: 'service_daily', retryAfterSeconds: 600 })));
  assert.match(view.html, /Daily service capacity reached/);
  assert.match(view.html, /Available again in 10 min/);

  view = await run(reply(429, '<html><title>Access denied | safetxlens.org used Cloudflare to restrict access</title><span class="cf-error-code">1015</span> You are being rate limited</html>', { 'retry-after': '120', 'cf-ray': 'abc' }));
  assert.match(view.html, /Rate limited before reaching the service/);
  assert.match(view.html, /Cloudflare error 1015, HTTP 429/);
  assert.match(view.html, /not this service&#39;s quota/);
  assert.match(view.html, /Available again in 2 min/);
  assert.doesNotMatch(view.html, /do not bypass this limit/, 'donation text is only for our own quota');

  view = await run(reply(403, '<html>Attention Required! | Cloudflare</html>', { 'cf-ray': 'abc' }));
  assert.match(view.html, /Blocked before reaching the service/);
  assert.match(view.html, /VPN or company proxy/);

  view = await run(reply(522, '<html>Connection timed out | cloudflare</html>', { 'cf-ray': 'abc' }));
  assert.match(view.html, /The service is not responding/);
  assert.match(view.html, /HTTP 522/);

  view = await run(async () => { throw new TypeError('Failed to fetch'); });
  assert.match(view.html, /Could not reach safetxlens.org/);
  assert.match(view.html, /VPN, company firewall or content filter/);
  assert.match(view.html, /Failed to fetch/);
  assert.equal(view.status, 'Could not reach safetxlens.org');
});

test('landing page obeys the strict CSP and offers both designs with modern first', async () => {
  const html = await readFile(pathResolve('web/index.html'), 'utf8');
  assert.doesNotMatch(html, / style="/, 'inline styles are blocked by style-src self');
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/, 'inline scripts are blocked by script-src self');
  assert.doesNotMatch(html, /https?:\/\/(fonts\.|cdn|unpkg|cdnjs)/, 'no third-party asset hosts');
  assert.match(html, /<link rel="stylesheet" href="\/web\/skins\/retro\.css" id="skin-retro" media="not all">/);
  assert.match(html, /<link rel="stylesheet" href="\/web\/skins\/modern\.css" id="skin-modern">/);
  assert.match(html, /data-skin-pick="modern" aria-pressed="true"[\s\S]*data-skin-pick="retro" aria-pressed="false"/);
  assert.match(html, /class="[^"]*lp-only-modern[^"]*" id="theme-toggle"/, 'the modern design offers a light background');
  const skinSource = await readFile(pathResolve('web/skin.js'), 'utf8');
  assert.match(skinSource, /apply\(stored\(\) \|\| 'modern'\)/);
  assert.match(await readFile(pathResolve('web/skins/modern.css'), 'utf8'), /:root\[data-theme="light"\]\{\s*color-scheme:light;/);
  assert.match(html, /codex mcp add safe-tx-lens --url https:\/\/safetxlens\.org\/mcp/);
  assert.doesNotMatch(html, /Bybit|WazirX|Radiant/i, 'the story names attack patterns, not victims');
  assert.match(html, /A salted hash of your IP address, used only to apply the daily request limit/);
  for (const skin of ['retro', 'modern']) {
    const css = await readFile(pathResolve(`web/skins/${skin}.css`), 'utf8');
    assert.doesNotMatch(css, /https?:\/\//, `${skin} loads nothing from another origin`);
    for (const token of ['--ink', '--paper', '--white', '--surface-2', '--btn', '--on-accent', '--red-bg', '--amber-bg', '--green-bg']) assert.match(css, new RegExp(`${token}:`), `${skin} defines ${token}`);
  }
  assert.doesNotMatch((await readFile(pathResolve('web/style.css'), 'utf8')).split('@media print')[0].split('\n').slice(1).join('\n'), /#[0-9a-f]{3,8}\b/i, 'component colours come from skin tokens');
});

test('report offers guided, complete and raw views and builds its file in the browser', async () => {
  const appSource = await readFile(sourcePath, 'utf8');
  const page = ui();
  const bar = page.evaluate('reportViewBarHtml()');
  // The whole report is the default; the step-by-step walk is one press away.
  assert.match(bar, /data-view="complete" aria-pressed="true">Complete<\/button><button[^>]*data-view="guided" aria-pressed="false">Step by step/);
  assert.match(bar, /data-view="raw" aria-pressed="false">Raw data/);
  assert.match(bar, /data-report-action="download">Save report file/);
  assert.match(bar, /data-report-action="print">Print or save as PDF/);
  assert.match(page.evaluate('reportViewBarHtml("raw")'), /data-view="raw" aria-pressed="true"/);
  // A stored "raw" choice from before is ignored, and choosing it is not stored.
  assert.match(appSource, /REPORT_VIEWS\.includes\(value\) && value !== 'raw' \? value : 'complete'/);
  assert.match(appSource, /if \(view !== 'raw'\) localStorage\.setItem\('reportView', view\)/);
  assert.equal(page.evaluate('guidedStepFor("1 · Evidence and hash checks").label'), 'Hash');
  assert.equal(page.evaluate('guidedStepFor("4 · Target bytecode and verified source").label'), 'Contracts');
  assert.match(page.evaluate('guidedStepFor("2 · What this transaction can do").why'), /read it here and not in the signing interface/);
  assert.equal(page.evaluate('guidedStepFor("Something new").label'), 'Something new');
  assert.equal(page.evaluate('storedReportView()'), 'complete');
});

test('saved report file is self-contained and cannot be broken out of by transaction data', async () => {
  const page = ui();
  const review = await analyze({ safe: '0x1111111111111111111111111111111111111111', to: '0x2222222222222222222222222222222222222222', nonce: '7', value: '0', data: '0x', operation: 0 }, 'eth', { fetchState: false });
  page.context.sample = { ...review, hash: `0x${'a'.repeat(64)}`, transaction: { ...review.transaction, data: '0x', origin: '</script><script>alert(1)</script>' } };
  const file = page.evaluate('exportReportHtml(sample, "body{color:red}</style>body{color:blue}", "retro", "2026-11-28T12:00:00.000Z")');
  assert.match(file, /^<!doctype html><html lang="en" data-skin="retro" data-theme="dark">/);
  assert.match(page.evaluate('exportReportHtml(sample, "", "modern", "2026-11-28T12:00:00.000Z", "light")'), /^<!doctype html><html lang="en" data-skin="modern" data-theme="light">/);
  assert.match(file, /<div class="network-tag"><span class="network-tag-label">Network<\/span><strong>Ethereum<\/strong><span class="network-tag-id mono">chain ID 1<\/span>/, 'the report names the network in full');
  assert.match(file, /Saved from Safe Tx Lens on 2026-11-28T12:00:00\.000Z/);
  assert.match(file, /It was built in your browser and was not stored by the service/);
  assert.match(file, /<script type="application\/json" id="report-data">/);
  assert.equal(file.match(/<script/g).length, 1, 'only the data block is a script element');
  assert.equal(file.match(/<\/style>/g).length, 1, 'styles cannot be closed early');
  assert.doesNotMatch(file, /https?:\/\/(?!app\.safe\.global|etherscan|[a-z.]*scan|repo\.sourcify|github\.com|forum\.safefoundation)[^"\s<]*\.(js|css)/, 'no remote code or styles');
  const data = JSON.parse(file.match(/id="report-data">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data.transaction.origin, '</script><script>alert(1)</script>');
  assert.equal(page.evaluate('graphStyle().length'), 6);
});

test('rendered reports carry no inline styles, which the CSP would block', async () => {
  const source = await readFile(pathResolve('web/app.js'), 'utf8');
  assert.doesNotMatch(source, / style="/);
});

test('every mark that is not green comes with a plain explanation and a next step', () => {
  const page = ui();
  const help = page.evaluate(`statusHelpHtml('<span class="pill pass">pass</span><span class="pill high">high</span><span class="pill critical">critical</span><span class="pill unavailable">unavailable</span>')`);
  assert.match(help, /Why this step is not all green/);
  assert.match(help, /Critical impact[\s\S]*What to do:/);
  assert.ok(help.indexOf('pill critical') < help.indexOf('pill high'), 'most serious mark first');
  assert.match(help, /missing evidence, not a bad result/);
  assert.doesNotMatch(help, /pill pass/);
  assert.equal(page.evaluate(`statusHelpHtml('<span class="pill pass">pass</span>')`), '');
  assert.equal(page.evaluate(`stepState(['high','unavailable'])`), 'attention');
  assert.equal(page.evaluate(`stepState(['unavailable'])`), 'incomplete');
  assert.equal(page.evaluate(`stepState(['mismatch','high'])`), 'fail');
  assert.equal(page.evaluate(`stepState(['medium','info'])`), 'ok');
  assert.match(page.evaluate(`section('2 · What this transaction can do', '<span class="pill delegatecall">DELEGATECALL</span>')`), /<h3>[^<]*<\/h3><div class="status-help">[\s\S]*target&#39;s code runs as if it were the Safe/);
});

test('print keeps the report and the elements that contain it, and the new footer escapes old footer rules', async () => {
  const css = await readFile(new URL('../web/style.css', import.meta.url), 'utf8');
  const print = css.slice(css.indexOf('@media print'));
  assert.match(print, /body \*:not\(:has\(#report\)\):not\(#report\):not\(#report \*\)/);
  assert.match(print, /body :has\(#report\)\{display:block!important/);
  assert.doesNotMatch(css, /(^|[}\s,])footer\{/);
  assert.doesNotMatch(css, /(^|[}\s,])footer nav\{/);
  for (const skin of ['retro', 'modern']) {
    const skinCss = await readFile(new URL(`../web/skins/${skin}.css`, import.meta.url), 'utf8');
    assert.match(skinCss, /:where\(\.lp\) p\{margin:0\}/, `${skin}: element reset must not outrank component classes`);
    assert.doesNotMatch(skinCss, /(^|\})\.lp p\{/);
  }
});

test('on wide screens the header links take their own row so the header fits the page', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const skin of ['retro', 'modern']) {
    const css = await readFile(new URL(`../web/skins/${skin}.css`, import.meta.url), 'utf8');
    const wide = /@media \(min-width:1241px\)\{([^\n]+)\}\n/.exec(css)?.[1] ?? '';
    assert.match(wide, /\.lp-nav\{flex-wrap:wrap/, `${skin}: header may wrap`);
    assert.match(wide, /\.lp-primary-nav\{order:5;flex-basis:100%/, `${skin}: links on their own row`);
    assert.match(css, /@media \(max-width:1240px\)\{\.lp-nav ul,/, `${skin}: narrower screens still use the menu`);
  }
});

test('Back and Next bring the start of the new step into view', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../web/app.js', import.meta.url), 'utf8');
  assert.match(source, /section\.scrollIntoView\(\{ block: 'start', behavior: 'instant' \}\)/);
  assert.match(source, /next\.addEventListener\('click', \(\) => \{[^\n]*apply\(\); showStepStart\(\); \}\)/);
  assert.match(source, /back\.addEventListener\('click', \(\) => \{[^\n]*apply\(\); showStepStart\(\); \}\)/);
  assert.doesNotMatch(source, /steps\.scrollIntoView\(\{ block: 'nearest' \}\)/);
});

test('Back and Next stay on screen while reading a long step', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(new URL('../web/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.guided-pager\{position:sticky;bottom:0/);
  // A scrolling ancestor would stop the pager from sticking to the screen.
  assert.match(css, /\.results\{min-height:460px;overflow:hidden;overflow:clip\}/);
});

test('the retro design shows report headings, which carry the nonce, in the readable body face', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(new URL('../web/skins/retro.css', import.meta.url), 'utf8');
  assert.match(css, /\.results :is\(h1,h2,h3,h4\),\.results \.flow-origin strong\{font-family:var\(--font-body\)/);
  assert.ok(css.indexOf('.results :is(h1,h2,h3,h4)') > css.indexOf('h1,h2,h3,h4{font-family:var(--font-display)}'), 'the report rule comes after the general heading rule');
});

test('the report opens with the score, what the transaction does and what to check', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../web/app.js', import.meta.url), 'utf8');
  // Start here is the first section and the first guided step.
  assert.ok(source.indexOf("section('Start here · risk and what to check'") < source.indexOf("section('1 · Evidence and hash checks'"));
  assert.match(source, /const GUIDED_STEPS = \[\n  \['Start here', 'Start here'/);
  // It carries the confidence score, the priority, grouped actions and the checklist.
  const start = source.slice(source.indexOf('function startHereHtml'), source.indexOf('function reportHtml'));
  for (const part of ['confidenceHtml(r.confidence)', 'review priority', 'What this transaction does', 'Check before you sign', 'hash on your signing device']) assert.ok(start.includes(part), part);
  // Repeated calls are counted once instead of listed 29 times.
  assert.match(start, /group\.count > 1 \? `\$\{group\.count\} × /);
});

test('the phone menu panel spans the header instead of opening off the left edge', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const skin of ['retro', 'modern']) {
    const css = await readFile(new URL(`../web/skins/${skin}.css`, import.meta.url), 'utf8');
    assert.match(css, /@media \(max-width:600px\)\{\.lp-nav\{position:relative\}\.lp-nav \.lp-menu\{position:static;margin-left:auto\}\.lp-nav \.lp-menu nav\{left:0;right:0;min-width:0/, skin);
  }
});

test('the browser check runs once, is reused, and is renewed when the server stops accepting the pass', async () => {
  const block = source.slice(source.indexOf('// Browser check (Cloudflare Turnstile)'), source.indexOf('async function inspect({'));
  assert.ok(block.length > 500);
  const calls = [];
  let rendered = 0;
  let serverAccepts = 'pass-1';
  const context = vm.createContext({
    document: { body: { dataset: { turnstileSitekey: 'site-key' } }, getElementById: () => ({}) },
    status: {}, setTimeout, clearTimeout, Date, Promise, Object, Error, JSON,
    networkFailure: error => error, readServiceFailure: async response => new Error(`HTTP ${response.status}`),
    window: { turnstile: { render: (_slot, options) => { rendered += 1; assert.equal(options.sitekey, 'site-key'); assert.equal(options.appearance, 'interaction-only'); queueMicrotask(() => options.callback(`token-${rendered}`)); return rendered; }, remove: () => {} } },
    fetch: async (url, options) => {
      calls.push([url, options.headers['X-Human-Pass'] ?? JSON.parse(options.body).token]);
      if (url === '/api/human') return { ok: true, status: 200, json: async () => ({ pass: `pass-${rendered}`, expiresInSeconds: 7200 }) };
      const ok = options.headers['X-Human-Pass'] === serverAccepts;
      const body = ok ? { kind: 'report' } : { code: 'HUMAN_CHECK_REQUIRED' };
      return { ok, status: ok ? 200 : 403, json: async () => body, clone() { return this; } };
    },
  });
  vm.runInContext(`${block}; globalThis.postInspect = postInspect;`, context);
  assert.equal((await context.postInspect({ input: 'a' })).status, 200);
  assert.equal((await context.postInspect({ input: 'b' })).status, 200);
  assert.equal(rendered, 1, 'one check serves several reviews');
  serverAccepts = 'pass-2'; // the server restarted or the visitor changed network
  assert.equal((await context.postInspect({ input: 'c' })).status, 200);
  assert.deepEqual(calls, [['/api/human', 'token-1'], ['/api/inspect', 'pass-1'], ['/api/inspect', 'pass-1'], ['/api/inspect', 'pass-1'], ['/api/human', 'token-2'], ['/api/inspect', 'pass-2']]);
  // The page asks for the check on load, quietly, so the first review does not wait.
  assert.match(source, /\nif \(turnstileSiteKey\) ensureHumanPass\(\)\.catch\(\(\) => \{\}\);\n/);
  // A blocked Cloudflare script is explained instead of failing silently.
  context.window.turnstile = undefined; serverAccepts = 'pass-3';
  await assert.rejects(context.postInspect({ input: 'd' }).then(async r => { if (r.status === 403) throw new Error('still blocked'); }), /still blocked|challenges\.cloudflare\.com/);
});
