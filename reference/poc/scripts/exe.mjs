import * as S from '@stellar/stellar-sdk';
export async function exe(rpcUrl, id) {
  const key = new S.Contract(id).getFootprint().toXDR('base64');
  const r = await (await fetch(rpcUrl,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getLedgerEntries',params:{keys:[key],xdrFormat:'json'}})})).json();
  const e = r.result?.entries?.[0]; if(!e) return {err:'no entry (archived/absent)'};
  const inst = (e.dataJson ?? e.dataJson)?.contract_data?.val?.contract_instance;
  return {executable: inst?.executable, live: e.liveUntilLedgerSeq};
}
if (process.argv[2]) { const [,, net, id] = process.argv; const u = net==='main'?'https://mainnet.sorobanrpc.com':'https://soroban-testnet.stellar.org'; console.log(id.slice(0,8), JSON.stringify(await exe(u,id))); }
