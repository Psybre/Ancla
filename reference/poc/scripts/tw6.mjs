import * as S from '@stellar/stellar-sdk';
const F = {
 test: { url:'https://soroban-testnet.stellar.org', ids:{
  'single CCTP-actual CD4UZWN7':'CD4UZWN7MRMW7B6C74F6ES4YMKTZGGN6UBRSDCA5QKNQSRZYS6EPTZEQ',
  'multi  CCTP-actual CCDDHX3D':'CCDDHX3DIEMW7LPXYSJ5QDNCRDGH7POPWT5FTKJY65KUMT5IYJUKNG4W',
  'single prev       CADN2NT4':'CADN2NT4FJ6JSFBFLCRJ7KMXNLQFHLZE2KED2DXUOPO5L5ZSSH42XD3H',
  'multi  prev       CB3KMVI5':'CB3KMVI5ZB72YFCBFL2XCDAFNJWZUCSMFN56LMDQPFWD3T7DCW7C4NNA',
  'single old        CAQUNA2Y':'CAQUNA2YWNNYFWA4IRUXVZNZ64RARQV5UK3MSQLWIEUF6V7XTITMSOXR',
  'multi  old        CCU3ZMVB':'CCU3ZMVBVOVM3JDOD7GKVI5EZ72BK7LG5H4CPCRDFL3DYWFFIAKBYF4X'}},
 main: { url:'https://mainnet.sorobanrpc.com', ids:{
  'single mainnet CCSUCH5Z':'CCSUCH5ZPGLS4Q7VQR7LONZWAHUVE54T4FHQR2OJNWQNPY3IX72RJR4B',
  'multi  mainnet CBXE3I7Y':'CBXE3I7Y2SNTKIAXRZHHMHKT7HARXU4GQ4VGEYUXAKIOA5P2HNYB6CBT'}}};
for (const [net,{url,ids}] of Object.entries(F)) for (const [label,id] of Object.entries(ids)) {
  const mk = name => S.xdr.LedgerKey.contractData(new S.xdr.LedgerKeyContractData({contract:new S.Address(id).toScAddress(), key:S.xdr.ScVal.scvVec([S.xdr.ScVal.scvSymbol(name)]), durability:S.xdr.ContractDataDurability.persistent})).toXDR('base64');
  const r = await (await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getLedgerEntries',params:{keys:[mk('ApprovedWasmHash'),mk('Admin')],xdrFormat:'json'}})})).json();
  const es = r.result?.entries ?? [];
  const vals = es.map(e=>{const v=e.dataJson?.contract_data?.val; return v?.bytes ?? v?.address ?? JSON.stringify(v)});
  console.log(net, label, JSON.stringify(vals));
}
