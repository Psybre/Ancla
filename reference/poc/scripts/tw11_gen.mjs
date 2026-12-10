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

const rid0 = tw.r.rule;

const rawSim = async op => { const a = await (await import('./lib.mjs')).server.getAccount(admin.publicKey()); const L = await import('./lib.mjs'); const tx = new L.TransactionBuilder(a, { fee: '100', networkPassphrase: L.PASS }).addOperation(op).setTimeout(60).build(); return (await L.server.simulateTransaction(tx)).result.retval; };
const ownerSign2 = ids => ({ [R.c.acct]: smartSignerN(R.c.acct, owner, V, ids) });
const agentSign2 = ids => ({ [R.c.acct]: smartSignerN(R.c.acct, agent, V, ids) });
const rid = R.rule, E = R.c.E, TWADDR = guardian.publicKey();
const release = () => call(E, 'release_funds', addr(R.c.acct), addr(TWADDR));
const step2 = async (k, fn) => { if (R.tx[k]) { console.log(k, 'already', JSON.stringify(R.tx[k]).slice(0,200)); return; } await fn(); };
const bal = async a => String((await simulateRead(admin, call(X, 'balance', addr(a)))).value);
await step2('fund', async () => rec('fund', await invoke('agent funds official escrow via Ancla account', agent, call(E, 'fund_escrow', addr(R.c.acct), await rawSim(call(E, 'get_escrow')), i128(500000000)), agentSign2([rid, rid]))));
await step2('approve', async () => rec('approve', await invoke('Ancla account approves milestone 0', agent, call(E, 'approve_milestones', vec([u32(0)]), addr(R.c.acct)), agentSign2([rid]))));
await step2('release_nopin', async () => forced('release_nopin', 'release without receiver pin', agent, release(), agentSign2([rid])));
await step2('pin_A', async () => rec('pin_A', await invoke('owner pins receiver code A', owner, call(R.c.acct, 'pin_receiver', addr(E), bytes(hx(st.hash.tipA))), ownerSign2([0]))));
await step2('propose_B', async () => rec('propose_B', await invoke('spring.propose(receptor, B)', admin, call(st.c.spring, 'propose', str('receptor'), bytes(hx(st.hash.tipB))), { [A]: admin })));
await step2('execute_B', async () => rec('execute_B', await invoke('spring.execute(receptor) tag A->B', admin, call(st.c.spring, 'execute', str('receptor')), {})));
await step2('release_after_flip', async () => forced('release_after_flip', 'release after receiver A->B (pin A)', agent, release(), agentSign2([rid])));
console.log('escrow bal before', await bal(E), 'receiver bal', await bal(R.c.rcv));
await step2('repin_B', async () => rec('repin_B', await invoke('owner repins receiver code B', owner, call(R.c.acct, 'pin_receiver', addr(E), bytes(hx(st.hash.tipB))), ownerSign2([0]))));
await step2('release_after_repin', async () => rec('release_after_repin', await invoke('release after repin B', agent, release(), agentSign2([rid]))));
console.log('escrow bal after', await bal(E), 'receiver bal', await bal(R.c.rcv), 'tw fee addr', await bal(TWADDR));
const pins = await simulateRead(admin, call(R.c.acct, 'receiver_pins')); console.log('pins', JSON.stringify(pins.value, (k, v) => typeof v === 'bigint' ? v.toString() : v).slice(0, 300));
const v = await simulateRead(admin, call(R.c.rcv, 'version')); console.log('receiver version', String(v.value));
twsave();
