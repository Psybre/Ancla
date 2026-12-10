import test from 'node:test';
import assert from 'node:assert/strict';
import { StrKey } from '@stellar/stellar-sdk';
import { passkeySigner, testPasskey } from './passkey-signer.mjs';
import { authDigest, xdr, G, scValToNative } from './core.mjs';
import { authDigest as vecDigest } from './webauthn-vectors.mjs';

const account = StrKey.encodeContract(Buffer.alloc(32, 0x11));
const verifier = StrKey.encodeContract(Buffer.alloc(32, 0x22));
const payload = Buffer.alloc(32, 7);

test('core authDigest equals the webauthn-vectors digest (same preimage encoding)', () => {
  assert.equal(
    authDigest(account, [1], payload).toString('hex'),
    vecDigest({ account, signaturePayload: payload, contextRuleIds: [1] }).toString('hex'),
  );
});

test('passkey signer returns an AuthPayload with rule ids and an External signer', async () => {
  const sign = passkeySigner(account, testPasskey(5), verifier, [1, 1]);
  const { signatureScVal, address } = await sign(null, payload);
  assert.equal(address, account);
  const sym = (v) => String(G(v, 'sym'));
  const m = G(signatureScVal, 'map');
  assert.deepEqual(m.map((e) => sym(G(e, 'key'))), ['context_rule_ids', 'signers']);
  assert.equal(G(G(m[0], 'val'), 'vec').length, 2); // one rule id per context
  const signers = G(G(m[1], 'val'), 'map');
  assert.equal(signers.length, 1);
  assert.equal(sym(G(G(signers[0], 'key'), 'vec')[0]), 'External');
  // sig_data is the XDR of a map with the three WebAuthn fields
  const sigBytes = scValToNative(G(signers[0], 'val'));
  const sigData = G(xdr.ScVal.fromXDR(Buffer.from(sigBytes)), 'map');
  assert.deepEqual(sigData.map((e) => sym(G(e, 'key'))), ['authenticator_data', 'client_data', 'signature']);
  assert.equal(scValToNative(G(sigData[2], 'val')).length, 64);
});
