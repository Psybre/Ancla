import { kp, st, xdr, Address, Operation, TransactionBuilder, PASS, server, rpc, scValToNative, addr, vec, sym, bytes, call } from './lib.mjs';
import * as SDK from '@stellar/stellar-sdk';
import crypto from 'crypto';
const admin = kp('admin');
const tipA = st.hash ? null : null;
const tipAhash = '0c4d80c8f649d7ac19053e446f7a1e8b8d81b9d640e08f97d6df9322f96441a0';
const xlm = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const factories = {
 'single-CCTP-actual(2026-12-08) CD4UZWN7': ['CD4UZWN7MRMW7B6C74F6ES4YMKTZGGN6UBRSDCA5QKNQSRZYS6EPTZEQ','tw_new_single_release_escrow'],
 'multi-CCTP-actual CCDDHX3D': ['CCDDHX3DIEMW7LPXYSJ5QDNCRDGH7POPWT5FTKJY65KUMT5IYJUKNG4W','tw_new_multi_release_escrow'],
 'single-prev(11-26) CADN2NT4': ['CADN2NT4FJ6JSFBFLCRJ7KMXNLQFHLZE2KED2DXUOPO5L5ZSSH42XD3H','tw_new_single_release_escrow'],
 'multi-prev(11-26) CB3KMVI5': ['CB3KMVI5ZB72YFCBFL2XCDAFNJWZUCSMFN56LMDQPFWD3T7DCW7C4NNA','tw_new_multi_release_escrow'],
 'single-old(11-18) CAQUNA2Y': ['CAQUNA2YWNNYFWA4IRUXVZNZ64RARQV5UK3MSQLWIEUF6V7XTITMSOXR','tw_new_single_release_escrow'],
 'multi-old(11-18) CCU3ZMVB': ['CCU3ZMVBVOVM3JDOD7GKVI5EZ72BK7LG5H4CPCRDFL3DYWFFIAKBYF4X','tw_new_multi_release_escrow'],
};
const out = {};
for (const [label,[id,fn]] of Object.entries(factories)) {
  const salt = crypto.randomBytes(32);
  const op = call(id, fn, addr(admin.publicKey()), bytes(Buffer.from(tipAhash,'hex')), bytes(salt), sym('version'), vec([]), vec([addr(admin.publicKey()), addr(xlm)]));
  const acct = await server.getAccount(admin.publicKey());
  const tx = new TransactionBuilder(acct, { fee: '100', networkPassphrase: PASS }).addOperation(op).setTimeout(60).build();
  const sim = await server.simulateTransaction(tx);
  let r;
  if (rpc.Api.isSimulationError(sim)) r = { sim: 'ERROR', msg: sim.error.slice(0, 400) };
  else r = { sim: 'OK', ret: String(JSON.stringify(scValToNative(sim.result.retval), (k,v)=>typeof v==='bigint'?v.toString():v)).slice(0,200), minResourceFee: sim.minResourceFee };
  out[label] = r; console.log(label, JSON.stringify(r));
}
SDK; import fs from 'fs'; fs.writeFileSync('../tw-factory-sim.json', JSON.stringify(out,null,1));
