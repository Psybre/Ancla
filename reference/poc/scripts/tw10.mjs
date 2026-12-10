import crypto from 'node:crypto'; import fs from 'node:fs'; import * as SDK from '@stellar/stellar-sdk';
import { kp, st, tw, twsave, invoke, Operation, Address, addr, str, vec, map, sym, u32, bytes, call, scValToNative, escrowScVal, TWF, OFFICIAL, i128, xdr, signerExt, smartSignerN, brief, simulateRead } from './twlib.mjs';
const admin = kp('admin'), owner = kp('owner'), guardian = kp('guardian'), agent = kp('agent');
const A = admin.publicKey(); const X = st.c.xlm, V = st.c.verifier;
tw.r ??= { c: {}, tx: {} }; const R = tw.r;
const hx = h => Buffer.from(h, 'hex');
const rec = (k, r) => { R.tx[k] = brief(r); twsave(); console.log(k, JSON.stringify(brief(r))); if (!r.ok && !k.startsWith('X_')) process.exit(1); return r; };
const ownerSign = ids => ({ [R.c.acct]: smartSignerN(R.c.acct, owner, V, ids) });
const agentSign = ids => ({ [R.c.acct]: smartSignerN(R.c.acct, agent, V, ids) });
const forced = async (k, label, src, op, signers) => {
  const r = await invoke(label, src, op, signers); const first = brief(r);
  if (r.ok) { R.tx[k] = { UNEXPECTED_PASS: first }; twsave(); console.log(k, 'UNEXPECTED PASS', JSON.stringify(first)); return; }
  if (r.stage === 'sim2') { const f = await invoke(label + ' (forced submit)', src, op, {}, { reuseAuth: r.auth, forceData: new SDK.SorobanDataBuilder(r.data1).setResourceFee(50_000_000n).build() }); R.tx[k] = { sim: first, forced: brief(f) }; }
  else R.tx[k] = { sim: first };
  twsave(); console.log(k, JSON.stringify(R.tx[k]));
};
const step = async (k, fn) => { if (R.tx[k]) { console.log(k, 'already'); return; } await fn(); };
// ---- S0 setup
if (!R.h) { const r = await invoke('upload receiver-pin account', admin, Operation.uploadContractWasm({ wasm: fs.readFileSync('../src/oz/target/wasm32v1-none/release/ancla_receiver_pin_account.wasm') }), {}); R.h = Buffer.from(scValToNative(r.r.returnValue)).toString('hex'); rec('upload_account', r); twsave(); }
const dep = async (name, wasmHex, args, key) => step(key, async () => { const r = await invoke('deploy ' + name, admin, Operation.createCustomContract({ address: new Address(A), wasmHash: hx(wasmHex), salt: crypto.randomBytes(32), constructorArgs: args }), { [A]: admin }); if (r.ok) R.c[name] = Address.fromScVal(r.r.returnValue).toString(); rec(key, r); });
await dep('registry', st.hash.registry, [addr(A)], 'deploy_registry');
await dep('acct', R.h, [str('admin'), vec([signerExt(V, owner.rawPublicKey())]), map([]), addr(R.c.registry)], 'deploy_account');
await step('fund_account', async () => rec('fund_account', await invoke('fund acct 300 XLM', admin, call(X, 'transfer', addr(A), addr(R.c.acct), i128(3000000000)), { [A]: admin })));
await step('add_agent_rule', async () => { const r = await invoke('agent rule', owner, call(R.c.acct, 'add_context_rule', vec([sym('Default')]), str('agent-any'), xdr.ScVal.scvVoid(), vec([signerExt(V, agent.rawPublicKey())]), map([])), ownerSign([0])); R.rule = scValToNative(r.r.returnValue).id; rec('add_agent_rule', r); });
await step('set_guard', async () => rec('set_guard', await invoke('set_guard official escrow hash', owner, call(R.c.acct, 'set_guard', vec(['fund_escrow', 'approve_milestones', 'release_funds', 'approve_and_release_milestones'].map(sym)), vec([bytes(hx(OFFICIAL))])), ownerSign([0]))));
const rid = R.rule;
// ---- S1 receiver on a Mainspring tag
await step('create_tag', async () => rec('create_tag', await invoke('spring.create_tag(receptor, A)', admin, call(st.c.spring, 'create_tag', str('receptor'), bytes(hx(st.hash.tipA)), xdr.ScVal.scvU64(0n)), { [A]: admin })));
await step('deploy_receiver', async () => { const r = await invoke('deploy receiver jar3 on tag receptor', admin, Operation.createCustomContract({ address: new Address(A), externalRef: { owner: st.c.spring, tag: 'receptor' }, salt: crypto.randomBytes(32), constructorArgs: [addr(owner.publicKey()), addr(X)] }), { [A]: admin }); if (r.ok) R.c.rcv = Address.fromScVal(r.r.returnValue).toString(); rec('deploy_receiver', r); });
console.log(JSON.stringify(R.c));
// ---- S2 official escrow with C receiver + C approver/release_signer
await step('deploy_escrow', async () => { const props = escrowScVal({ admin: A, approvers: [R.c.acct], providers: [owner.publicKey()], receiver: R.c.rcv, releasers: [R.c.acct], resolvers: [agent.publicKey()], platform: guardian.publicKey(), token: X, amount: 500000000, title: 'receptor-fijado' });
  const r = await invoke('official factory: escrow with C receiver', admin, call(TWF, 'tw_new_single_release_escrow', addr(A), bytes(hx(OFFICIAL)), bytes(crypto.randomBytes(32)), sym('initialize_escrow'), vec([props]), vec([addr(A), bytes(hx(OFFICIAL))])), { [A]: admin });
  if (r.ok) R.c.E = scValToNative(r.r.returnValue)[0]; rec('deploy_escrow', r); });
console.log('escrow', R.c.E);
twsave();
