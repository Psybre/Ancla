import { kp, st, tw, twsave, invoke, addr, vec, sym, u32, bytes, call, scValToNative, i128, xdr, smartSignerN, brief, server, TransactionBuilder, PASS, rpc, G } from './twlib.mjs';
import fs from 'node:fs'; import * as SDK from '@stellar/stellar-sdk';
const admin = kp('admin'), owner = kp('owner'), agent = kp('agent');
const acct = tw.c.acct, ver = st.c.verifier, OFF = '20acea4875ad1fa39b538e922f2561b5df7685cafe871958e87693e6d259b9c3';
const only = process.argv[2];
tw.t ??= {};
const rawSim = async op => { const a = await server.getAccount(admin.publicKey()); const tx = new TransactionBuilder(a, { fee: '100', networkPassphrase: PASS }).addOperation(op).setTimeout(60).build(); const s = await server.simulateTransaction(tx); return s.result.retval; };
const fund = async (E) => call(E, 'fund_escrow', addr(acct), await rawSim(call(E, 'get_escrow')), i128(500000000));
const approve = E => call(E, 'approve_milestones', vec([u32(0)]), addr(acct));
const agentSign = ids => ({ [acct]: smartSignerN(acct, agent, ver, ids) });
const ownerSign = ids => ({ [acct]: smartSignerN(acct, owner, ver, ids) });
const rid = tw.agentRule;
const step = async (k, fn) => { if (only && only !== k) return; if (tw.t[k]?.done) { console.log(k, 'already', JSON.stringify(tw.t[k].res)); return; } const res = await fn(); tw.t[k] = { done: true, res }; twsave(); console.log(k, JSON.stringify(res)); };
const forced = async (label, src, op, signers) => {
  let r = await invoke(label, src, op, signers);
  const first = brief(r);
  if (!r.ok && r.stage === 'sim2') { const f = await invoke(label + ' (forced submit)', src, op, {}, { reuseAuth: r.auth, forceData: new SDK.SorobanDataBuilder(r.data1).setResourceFee(50_000_000n).build() }); return { sim: first, forced: brief(f) }; }
  return { direct: first };
};
await step('C0_control_L1_fund_noguard', async () => brief(await invoke('control: agent funds look-alike L1 via account (no guard)', agent, await fund(tw.c.L1), agentSign([rid, rid]))));
await step('T1_set_guard', async () => brief(await invoke('owner: set_guard([fund_escrow, approve_milestones, release_funds], [official TW hash])', owner,
  call(acct, 'set_guard', vec([sym('fund_escrow'), sym('approve_milestones'), sym('release_funds')]), vec([bytes(Buffer.from(OFF, 'hex'))])), ownerSign([0]))));
await step('T2_fund_E1_official', async () => brief(await invoke('agent funds OFFICIAL escrow E1', agent, await fund(tw.c.E1), agentSign([rid, rid]))));
await step('T3_fund_L2_lookalike', async () => forced('agent funds LOOK-ALIKE L2 (guard on)', agent, await fund(tw.c.L2), agentSign([rid, rid])));
await step('T4_approve_E1_official', async () => brief(await invoke('account approves milestone on OFFICIAL E1', agent, approve(tw.c.E1), agentSign([rid]))));
await step('T5_approve_L1_lookalike', async () => forced('account approves milestone on LOOK-ALIKE L1 (guard on)', agent, approve(tw.c.L1), agentSign([rid])));
