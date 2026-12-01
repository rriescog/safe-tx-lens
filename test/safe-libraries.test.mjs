import test from 'node:test';
import assert from 'node:assert/strict';
import { Interface } from 'ethers';
import { analyze, classifyIntent } from '../src/analyze.mjs';
import { decodeCall, summarizeCalls } from '../src/decode.mjs';
import { assessRisk } from '../src/risk.mjs';
import { confirmSafeLibraries, safeLibrary } from '../src/safe-libraries.mjs';

const SAFE = '0x1111111111111111111111111111111111111111';
const TOKEN = '0x2222222222222222222222222222222222222222';
const MULTISEND = '0xA238CBeb142c10Ef7Ad8442C6D1f9E89e07e7761';
const MULTISEND_HASH = '0x0208282bd262360d0320862c5ac70f375f5ed3b9d89a83a615b4d398415bdc83';
const transfer = new Interface(['function transfer(address,uint256)']).encodeFunctionData('transfer', [SAFE, 42]);
const record = (to, data, operation = '00') => `${operation}${to.slice(2)}${'0'.repeat(64)}${BigInt((data.length - 2) / 2).toString(16).padStart(64, '0')}${data.slice(2)}`;
const batch = (inner = record(TOKEN, transfer)) => new Interface(['function multiSend(bytes)']).encodeFunctionData('multiSend', [`0x${inner}`]);
const review = (to, hash, data = batch()) => {
  const call = decodeCall({ to, value: '0', operation: 1, data });
  if (hash) confirmSafeLibraries(call, [{ address: to, bytecodeHash: hash }]);
  const findings = classifyIntent(call);
  const transaction = { operation: 1, isExecuted: false };
  return { call, findings, risk: assessRisk({ call, actions: summarizeCalls(call), findings, effects: [], checks: [], simulation: null, transaction }) };
};

test('official Safe MultiSend with matching code is a routine batch, not a danger', () => {
  const { call, findings, risk } = review(MULTISEND, MULTISEND_HASH);
  assert.deepEqual(call.library, { name: 'MultiSend', version: '1.3.0', status: 'code_match' });
  assert.deepEqual(findings.filter(finding => finding.severity === 'critical'), []);
  assert.ok(!findings.some(finding => ['DELEGATECALL', 'MULTISEND_TARGET_UNVERIFIED'].includes(finding.code)));
  assert.match(findings.find(finding => finding.code === 'DELEGATECALL_SAFE_LIBRARY').message, /official Safe batching library: address and code both match/);
  assert.ok(!risk.reasons.some(reason => /delegatecall/i.test(reason.message)));
  assert.equal(risk.reviewPriority, 'high');
  assert.equal(risk.uncertain, false);
});

test('an official address whose code was not read stays a warning', () => {
  const { findings, risk } = review(MULTISEND, null);
  assert.equal(findings.find(finding => finding.code === 'DELEGATECALL').severity, 'warning');
  assert.equal(findings.filter(finding => /code on this network was not checked/.test(finding.message)).length, 1);
  assert.ok(risk.reasons.some(reason => reason.level === 'medium' && /Delegatecall to the address of Safe MultiSend 1\.3\.0/.test(reason.message)));
  assert.equal(risk.uncertain, true);
});

test('an official address holding other code is critical', async () => {
  const { findings, risk } = review(MULTISEND, `0x${'ab'.repeat(32)}`);
  assert.equal(findings.find(finding => finding.code === 'SAFE_LIBRARY_CODE_MISMATCH').severity, 'critical');
  assert.equal(findings.find(finding => finding.code === 'DELEGATECALL').severity, 'critical');
  assert.equal(risk.reviewPriority, 'critical');
  const provider = { getNetwork: async () => ({ chainId: 1n }), getCode: async () => '0x60016000', getStorage: async () => '0x' };
  const report = await analyze({ safe: SAFE, to: MULTISEND, nonce: 1, value: '0', data: batch(), operation: 1 }, 'eth', { fetchState: false, verifyTargets: true, targetProvider: provider, sourceLookup: async () => null });
  assert.equal(report.call.library.status, 'code_mismatch');
  assert.equal(report.risk.reviewPriority, 'critical');
});

test('a batch-shaped delegatecall to any other address stays critical', () => {
  const { call, findings, risk } = review('0x3333333333333333333333333333333333333333', MULTISEND_HASH);
  assert.equal(call.library, undefined);
  assert.equal(findings.find(finding => finding.code === 'DELEGATECALL').severity, 'critical');
  assert.match(findings.find(finding => finding.code === 'DELEGATECALL').message, /not a Safe MultiSend deployment known to this tool/);
  assert.equal(risk.reviewPriority, 'critical');
  assert.equal(risk.uncertain, true);
});

test('a delegatecall inside an official batch is still critical', () => {
  const { findings } = review(MULTISEND, MULTISEND_HASH, batch(record(TOKEN, transfer, '01')));
  assert.deepEqual(findings.filter(finding => finding.code === 'DELEGATECALL').map(finding => [finding.path, finding.severity]), [['1.1', 'critical']]);
});

test('every listed deployment is recognised regardless of address case', () => {
  for (const address of ['0x8D29bE29923b68abfDD21e541b9374737B49cdAD', '0x40A2aCCbd92BCA938b02010E17A5b8929b49130D', '0x38869bf66a61cF6bDB996A6aE40D5853Fd43B526', '0x9641d764fc13c8B624c04430C7356C1C7C8102e2', '0xA83c336B20401Af773B6219BA5027174338D1836']) {
    assert.equal(safeLibrary(address.toLowerCase())?.status, 'address_match');
  }
  assert.equal(safeLibrary(TOKEN), null);
});
