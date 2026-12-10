import { kp, st, tw, simulateRead, addr, call } from './twlib.mjs';
const a = kp('admin');
for (const n of ['E1','L1','L2']) { const r = await simulateRead(a, call(st.c.xlm,'balance',addr(tw.c[n]))); console.log(n, tw.c[n], 'XLM stroops', String(r.value)); }
const g = await simulateRead(a, call(tw.c.acct,'guard')); console.log('guard', JSON.stringify(g.value, (k,v)=>typeof v==='bigint'?v.toString():v));
const e = await simulateRead(a, call(tw.c.E1,'get_escrow')); console.log('E1 milestone approvals', JSON.stringify(e.value.milestones[0].approvals, (k,v)=>typeof v==='bigint'?v.toString():v));
