import * as S from '@stellar/stellar-sdk';
import { kp, st, invoke, addr, str, vec, map, sym, bytes, signerExt, call, xdr, server, PASS, authorizeEntry, smartSigner } from './lib.mjs';
const owner = kp('owner'); const C = st.c;
const A = Buffer.from(st.hash.tipA, 'hex');
const params = map([[sym('pinned'), bytes(A)], [sym('registry'), addr(C.registry)], [sym('target'), addr(C.jar1)]]);
const op = call(C.account, 'add_context_rule', vec([sym('CallContract'), addr(C.jar1)]), str('agent'), xdr.ScVal.scvVoid(), vec([signerExt(C.verifier, owner.rawPublicKey())]), map([[addr(C.policy), params]]));
const acct = await server.getAccount(owner.publicKey());
const tx = new S.TransactionBuilder(acct, { fee: '1000000', networkPassphrase: PASS }).addOperation(op).setTimeout(60).build();
const sim = await server.simulateTransaction(tx);
const entry = sim.result.auth[0];
console.log('entry', JSON.stringify(entry.toXdrObject(), (k,v)=>typeof v==='bigint'?v.toString():v).slice(0,600));
const latest = (await server.getLatestLedger()).sequence;
const signed = await authorizeEntry(entry, smartSigner(C.account, owner, C.verifier, 0), latest + 100, PASS);
console.log('signed', JSON.stringify(signed.toXdrObject(), (k,v)=>typeof v==='bigint'?v.toString():v).slice(0,1500));
const op2 = S.Operation.invokeHostFunction({ func: op.body.invokeHostFunctionOp.hostFunction, auth: [signed] });
const tx2 = new S.TransactionBuilder(new S.Account(owner.publicKey(), acct.sequenceNumber()), { fee: '1000000', networkPassphrase: PASS }).addOperation(op2).setTimeout(60).build();
const sim2 = await server.simulateTransaction(tx2);
console.log(sim2.error);
for (const e of (sim2.events ?? [])) { const o = e.toXdrObject ? e.toXdrObject() : e; console.log(JSON.stringify(o, (k,v)=>typeof v==='bigint'?v.toString():v).slice(0,700)); }
