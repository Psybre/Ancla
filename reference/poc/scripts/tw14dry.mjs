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


const L = await import('./lib.mjs');
const rawSim = async op => { const a = await L.server.getAccount(admin.publicKey()); const tx = new L.TransactionBuilder(a, { fee: '100', networkPassphrase: L.PASS }).addOperation(op).setTimeout(60).build(); return (await L.server.simulateTransaction(tx)).result.retval; };
const ownerS = ids => ({ [R.c.acct]: smartSignerN(R.c.acct, owner, V, ids) });
const agentS = ids => ({ [R.c.acct]: smartSignerN(R.c.acct, agent, V, ids) });
const rid = R.rule, TWADDR = guardian.publicKey();
R.v1 ??= {}; // invalidated first attempts (footprint error, not the guard)
if (R.tx.release_nopin && !R.v1.release_nopin) { R.v1.release_nopin = R.tx.release_nopin; R.v1.release_after_flip = R.tx.release_after_flip; twsave(); }
// footprint of the successful release (has registry/receiver/tag keys) -> union with sim1 footprint
const okTx = await L.server.getTransaction(R.tx.release_after_repin.hash);
const okData = new SDK.SorobanDataBuilder(L.sorobanDataOf(SDK.TransactionBuilder.fromXDR(okTx.envelopeXdr, L.PASS)));
const keyId = k => k.toXDR('base64');
const forced2 = async (k, label, op, signers) => {
  const r = await invoke(label, agent, op, signers); const first = brief(r);
  if (r.ok) { R.tx[k] = { UNEXPECTED_PASS: first }; twsave(); console.log(k, 'UNEXPECTED PASS'); return; }
  const b = new SDK.SorobanDataBuilder(r.data1);
  const have = new Set([...b.getReadOnly(), ...b.getReadWrite()].map(keyId));
  const extra = [...okData.getReadOnly(), ...okData.getReadWrite()].filter(x => !have.has(keyId(x)));
  const d = b.setReadOnly([...b.getReadOnly(), ...extra]).setResources(60_000_000, 100_000, 60_000).setResourceFee(60_000_000n).build();
  const f = await invoke(label + ' (forced submit)', agent, op, {}, { reuseAuth: r.auth, forceData: d });
  R.tx[k] = { sim: first, forced: brief(f), extraKeys: extra.length }; twsave(); console.log(k, JSON.stringify(R.tx[k]));
};
const step2 = async (k, fn) => { if (R.tx[k]) { console.log(k, 'already'); return; } await fn(); };
const bal = async a => String((await simulateRead(admin, call(X, 'balance', addr(a)))).value);

const Ed = R.c.E4;
await forced2('DRY_E4_released', 'dry-run forced template on released E4', call(Ed, 'release_funds', addr(R.c.acct), addr(TWADDR)), agentS([rid]));
