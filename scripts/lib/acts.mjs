// Shared actions for the demo acts 1-2 (T-14): used by act1-mainspring.mjs, act2-revocation.mjs and
// agent-server.mjs. Written by Claude Code; EXECUTED by Cursor. No secrets are printed or returned.
//
// "Forced failure" (AGENTS.md 6.4): the simulation of a blocked auth fails and returns no footprint, so
// to leave the block ON-CHAIN we resubmit the same tx with the SorobanTransactionData of the last
// successful agent withdraw (code entry swapped to the code the target resolves to today). The tx only
// counts as evidence when diag() reads the EXPECTED contract code and it is not a footprint error.
import fs from 'node:fs';
import path from 'node:path';
import * as S from '@stellar/stellar-sdk';
import {
  ROOT, IDENTITY, PASS, sorobanDataOf, kp, invoke, simulateRead, loadDeployments, server, xdr, nativeToScVal, scValToNative,
  addr, str, vec, map, sym, u32, bytes, signerExt, call,
} from './core.mjs';
import { passkeySigner, testPasskey } from './passkey-signer.mjs';
import { keyData } from './webauthn-vectors.mjs';
import { diag } from './diag.mjs';

export const OWNER_SEED = 5;
export const AGENT_SEED = 7;
export const WITHDRAW = 10_000_000n; // 1 XLM
export const EXPECT = { CodeChanged: 3, Revoked: 4, AcctRevoked: 102 };

const STATE_FILE = path.join(ROOT, 'deployments', 'act-state.json');
const EVIDENCIA = path.join(ROOT, 'evidence', 'EVIDENCIA.md');
const i128 = (n) => nativeToScVal(BigInt(n), { type: 'i128' });
const hex = (b) => Buffer.from(b).toString('hex');
const codeKey = (h) => xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: Buffer.from(h, 'hex') }));

export const link = (h) => (h ? `https://stellar.expert/explorer/testnet/tx/${h}` : null);

/** Drop act-state written for another account. An unstamped file is kept and stamped. */
export function stateForFleet(saved, account) {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return { fleetAccount: account };
  if (saved.fleetAccount && saved.fleetAccount !== account) return { fleetAccount: account };
  return { ...saved, fleetAccount: account };
}

export function makeCtx() {
  const D = loadDeployments();
  if (!D.completedAt || !D.agentRule) throw new Error('deployments/testnet.json is incomplete: run scripts/deploy-testnet.mjs first');
  const saved = fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) : {};
  const state = stateForFleet(saved, D.contracts.account);
  return {
    D, C: D.contracts, H: D.hashes, state,
    admin: kp(IDENTITY.admin), guardian: kp(IDENTITY.guardian), owner: kp(IDENTITY.owner), agent: kp(IDENTITY.agent),
    ownerPk: testPasskey(OWNER_SEED), agentPk: testPasskey(AGENT_SEED),
    agentRule: D.agentRule.id,
    executor: process.env.ANCLA_EXECUTOR ?? 'Cursor (script de Claude Code)',
  };
}
export const saveState = (ctx) => {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(ctx.state, null, 2) + '\n');
};
export const resetState = (ctx) => { ctx.state = {}; saveState(ctx); };

const adminSigs = (ctx) => ({ [ctx.admin.publicKey()]: ctx.admin });
const ownerSign = (ctx) => ({ [ctx.C.account]: passkeySigner(ctx.C.account, ctx.ownerPk, ctx.C.verifier, [0]) });
const agentSign = (ctx, rid) => ({ [ctx.C.account]: passkeySigner(ctx.C.account, ctx.agentPk, ctx.C.verifier, [rid]) });
const withdrawOp = (ctx) => call(ctx.C.jar1, 'withdraw', i128(WITHDRAW));

