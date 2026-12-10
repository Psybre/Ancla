import crypto from 'node:crypto';
import { kp, st, tw, twsave, invoke, Operation, Address, addr, str, vec, map, sym, bytes, call, scValToNative, escrowScVal, TWF, OFFICIAL, i128, xdr, signerExt, smartSignerN, brief } from './twlib.mjs';
const admin = kp('admin'), owner = kp('owner'), guardian = kp('guardian'), agent = kp('agent');
const A = admin.publicKey();
const ownerSign = ids => ({ [tw.c.acct]: smartSignerN(tw.c.acct, owner, st.c.verifier, ids) });
const props = title => escrowScVal({ admin: A, approvers: [tw.c.acct], providers: [owner.publicKey()], receiver: guardian.publicKey(), releasers: [owner.publicKey()], resolvers: [agent.publicKey()], platform: guardian.publicKey(), token: st.c.xlm, amount: 500000000, title });
tw.c ??= {}; tw.tx ??= {};
const rec = (k, r) => { tw.tx[k] = brief(r); twsave(); console.log(k, JSON.stringify(brief(r))); if (!r.ok) process.exit(1); };
// 1) fresh guard account
if (!tw.c.acct) {
  const r = await invoke('deploy guard account', admin, Operation.createCustomContract({ address: new Address(A), wasmHash: Buffer.from(tw.h.guardAccount, 'hex'), salt: crypto.randomBytes(32),
    constructorArgs: [str('admin'), vec([signerExt(st.c.verifier, owner.rawPublicKey())]), map([]), addr(st.c.registry)] }), { [A]: admin });
  tw.c.acct = Address.fromScVal(r.r.returnValue).toString(); rec('deploy_account', r);
}
console.log('acct', tw.c.acct);
// 2) fund account with 300 XLM
if (!tw.tx.fund_account) rec('fund_account', await invoke('admin -> account 300 XLM', admin, call(st.c.xlm, 'transfer', addr(A), addr(tw.c.acct), i128(3000000000)), { [A]: admin }));
// 3) agent rule (Default, agent signer, no policies)
if (tw.agentRule == null) {
  const r = await invoke('add Default rule agent-any', owner, call(tw.c.acct, 'add_context_rule', vec([sym('Default')]), str('agent-any'), xdr.ScVal.scvVoid(), vec([signerExt(st.c.verifier, agent.rawPublicKey())]), map([])), ownerSign([0]));
  rec('add_agent_rule', r); tw.agentRule = scValToNative(r.r.returnValue).id; twsave();
}
console.log('agentRule', tw.agentRule);
// 4) official escrow E1 via official factory; (5) lookalikes L1 (control), L2 (guarded) direct
const parseAddr = r => scValToNative(r.r.returnValue)[0];
if (!tw.c.E1) {
  const r = await invoke('factory deploy official escrow E1', admin, call(TWF, 'tw_new_single_release_escrow', addr(A), bytes(Buffer.from(OFFICIAL, 'hex')), bytes(crypto.randomBytes(32)), sym('initialize_escrow'), vec([props('E1-official')]), vec([addr(A), bytes(Buffer.from(OFFICIAL, 'hex'))])), { [A]: admin });
  if (r.ok) tw.c.E1 = parseAddr(r); rec('deploy_E1_official_via_factory', r);
}
for (const n of ['L1', 'L2']) if (!tw.c[n]) {
  const d = await invoke('deploy look-alike ' + n, admin, Operation.createCustomContract({ address: new Address(A), wasmHash: Buffer.from(tw.h.lookalike, 'hex'), salt: crypto.randomBytes(32), constructorArgs: [addr(A), bytes(Buffer.from(OFFICIAL, 'hex'))] }), { [A]: admin });
  if (d.ok) tw.c[n] = Address.fromScVal(d.r.returnValue).toString(); rec('deploy_' + n + '_lookalike_direct', d);
  rec('init_' + n, await invoke('initialize ' + n, admin, call(tw.c[n], 'initialize_escrow', props(n + '-lookalike')), { [A]: admin }));
}
twsave(); console.log(JSON.stringify(tw.c));
