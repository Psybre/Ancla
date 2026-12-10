import crypto from 'node:crypto';
import { kp, st, tw, twsave, invoke, simulateRead, Operation, Address, addr, vec, sym, bytes, call, scValToNative, escrowScVal, TWF, OFFICIAL, server, rpc, TransactionBuilder, PASS } from './twlib.mjs';
const admin = kp('admin'), owner = kp('owner'), guardian = kp('guardian');
const A = admin.publicKey();
const props = () => escrowScVal({ admin: A, approvers: [st.c.account], providers: [owner.publicKey()], receiver: guardian.publicKey(), releasers: [owner.publicKey()], resolvers: [kp('agent').publicKey()], platform: guardian.publicKey(), token: st.c.xlm, amount: 500000000, title: 'x' });
const factoryCall = (hashHex, salt, ct) => call(TWF, 'tw_new_single_release_escrow', addr(A), bytes(Buffer.from(hashHex, 'hex')), bytes(salt), sym('initialize_escrow'), vec([escrowScVal({ admin: A, approvers: [st.c.account], providers: [owner.publicKey()], receiver: guardian.publicKey(), releasers: [owner.publicKey()], resolvers: [kp('agent').publicKey()], platform: guardian.publicKey(), token: st.c.xlm, amount: 500000000, title: ct })]), vec([addr(A), bytes(Buffer.from(OFFICIAL, 'hex'))]));
// Q1: simulate factory with (a) look-alike hash, (b) official hash
async function sim(label, op) {
  const acct = await server.getAccount(A);
  const tx = new TransactionBuilder(acct, { fee: '100', networkPassphrase: PASS }).addOperation(op).setTimeout(60).build();
  const s = await server.simulateTransaction(tx);
  const r = rpc.Api.isSimulationError(s) ? { sim: 'ERROR', msg: s.error.slice(0, 200) } : { sim: 'OK', minResourceFee: s.minResourceFee };
  console.log(label, JSON.stringify(r)); return r;
}
tw.q1 ??= {};
tw.q1.lookalikeHash = await sim('factory + look-alike hash', factoryCall(tw.h.lookalike, crypto.randomBytes(32), 'sim'));
tw.q1.officialHash = await sim('factory + official hash', factoryCall(OFFICIAL, crypto.randomBytes(32), 'sim'));
twsave();
