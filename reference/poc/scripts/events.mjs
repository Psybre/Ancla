import { kp, st, save, invoke, call, server, smartSigner } from './lib.mjs';
const J = o => JSON.stringify(o, (k, v) => typeof v === 'bigint' ? v.toString() : v);
async function summarize(hash) {
  const r = await server.getTransaction(hash);
  const ev = r.events ?? {};
  const all = [...(ev.contractEventsXdr ?? []).flat()];
  const txe = (ev.transactionEventsXdr ?? []);
  const diag = r.diagnosticEventsXdr ?? [];
  const desc = e => { const o = e.toXdrObject ? e.toXdrObject() : e; const s = J(o); return { type: o.type ?? o.event?.type, topics: (s.match(/"sym":"([a-z_]+)"/g) || []).slice(0, 3).join(',') }; };
  return { contractEvents: all.map(desc), txEvents: txe.length, diagSystem: diag.map(desc).filter(d => /executable_update/.test(d.topics)) };
}
const owner = kp('owner');
if (!st.t.pinControl) {
  const r = await invoke('CONTROL jar2.pin() by account owner (update_current_contract)', owner, call(st.c.jar2, 'pin'), { [st.c.account]: smartSigner(st.c.account, owner, st.c.verifier, 0) });
  st.t.pinControl = { ok: r.ok, hash: r.hash, feeCharged: r.feeCharged, resources: r.resources }; save();
}
const out = { tagFlip_execute: await summarize(st.t.T3_flip.execute.hash), control_pin: await summarize(st.t.pinControl.hash) };
st.t.events = out; save();
console.log(J(out));
