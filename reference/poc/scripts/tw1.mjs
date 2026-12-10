import * as S from '@stellar/stellar-sdk';
const rpc = new S.rpc.Server('https://soroban-testnet.stellar.org');
const h = await rpc.getHealth(); console.log('health', JSON.stringify(h));
const latest = h.latestLedger, start = Math.max(h.oldestLedger, latest - 120000);
const topic = S.xdr.ScVal.scvSymbol('tw_init').toXDR('base64');
let cursor, found = [];
for (let i=0;i<3;i++){
  const req = { filters:[{type:'contract', topics:[[topic,'*']]}], limit:200 };
  if (cursor) req.cursor = cursor; else req.startLedger = start;
  let r; try { r = await rpc.getEvents(req) } catch(e){ console.log('err', e.message.slice(0,200)); break }
  console.log('page', i, 'events', r.events.length, 'cursor', r.cursor?.slice(0,20));
  for (const e of r.events) found.push({c: e.contractId?.toString?.() ?? String(e.contractId), tx: e.txHash, ledger: e.ledger});
  if (r.events.length<200) break; cursor = r.cursor;
}
console.log('oldest', h.oldestLedger, 'latest', latest, 'start', start);
const uniq = [...new Map(found.map(f=>[f.c,f])).values()];
console.log(JSON.stringify(uniq.slice(0,15), null, 0));
import fs from 'fs'; fs.writeFileSync('../tw-events.json', JSON.stringify(uniq));
