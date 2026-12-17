// Act-3 actions for the local UI server (T-13/T-15). Same flow and state (`ctx.state.tw`) as
// scripts/act3-trustless-work.mjs, split into single steps. Written by Claude Code; no secrets are returned.
// Owner actions use the software test passkey; the browser UI can sign them with the user's passkey instead.
import crypto from 'node:crypto';
import fs from 'node:fs';
import * as S from '@stellar/stellar-sdk';
import {
  LOG, invoke, simulateRead, xdr, Operation, Address, scValToNative,
  addr, str, vec, map, sym, u32, bytes, call, signerExt,
} from './core.mjs';
import { passkeySigner } from './passkey-signer.mjs';
import { keyData } from './webauthn-vectors.mjs';
import { diag } from './diag.mjs';
import { saveState, brief, link, resolvedHash, dataOfTx } from './acts.mjs';
import { TW_FACTORY, escrowScVal, factoryApprovedHash, i128, rawSim } from './tw.mjs';

export const RCV = { noPin: 107, changed: 109, revoked: 110 };
const GUARDED = ['fund_escrow', 'approve_milestones', 'release_funds', 'approve_and_release_milestones'];
const hx = (h) => Buffer.from(h, 'hex');
const hex = (b) => Buffer.from(b).toString('hex');
const codeKey = (h) => xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: hx(h) }));
const keyId = (k) => k.toXDR('base64');

/** Which code a blocked release should show, from the account's pin vs what the receiver resolves to today. */
export function expectedReceiverCode({ pinned, resolved, revoked }) {
  if (!pinned) return RCV.noPin;
  if (pinned !== resolved) return RCV.changed;
  if (revoked) return RCV.revoked;
  return null; // nothing explains a block: do not force, report the simulation error
}

const T = (ctx) => (ctx.state.tw ??= {});
const hashOf = (ctx, which) => ctx.H[which === 'B' ? 'tipB' : 'tipA'];
const ownerS = (ctx) => ({ [ctx.C.account]: passkeySigner(ctx.C.account, ctx.ownerPk, ctx.C.verifier, [0]) });
const agentS = (ctx, ids) => ({ [ctx.C.account]: passkeySigner(ctx.C.account, ctx.agentPk, ctx.C.verifier, ids) });
const adminS = (ctx) => ({ [ctx.admin.publicKey()]: ctx.admin });
const fail = (what, r) => ({ outcome: 'error', what, ...brief(r) });
const escrowOf = (ctx, b) => {
  const E = b?.escrow ?? T(ctx).escrow;
  if (!E) throw new Error('no escrow: run create-escrow first or pass { escrow }');
  return E;
};
const balance = async (ctx, a) => BigInt((await simulateRead(ctx.admin, call(ctx.C.xlm, 'balance', addr(a)))).value);

/** Idempotent setup: guard (official hash), alternate agent rule, account funding, receptor tag -> A, receiver jar. */
export async function ensureSetup(ctx) {
  const t = T(ctx), { C, H } = ctx;
  const official = await factoryApprovedHash(); // from the factory storage, never from a document
  if (!t.guard) {
    const r = await invoke('set_guard: only the official TW escrow hash may be called', ctx.owner,
      call(C.account, 'set_guard', vec(GUARDED.map(sym)), vec([bytes(hx(official))])), ownerS(ctx));
    if (!r.ok) return fail('set_guard', r);
    t.guard = official; saveState(ctx);
  }
  if (t.rule == null) {
    if (ctx.state.bypassRule != null) t.rule = ctx.state.bypassRule;
    else {
      const r = await invoke('owner adds Default rule "agent-any" (agent signer)', ctx.owner,
        call(C.account, 'add_context_rule', vec([sym('Default')]), str('agent-any'), xdr.ScVal.scvVoid(),
          vec([signerExt(C.verifier, keyData(ctx.agentPk.pub65, ctx.agentPk.credentialId))]), map([])), ownerS(ctx));
      if (!r.ok) return fail('add rule', r);
      t.rule = Number(scValToNative(r.r.returnValue).id);
    }
    saveState(ctx);
  }
  if (!t.funded) {
    const r = await invoke('fund account with 300 XLM', ctx.admin, call(C.xlm, 'transfer', addr(ctx.admin.publicKey()), addr(C.account), i128(3_000_000_000)), adminS(ctx));
    if (!r.ok) return fail('fund account', r);
    t.funded = true; saveState(ctx);
  }
  if ((await simulateRead(ctx.admin, call(C.spring, 'tag', str('receptor')))).error) {
    const r = await invoke('spring.create_tag(receptor -> A)', ctx.admin, call(C.spring, 'create_tag', str('receptor'), bytes(hx(H.tipA)), xdr.ScVal.scvU64(0n)), adminS(ctx));
    if (!r.ok) return fail('create_tag', r);
  }
  if (!t.rcv) {
    const r = await invoke('deploy receiver jar3 on tag receptor (external ref)', ctx.admin, Operation.createCustomContract({
      address: new Address(ctx.admin.publicKey()), externalRef: { owner: C.spring, tag: 'receptor' }, salt: crypto.randomBytes(32),
      constructorArgs: [addr(ctx.owner.publicKey()), addr(C.xlm)],
    }), adminS(ctx));
    if (!r.ok) return fail('deploy receiver', r);
    t.rcv = Address.fromScVal(r.r.returnValue).toString(); saveState(ctx);
  }
  return { outcome: 'ready', factory: TW_FACTORY, officialHash: official, receiver: t.rcv, rule: t.rule };
}

