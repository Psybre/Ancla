for (const id of [1,2,5]) {
  const b = Buffer.alloc(8); b.writeUInt32BE(8,0); b.writeUInt32BE(id,4);
  const r = await (await fetch('https://soroban-testnet.stellar.org',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getLedgerEntries',params:{keys:[b.toString('base64')],xdrFormat:'json'}})})).json();
  console.log(id, JSON.stringify(r.result?.entries?.[0]?.dataJson?.config_setting ?? r).slice(0,600));
}
