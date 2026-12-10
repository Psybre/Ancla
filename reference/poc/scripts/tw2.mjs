import * as S from '@stellar/stellar-sdk';
import fs from 'fs';
const rpc = new S.rpc.Server('https://soroban-testnet.stellar.org');
const list = JSON.parse(fs.readFileSync('../tw-events.json'));
const G=(o,n)=>typeof o[n]==='function'?o[n]():o[n];
const approved = new Set(['38c42f5476192aabe5ae14aa773231a6e08c013ce4683aa387f2dc9e69376474','1bbce13523346de574214b8c6cc829a71a409d524e9a3435427da1c935885c04','0136f8fcc6e65dfe4aa3f8abe8dc386e5ec6ed503a123ee6275461ad2d9bd8df','3d9241655390f03c80536a2ef29dc350fb6c50f4d29dec380c366ab7ec24263c']);
const out=[];
for (const f of list) {
  const o = {escrow:f.c, tx:f.tx, ledger:f.ledger};
  try {
    const inst = await rpc.getContractData(f.c, S.xdr.ScVal.scvLedgerKeyContractInstance(), S.rpc.Durability.Persistent);
    const ex = G(G(G(inst.val.contractData(),'val'),'instance'),'executable');
    o.exec = S.xdr.ContractExecutableType ? String(G(ex,'switch').name) : '';
    try { const w=G(ex,'wasmHash'); o.hash = Buffer.from(w).toString('hex'); } catch(e){}
    o.approved = approved.has(o.hash);
  } catch(e){ o.err = e.message.slice(0,100) }
  try {
    const t = await rpc.getTransaction(f.tx);
    const env = t.envelope ?? S.xdr.TransactionEnvelope.fromXDR(t.envelopeXdr,'base64');
    const tx = G(G(env,'v1'),'tx'); const op = G(tx,'operations')[0];
    const body = G(G(op,'body'),'invokeHostFunctionOp'); const hf = G(body,'hostFunction');
    const sw = G(hf,'switch').name; o.hostFn = sw;
    if (sw==='hostFunctionTypeInvokeContract') { const ic=G(hf,'invokeContract'); o.callee = S.Address.fromScAddress(G(ic,'contractAddress')).toString(); o.fn = String(G(ic,'functionName')); }
    else { o.createArgs = sw }
    o.source = S.StrKey.encodeEd25519PublicKey(G(G(tx,'sourceAccount'),'ed25519'));
  } catch(e){ o.err2 = e.message.slice(0,120) }
  out.push(o); console.log(JSON.stringify(o));
}
fs.writeFileSync('../tw-escrows.json', JSON.stringify(out,null,1));
