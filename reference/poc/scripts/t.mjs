import * as S from '@stellar/stellar-sdk';
const { xdr, nativeToScVal, Address, Keypair } = S;
console.log(Object.keys(S).filter(k=>/scval|ScVal|Contract|rpc|Operation|authorize|hash/i.test(k)).join(' '));
const acct = 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC';
const v = nativeToScVal({account: new Address(acct), context_rule_ids: [1], signature_payload: Buffer.alloc(32)}, {type: {account: ['symbol', null], context_rule_ids: ['symbol', ['u32']], signature_payload: ['symbol', 'bytes']}});
console.log(v.toXDR('base64'));
const ids = nativeToScVal([1], {type: ['u32']}); console.log(ids.toXDR('base64'));
console.log(typeof xdr.ScVal.scvMap, typeof xdr.ScMapEntry, typeof xdr.ScVal.scvVec, typeof xdr.ScVal.scvSymbol, typeof xdr.ScVal.scvBytes);
