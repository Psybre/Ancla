// Re-attempts ONLY the #102 step of act 2 on a fleet where act 2 already ran up to the account pin
// (B revoked, bypass rule created, account pin jar1=B set) but the forced #102 tx failed with
// Error(Storage, ExceededLimit) (T-14 run, tx 14a7017f...). No --fresh needed. Written by Claude Code; run by Cursor.
import fs from 'node:fs';
import { makeCtx, saveState, views, agentWithdraw, dataOfTx, evidenceRow, statusOf, EXPECT, link } from './lib/acts.mjs';
import { LOG } from './lib/core.mjs';

const ctx = makeCtx();
const v = await views(ctx);
const pin = v.accountPins[ctx.C.jar1];
if (ctx.state.bypassRule == null || v.resolved.label !== 'B' || !v.revoked.B || pin !== ctx.H.tipB) {
  console.error(`Precondition failed: bypassRule=${ctx.state.bypassRule}, resolved=${v.resolved.label}, B revoked=${v.revoked.B}, account pin jar1=${pin}. Use deploy --fresh + act1 + act2 instead.`);
  process.exit(1);
}
// Footprint donor with the registry keys: the last SUCCESSFUL withdraw through the agent rule (policy path).
if (!ctx.state.policyData) {
  const rec = fs.readFileSync(LOG, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    .filter((x) => x.status === 'SUCCESS' && /^agent withdraw (after repin B|\(code A\))/.test(x.label ?? '')).pop();
  if (!rec) { console.error('No successful policy-path withdraw found in evidence/txlog.jsonl'); process.exit(1); }
  ctx.state.policyData = await dataOfTx(rec.hash);
  console.log('footprint donor tx:', link(rec.hash));
}
const r = await agentWithdraw(ctx, { rid: ctx.state.bypassRule, expected: EXPECT.AcctRevoked, label: 'agent bypass via alternate rule after account pin (retry)' });
evidenceRow(ctx, { step: 'Acto 2 / 4b (reintento)', tested: 'Mismo bypass con pin de cuenta y B revocado; footprint con unión (registro + regla alterna)', expected: 'Falla #102 AcctRevoked',
  status: statusOf(r, 102), real: `códigos leídos: [${r.contractCodes ?? ''}] footprintError=${r.footprintError} extraKeys=${r.extraKeys}`, hash: r.hash });
saveState(ctx);
console.log(r.outcome, r.link ?? '', 'codes', r.contractCodes);
process.exit(r.outcome === 'blocked-onchain' ? 0 : 1);
