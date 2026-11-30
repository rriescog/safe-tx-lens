import test from 'node:test';
import assert from 'node:assert/strict';

test('multicall, execute forwarders and aggregate batches are unpacked into their inner calls', async () => {
  const { Interface } = await import('ethers');
  const { decodeCall: decode, summarizeCalls: summarize } = await import('../src/decode.mjs');
  const vault = '0x00000000000000000000000000000000000000A1';
  const manager = '0x00000000000000000000000000000000000000B2';
  const token = '0x00000000000000000000000000000000000000C3';
  const erc20 = new Interface(['function transfer(address to,uint256 amount)']);
  const batch = new Interface(['function multicall(bytes[] data)', 'function execute(address target,bytes data)', 'function aggregate3((address target,bool allowFailure,bytes callData)[] calls)']);
  const transfer = erc20.encodeFunctionData('transfer', [manager, 5n]);
  const forwarded = batch.encodeFunctionData('execute', [token, transfer]);
  const root = decode({ to: vault, value: '0', operation: 0, data: batch.encodeFunctionData('multicall', [[forwarded, forwarded, '0xdeadbeef']]) });
  assert.equal(root.method, 'multicall(bytes[])');
  assert.equal(root.children.length, 3);
  // multicall runs each entry on the called contract itself.
  assert.ok(root.children.every(child => child.to === vault));
  assert.equal(root.children[0].method, 'execute(address,bytes)');
  assert.equal(root.children[0].children[0].to, token);
  assert.equal(root.children[0].children[0].method, 'transfer(address,uint256)');
  // An inner call nobody can name stays visibly unknown.
  assert.equal(root.children[2].method, null);
  assert.deepEqual(summarize(root).map(action => action.path), ['1.1.1', '1.2.1', '1.3']);
  const aggregate = decode({ to: vault, value: '0', operation: 0, data: batch.encodeFunctionData('aggregate3', [[[token, false, transfer]]]) });
  assert.equal(aggregate.children[0].to, token);
  assert.equal(aggregate.children[0].method, 'transfer(address,uint256)');
  const tooMany = decode({ to: vault, value: '0', operation: 0, data: batch.encodeFunctionData('multicall', [Array(101).fill('0x')]) });
  assert.match(tooMany.decodeError, /over 100 calls/);
  assert.equal(tooMany.children.length, 0);
});
