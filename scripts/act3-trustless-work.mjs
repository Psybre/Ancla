// Act 3 (T-15): official Trustless Work escrow with a PINNED RECEIVER. Written by Claude Code; run by Cursor on
// the clean deployment (after deploy-testnet.mjs; independent of acts 1-2). Can be re-run: every run creates new escrows.
//
//   setup : guard (official escrow hash), alternate "agent-any" rule, receiver jar3 on Mainspring tag "receptor" (-> A)
//   E0    : baseline escrow, pin receiver A, release OK (also gives a footprint to reuse for forced failures)
//   E1    : release WITHOUT pin -> #107 ; pin A ; Mainspring flips receiver A->B ; release -> #109 ;
//           re-pin B ; release OK. Balances checked (receiver +net, escrow 0, fee 0.3 %).
import crypto from 'node:crypto';
import * as S from '@stellar/stellar-sdk';
import {
  invoke, simulateRead, server, xdr, Operation, Address, scValToNative, sorobanDataOf, TransactionBuilder, PASS,
  addr, str, vec, map, sym, u32, bytes, call, signerExt,
} from './lib/core.mjs';
import { passkeySigner } from './lib/passkey-signer.mjs';
import { keyData } from './lib/webauthn-vectors.mjs';
import { diag } from './lib/diag.mjs';
import { makeCtx, saveState, evidenceRow, brief, link, resolvedHash } from './lib/acts.mjs';
import { TW_FACTORY, escrowScVal, factoryApprovedHash, i128, rawSim } from './lib/tw.mjs';

const ctx = makeCtx();
const { C, H, admin, owner, agent, guardian } = ctx;
const T = (ctx.state.tw ??= {});
const hx = (h) => Buffer.from(h, 'hex');
const RCV_CODES = { noPin: 107, changed: 109 };
const A_ = 'Acto 3';
const FEE_ADDR = guardian.publicKey(); // fee collector used in the probe; the official TW fee address is [NO VERIFICADO]
let bad = false;
const adminSigs = { [admin.publicKey()]: admin };
const ownerS = () => ({ [C.account]: passkeySigner(C.account, ctx.ownerPk, C.verifier, [0]) });
const agentS = (ids) => ({ [C.account]: passkeySigner(C.account, ctx.agentPk, C.verifier, ids) });
const need = (r, what) => { if (!r.ok) { console.error('FAILED:', what, r.stage ?? '', String(r.error ?? '').slice(0, 500)); saveState(ctx); process.exit(1); } return r; };
const bal = async (a) => BigInt((await simulateRead(admin, call(C.xlm, 'balance', addr(a)))).value);
const tagHash = async () => hex((await simulateRead(admin, call(C.spring, 'tag', str('receptor')))).value?.current ?? []);
const hex = (b) => Buffer.from(b).toString('hex');

// ---- 0. official factory hash comes from ITS storage, never from a document ----
const OFFICIAL = await factoryApprovedHash();
console.log('factory', TW_FACTORY, 'approved escrow hash (read from storage):', OFFICIAL);

// ---- 1. setup (idempotent through ctx.state.tw) ----
if (!T.guard) {
  need(await invoke('set_guard: only the official TW escrow hash may be called', owner,
    call(C.account, 'set_guard', vec(['fund_escrow', 'approve_milestones', 'release_funds', 'approve_and_release_milestones'].map(sym)), vec([bytes(hx(OFFICIAL))])), ownerS()), 'set_guard');
  T.guard = OFFICIAL; saveState(ctx);
}
if (T.guard !== OFFICIAL) console.warn('warning: the guard on the account holds a different hash than the factory reports now:', T.guard);
if (T.rule == null) {
  if (ctx.state.bypassRule != null) T.rule = ctx.state.bypassRule;
  else {
    const r = need(await invoke('owner adds Default rule "agent-any" (agent signer)', owner,
      call(C.account, 'add_context_rule', vec([sym('Default')]), str('agent-any'), xdr.ScVal.scvVoid(),
        vec([signerExt(C.verifier, keyData(ctx.agentPk.pub65, ctx.agentPk.credentialId))]), map([])), ownerS()), 'add rule');
    T.rule = Number(scValToNative(r.r.returnValue).id);
  }
  saveState(ctx);
}
const rid = T.rule;
if (!T.funded) {
  need(await invoke('fund account with 300 XLM', admin, call(C.xlm, 'transfer', addr(admin.publicKey()), addr(C.account), i128(3_000_000_000)), adminSigs), 'fund account');
  T.funded = true; saveState(ctx);
}
const tagState = await simulateRead(admin, call(C.spring, 'tag', str('receptor')));
if (tagState.error) {
  need(await invoke('spring.create_tag(receptor -> A)', admin, call(C.spring, 'create_tag', str('receptor'), bytes(hx(H.tipA)), xdr.ScVal.scvU64(0n)), adminSigs), 'create_tag');
}
if (!T.rcv) {
  const r = need(await invoke('deploy receiver jar3 on tag receptor (external ref)', admin, Operation.createCustomContract({
    address: new Address(admin.publicKey()), externalRef: { owner: C.spring, tag: 'receptor' }, salt: crypto.randomBytes(32),
    constructorArgs: [addr(owner.publicKey()), addr(C.xlm)],
  }), adminSigs), 'deploy receiver');
  T.rcv = Address.fromScVal(r.r.returnValue).toString(); saveState(ctx);
}
// every run starts with the receiver tag at A
if ((await tagHash()) !== H.tipA) {
  need(await invoke('spring.propose(receptor, A)', admin, call(C.spring, 'propose', str('receptor'), bytes(hx(H.tipA))), adminSigs), 'propose A');
  need(await invoke('spring.execute(receptor) -> A', admin, call(C.spring, 'execute', str('receptor')), {}), 'execute A');
}
console.log('receiver', T.rcv, 'resolved', (await resolvedHash(ctx, T.rcv)) === H.tipA ? 'A' : 'other');