export const brief = (r) => ({
  ok: !!r.ok, hash: r.hash, status: r.status, stage: r.stage, feeCharged: r.feeCharged, resources: r.resources,
  link: link(r.hash),
  simError: r.stage && r.error ? String(r.error).match(/Error\((?:Contract, #\d+|Auth, \w+)\)/g)?.slice(0, 2) : undefined,
});

// ---- reads (no signature) --------------------------------------------------------------------------
export async function resolvedHash(ctx, target = ctx.C.jar1) {
  const r = await simulateRead(ctx.admin, call(ctx.C.account, 'resolved_hash', addr(target)));
  if (r.error) throw new Error('resolved_hash failed: ' + String(r.error).slice(0, 300));
  return r.value ? hex(r.value) : null;
}
export async function views(ctx) {
  const resolved = await resolvedHash(ctx);
  const name = (h) => (h === ctx.H.tipA ? 'A' : h === ctx.H.tipB ? 'B' : h ? 'other' : 'none');
  const rev = async (h) => (await simulateRead(ctx.admin, call(ctx.C.registry, 'is_revoked', bytes(Buffer.from(h, 'hex'))))).value;
  const pin = await simulateRead(ctx.admin, call(ctx.C.policy, 'get_pin', addr(ctx.C.account), u32(ctx.agentRule)));
  const pinned = pin.value?.pinned ? hex(pin.value.pinned) : null;
  const pins = await simulateRead(ctx.admin, call(ctx.C.account, 'account_pins'));
  return {
    resolved: { hash: resolved, label: name(resolved) },
    rulePinned: { hash: pinned, label: name(pinned) },
    ruleStatus: !resolved ? 'NONE' : (await rev(resolved)) ? 'REVOKED' : resolved === pinned ? 'OK' : 'CHANGED',
    accountPins: pins.value
      ? Object.fromEntries((pins.value instanceof Map ? [...pins.value.entries()] : Object.entries(pins.value)).map(([k, v]) => [String(k), hex(v)]))
      : {},
    revoked: { A: await rev(ctx.H.tipA), B: await rev(ctx.H.tipB) },
  };
}

// ---- helpers ---------------------------------------------------------------------------------------
/** stellar-sdk 17 gives ScSymbol as { bytes } (older: Buffer or string). */
function symText(sym) {
  if (typeof sym === 'string') return sym;
  const raw = sym?.bytes ?? sym?.value ?? sym;
  return Buffer.from(raw?.type === 'Buffer' ? raw.data : raw).toString('utf8');
}
export function symbols(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (node.type === 'scvSymbol') out.push(symText(node.sym));
  for (const v of Array.isArray(node) ? node : Object.values(node)) symbols(v, out);
  return out;
}
/** Symbols in all events of a tx (to prove e.g. that no `executable_update` was emitted). */
export async function eventSymbols(hash) {
  const r = await server.getTransaction(hash);
  const ev = r.events ?? {};
  const all = [...(ev.contractEventsXdr ?? []).flat(), ...(ev.transactionEventsXdr ?? []), ...(r.diagnosticEventsXdr ?? [])];
  const syms = new Set();
  for (const e of all) {
    try { symbols(typeof e === 'string' ? xdr.DiagnosticEvent.fromXDR(e, 'base64') : e, []).forEach((s) => syms.add(s)); } catch { /* ignore */ }
  }
  return [...syms];
}

/**
 * Resubmits a blocked agent call on-chain and reads its contract code from the diagnostic events.
 * The footprint is the base data (code entry swapped to what the target resolves to today) UNIONED with
 * the simulation footprint of this very attempt (`blocked.data1`: has the selected rule's entries) and with the
 * footprint of a policy-path withdraw (has the registry, which a bypass-rule withdraw never touches). Without
 * the union, a missing entry fails with Error(Storage, ExceededLimit) and no contract code (T-14 run, #102).
 */
async function forceOnChain(ctx, label, op, blocked, baseDataB64, baseCode, expected) {
  const current = await resolvedHash(ctx);
  const key = (k) => k.toXDR('base64');
  const swapKey = (k) => (baseCode && key(k) === key(codeKey(baseCode)) ? codeKey(current) : k);
  const builder = (b64) => new S.SorobanDataBuilder(xdr.SorobanTransactionData.fromXDR(b64, 'base64'));
  const base = builder(baseDataB64);
  base.setReadOnly(base.getReadOnly().map(swapKey));
  const have = new Set([...base.getReadOnly(), ...base.getReadWrite()].map(key));
  const donors = [];
  if (blocked.data1) donors.push(new S.SorobanDataBuilder(blocked.data1));
  if (ctx.state.policyData) donors.push(builder(ctx.state.policyData));
  const extra = [];
  for (const d of donors) {
    for (const k0 of [...d.getReadOnly(), ...d.getReadWrite()]) {
      const k = swapKey(k0);
      if (!have.has(key(k))) { have.add(key(k)); extra.push(k); }
    }
  }
  if (extra.length) base.setReadOnly([...base.getReadOnly(), ...extra]).setResources(60_000_000, 100_000, 60_000);
  const fd = base.setResourceFee(50_000_000n).build();
  const r = await invoke(label, ctx.agent, op, {}, { reuseAuth: blocked.auth, forceData: fd });
  if (!r.hash) return { ...brief(r), expected, confirmed: false, extraKeys: extra.length, note: 'tx was not accepted into a ledger' };
  const d = await diag(r.hash);
  const confirmed = !r.ok && d.contractCodes.includes(expected) && !d.footprintError;
  return { ...brief(r), expected, contractCodes: d.contractCodes, footprintError: d.footprintError, extraKeys: extra.length, confirmed };
}

/** SorobanTransactionData (base64) of a tx already on the chain (e.g. a successful policy-path withdraw). */
export async function dataOfTx(hash) {
  const r = await server.getTransaction(hash);
  return sorobanDataOf(S.TransactionBuilder.fromXDR(r.envelopeXdr, PASS)).toXDR('base64');
}

/** Agent withdraw through rule `rid`. If blocked, leaves the block on-chain and reads its code. */
export async function agentWithdraw(ctx, { rid = ctx.agentRule, expected, label = 'agent withdraw' } = {}) {
  const op = withdrawOp(ctx);
  const before = await resolvedHash(ctx);
  const r = await invoke(label, ctx.agent, op, agentSign(ctx, rid));
  if (r.ok) {
    ctx.state.lastData = r.data.toXDR('base64');
    ctx.state.lastCode = before;
    if (rid === ctx.agentRule) { // policy path: its footprint includes the registry
      ctx.state.policyData = ctx.state.lastData;
      ctx.state.policyCode = before;
    }
    saveState(ctx);
    return { outcome: 'pass', ...brief(r) };
  }
  if (r.stage !== 'sim2') return { outcome: 'error', ...brief(r) };
  const sim = brief(r);
  if (expected == null || !ctx.state.lastData) return { outcome: 'blocked-sim', ...sim };
  const forced = await forceOnChain(ctx, label + ' (forced submit)', op, r, ctx.state.lastData, ctx.state.lastCode, expected);
  return { outcome: forced.confirmed ? 'blocked-onchain' : 'blocked-unconfirmed', sim, ...forced };
}

/** Signs a withdraw auth now (valid ~20000 ledgers) so it can be replayed after the code changes. */
export async function presign(ctx, rid = ctx.agentRule) {
  if (!ctx.state.lastData) throw new Error('no successful withdraw yet: run agent-withdraw first');
  const latest = (await server.getLatestLedger()).sequence;
  const r = await invoke('pre-sign pending agent auth', ctx.agent, withdrawOp(ctx), agentSign(ctx, rid), { signOnly: true, expiration: latest + 20000 });
  ctx.state.pending = r.auth.map((a) => a.toXDR('base64'));
  ctx.state.pendingData = ctx.state.lastData;
  ctx.state.pendingCode = ctx.state.lastCode;
  saveState(ctx);
  return { outcome: 'presigned', entries: r.auth.length };
}

/** Replays the pre-signed authorization (same signature) after the code changed. */
export async function replayPresigned(ctx, expected) {
  if (!ctx.state.pending) throw new Error('nothing pre-signed: run presign first');
  const auth = ctx.state.pending.map((a) => xdr.SorobanAuthorizationEntry.fromXDR(a, 'base64'));
  const forced = await forceOnChain(ctx, 'SAME pre-signed auth after code change (forced submit)', withdrawOp(ctx), { auth },
    ctx.state.pendingData, ctx.state.pendingCode, expected);
  return { outcome: forced.confirmed ? 'blocked-onchain' : 'blocked-unconfirmed', ...forced };
}

// ---- Mainspring / owner / admin actions ---------------------------------------------------------
export async function flipTag(ctx, to) {
  const h = ctx.H[to === 'B' ? 'tipB' : 'tipA'];
  const p = await invoke(`spring.propose(tipjar, ${to})`, ctx.admin, call(ctx.C.spring, 'propose', str('tipjar'), bytes(Buffer.from(h, 'hex'))), adminSigs(ctx));
  if (!p.ok) return { outcome: 'error', propose: brief(p) };
  const e = await invoke(`spring.execute(tipjar) [tag -> ${to}]`, ctx.admin, call(ctx.C.spring, 'execute', str('tipjar')), {});
  const syms = e.hash ? await eventSymbols(e.hash) : [];
  return { outcome: e.ok ? 'flipped' : 'error', propose: brief(p), execute: brief(e), eventSymbols: syms, executableUpdateEmitted: syms.includes('executable_update') };
}
export async function rollbackTag(ctx) {
  const r = await invoke('spring.rollback(tipjar) by guardian', ctx.guardian, call(ctx.C.spring, 'rollback', addr(ctx.guardian.publicKey()), str('tipjar')), { [ctx.guardian.publicKey()]: ctx.guardian });
  return { outcome: r.ok ? 'rolled-back' : 'error', ...brief(r) };
}
export async function repin(ctx, to) {
  const h = ctx.H[to === 'B' ? 'tipB' : 'tipA'];
  const r = await invoke(`policy.repin(account, rule ${ctx.agentRule}, ${to}) by owner`, ctx.owner,
    call(ctx.C.policy, 'repin', addr(ctx.C.account), u32(ctx.agentRule), bytes(Buffer.from(h, 'hex'))), ownerSign(ctx));
  return { outcome: r.ok ? 'repinned' : 'error', ...brief(r) };
}
export async function revoke(ctx, which) {
  const h = ctx.H[which === 'B' ? 'tipB' : 'tipA'];
  // registry v1: threshold 1 => propose_revoke by the single member revokes permanently.
  const r = await invoke(`registry.propose_revoke(${which}) by admin (threshold 1)`, ctx.admin,
    call(ctx.C.registry, 'propose_revoke', addr(ctx.admin.publicKey()), bytes(Buffer.from(h, 'hex'))), adminSigs(ctx));
  return { outcome: r.ok ? 'revoked' : 'error', ...brief(r) };
}
export async function addBypassRule(ctx) {
  const r = await invoke('owner adds Default rule "agent-any" (agent signer, NO policy)', ctx.owner,
    call(ctx.C.account, 'add_context_rule', vec([sym('Default')]), str('agent-any'), xdr.ScVal.scvVoid(),
      vec([signerExt(ctx.C.verifier, keyData(ctx.agentPk.pub65, ctx.agentPk.credentialId))]), map([])), ownerSign(ctx));
  if (!r.ok) return { outcome: 'error', ...brief(r) };
  ctx.state.bypassRule = Number(scValToNative(r.r.returnValue).id);
  saveState(ctx);
  return { outcome: 'rule-added', ruleId: ctx.state.bypassRule, ...brief(r) };
}
export async function setAccountPin(ctx, to) {
  const h = ctx.H[to === 'B' ? 'tipB' : 'tipA'];
  const r = await invoke(`account.set_account_pin(jar1, ${to}) by owner`, ctx.owner,
    call(ctx.C.account, 'set_account_pin', addr(ctx.C.jar1), bytes(Buffer.from(h, 'hex'))), ownerSign(ctx));
  return { outcome: r.ok ? 'pinned' : 'error', ...brief(r) };
}

// ---- evidence ------------------------------------------------------------------------------------
const crNow = () => new Intl.DateTimeFormat('es-CR', { timeZone: 'America/Costa_Rica', dateStyle: 'short', timeStyle: 'short', hour12: true }).format(new Date()).replace(',', '') + ' CR';
const cell = (s) => String(s ?? '').replace(/\|/g, '/').replace(/\n/g, ' ');

/** Appends one row to evidence/EVIDENCIA.md. `status` must be one of the allowed states (AGENTS.md 8.2). */
export function evidenceRow(ctx, { step, tested, expected, status, real, hash }) {
  const tx = hash ? `[\`${hash}\`](${link(hash)})` : 'n/a (simulación)';
  const row = `| ${crNow()} | ${cell(step)} | ${cell(tested)} | ${cell(expected)} | ${cell(`${status}: ${real}`)} | ${tx} | ${cell(ctx.executor)} |\n`;
  // insert after the last table row (the file has prose after the table)
  const lines = fs.readFileSync(EVIDENCIA, 'utf8').split('\n');
  let last = -1;
  lines.forEach((l, i) => { if (l.startsWith('| ')) last = i; });
  lines.splice(last + 1, 0, row.trimEnd());
  fs.writeFileSync(EVIDENCIA, lines.join('\n'));
}

/** Maps an agentWithdraw() result to an allowed evidence status. */
export function statusOf(res, expectedBlock) {
  if (expectedBlock == null) return res.outcome === 'pass' ? 'Pasa' : 'Falla inesperada';
  if (res.outcome === 'blocked-onchain') return 'Falla esperada (código leído)';
  if (res.outcome === 'blocked-unconfirmed' || res.outcome === 'blocked-sim') return 'Falla esperada (código NO confirmado)';
  return 'Falla inesperada';
}

// ---- add_signer: attach the browser passkey to the account's owner rule (rule 0) ------------------------
export const OWNER_RULE_ID = 0;
const HEX = /^[0-9a-f]+$/i;
/**
 * Validates what the UI sends: ONLY public material. `publicKey` = 65-byte uncompressed P-256 point (hex, starts 04),
 * `credentialId` = raw credential id (hex, 1..128 bytes). Anything else (e.g. a private key field) is rejected.
 */
export function parsePasskeyBody(b = {}) {
  const extra = Object.keys(b).filter((k) => !['publicKey', 'credentialId'].includes(k));
  if (extra.length) throw new Error(`unexpected field(s): ${extra.join(', ')} (send only publicKey and credentialId)`);
  const strip = (v) => String(v ?? '').replace(/^0x/i, '');
  const pk = strip(b.publicKey), cid = strip(b.credentialId);
  if (!HEX.test(pk) || pk.length !== 130 || !pk.toLowerCase().startsWith('04')) throw new Error('publicKey must be 65 bytes of hex, uncompressed (starts with 04)');
  if (!HEX.test(cid) || cid.length % 2 || cid.length < 2 || cid.length > 256) throw new Error('credentialId must be 1..128 bytes of hex');
  return { pub65: Buffer.from(pk, 'hex'), credentialId: Buffer.from(cid, 'hex') };
}

/** Owner rule (id 0) gets the browser passkey as a new External signer. Signed by the software test owner already used by the deploy. */
export async function addSigner(ctx, body) {
  const { pub65, credentialId } = parsePasskeyBody(body);
  const kd = keyData(pub65, credentialId);
  const r = await invoke('account.add_signer(rule 0, browser passkey) by owner', ctx.owner,
    call(ctx.C.account, 'add_signer', u32(OWNER_RULE_ID), signerExt(ctx.C.verifier, kd)), ownerSign(ctx));
  if (!r.ok) return { outcome: 'error', ruleId: OWNER_RULE_ID, ...brief(r) };
  const signerId = Number(scValToNative(r.r.returnValue));
  (ctx.state.browserSigners ??= []).push({ signerId, ruleId: OWNER_RULE_ID, publicKey: pub65.toString('hex'), credentialId: credentialId.toString('hex'), tx: r.hash });
  saveState(ctx);
  return { outcome: 'signer-added', ruleId: OWNER_RULE_ID, signerId, keyData: kd.toString('hex'), ...brief(r) };
}
