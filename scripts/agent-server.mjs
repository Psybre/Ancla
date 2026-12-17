// Local action server for the demo UI (T-14 / T-13). Listens ONLY on 127.0.0.1. It executes the actions of the
// agent, Mainspring (admin/guardian) and the registry, reading keys from the stellar keystore by identity NAME.
// It never returns or logs a secret. Owner and agent actions are signed here with the software test passkeys.
// add-signer only stores the browser passkey as an extra signer on rule 0. The browser does not sign the acts.
//   node scripts/agent-server.mjs            (port 8787, or ANCLA_AGENT_PORT)
//   https://ancla-mu.vercel.app is allowed. ANCLA_UI_ORIGIN adds more origins (comma-separated).
import http from 'node:http';
import { makeCtx, saveState, views, resolvedHash, agentWithdraw, presign, replayPresigned, flipTag, rollbackTag, repin, revoke, addBypassRule, setAccountPin, addSigner, EXPECT, link } from './lib/acts.mjs';
import { simulateRead, call, addr, bytes } from './lib/core.mjs';
import { diag } from './lib/diag.mjs';
import { corsHeaders, hostAllowed, originAllowed } from './lib/http-guard.mjs';
import { ensureSetup, createEscrow, fundEscrow, approveEscrow, pinReceiver, flipReceiver, releaseEscrow } from './lib/tw-actions.mjs';

const HOST = '127.0.0.1';
const PORT = Number(process.env.ANCLA_AGENT_PORT ?? 8787);
const ctx = makeCtx();

// One action at a time: txs share source accounts (sequence numbers).
let chain = Promise.resolve();
const serial = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };

const ACTIONS = {
  'agent-withdraw': (b) => agentWithdraw(ctx, { rid: b.rule ?? ctx.agentRule, expected: b.expect ?? undefined }),
  'agent-withdraw-blocked-check': () => agentWithdraw(ctx, {}), // simulation only (no on-chain block)
  presign: () => presign(ctx),
  'replay-presigned': () => replayPresigned(ctx, EXPECT.CodeChanged),
  'flip-tag': (b) => flipTag(ctx, b.to === 'A' ? 'A' : 'B'),
  rollback: () => rollbackTag(ctx),
  repin: (b) => repin(ctx, b.to === 'A' ? 'A' : 'B'),
  revoke: (b) => revoke(ctx, b.hash === 'A' ? 'A' : 'B'),
  'add-bypass-rule': () => addBypassRule(ctx),
  'bypass-withdraw': (b) => agentWithdraw(ctx, { rid: ctx.state.bypassRule, expected: b.expect ?? undefined }),
  'account-pin': (b) => setAccountPin(ctx, b.to === 'A' ? 'A' : 'B'),
};
// Act 3 (Trustless Work, pinned receiver). Body: { escrow? (default: the last created), to?: 'A'|'B', expect? }.
// Public material only: { publicKey: hex(65 B, 04…), credentialId: hex }. Adds an External signer to rule 0 (the owner rule).
ACTIONS['add-signer'] = async (b) => {
  try { return await addSigner(ctx, b); } catch (e) { return { outcome: 'rejected', error: String(e.message ?? e).slice(0, 200) }; }
};
ACTIONS['tw-setup'] = () => ensureSetup(ctx);
ACTIONS['create-escrow'] = (b) => createEscrow(ctx, b);
ACTIONS['fund-escrow'] = (b) => fundEscrow(ctx, b);
ACTIONS['approve-escrow'] = (b) => approveEscrow(ctx, b);
ACTIONS['pin-receiver'] = (b) => pinReceiver(ctx, b);
ACTIONS['repin-receiver'] = (b) => pinReceiver(ctx, b);
ACTIONS['flip-receiver'] = (b) => flipReceiver(ctx, b);
ACTIONS['release-escrow'] = (b) => releaseEscrow(ctx, b);
// Convenience: the "blocked" variants the UI shows with their expected code.
ACTIONS['agent-withdraw-expect-revoked'] = () => agentWithdraw(ctx, { expected: EXPECT.Revoked });
ACTIONS['agent-withdraw-expect-changed'] = () => agentWithdraw(ctx, { expected: EXPECT.CodeChanged });
ACTIONS['bypass-expect-acct-revoked'] = () => agentWithdraw(ctx, { rid: ctx.state.bypassRule, expected: EXPECT.AcctRevoked });

/**
 * Read-only view for act 3 (UI comparison): the account's receiver pin for the last escrow against the code the
 * receiver resolves to today, plus whether that hash is revoked. Simulation reads only, no signature.
 * Never throws: a failed read returns { error } so /state keeps working.
 */
