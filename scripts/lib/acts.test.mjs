import { test } from 'node:test';
import assert from 'node:assert/strict';
import { xdr } from './core.mjs';
import { symbols } from './acts.mjs';

test('symbols() reads ScSymbol as { bytes } and as plain Buffer/string', () => {
  assert.deepEqual(symbols({ type: 'scvSymbol', sym: { bytes: Buffer.from('upgrade_executed') } }), ['upgrade_executed']);
  assert.deepEqual(symbols({ type: 'scvSymbol', sym: Buffer.from('version') }), ['version']);
  assert.deepEqual(symbols([{ type: 'scvSymbol', sym: 'wasm_hash' }]), ['wasm_hash']);
});

test('symbols() on a real ScVal symbol round-trips', () => {
  const v = xdr.ScVal.fromXDR(xdr.ScVal.scvSymbol('executable_update').toXDR());
  assert.deepEqual(symbols(v), ['executable_update']);
});
