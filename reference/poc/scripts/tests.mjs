import * as S from '@stellar/stellar-sdk';
import { kp, st, save, invoke, addr, str, vec, map, sym, u32, bytes, signerExt, call, simulateRead, xdr, server, G, log } from './lib.mjs';
const admin = kp('admin'), agent = kp('agent'), owner = kp('owner');
const { smartSigner } = await import('./lib.mjs');
const C = st.c, H = st.hash; st.t ??= {};
const A = Buffer.from(H.tipA, 'hex'), B = Buffer.from(H.tipB, 'hex');
const i128 = n => S.nativeToScVal(BigInt(n), { type: 'i128' });
const ownerSign = smartSigner(C.account, owner, C.verifier, 0);
const agentSign = rule => ({ [C.account]: smartSigner(C.account, agent, C.verifier, rule) });
const out = (k, v) => { st.t[k] = v; save(); console.log(k, JSON.stringify(v)); };
const brief = r => ({ ok: r.ok, hash: r.hash, status: r.status, stage: r.stage, feeCharged: r.feeCharged, resources: r.resources, error: r.error ? String(r.error).match(/Error\(Contract, #\d+\)|HostError: Error\([^)]*\)/g)?.slice(0,3) : undefined });
const codeKey = h => xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: h }));
function swapCode(data, from, to) {
  const b = new S.SorobanDataBuilder(data);
  const f = codeKey(from).toXDR('base64');
  b.setReadOnly(b.getReadOnly().map(k => k.toXDR('base64') === f ? codeKey(to) : k));
  b.setResourceFee(50_000_000n);
  return b.build();
}
const withdraw = () => call(C.jar1, 'withdraw', i128(10_000_000));
const step = process.argv[2] ?? 'all';
const run = async (name, fn) => { if (st.t[name] && step === 'all') return; await fn(); };

await run('T0_tip', async () => out('T0_tip', brief(await invoke('jar1.tip 100 XLM', admin, call(C.jar1, 'tip', addr(admin.publicKey()), i128(1_000_000_000)), { [admin.publicKey()]: admin }))));
await run('T1_add_agent_rule', async () => {
  const params = map([[sym('pinned'), bytes(A)], [sym('registry'), addr(C.registry)], [sym('target'), addr(C.jar1)]]);
  const r = await invoke('account.add_context_rule(agent, CallContract(jar1), code_pin=A)', owner,
    call(C.account, 'add_context_rule', vec([sym('CallContract'), addr(C.jar1)]), str('agent'), xdr.ScVal.scvVoid(), vec([signerExt(C.verifier, agent.rawPublicKey())]), map([[addr(C.policy), params]])),
    { [C.account]: ownerSign });
  out('T1_add_agent_rule', { ...brief(r), ret: r.ok ? S.scValToNative(r.r.returnValue).id : null });
  if (!r.ok) { delete st.t.T1_add_agent_rule; save(); process.exit(1); }
});
const agentRule = st.t.T1_add_agent_rule?.ret ?? 1;
await run('T2_agent_pass_A', async () => {
  const r = await invoke('agent withdraw via rule agent (code A)', agent, withdraw(), agentSign(agentRule));
  st.dataA = r.data ? r.data.toXDR('base64') : null;
  out('T2_agent_pass_A', brief(r));
  if (!r.ok) { delete st.t.T2_agent_pass_A; save(); process.exit(1); }
  const latest = (await server.getLatestLedger()).sequence;
  const pend = await invoke('pre-sign pending auth', agent, withdraw(), agentSign(agentRule), { signOnly: true, expiration: latest + 20000 });
  st.pending = pend.auth.map(a => a.toXDR('base64')); save();
});
await run('T3_flip', async () => {
  const p = await invoke('spring.propose(tipjar, B)', admin, call(C.spring, 'propose', str('tipjar'), bytes(B)), { [admin.publicKey()]: admin });
  const e = await invoke('spring.execute(tipjar)  [tag A->B]', admin, call(C.spring, 'execute', str('tipjar')), {});
  // events
  const ev = {};
  const r = e.r;
  for (const k of Object.keys(r)) if (/event/i.test(k)) ev[k] = r[k];
  let txEvents = [];
  try {
    const evs = r.events ?? {};
    const all = [ ...(evs.contractEventsXdr ?? []).flat(), ...(evs.transactionEventsXdr ?? []) ];
    txEvents = all.map(x => JSON.stringify(x.toXdrObject ? x.toXdrObject() : x, (k, v) => typeof v === 'bigint' ? v.toString() : (v && v.type === 'Buffer' ? Buffer.from(v.data).toString('hex') : v)).slice(0, 600));
  } catch (err) { txEvents = ['parse error ' + err]; }
  out('T3_flip', { propose: brief(p), execute: brief(e), eventKeys: Object.keys(r.events ?? {}), events: txEvents });
});
await run('T4_resolve', async () => {
  const v1 = await simulateRead(admin, call(C.jar1, 'version'));
  const v2 = await simulateRead(admin, call(C.jar2, 'version'));
  const tag = await simulateRead(admin, call(C.spring, 'tag', str('tipjar')));
  const inst = await server.getContractInstance?.(C.jar1).catch(e => String(e));
  out('T4_resolve', { jar1_version: v1.value ?? v1.error, jar2_version: v2.value ?? v2.error, tag_current: tag.value ? Buffer.from(tag.value.current).toString('hex') : tag.error,
    jar1_instance_executable: inst ? JSON.stringify(inst.executable ?? inst, (k, v) => typeof v === 'bigint' ? v.toString() : v).slice(0, 300) : null });
});
await run('T5_pending_after_flip', async () => {
  const auth = st.pending.map(a => xdr.SorobanAuthorizationEntry.fromXDR(a, 'base64'));
  const forced = swapCode(xdr.SorobanTransactionData.fromXDR(st.dataA, 'base64'), A, B);
  const r = await invoke('SAME pre-signed auth after A->B (forced submit)', agent, withdraw(), {}, { reuseAuth: auth, forceData: forced });
  out('T5_pending_after_flip', brief(r));
});
await run('T6_fresh_agent_after_flip', async () => {
  const r = await invoke('agent withdraw via rule agent after flip (sim)', agent, withdraw(), agentSign(agentRule));
  out('T6_fresh_agent_after_flip', brief(r));
});
await run('T7_repin_B', async () => {
  const rp = await invoke('policy.repin(account, rule, B) by owner', owner, call(C.policy, 'repin', addr(C.account), u32(agentRule), bytes(B)), { [C.account]: ownerSign });
  const r = await invoke('agent withdraw after repin B', agent, withdraw(), agentSign(agentRule));
  st.dataB = r.data ? r.data.toXDR('base64') : null;
  out('T7_repin_B', { repin: brief(rp), agent: brief(r) });
});
await run('T8_revoke_B', async () => {
  const rv = await invoke('registry.revoke(B) by admin', admin, call(C.registry, 'revoke', bytes(B)), { [admin.publicKey()]: admin });
  let r = await invoke('agent withdraw with B revoked', agent, withdraw(), agentSign(agentRule));
  let forced = null;
  if (!r.ok && r.stage === 'sim2') { const fd = new S.SorobanDataBuilder(xdr.SorobanTransactionData.fromXDR(st.dataB, 'base64')).setResourceFee(50_000_000n).build();
    forced = brief(await invoke('agent withdraw with B revoked (forced submit)', agent, withdraw(), {}, { reuseAuth: r.auth, forceData: fd })); }
  out('T8_revoke_B', { revoke: brief(rv), agent_sim: brief(r), agent_forced: forced });
});
await run('T9_bypass', async () => {
  const add = await invoke('owner adds Default rule with agent signer, no policy', owner,
    call(C.account, 'add_context_rule', vec([sym('Default')]), str('agent-any'), xdr.ScVal.scvVoid(), vec([signerExt(C.verifier, agent.rawPublicKey())]), map([])), { [C.account]: ownerSign });
  const rid = add.ok ? S.scValToNative(add.r.returnValue).id : null;
  const r = await invoke('agent withdraw via Default rule (bypass attempt)', agent, withdraw(), agentSign(rid));
  out('T9_bypass', { addRule: { ...brief(add), id: rid }, bypass: brief(r) });
});
await run('T10_close', async () => {
  const rid = st.t.T9_bypass.addRule.id;
  const pin = await invoke('account.set_account_pin(jar1, B) by owner', owner, call(C.account, 'set_account_pin', addr(C.jar1), bytes(B)), { [C.account]: ownerSign });
  let r = await invoke('agent bypass via Default after account-level pin', agent, withdraw(), agentSign(rid));
  let forced = null;
  if (!r.ok && r.stage === 'sim2') { const fd = new S.SorobanDataBuilder(xdr.SorobanTransactionData.fromXDR(st.dataB, 'base64')).setResourceFee(50_000_000n).build();
    forced = brief(await invoke('bypass after account pin (forced submit)', agent, withdraw(), {}, { reuseAuth: r.auth, forceData: fd })); }
  out('T10_close', { pin: brief(pin), bypass_sim: brief(r), bypass_forced: forced });
});
