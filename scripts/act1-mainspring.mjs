// Act 1 (T-14): silent upgrade by Mainspring. Written by Claude Code; run by Cursor on a CLEAN deployment
// (node scripts/deploy-testnet.mjs --fresh). Precondition: the tag resolves to A and the agent rule pins A.
//   withdraw with A OK -> pre-sign auth -> Mainspring propose+execute A->B (no executable_update event)
//   -> SAME authorization fails with #3 (CodeChanged) -> a fresh attempt fails in simulation
//   -> owner re-pins to B -> withdraw OK.
import { makeCtx, resetState, saveState, views, agentWithdraw, presign, replayPresigned, flipTag, repin, evidenceRow, statusOf, EXPECT, link } from './lib/acts.mjs';

const ctx = makeCtx();
const v0 = await views(ctx);
if (v0.resolved.label !== 'A' || v0.rulePinned.label !== 'A') {
  console.error(`Precondition failed: resolved=${v0.resolved.label}, rule pinned=${v0.rulePinned.label}. Run: node scripts/deploy-testnet.mjs --fresh`);
  process.exit(1);
}
resetState(ctx);
const rows = [];
let bad = false;
const add = (step, res, extra = {}) => {
  rows.push({ step, outcome: res.outcome, code: res.contractCodes?.join(',') ?? (res.simError?.join(' ') ?? ''), hash: res.hash ?? res.execute?.hash, ...extra });
};
const A = 'Acto 1';

// 1. withdraw with A
let r = await agentWithdraw(ctx, { label: 'agent withdraw (code A)' });
add('1 retiro con A', r); bad ||= r.outcome !== 'pass';
evidenceRow(ctx, { step: `${A} / 1`, tested: 'Agente retira con código A (pin = A)', expected: 'Pasa', status: statusOf(r), real: r.outcome, hash: r.hash });
if (bad) finish();

// 2. pre-sign, then Mainspring flips the tag
await presign(ctx);
const f = await flipTag(ctx, 'B');
add('2 Mainspring A->B', f, { executableUpdate: f.executableUpdateEmitted });
bad ||= f.outcome !== 'flipped';
evidenceRow(ctx, { step: `${A} / 2`, tested: 'Mainspring propose+execute: tag tipjar A->B (misma dirección, código nuevo)', expected: 'Pasa; sin evento executable_update',
  status: f.outcome === 'flipped' ? 'Pasa' : 'Falla inesperada', real: `eventos: ${f.eventSymbols?.join(', ') || 'n/a'}; executable_update=${f.executableUpdateEmitted}`, hash: f.execute?.hash });
if (bad) finish();
const v1 = await views(ctx);
console.log('resolved today:', v1.resolved.label, '| rule status:', v1.ruleStatus);

// 3. same authorization after the change: must fail with #3 on-chain
r = await replayPresigned(ctx, EXPECT.CodeChanged);
add('3 misma autorización', r); bad ||= r.outcome !== 'blocked-onchain';
evidenceRow(ctx, { step: `${A} / 3`, tested: 'Reenvío de la MISMA autorización ya firmada tras A->B', expected: 'Falla #3 CodeChanged', status: statusOf(r, 3), real: `códigos leídos: [${r.contractCodes ?? ''}] footprintError=${r.footprintError}`, hash: r.hash });

// 4. fresh attempt fails in simulation
r = await agentWithdraw(ctx, { label: 'agent withdraw after A->B (fresh)' });
add('4 intento nuevo', r); bad ||= !['blocked-sim', 'blocked-unconfirmed'].includes(r.outcome);
evidenceRow(ctx, { step: `${A} / 4`, tested: 'Intento nuevo del agente tras A->B (simulación)', expected: 'Falla en simulación (Auth InvalidAction)', status: r.outcome === 'blocked-sim' ? 'Falla esperada (código NO confirmado)' : 'Falla inesperada', real: `simulación: ${r.simError?.join(' ')}; no se envió a la red`, hash: null });

// 5. owner re-pins to B, withdraw OK
const rp = await repin(ctx, 'B');
add('5 re-fijar a B', rp); bad ||= rp.outcome !== 'repinned';
evidenceRow(ctx, { step: `${A} / 5a`, tested: 'Dueño re-fija la regla del agente a B (passkey de software)', expected: 'Pasa', status: rp.outcome === 'repinned' ? 'Pasa' : 'Falla inesperada', real: rp.outcome, hash: rp.hash });
r = await agentWithdraw(ctx, { label: 'agent withdraw after repin B' });
add('6 retiro con B', r); bad ||= r.outcome !== 'pass';
evidenceRow(ctx, { step: `${A} / 5b`, tested: 'Agente retira tras re-fijar a B', expected: 'Pasa', status: statusOf(r), real: r.outcome, hash: r.hash });
finish();

function finish() {
  saveState(ctx);
  console.log('\n| paso | resultado | código | tx |\n|---|---|---|---|');
  for (const x of rows) console.log(`| ${x.step} | ${x.outcome} | ${x.code} | ${x.hash ? link(x.hash) : '-'} |`);
  console.log(bad ? '\nACT 1: FAILED (see rows)' : '\nACT 1: OK (expected codes: 3 confirmed on-chain)');
  process.exit(bad ? 1 : 0);
}
