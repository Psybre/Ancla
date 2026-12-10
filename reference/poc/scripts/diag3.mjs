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
for (const [k, h] of Object.entries({ nopin: '59d4f1c46b9c9b72095c1170e239bae8dff953eba03de6df859879dd28644d0f', flip: '9adb8491f05279fba0fe65b4fe04a2c626575d7be97a08c29e3800df2275aabf' })) {
  const r = await server.getTransaction(h);
  const d = r.diagnosticEventsXdr ?? r.events?.diagnosticEventsXdr;
  console.log(k, h, r.status, 'diag:', d ? d.length : 'none');
  console.log(errs(d).join('\n'));
  try { console.log('result', J(r.resultXdr.toXdrObject()).slice(0, 400)); } catch {}
}
