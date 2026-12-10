import * as L from './lib.mjs';
import * as SDK from '@stellar/stellar-sdk';
import fs from 'node:fs';
export * from './lib.mjs';
export const TWF = 'CD4UZWN7MRMW7B6C74F6ES4YMKTZGGN6UBRSDCA5QKNQSRZYS6EPTZEQ'; // official TW single-release factory (testnet, 2026-12-08)
export const OFFICIAL = '20acea4875ad1fa39b538e922f2561b5df7685cafe871958e87693e6d259b9c3';
export const TWS = '/workspace/hackathon-db/ancla-probe/tw-state.json';
export const tw = fs.existsSync(TWS) ? JSON.parse(fs.readFileSync(TWS)) : {};
export const twsave = () => fs.writeFileSync(TWS, JSON.stringify(tw, null, 2));
export const i128 = n => L.nativeToScVal(BigInt(n), { type: 'i128' });
export const bool = b => L.xdr.ScVal.scvBool(b);
// ScMap with keys sorted (Soroban requires sorted keys)
export const smap = o => L.xdr.ScVal.scvMap(Object.keys(o).sort().map(k => new L.xdr.ScMapEntry({ key: L.sym(k), val: o[k] })));
export function escrowScVal({ admin, approvers, providers, receiver, releasers, resolvers, platform, token, amount, title }) {
  const A = a => L.addr(a);
  return smap({
    amount: i128(amount), description: L.str('Ancla x Trustless Work probe (testnet)'),
    dispute: smap({ is_disputed: bool(false), reason: L.str(''), resolved: bool(false) }),
    engagement_id: L.str('ancla-' + title), milestones: L.vec([smap({
      approvals: smap({ approval_count: L.u32(0), approved_by: L.vec([]), target: L.u32(1) }),
      description: L.str('Milestone 1'), evidence: L.str(''), status: L.str('Pending') })]),
    platform_fee: L.u32(0), receiver_memo: L.u32(0), released: bool(false),
    roles: smap({ admin: A(admin), approvers: L.vec(approvers.map(A)), dispute_resolvers: L.vec(resolvers.map(A)), observers: L.vec([]),
      platform: A(platform), receiver: A(receiver), release_signers: L.vec(releasers.map(A)), service_providers: L.vec(providers.map(A)) }),
    title: L.str(title), trustline: smap({ address: A(token) }) });
}
// signer for N contexts: one rule id per context
export function smartSignerN(account, signerKp, verifier, ruleIds) {
  const ids = L.vec(ruleIds.map(L.u32));
  return async (_pre, payload) => {
    const pre = L.map([[L.sym('account'), L.addr(account)], [L.sym('context_rule_ids'), ids], [L.sym('signature_payload'), L.bytes(payload)]]);
    const sig = signerKp.sign(L.sha256(pre.toXDR()));
    const ap = L.map([[L.sym('context_rule_ids'), ids], [L.sym('signers'), L.map([[L.signerExt(verifier, signerKp.rawPublicKey()), L.bytes(sig)]])]]);
    return { signatureScVal: ap, address: account };
  };
}
export const brief = r => ({ ok: r.ok, stage: r.stage, hash: r.hash, fee: r.feeCharged, res: r.resources, err: r.error ? String(r.error).slice(0, 200) : undefined });
