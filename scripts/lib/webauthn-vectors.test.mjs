import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { StrKey } from '@stellar/stellar-sdk';
import { keyFromSeed, assertion, authDigest, lowS } from './webauthn-vectors.mjs';

const fixture = JSON.parse(
  fs.readFileSync(new URL('../../contracts/ancla-account/testdata/webauthn-vector.json', import.meta.url)),
);
const account = StrKey.encodeContract(Buffer.alloc(32, 0x11));
const base = { account, signaturePayload: Buffer.alloc(32, 7), contextRuleIds: [1] };

test('digest equals the fixture digest that the Rust test cross-checks', () => {
  assert.equal(authDigest(base).toString('hex'), fixture.digest);
});

test('assertion is verifiable with plain WebCrypto-style ECDSA and is low-S', () => {
  const { privateKey, pub65 } = keyFromSeed(5);
  const a = assertion({ privateKey, pub65, ...base });
  const msg = Buffer.concat([a.authenticatorData, crypto.createHash('sha256').update(a.clientData).digest()]);
  const pub = crypto.createPublicKey(privateKey);
  assert.ok(crypto.verify('sha256', msg, { key: pub, dsaEncoding: 'ieee-p1363' }, a.signature));
  const s = BigInt('0x' + a.signature.subarray(32).toString('hex'));
  assert.ok(s <= 0x7fffffff800000007fffffffffffffffde737d56d38bcf4279dce5617e3192a8n);
  assert.equal(a.key_data.length, 65 + 'credential-id-1'.length);
});

test('challenge is base64url(digest), 43 chars, no padding', () => {
  const { privateKey, pub65 } = keyFromSeed(5);
  const a = assertion({ privateKey, pub65, ...base });
  const challenge = JSON.parse(a.clientData.toString()).challenge;
  assert.equal(challenge.length, 43);
  assert.equal(challenge, a.digest.toString('base64url'));
});

test('lowS is idempotent', () => {
  const raw = crypto.randomBytes(64);
  assert.deepEqual(lowS(lowS(raw)), lowS(raw));
});
