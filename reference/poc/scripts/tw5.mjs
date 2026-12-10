import * as S from '@stellar/stellar-sdk';
const url = process.argv[2]==='main'?'https://mainnet.sorobanrpc.com':'https://soroban-testnet.stellar.org';
for (const id of process.argv.slice(3)) {
  const key = new S.Contract(id).getFootprint().toXDR('base64');
  const r = await (await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getLedgerEntries',params:{keys:[key],xdrFormat:'json'}})})).json();
  const e = r.result?.entries?.[0]; const inst = e?.dataJson?.contract_data?.val?.contract_instance;
  console.log(id.slice(0,8), 'exe', JSON.stringify(inst?.executable), 'storage', JSON.stringify(inst?.storage));
}
