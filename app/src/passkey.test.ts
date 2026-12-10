import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StrKey, xdr } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';
import { authDigest, authPayloadXdr, base64url, preimageXdr, sigDataXdr } from './auth-payload';
import { derToRaw, keyData, lowS, spkiToUncompressed } from './passkey';

const here = dirname(fileURLToPath(import.meta.url));
const vector = JSON.parse(
  readFileSync(resolve(here, '../../contracts/ancla-account/testdata/webauthn-vector.json'), 'utf8'),
) as {
  account: string;
  signature_payload: string;
  context_rule_ids: number[];
  digest: string;
  key_data: string;
  authenticator_data: string;
  client_data: string;
  signature: string;
  sig_data_xdr: string;
};

const fromHex = (hex: string) => Uint8Array.from(Buffer.from(hex, 'hex'));
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');

const signaturePayload = fromHex(vector.signature_payload);
const authenticatorData = fromHex(vector.authenticator_data);
const clientData = fromHex(vector.client_data);
const signature = fromHex(vector.signature);

describe('T-05 vector', () => {
  it('builds the same auth digest', async () => {
    const digest = await authDigest({
      account: vector.account,
      signaturePayload,
      contextRuleIds: vector.context_rule_ids,
    });
    expect(hex(digest)).toBe(vector.digest);
    expect(preimageXdr({
      account: vector.account,
      signaturePayload,
      contextRuleIds: vector.context_rule_ids,
    }).length).toBeGreaterThan(0);
  });

  it('puts base64url(digest) in the fixture clientDataJSON', async () => {
    const digest = await authDigest({
      account: vector.account,
      signaturePayload,
      contextRuleIds: vector.context_rule_ids,
    });
    const challenge = base64url(digest);
    expect(challenge.endsWith('=')).toBe(false);
    expect(new TextDecoder().decode(clientData)).toContain(`"challenge":"${challenge}"`);
  });

  it('packs sig_data to the fixture XDR', () => {
    const packed = sigDataXdr({ authenticatorData, clientData, signature });
    expect(hex(packed)).toBe(vector.sig_data_xdr);
  });

  it('keeps the fixture signature low-S and flips a high-S back', () => {
    expect(hex(lowS(signature))).toBe(vector.signature);
    const high = signature.slice();
    const n = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
    let s = 0n;
    for (const byte of signature.slice(32)) s = (s << 8n) + BigInt(byte);
    let flipped = n - s;
    for (let i = 63; i >= 32; i -= 1) {
      high[i] = Number(flipped & 0xffn);
      flipped >>= 8n;
    }
    expect(hex(lowS(high))).toBe(vector.signature);
  });

  it('round-trips the fixture signature through DER', () => {
    const der = rawToDer(signature);
    expect(hex(derToRaw(der))).toBe(vector.signature);
  });

  it('embeds the fixture key_data and sig_data inside AuthPayload', () => {
    const verifier = StrKey.encodeContract(Buffer.alloc(32, 0x22));
    const payload = authPayloadXdr({
      verifier,
      keyData: fromHex(vector.key_data),
      sigData: fromHex(vector.sig_data_xdr),
      contextRuleIds: vector.context_rule_ids,
    });
    const root = xdr.ScVal.fromXDR(payload);
    if (root.type !== 'scvMap' || !root.map) throw new Error('AuthPayload is not a map');
    const fields = new Map(root.map.map((entry) => [entry.key.value, entry.val]));
    const rules = fields.get('context_rule_ids');
    if (!rules || rules.type !== 'scvVec' || !rules.vec) throw new Error('missing rules');
    expect(rules.vec.map((value) => (value.type === 'scvU32' ? value.u32 : -1))).toEqual(vector.context_rule_ids);
    const signers = fields.get('signers');
    if (!signers || signers.type !== 'scvMap' || !signers.map?.[0]) throw new Error('missing signer');
    const signer = signers.map[0];
    if (signer.key.type !== 'scvVec' || !signer.key.vec) throw new Error('signer is not a vec');
    const variant = signer.key.vec;
    expect(variant[0].type === 'scvSymbol' ? variant[0].value : '').toBe('External');
    expect(signer.val.type === 'scvBytes' ? hex(signer.val.bytes.value) : '').toBe(vector.sig_data_xdr);
    expect(variant[2].type === 'scvBytes' ? hex(variant[2].bytes.value) : '').toBe(vector.key_data);
  });
});

describe('key bytes', () => {
  it('concatenates the 65-byte key and the credential id', () => {
    const pub = fromHex(vector.key_data).slice(0, 65);
    const credentialId = new TextEncoder().encode('credential-id-1');
    expect(hex(keyData(pub, credentialId))).toBe(vector.key_data);
  });

  it('reads an uncompressed point from the end of an SPKI blob', () => {
    const point = fromHex(vector.key_data).slice(0, 65);
    const spki = new Uint8Array(26 + 65);
    spki.set(point, 26);
    expect(hex(spkiToUncompressed(spki))).toBe(hex(point));
  });
});

function rawToDer(raw: Uint8Array): Uint8Array {
  const encode = (component: Uint8Array) => {
    let body = component;
    while (body.length > 1 && body[0] === 0) body = body.slice(1);
    const needsPad = (body[0] & 0x80) !== 0;
    const out = new Uint8Array((needsPad ? 1 : 0) + body.length);
    if (needsPad) out[0] = 0;
    out.set(body, needsPad ? 1 : 0);
    return out;
  };
  const r = encode(raw.slice(0, 32));
  const s = encode(raw.slice(32));
  const body = new Uint8Array(2 + r.length + 2 + s.length);
  body[0] = 0x02;
  body[1] = r.length;
  body.set(r, 2);
  body[2 + r.length] = 0x02;
  body[3 + r.length] = s.length;
  body.set(s, 4 + r.length);
  const sequence = new Uint8Array(2 + body.length);
  sequence[0] = 0x30;
  sequence[1] = body.length;
  sequence.set(body, 2);
  return sequence;
}
