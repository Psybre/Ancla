// Software WebAuthn (passkey) assertion generator for Ancla accounts (T-05).
//
// Produces exactly what a browser would return for `navigator.credentials.get`, but signed with a
// P-256 key held in memory, so tests and CI need no browser. Formats confirmed from
// OpenZeppelin stellar-contracts@1f88887 (verifiers/webauthn.rs, smart_account/storage.rs):
//   digest      = sha256( XDR(AuthDigestPreimage{ account, signature_payload, context_rule_ids }) )
//   challenge   = base64url(digest), no padding (43 chars), placed in clientDataJSON
//   signed msg  = authenticatorData || sha256(clientDataJSON)   (ECDSA-SHA256 over that message)
//   signature   = raw r||s, 64 bytes, LOW-S REQUIRED (the Soroban host rejects high-S: observed)
//   key_data    = 65-byte uncompressed public key || credential id
//   sig_data    = XDR(ScVal map { authenticator_data, client_data, signature })
//   authenticatorData flags must have UP (0x01) and UV (0x04) set.
//
// No secrets: the demo key is derived from a fixed public test seed and is test-only.
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import { Address, StrKey, xdr } from '@stellar/stellar-sdk';

// P-256 group order n and n/2, for low-S normalization.
const N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const HALF_N = N >> 1n;

const b64url = (buf) => Buffer.from(buf).toString('base64url'); // Node: no padding
const hex = (buf) => Buffer.from(buf).toString('hex');
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest();

/** Deterministic TEST-ONLY P-256 key from a 32-byte seed (never a real passkey). */
export function keyFromSeed(seedByte = 5) {
  const d = Buffer.alloc(32, seedByte);
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(d);
  const pub = ecdh.getPublicKey(); // 65 bytes, uncompressed (0x04 || X || Y)
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    d: b64url(d),
    x: b64url(pub.subarray(1, 33)),
    y: b64url(pub.subarray(33, 65)),
  };
  return { privateKey: crypto.createPrivateKey({ key: jwk, format: 'jwk' }), pub65: pub };
}

/** key_data = 65-byte public key || credential id. */
export const keyData = (pub65, credentialId) =>
  Buffer.concat([pub65, Buffer.from(credentialId)]);

const sym = (s) => xdr.ScVal.scvSymbol(s);
const bytes = (b) => xdr.ScVal.scvBytes(Buffer.from(b));
const map = (entries) =>
  xdr.ScVal.scvMap(entries.map(([k, v]) => new xdr.ScMapEntry({ key: sym(k), val: v })));

/** XDR of the `AuthDigestPreimage` contracttype struct (map keys sorted alphabetically). */
export function preimageXdr({ account, signaturePayload, contextRuleIds }) {
  return map([
    ['account', new Address(account).toScVal()],
    ['context_rule_ids', xdr.ScVal.scvVec(contextRuleIds.map((i) => xdr.ScVal.scvU32(i)))],
    ['signature_payload', bytes(signaturePayload)],
  ]).toXDR();
}

export const authDigest = (p) => sha256(preimageXdr(p));

/** Low-S normalize a raw 64-byte r||s signature. */
export function lowS(raw) {
  const r = raw.subarray(0, 32);
  let s = BigInt('0x' + hex(raw.subarray(32)));
  if (s > HALF_N) s = N - s;
  return Buffer.concat([r, Buffer.from(s.toString(16).padStart(64, '0'), 'hex')]);
}

/**
 * Build a passkey assertion for an Ancla account auth entry.
 * Options: flags (default UP|UV = 0x05), challenge (override), highS (force high-S, for negative tests).
 */
export function assertion({
  privateKey,
  pub65,
  credentialId = 'credential-id-1',
  account,
  signaturePayload,
  contextRuleIds,
  flags = 0x05,
  challenge,
  highS = false,
  origin = 'https://ancla.test',
}) {
  const digest = authDigest({ account, signaturePayload, contextRuleIds });
  const clientData = Buffer.from(
    JSON.stringify({
      type: 'webauthn.get',
      challenge: challenge ?? b64url(digest),
      origin,
      crossOrigin: false,
    }),
  );
  const authenticatorData = Buffer.alloc(37); // rpIdHash(32) || flags(1) || signCount(4)
  authenticatorData[32] = flags;

  const message = Buffer.concat([authenticatorData, sha256(clientData)]);
  let signature = crypto.sign('sha256', message, { key: privateKey, dsaEncoding: 'ieee-p1363' });
  signature = lowS(signature);
  if (highS) {
    const s = BigInt('0x' + hex(signature.subarray(32)));
    signature = Buffer.concat([
      signature.subarray(0, 32),
      Buffer.from((N - s).toString(16).padStart(64, '0'), 'hex'),
    ]);
  }
  const sigDataXdr = map([
    ['authenticator_data', bytes(authenticatorData)],
    ['client_data', bytes(clientData)],
    ['signature', bytes(signature)],
  ]).toXDR();
  return {
    digest,
    clientData,
    authenticatorData,
    signature,
    sigDataXdr,
    key_data: keyData(pub65, credentialId),
  };
}

// ---- CLI: write the cross-language fixture consumed by the Rust test ----
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { privateKey, pub65 } = keyFromSeed(5);
  const account = StrKey.encodeContract(Buffer.alloc(32, 0x11));
  const signaturePayload = Buffer.alloc(32, 7);
  const contextRuleIds = [1];
  const a = assertion({ privateKey, pub65, account, signaturePayload, contextRuleIds });
  const vector = {
    note: 'Generated by scripts/lib/webauthn-vectors.mjs with a TEST-ONLY key. No secrets.',
    account,
    signature_payload: hex(signaturePayload),
    context_rule_ids: contextRuleIds,
    digest: hex(a.digest),
    key_data: hex(a.key_data),
    authenticator_data: hex(a.authenticatorData),
    client_data: hex(a.clientData),
    signature: hex(a.signature),
    sig_data_xdr: hex(a.sigDataXdr),
  };
  const out = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../contracts/ancla-account/testdata/webauthn-vector.json',
  );
  fs.writeFileSync(out, JSON.stringify(vector, null, 2) + '\n');
  console.log('wrote', path.relative(process.cwd(), out));
}
