import fs from 'fs';
const meta = JSON.parse(fs.readFileSync('../tw-escrow-meta.json'));
const rpc = async (m,p)=> (await (await fetch('https://soroban-testnet.stellar.org',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:m,params:p})})).json());
const out=[];
for (const [esc,wasm,creator,created,ledger] of meta) {
  let found=null;
  for (let start=ledger-40; start<=ledger && !found; start+=0) {
    let cursor; 
    const r = await rpc('getTransactions',{startLedger:start,pagination:{limit:200},xdrFormat:'json'});
    if (r.error){ console.log(esc.slice(0,8),'err',JSON.stringify(r.error).slice(0,150)); break }
    for (const t of r.result.transactions) {
      const s = JSON.stringify(t.envelopeJson ?? '');
      if (s.includes('tw_new_') && s.includes(creator)) { const m = s.match(/"contract_address":"(C[A-Z2-7]{55})","function_name":"(tw_new_[a-z_]+)"/); found={tx:t.txHash,ledger:t.ledger,factory:m&&m[1],fn:m&&m[2], status:t.status}; break }
    }
    if (!found) { if (r.result.transactions.length && r.result.transactions[r.result.transactions.length-1].ledger>=ledger) break; start = r.result.latestLedger; break }
  }
  console.log(esc.slice(0,10), wasm.slice(0,10), JSON.stringify(found)); out.push({esc,wasm,creator,found});
}
fs.writeFileSync('../tw-factories.json',JSON.stringify(out,null,1));
