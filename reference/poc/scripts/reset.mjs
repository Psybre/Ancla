import { kp, st, save, invoke, addr, str, call } from './lib.mjs';
const g = kp('guardian');
const r = await invoke('spring.rollback(guardian) B->A (reset after aborted first run)', g, call(st.c.spring, 'rollback', addr(g.publicKey()), str('tipjar')), { [g.publicKey()]: g });
console.log(r.ok, r.hash, r.error?.slice?.(0,300));
st.prematureFlip = st.t.T3_flip; st.rollbackReset = r.hash;
for (const k of ['T1_add_agent_rule','T2_agent_pass_A','T3_flip','T4_resolve']) delete st.t[k];
save();