// ---- escrow helpers ----
async function newEscrow(title) {
  const props = escrowScVal({ admin: admin.publicKey(), approvers: [C.account], providers: [owner.publicKey()], receiver: T.rcv,
    releasers: [C.account], resolvers: [agent.publicKey()], platform: guardian.publicKey(), token: C.xlm, amount: 500_000_000, title });
  const r = need(await invoke(`official factory: escrow ${title}`, admin, call(TW_FACTORY, 'tw_new_single_release_escrow', addr(admin.publicKey()),
    bytes(hx(OFFICIAL)), bytes(crypto.randomBytes(32)), sym('initialize_escrow'), vec([props]), vec([addr(admin.publicKey()), bytes(hx(OFFICIAL))])), adminSigs), 'new escrow');
  const E = scValToNative(r.r.returnValue)[0];
  const fund = need(await invoke(`fund ${title}`, agent, call(E, 'fund_escrow', addr(C.account), await rawSim(agent.publicKey(), call(E, 'get_escrow')), i128(500_000_000)), agentS([rid, rid])), 'fund');
  const appr = need(await invoke(`approve ${title}`, agent, call(E, 'approve_milestones', vec([u32(0)]), addr(C.account)), agentS([rid])), 'approve');
  return { E, deploy: r.hash, fund: fund.hash, approve: appr.hash };
}
const releaseOp = (E) => call(E, 'release_funds', addr(C.account), addr(FEE_ADDR));
const pinReceiver = async (E, h, label) => need(await invoke(label, owner, call(C.account, 'pin_receiver', addr(E), bytes(hx(h))), ownerS()), label);
const flipReceiver = async (to) => {
  const h = to === 'B' ? H.tipB : H.tipA;
  need(await invoke(`spring.propose(receptor, ${to})`, admin, call(C.spring, 'propose', str('receptor'), bytes(hx(h))), adminSigs), 'propose');
  return need(await invoke(`spring.execute(receptor) -> ${to}`, admin, call(C.spring, 'execute', str('receptor')), {}), 'execute');
};

// Footprint donor: data of a SUCCESSFUL release (has registry/receiver/tag/code keys). Code entry swapped to what the receiver resolves to today.
let donor = null;
const codeKey = (h) => xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: hx(h) }));
async function forcedRelease(label, E, expected) {
  const op = releaseOp(E);
  const r = await invoke(label, agent, op, agentS([rid]));
  if (r.ok) return { outcome: 'unexpected-pass', ...brief(r) };
  if (r.stage !== 'sim2') return { outcome: 'error', ...brief(r) };
  const b = new S.SorobanDataBuilder(r.data1);
  const key = (k) => k.toXDR('base64');
  const have = new Set([...b.getReadOnly(), ...b.getReadWrite()].map(key));
  const cur = await resolvedHash(ctx, T.rcv);
  const aKey = key(codeKey(donor.code));
  const extra = [...donor.data.getReadOnly(), ...donor.data.getReadWrite()].map((k) => (key(k) === aKey ? codeKey(cur) : k)).filter((k) => !have.has(key(k)));
  const d = b.setReadOnly([...b.getReadOnly(), ...extra]).setResources(60_000_000, 100_000, 60_000).setResourceFee(60_000_000n).build();
  const f = await invoke(label + ' (forced submit)', agent, op, {}, { reuseAuth: r.auth, forceData: d });
  if (!f.hash) return { outcome: 'blocked-unconfirmed', sim: brief(r), ...brief(f) };
  const dg = await diag(f.hash);
  const ok = !f.ok && dg.contractCodes.includes(expected) && !dg.footprintError;
  return { outcome: ok ? 'blocked-onchain' : 'blocked-unconfirmed', sim: brief(r), ...brief(f), contractCodes: dg.contractCodes, footprintError: dg.footprintError };
}
const status = (r) => (r.outcome === 'blocked-onchain' ? 'Falla esperada (código leído)' : r.outcome === 'blocked-unconfirmed' ? 'Falla esperada (código NO confirmado)' : 'Falla inesperada');

