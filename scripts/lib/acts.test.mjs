import { test } from 'node:test';
import assert from 'node:assert/strict';
import { xdr } from './core.mjs';
import { stateForFleet, symbols } from './acts.mjs';

test('stateForFleet keeps this account and drops another fleet', () => {
  const account = 'C'.padEnd(56, 'A');
  const other = 'C'.padEnd(56, 'B');
  assert.deepEqual(stateForFleet(null, account), { fleetAccount: account });
  assert.equal(stateForFleet({ pending: ['x'] }, account).pending[0], 'x');
  assert.equal(stateForFleet({ pending: ['x'] }, account).fleetAccount, account);
  assert.deepEqual(stateForFleet({ fleetAccount: other, pending: ['x'] }, account), { fleetAccount: account });
});

test('symbols() reads ScSymbol as { bytes } and as plain Buffer/string', () => {
  assert.deepEqual(symbols({ type: 'scvSymbol', sym: { bytes: Buffer.from('upgrade_executed') } }), ['upgrade_executed']);
  assert.deepEqual(symbols({ type: 'scvSymbol', sym: Buffer.from('version') }), ['version']);
  assert.deepEqual(symbols([{ type: 'scvSymbol', sym: 'wasm_hash' }]), ['wasm_hash']);
});

test('symbols() on a real ScVal symbol round-trips', () => {
  const v = xdr.ScVal.fromXDR(xdr.ScVal.scvSymbol('executable_update').toXDR());
  assert.deepEqual(symbols(v), ['executable_update']);
});

import { parsePasskeyBody } from './acts.mjs';
const pk = '04' + 'ab'.repeat(64);

test('parsePasskeyBody accepts a 65-byte key and a credential id, rejects private/extra fields', () => {
  const { pub65, credentialId } = parsePasskeyBody({ publicKey: pk, credentialId: '0a0b0c' });
  assert.equal(pub65.length, 65);
  assert.deepEqual([...credentialId], [10, 11, 12]);
  assert.throws(() => parsePasskeyBody({ publicKey: pk, credentialId: '0a', privateKey: 'x' }), /unexpected field/);
  assert.throws(() => parsePasskeyBody({ publicKey: '05' + 'ab'.repeat(64), credentialId: '0a' }), /uncompressed/);
  assert.throws(() => parsePasskeyBody({ publicKey: pk.slice(2), credentialId: '0a' }), /65 bytes/);
  assert.throws(() => parsePasskeyBody({ publicKey: pk, credentialId: '' }), /credentialId/);
  assert.throws(() => parsePasskeyBody({ publicKey: pk, credentialId: 'abc' }), /credentialId/);
});
