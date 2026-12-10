// Act 2 (T-14): revocation and bypass closed at account level. Run AFTER act1 on the same deployment.
//   revoke(B) -> agent withdraw blocked with #4 -> alternate rule "agent-any" (no policy) bypasses -> owner sets
//   account pin on jar1 -> same bypass attempt blocked with #102.
import { makeCtx, saveState, views, agentWithdraw, revoke, addBypassRule, setAccountPin, evidenceRow, statusOf, EXPECT, link } from './lib/acts.mjs';

const ctx = makeCtx();
if (!ctx.state.lastData) { console.error('Run scripts/act1-mainspring.mjs first (it records the base data used to leave blocks on-chain).'); process.exit(1); }
const v0 = await views(ctx);
if (v0.resolved.label !== 'B' || v0.rulePinned.label !== 'B' || v0.revoked.B) {
  console.error(`Precondition failed: resolved=${v0.resolved.label}, pinned=${v0.rulePinned.label}, B revoked=${v0.revoked.B}. Re-run deploy --fresh and act1.`);
  process.exit(1);
}
const rows = []; let bad = false;
const add = (step, res) => rows.push({ step, outcome: res.outcome, code: res.contractCodes?.join(',') ?? '', hash: res.hash });
const A = 'Acto 2';

let r = await revoke(ctx, 'B'); add('1 revocar B', r); bad ||= r.outcome !== 'revoked';
evidenceRow(ctx, { step: `${A} / 1`, tested: 'Admin revoca el hash B en el registro (umbral 1)', expected: 'Pasa', status: r.outcome === 'revoked' ? 'Pasa' : 'Falla inesperada', real: r.outcome, hash: r.hash });

r = await agentWithdraw(ctx, { label: 'agent withdraw with B revoked', expected: EXPECT.Revoked });
add('2 retiro con B revocado', r); bad ||= r.outcome !== 'blocked-onchain';
evidenceRow(ctx, { step: `${A} / 2`, tested: 'Agente retira con B revocado (regla con política)', expected: 'Falla #4 Revoked', status: statusOf(r, 4), real: `códigos leídos: [${r.contractCodes ?? ''}] footprintError=${r.footprintError}`, hash: r.hash });

const b = await addBypassRule(ctx); add('3 regla alterna', b); bad ||= b.outcome !== 'rule-added';
evidenceRow(ctx, { step: `${A} / 3a`, tested: 'Dueño agrega regla Default "agent-any" (firmante agente, sin política)', expected: 'Pasa', status: b.outcome === 'rule-added' ? 'Pasa' : 'Falla inesperada', real: `regla ${b.ruleId}`, hash: b.hash });
r = await agentWithdraw(ctx, { rid: ctx.state.bypassRule, label: 'agent withdraw via alternate rule (bypass, B revoked, no account pin)' });
add('4 bypass sin pin de cuenta', r);
evidenceRow(ctx, { step: `${A} / 3b`, tested: 'Retiro por la regla alterna con B revocado y SIN pin de cuenta (límite documentado)', expected: 'Pasa (el bypass funciona)', status: statusOf(r), real: r.outcome, hash: r.hash });

const p = await setAccountPin(ctx, 'B'); add('5 pin de cuenta', p); bad ||= p.outcome !== 'pinned';
evidenceRow(ctx, { step: `${A} / 4a`, tested: 'Dueño fija pin a nivel de cuenta (jar1 = B)', expected: 'Pasa', status: p.outcome === 'pinned' ? 'Pasa' : 'Falla inesperada', real: p.outcome, hash: p.hash });
r = await agentWithdraw(ctx, { rid: ctx.state.bypassRule, expected: EXPECT.AcctRevoked, label: 'agent bypass via alternate rule after account pin' });
add('6 bypass cerrado', r); bad ||= r.outcome !== 'blocked-onchain';
evidenceRow(ctx, { step: `${A} / 4b`, tested: 'Mismo bypass con pin de cuenta y B revocado', expected: 'Falla #102 AcctRevoked', status: statusOf(r, 102), real: `códigos leídos: [${r.contractCodes ?? ''}] footprintError=${r.footprintError}`, hash: r.hash });

saveState(ctx);
console.log('\n| paso | resultado | código | tx |\n|---|---|---|---|');
for (const x of rows) console.log(`| ${x.step} | ${x.outcome} | ${x.code} | ${x.hash ? link(x.hash) : '-'} |`);
console.log(bad ? '\nACT 2: FAILED (see rows)' : '\nACT 2: OK (expected codes: 4 and 102 confirmed on-chain)');
process.exit(bad ? 1 : 0);
