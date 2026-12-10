// Auth digest, WebAuthn sig_data and AuthPayload XDR for an Ancla account.
// Byte layout is the one T-05 confirmed against OpenZeppelin stellar-contracts@1f88887:
//   digest   = sha256(XDR(AuthDigestPreimage))
//   challenge in clientDataJSON = base64url(digest) without padding
//   sig_data = XDR(ScMap { authenticator_data, client_data, signature })
//   AuthPayload = contracttype map { context_rule_ids, signers }
//   Signer::External = ScVec [Symbol("External"), verifier Address, key_data Bytes]
import { Address, xdr } from '@stellar/stellar-sdk';

const symbol = (name: string) => xdr.ScVal.scvSymbol(name);
const scvBytes = (data: Uint8Array) => xdr.ScVal.scvBytes(data);

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const length = Math.min(a.length, b.length);
  for (let i = 0; i < length; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return a.length - b.length;
}

function sortedMap(entries: [xdr.ScVal, xdr.ScVal][]): xdr.ScVal {
  const sorted = [...entries].sort((a, b) => compareBytes(a[0].toXDR(), b[0].toXDR()));
  return xdr.ScVal.scvMap(sorted.map(([key, val]) => new xdr.ScMapEntry({ key, val })));
}

/** Contracttype maps are ordered by symbol name, which is how the Rust SDK emits them. */
function namedMap(entries: [string, xdr.ScVal][]): xdr.ScVal {
  const sorted = [...entries].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return xdr.ScVal.scvMap(sorted.map(([name, val]) => new xdr.ScMapEntry({ key: symbol(name), val })));
}

/** XDR of AuthDigestPreimage. Map keys are alphabetical, matching the contracttype. */
export function preimageXdr(args: {
  account: string;
  signaturePayload: Uint8Array;
  contextRuleIds: number[];
}): Uint8Array {
  if (args.signaturePayload.length !== 32) {
    throw new Error('signature_payload must be 32 bytes');
  }
  return Uint8Array.from(namedMap([
    ['account', new Address(args.account).toScVal()],
    [
      'context_rule_ids',
      xdr.ScVal.scvVec(args.contextRuleIds.map((id) => xdr.ScVal.scvU32(id))),
    ],
    ['signature_payload', scvBytes(args.signaturePayload)],
  ]).toXdr());
}

export async function authDigest(args: {
  account: string;
  signaturePayload: Uint8Array;
  contextRuleIds: number[];
}): Promise<Uint8Array> {
  const encoded = preimageXdr(args);
  const copy = new Uint8Array(encoded.byteLength);
  copy.set(encoded);
  const hash = await crypto.subtle.digest('SHA-256', copy.buffer);
  return new Uint8Array(hash);
}

/** Base64url without padding, which is what the browser writes into clientDataJSON.challenge. */
export function base64url(bytes: Uint8Array): string {
  const bin = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  return btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

/** XDR ScVal of WebAuthnSigData. `signature` must already be 64-byte low-S r||s. */
export function sigDataXdr(parts: {
  authenticatorData: Uint8Array;
  clientData: Uint8Array;
  signature: Uint8Array;
}): Uint8Array {
  if (parts.signature.length !== 64) {
    throw new Error('signature must be 64 bytes');
  }
  return Uint8Array.from(
    namedMap([
      ['authenticator_data', scvBytes(parts.authenticatorData)],
      ['client_data', scvBytes(parts.clientData)],
      ['signature', scvBytes(parts.signature)],
    ]).toXdr(),
  );
}

function externalSigner(verifier: string, keyData: Uint8Array): xdr.ScVal {
  return xdr.ScVal.scvVec([
    symbol('External'),
    new Address(verifier).toScVal(),
    scvBytes(keyData),
  ]);
}

/**
 * XDR of AuthPayload. `sigData` is the raw XDR bytes of WebAuthnSigData
 * (the Bytes value stored in the signers map, not a nested ScVal).
 */
export function authPayloadXdr(args: {
  verifier: string;
  keyData: Uint8Array;
  sigData: Uint8Array;
  contextRuleIds: number[];
}): Uint8Array {
  const signers = sortedMap([[externalSigner(args.verifier, args.keyData), scvBytes(args.sigData)]]);
  return Uint8Array.from(
    namedMap([
      ['context_rule_ids', xdr.ScVal.scvVec(args.contextRuleIds.map((id) => xdr.ScVal.scvU32(id)))],
      ['signers', signers],
    ]).toXdr(),
  );
}