export async function createEscrow(ctx, b = {}) {
  const s = await ensureSetup(ctx);
  if (s.outcome !== 'ready') return s;
  const { C } = ctx, t = T(ctx);
  const title = String(b.title ?? 'receptor-fijado').replace(/[^\w-]/g, '').slice(0, 32) + '-' + Date.now().toString(36);
  const props = escrowScVal({ admin: ctx.admin.publicKey(), approvers: [C.account], providers: [ctx.owner.publicKey()], receiver: t.rcv,
    releasers: [C.account], resolvers: [ctx.agent.publicKey()], platform: ctx.guardian.publicKey(), token: C.xlm, amount: 500_000_000, title });
  const r = await invoke(`official factory: escrow ${title}`, ctx.admin, call(TW_FACTORY, 'tw_new_single_release_escrow', addr(ctx.admin.publicKey()),
    bytes(hx(s.officialHash)), bytes(crypto.randomBytes(32)), sym('initialize_escrow'), vec([props]), vec([addr(ctx.admin.publicKey()), bytes(hx(s.officialHash))])), adminS(ctx));
  if (!r.ok) return fail('new escrow', r);
  t.escrow = scValToNative(r.r.returnValue)[0];
  (t.escrows ??= []).push(t.escrow);
  saveState(ctx);
  return { outcome: 'created', escrow: t.escrow, escrowLink: `https://stellar.expert/explorer/testnet/contract/${t.escrow}`, ...brief(r) };
}

export async function fundEscrow(ctx, b = {}) {
  const E = escrowOf(ctx, b), t = T(ctx);
  const r = await invoke(`fund ${E.slice(0, 6)}…`, ctx.agent, call(E, 'fund_escrow', addr(ctx.C.account), await rawSim(ctx.agent.publicKey(), call(E, 'get_escrow')), i128(500_000_000)), agentS(ctx, [t.rule, t.rule]));
  return r.ok ? { outcome: 'funded', escrow: E, ...brief(r) } : fail('fund', r);
}
export async function approveEscrow(ctx, b = {}) {
  const E = escrowOf(ctx, b), t = T(ctx);
  const r = await invoke(`approve ${E.slice(0, 6)}…`, ctx.agent, call(E, 'approve_milestones', vec([u32(0)]), addr(ctx.C.account)), agentS(ctx, [t.rule]));
  return r.ok ? { outcome: 'approved', escrow: E, ...brief(r) } : fail('approve', r);
}

/** pin_receiver(escrow, hash) by the owner; also used to re-pin. Warns (does not refuse) if the hash is revoked. */
export async function pinReceiver(ctx, b = {}) {
  const E = escrowOf(ctx, b), to = b.to === 'B' ? 'B' : 'A', h = hashOf(ctx, to);
  const revoked = (await simulateRead(ctx.admin, call(ctx.C.registry, 'is_revoked', bytes(hx(h))))).value;
  const r = await invoke(`owner pins receiver ${to} (${E.slice(0, 6)}…)`, ctx.owner, call(ctx.C.account, 'pin_receiver', addr(E), bytes(hx(h))), ownerS(ctx));
  return r.ok
    ? { outcome: 'pinned', escrow: E, pinnedTo: to, ...(revoked ? { warning: `hash ${to} is revoked in the registry: a release will be blocked with #110` } : {}), ...brief(r) }
    : fail('pin_receiver (fails with #112 if the receiver does not resolve to that hash today)', r);
}

