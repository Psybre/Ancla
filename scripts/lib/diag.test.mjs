import test from 'node:test';
import assert from 'node:assert/strict';
import { walk } from './diag.mjs';

// Shapes observed from a real testnet diagnostic event (stellar-sdk 17).
const err = (e) => ({ type: 'scvError', error: e });

test('walk extracts contract codes, host errors and strings', () => {
  const errors = [];
  const strings = [];
  walk(err({ type: 'sceContract', contractCode: 102 }), errors, strings);
  walk(err({ type: 'sceAuth', code: 'invalid_action' }), errors, strings);
  walk({ type: 'scvVec', vec: [{ type: 'scvString', str: 'failed account authentication' }, err({ type: 'sceContract', contractCode: 3 })] }, errors, strings);
  walk({ type: 'scvMap', map: [{ key: { type: 'scvSymbol', sym: 'k' }, val: err({ type: 'sceContract', contractCode: 7 }) }] }, errors, strings);
  assert.deepEqual(errors.filter((e) => e.type === 'contract').map((e) => e.code), [102, 3, 7]);
  assert.deepEqual(errors.find((e) => e.type === 'auth'), { type: 'auth', code: 'invalid_action' });
  assert.deepEqual(strings, ['failed account authentication']);
});
