// Trustless Work helpers for act 3 (T-15). Ported from the PoC twlib.mjs. No secrets.
import { server, PASS, TransactionBuilder, xdr, Address, scValToNative, nativeToScVal, G, sym, str, vec, u32, addr, bytes } from './core.mjs';
import { Account } from '@stellar/stellar-sdk';

/** Official single-release factory (testnet, observed 2026-12-08/10). RECONFIRM before use: TW can redeploy. */
export const TW_FACTORY = process.env.TW_FACTORY ?? 'CD4UZWN7MRMW7B6C74F6ES4YMKTZGGN6UBRSDCA5QKNQSRZYS6EPTZEQ';

export const i128 = (n) => nativeToScVal(BigInt(n), { type: 'i128' });
export const bool = (b) => xdr.ScVal.scvBool(b);
/** ScMap with symbol keys sorted (Soroban requires sorted keys). */
export const smap = (o) => xdr.ScVal.scvMap(Object.keys(o).sort().map((k) => new xdr.ScMapEntry({ key: sym(k), val: o[k] })));

export function escrowScVal({ admin, approvers, providers, receiver, releasers, resolvers, platform, token, amount, title }) {
  return smap({
    amount: i128(amount),
    description: str('Ancla x Trustless Work demo (testnet)'),
    dispute: smap({ is_disputed: bool(false), reason: str(''), resolved: bool(false) }),
    engagement_id: str('ancla-' + title),
    milestones: vec([smap({
      approvals: smap({ approval_count: u32(0), approved_by: vec([]), target: u32(1) }),
      description: str('Milestone 1'), evidence: str(''), status: str('Pending'),
    })]),
    platform_fee: u32(0), receiver_memo: u32(0), released: bool(false),
    roles: smap({
      admin: addr(admin), approvers: vec(approvers.map(addr)), dispute_resolvers: vec(resolvers.map(addr)), observers: vec([]),
      platform: addr(platform), receiver: addr(receiver), release_signers: vec(releasers.map(addr)), service_providers: vec(providers.map(addr)),
    }),
    title: str(title), trustline: smap({ address: addr(token) }),
  });
}

/** Reads the factory's approved escrow wasm hash from ITS storage (DataKey::ApprovedWasmHash, persistent). */
export async function factoryApprovedHash(factory = TW_FACTORY) {
  const key = xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
    contract: new Address(factory).toScAddress(),
    key: xdr.ScVal.scvVec([sym('ApprovedWasmHash')]),
    durability: typeof xdr.ContractDataDurability.persistent === 'function' ? xdr.ContractDataDurability.persistent() : xdr.ContractDataDurability.persistent,
  }));
  const r = await server.getLedgerEntries(key);
  const e = r.entries?.[0];
  if (!e) throw new Error('ApprovedWasmHash not found in the factory storage: factory moved? reconfirm TW_FACTORY');
  const cd = G(e.val, 'contractData') ?? G(G(e, 'val'), 'value');
  return Buffer.from(scValToNative(G(cd, 'val'))).toString('hex');
}

/** Raw ScVal return value of a read-only call (needed to pass the Escrow struct back to fund_escrow). */
export async function rawSim(sourceAddress, op) {
  const acct = await server.getAccount(sourceAddress);
  const tx = new TransactionBuilder(new Account(sourceAddress, acct.sequenceNumber()), { fee: '100', networkPassphrase: PASS }).addOperation(op).setTimeout(60).build();
  const sim = await server.simulateTransaction(tx);
  if (!sim.result) throw new Error('simulation failed: ' + String(sim.error).slice(0, 300));
  return sim.result.retval;
}