async function receiverView() {
  const t = ctx.state.tw ?? {};
  const rcv = t.rcv ?? t.receiver ?? null;
  if (!rcv) return null;
  try {
    const hex = (b) => Buffer.from(b).toString('hex');
    const name = (h) => (h === ctx.H.tipA ? 'A' : h === ctx.H.tipB ? 'B' : h ? 'other' : 'none');
    const resolved = await resolvedHash(ctx, rcv);
    let pinned = null;
    if (t.escrow) {
      const pins = (await simulateRead(ctx.admin, call(ctx.C.account, 'receiver_pins'))).value;
      const p = pins ? (pins instanceof Map ? pins.get(t.escrow) : pins[t.escrow]) : null;
      pinned = p ? hex(p.hash ?? p) : null; // RcvPin { receiver, hash }
    }
    const revoked = resolved ? !!(await simulateRead(ctx.admin, call(ctx.C.registry, 'is_revoked', bytes(Buffer.from(resolved, 'hex'))))).value : false;
    // Same order as expectedReceiverCode (#107, #109, #110).
    const status = !resolved ? 'NONE' : !pinned ? 'NOPIN' : pinned !== resolved ? 'CHANGED' : revoked ? 'REVOKED' : 'OK';
    return { receiver: rcv, escrow: t.escrow ?? null, resolved: { hash: resolved, label: name(resolved) }, pinned: { hash: pinned, label: name(pinned) }, revoked, status };
  } catch (e) {
    return { receiver: rcv, escrow: t.escrow ?? null, error: String(e.message ?? e).slice(0, 200) };
  }
}
const allViews = async () => ({ ...(await views(ctx)), receiver: await receiverView() });

/** Uniform envelope for the UI: { hash, status, errorCode, feeCharged, link } on top of the action's own fields. */
function envelope(out) {
  const tx = out.hash ? out : (out.execute ?? out.propose ?? {});
  const firstSim = (x) => x?.simError?.[0] ?? x?.sim?.simError?.[0];
  const code = out.contractCodes?.length ? out.contractCodes[0] : (firstSim(out) ?? null);
  return {
    ...out,
    hash: tx.hash ?? null,
    status: tx.status ?? (out.outcome === 'blocked-sim' ? 'SIMULATION_FAILED' : null),
    errorCode: code,
    feeCharged: tx.feeCharged ?? null,
    link: tx.hash ? link(tx.hash) : null,
  };
}

const json = (res, code, body, origin, privateNetwork) => {
  res.writeHead(code, {
    'content-type': 'application/json',
    ...corsHeaders(originAllowed(origin) ? origin : undefined, { privateNetwork }),
  });
  res.end(JSON.stringify(body, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)));
};

http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  const host = req.headers.host ?? '';
  const privateNetwork = req.headers['access-control-request-private-network'] === 'true';
  // DNS-rebinding / foreign-origin guard. Loopback only.
  if (!hostAllowed(host) || !originAllowed(origin)) return json(res, 403, { error: 'forbidden' }, origin, privateNetwork);
  if (req.method === 'OPTIONS') return json(res, 204, {}, origin, privateNetwork);
  const url = new URL(req.url, `http://${host}`);
  try {
    if (req.method === 'GET' && url.pathname === '/health') return json(res, 200, { ok: true, network: 'testnet' }, origin);
    if (req.method === 'GET' && url.pathname === '/state') {
      let view = null;
      let viewsError = null;
      try { view = await allViews(); } catch (e) { viewsError = String(e.message ?? e).slice(0, 200); }
      return json(res, 200, { network: 'testnet', account: ctx.C.account, tw: { receiver: ctx.state.tw?.receiver ?? ctx.state.tw?.rcv ?? null, escrow: ctx.state.tw?.escrow ?? null, escrows: ctx.state.tw?.escrows ?? [], rule: ctx.state.tw?.rule ?? null }, contracts: ctx.C, hashes: ctx.H, agentRule: ctx.agentRule, bypassRule: ctx.state.bypassRule ?? null, views: view, ...(viewsError ? { viewsError } : {}) }, origin, privateNetwork);
    }
    const m = url.pathname.match(/^\/diag\/([0-9a-f]{64})$/);
    if (req.method === 'GET' && m) return json(res, 200, { link: link(m[1]), ...(await diag(m[1])) }, origin);
    const a = url.pathname.match(/^\/action\/([a-z-]+)$/);
    if (req.method === 'POST' && a) {
      const fn = ACTIONS[a[1]];
      if (!fn) return json(res, 404, { error: 'unknown action', actions: Object.keys(ACTIONS) }, origin);
      let raw = '';
      for await (const c of req) { raw += c; if (raw.length > 10_000) return json(res, 413, { error: 'too large' }, origin); }
      const body = raw ? JSON.parse(raw) : {};
      const out = await serial(() => fn(body));
      saveState(ctx);
      let view = null;
      try { view = await allViews(); } catch { /* the action result still stands */ }
      return json(res, 200, { action: a[1], ...envelope(out), views: view }, origin, privateNetwork);
    }
    return json(res, 404, { error: 'not found' }, origin);
  } catch (e) {
    return json(res, 500, { error: String(e.message ?? e).slice(0, 500) }, origin);
  }
}).listen(PORT, HOST, () => console.log(`ancla agent server on http://${HOST}:${PORT} (loopback only) | account ${ctx.C.account}`));
