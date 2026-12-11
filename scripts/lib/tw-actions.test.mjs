import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expectedReceiverCode } from './tw-actions.mjs';

test('expectedReceiverCode picks #107 / #109 / #110 and refuses to guess otherwise', () => {
  assert.equal(expectedReceiverCode({ pinned: null, resolved: 'b', revoked: false }), 107);
  assert.equal(expectedReceiverCode({ pinned: 'a', resolved: 'b', revoked: false }), 109);
  assert.equal(expectedReceiverCode({ pinned: 'b', resolved: 'b', revoked: true }), 110);
  assert.equal(expectedReceiverCode({ pinned: 'b', resolved: 'b', revoked: false }), null);
});