/** Mainspring changes the receptor tag (A->B or back). */
export async function flipReceiver(ctx, b = {}) {
  const to = b.to === 'A' ? 'A' : 'B', h = hashOf(ctx, to);
  await ensureSetup(ctx);
  const p = await invoke(`spring.propose(receptor, ${to})`, ctx.admin, call(ctx.C.spring, 'propose', str('receptor'), bytes(hx(h))), adminS(ctx));
  if (!p.ok) return fail('propose', p);
  const e = await invoke(`spring.execute(receptor) -> ${to}`, ctx.admin, call(ctx.C.spring, 'execute', str('receptor')), {});
  return e.ok ? { outcome: 'flipped', to, propose: brief(p), execute: brief(e), ...brief(e) } : fail('execute', e);
}

async function donor(ctx) {
  const t = T(ctx);
  if (t.releaseData) return { data: t.releaseData, code: t.releaseCode };
  const rec = fs.readFileSync(LOG, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    .filter((x) => x.status === 'SUCCESS' && /^E[01] release (with receiver pinned|after re-pin)/.test(x.label ?? '')).pop();
  if (!rec) return null;
  return { data: await dataOfTx(rec.hash), code: /\(A\)/.test(rec.label) ? ctx.H.tipA : ctx.H.tipB };
}

/** release_funds. If blocked, leaves the block on-chain and reads its code with diag (counts only if it matches). */
export async function releaseEscrow(ctx, b = {}) {
  const E = escrowOf(ctx, b), t = T(ctx), { C } = ctx;
  const op = call(E, 'release_funds', addr(C.account), addr(ctx.guardian.publicKey()));
  const before = await resolvedHash(ctx, t.rcv);
  const rcvBal = await balance(ctx, t.rcv), escBal = await balance(ctx, E);
  const r = await invoke(`release ${E.slice(0, 6)}…`, ctx.agent, op, agentS(ctx, [t.rule]));
  if (r.ok) {
    t.releaseData = r.data.toXDR('base64'); t.releaseCode = before; saveState(ctx);
    return { outcome: 'pass', escrow: E, receiverDelta: String((await balance(ctx, t.rcv)) - rcvBal), escrowBefore: String(escBal), escrowAfter: String(await balance(ctx, E)), ...brief(r) };
  }
  if (r.stage !== 'sim2') return { outcome: 'error', ...brief(r) };
  const pins = (await simulateRead(ctx.admin, call(C.account, 'receiver_pins'))).value;
  const pinned = pins ? (pins instanceof Map ? pins.get(E) : pins[E]) : null;
  const revoked = (await simulateRead(ctx.admin, call(C.registry, 'is_revoked', bytes(hx(before))))).value;
  // receiver_pins maps escrow -> RcvPin { receiver, hash }: compare the hash field, not the struct.
  const expected = b.expect ?? expectedReceiverCode({ pinned: pinned ? hex(pinned.hash ?? pinned) : null, resolved: before, revoked });
  const sim = brief(r);
  if (expected == null) return { outcome: 'blocked-sim', ...sim };
  const d = await donor(ctx);
  if (!d || !r.data1) return { outcome: 'blocked-sim', note: 'no successful release found to borrow a footprint from: run create/fund/approve/pin/release once, or the act3 script', expected, ...sim };
  const bd = new S.SorobanDataBuilder(r.data1);
  const have = new Set([...bd.getReadOnly(), ...bd.getReadWrite()].map(keyId));
  const donorB = new S.SorobanDataBuilder(xdr.SorobanTransactionData.fromXDR(d.data, 'base64'));
  const aKey = keyId(codeKey(d.code));
  const extra = [...donorB.getReadOnly(), ...donorB.getReadWrite()].map((k) => (keyId(k) === aKey ? codeKey(before) : k)).filter((k) => !have.has(keyId(k)));
  const fd = bd.setReadOnly([...bd.getReadOnly(), ...extra]).setResources(60_000_000, 100_000, 60_000).setResourceFee(60_000_000n).build();
  const f = await invoke(`release ${E.slice(0, 6)}… (forced submit)`, ctx.agent, op, {}, { reuseAuth: r.auth, forceData: fd });
  if (!f.hash) return { outcome: 'blocked-unconfirmed', expected, sim, ...brief(f) };
  const dg = await diag(f.hash);
  const ok = !f.ok && dg.contractCodes.includes(expected) && !dg.footprintError;
  return { outcome: ok ? 'blocked-onchain' : 'blocked-unconfirmed', escrow: E, expected, sim, contractCodes: dg.contractCodes, footprintError: dg.footprintError, extraKeys: extra.length, ...brief(f) };
}