// ---- E0: baseline (pin A, release OK) -> donor footprint ----
const e0 = await newEscrow('baseline-' + Date.now().toString(36));
await pinReceiver(e0.E, H.tipA, 'owner pins receiver A (E0)');
const rel0 = need(await invoke('E0 release with receiver pinned (A)', agent, releaseOp(e0.E), agentS([rid])), 'E0 release');
donor = { data: new S.SorobanDataBuilder(sorobanDataOf(TransactionBuilder.fromXDR((await server.getTransaction(rel0.hash)).envelopeXdr, PASS))), code: H.tipA };
evidenceRow(ctx, { step: `${A_} / 0`, tested: 'Escrow oficial TW (línea base): pin de receptor A y release', expected: 'Pasa', status: 'Pasa', real: `escrow ${e0.E}`, hash: rel0.hash });

// ---- E1: the demo ----
const e1 = await newEscrow('receptor-fijado-' + Date.now().toString(36));
const E = e1.E;
console.log('demo escrow', E, `https://stellar.expert/explorer/testnet/contract/${E}`);
const rcvBefore = await bal(T.rcv);

let r = await forcedRelease('E1 release WITHOUT receiver pin', E, RCV_CODES.noPin);
bad ||= r.outcome !== 'blocked-onchain';
evidenceRow(ctx, { step: `${A_} / 1`, tested: 'Release sin pin de receptor (escrow oficial, cuenta Ancla firma)', expected: 'Falla #107 RcvNoPin', status: status(r), real: `códigos leídos: [${r.contractCodes ?? ''}] footprintError=${r.footprintError}`, hash: r.hash });

await pinReceiver(E, H.tipA, 'owner pins receiver A (E1)');
const flip = await flipReceiver('B');
console.log('receiver resolves to', (await resolvedHash(ctx, T.rcv)) === H.tipB ? 'B' : 'other');
evidenceRow(ctx, { step: `${A_} / 2`, tested: 'Mainspring cambia el código del receptor A->B a mitad del escrow', expected: 'Pasa', status: flip.ok ? 'Pasa' : 'Falla inesperada', real: 'tag receptor A->B', hash: flip.hash });

r = await forcedRelease('E1 release after receiver A->B (pin A)', E, RCV_CODES.changed);
bad ||= r.outcome !== 'blocked-onchain';
evidenceRow(ctx, { step: `${A_} / 3`, tested: 'Release tras cambiar el código del receptor (pin = A)', expected: 'Falla #109 RcvCodeChanged', status: status(r), real: `códigos leídos: [${r.contractCodes ?? ''}] footprintError=${r.footprintError}`, hash: r.hash });
const escrowBlocked = await bal(E);

const rp = await pinReceiver(E, H.tipB, 'owner re-pins receiver B (E1)');
evidenceRow(ctx, { step: `${A_} / 4a`, tested: 'Dueño re-fija el receptor a B', expected: 'Pasa', status: 'Pasa', real: 'pin_receiver(E, B)', hash: rp.hash });
const relOk = await invoke('E1 release after re-pin B', agent, releaseOp(E), agentS([rid]));
bad ||= !relOk.ok;
const rcvAfter = await bal(T.rcv), escAfter = await bal(E);
const okBal = rcvAfter - rcvBefore === 498_500_000n && escAfter === 0n && escrowBlocked === 500_000_000n;
bad ||= !okBal;
evidenceRow(ctx, { step: `${A_} / 4b`, tested: 'Release tras re-fijar a B; saldos: receptor +498 500 000 stroops (0,3 % de fee), escrow 0', expected: 'Pasa', status: relOk.ok ? 'Pasa' : 'Falla inesperada',
  real: `receptor +${rcvAfter - rcvBefore}, escrow antes ${escrowBlocked} / después ${escAfter}${okBal ? '' : ' (SALDOS NO COINCIDEN)'}`, hash: relOk.hash });

saveState(ctx);
console.log(`\nACT 3: ${bad ? 'FAILED (see rows in evidence/EVIDENCIA.md)' : 'OK (codes 107 and 109 confirmed on-chain; balances coherent)'}`);
process.exit(bad ? 1 : 0);
