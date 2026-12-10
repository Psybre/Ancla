import * as S from '@stellar/stellar-sdk';
import { server } from './lib.mjs';
const J = o => JSON.stringify(o, (k, v) => typeof v === 'bigint' ? v.toString() : v);
function errs(evs) {
  const out = new Set();
  for (const e of evs ?? []) {
    const s = J(e.toXdrObject ? e.toXdrObject() : e);
    for (const m of s.matchAll(/"error":\{"type":(\d+),"[a-zA-Z]*":(\{[^}]*\}|"?[^,}]*"?)/g)) out.add(m[0].slice(0, 120));
    const t = s.match(/"sym":"(error|fn_return)"[^\]]*?\]/); 
    if (/"sym":"error"/.test(s)) out.add(s.match(/"topics":\[.{0,300}/)?.[0]);
  }
  return [...out].slice(0, 6);
}
for (const [k, h] of Object.entries({ E6_nopin: 'c8eee9c80402378f14ea3b3469f94a42ab0818691dba45911fa93d3803353bb9', E6_flipAB: '2cb332440baac9cd4887aeeb2aa221138744042eae71aee7f367c3d18e15576d', E5_revertBA: '9628b11bd45395adb932221dfae3acb4e142ef4a51f534bfc2f26714f9d6e449' })) {
  const r = await server.getTransaction(h);
  const d = r.diagnosticEventsXdr ?? r.events?.diagnosticEventsXdr;
  console.log(k, h, r.status, 'diag:', d ? d.length : 'none');
  console.log(errs(d).join('\n'));
  try { console.log('result', J(r.resultXdr.toXdrObject()).slice(0, 400)); } catch {}
}
