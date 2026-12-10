import * as S from '@stellar/stellar-sdk';
const { xdr } = S;
const sym = s => xdr.ScVal.scvSymbol(s);
const e = new xdr.ScMapEntry({key: sym('a'), val: xdr.ScVal.scvU32(1)});
const m = xdr.ScVal.scvMap([e]);
console.log(m.toXDR('base64'));
console.log(Object.keys(S.rpc), typeof S.rpc.assembleTransaction, typeof S.Operation.createCustomContract, typeof S.Operation.uploadContractWasm, typeof S.hash);
console.log(typeof xdr.LedgerKey.contractCode, typeof xdr.SorobanTransactionData);
