// Browser passkey client. The challenge bytes are the 32-byte auth digest from
// auth-payload.ts, not the raw host signature_payload. T-05 (c): the verifier
// rejects high-S, so signatures are normalized before they are packed.
//
// rpId is the page hostname. A passkey created on localhost will not work on
// another domain (AGENTS.md §3.7).

function copyBytes(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copy.set(bytes);
  return copy;
}

const N = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
const HALF_N = N >> 1n;

export function rpId(): string {
  return window.location.hostname;
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) + BigInt(byte);
  return value;
}

function bigIntTo32(value: bigint): Uint8Array {
  const out = new Uint8Array(32);
  let rest = value;
  for (let i = 31; i >= 0; i -= 1) {
    out[i] = Number(rest & 0xffn);
    rest >>= 8n;
  }
  return out;
}

function pad32(component: Uint8Array): Uint8Array {
  let body = component;
  while (body.length > 1 && body[0] === 0) body = body.slice(1);
  if (body.length > 32) throw new Error('ECDSA component is longer than 32 bytes');
  const out = new Uint8Array(32);
  out.set(body, 32 - body.length);
  return out;
}

/** DER ECDSA signature from a WebAuthn authenticator to raw r||s. */
export function derToRaw(der: Uint8Array): Uint8Array {
  if (der[0] !== 0x30) throw new Error('not a DER sequence');
  let index = 2;
  if ((der[1] & 0x80) !== 0) index = 2 + (der[1] & 0x7f);
  if (der[index] !== 0x02) throw new Error('missing r');
  const rLength = der[index + 1];
  const r = der.slice(index + 2, index + 2 + rLength);
  index += 2 + rLength;
  if (der[index] !== 0x02) throw new Error('missing s');
  const sLength = der[index + 1];
  const s = der.slice(index + 2, index + 2 + sLength);
  const raw = new Uint8Array(64);
  raw.set(pad32(r), 0);
  raw.set(pad32(s), 32);
  return raw;
}

/** Flip s when it is greater than n/2. High-S fails on-chain with Error(Crypto, InvalidInput). */
export function lowS(raw: Uint8Array): Uint8Array {
  if (raw.length !== 64) throw new Error('signature must be 64 bytes');
  const s = bytesToBigInt(raw.slice(32));
  if (s <= HALF_N) return raw.slice();
  const out = raw.slice();
  out.set(bigIntTo32(N - s), 32);
  return out;
}

/** SPKI SubjectPublicKeyInfo from getPublicKey() to the 65-byte uncompressed point. */
export function spkiToUncompressed(spki: Uint8Array): Uint8Array {
  if (spki.length === 65 && spki[0] === 0x04) return spki.slice();
  if (spki.length >= 65 && spki[spki.length - 65] === 0x04) return spki.slice(spki.length - 65);
  throw new Error('expected an uncompressed P-256 public key');
}

export function keyData(publicKey65: Uint8Array, credentialId: Uint8Array): Uint8Array {
  if (publicKey65.length !== 65 || publicKey65[0] !== 0x04) {
    throw new Error('public key must be 65 uncompressed bytes');
  }
  const out = new Uint8Array(65 + credentialId.length);
  out.set(publicKey65, 0);
  out.set(credentialId, 65);
  return out;
}

export type CreatedPasskey = {
  keyData: Uint8Array;
  credentialId: Uint8Array;
  publicKey: Uint8Array;
};

export async function createPasskey(opts?: { rpId?: string; userName?: string }): Promise<CreatedPasskey> {
  if (!window.PublicKeyCredential) throw new Error('This browser has no WebAuthn');
  const id = opts?.rpId ?? rpId();
  const userId = crypto.getRandomValues(new Uint8Array(16));
  const credential = (await navigator.credentials.create({
    publicKey: {
      rp: { name: 'Ancla', id },
      user: { id: copyBytes(userId), name: opts?.userName ?? 'ancla', displayName: 'Ancla' },
      challenge: copyBytes(crypto.getRandomValues(new Uint8Array(32))),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
      attestation: 'none',
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error('The passkey was not created');
  const response = credential.response as AuthenticatorAttestationResponse;
  const spki = response.getPublicKey();
  if (!spki) throw new Error('The browser did not return the public key');
  if (response.getPublicKeyAlgorithm() !== -7) throw new Error('The passkey is not ES256');
  const publicKey = spkiToUncompressed(new Uint8Array(spki));
  const credentialId = new Uint8Array(credential.rawId);
  return { keyData: keyData(publicKey, credentialId), credentialId, publicKey };
}

export type SignedAssertion = {
  authenticatorData: Uint8Array;
  clientData: Uint8Array;
  signature: Uint8Array;
};

/** `challenge32` is the auth digest. The browser base64url-encodes it into clientDataJSON. */
export async function signPayload(args: {
  challenge32: Uint8Array;
  credentialId: Uint8Array;
  rpId?: string;
}): Promise<SignedAssertion> {
  if (args.challenge32.length !== 32) throw new Error('the challenge must be 32 bytes');
  const credential = (await navigator.credentials.get({
    publicKey: {
      challenge: copyBytes(args.challenge32),
      rpId: args.rpId ?? rpId(),
      allowCredentials: [{ type: 'public-key', id: copyBytes(args.credentialId) }],
      userVerification: 'required',
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error('The challenge was not signed');
  const response = credential.response as AuthenticatorAssertionResponse;
  return {
    authenticatorData: new Uint8Array(response.authenticatorData),
    clientData: new Uint8Array(response.clientDataJSON),
    signature: lowS(derToRaw(new Uint8Array(response.signature))),
  };
}
