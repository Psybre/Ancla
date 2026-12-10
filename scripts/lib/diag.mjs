// Reads the contract error codes of a transaction from its DIAGNOSTIC EVENTS (AGENTS 6.4).
// A "forced failure" only counts as evidence when the code read here matches the expected one
// and the failure is not a footprint error. Read-only: no keys, no writes.
import { server, G, xdr } from './core.mjs';

const toEvent = (e) => (typeof e === 'string' ? xdr.DiagnosticEvent.fromXDR(e, 'base64') : e);

// stellar-sdk 17 exposes XDR unions as plain objects: { type: 'scvError', error: { type: 'sceContract', contractCode: 3 } },
// { type: 'scvVec', vec: [...] }, { type: 'scvMap', map: [{key,val}] }, { type: 'scvString', str }.
const text = (x) => (typeof x === 'string' ? x : x == null ? '' : Buffer.from(x).toString('utf8'));

/** Recursively collects every ScError (topics and data of an event) and every string. */
export function walk(v, errors, strings) {
  if (!v) return;
  if (v.type === 'scvError') {
    const e = v.error ?? {};
    if (e.type === 'sceContract') errors.push({ type: 'contract', code: Number(e.contractCode) });
    else errors.push({ type: String(e.type ?? 'unknown').replace(/^sce/, '').toLowerCase(), code: String(e.code ?? '') });
  } else if (v.type === 'scvVec') for (const x of v.vec ?? []) walk(x, errors, strings);
  else if (v.type === 'scvMap') for (const e of v.map ?? []) { walk(e.key, errors, strings); walk(e.val, errors, strings); }
  else if (v.type === 'scvString') strings.push(text(v.str));
}

/**
 * Returns { status, contractCodes, codes, messages, footprintError } for a tx hash.
 * contractCodes are `Error(Contract, #n)` values; `codes` also lists host errors such as
 * { type: 'auth', code: 'invalid_action' }.
 */
export async function diag(hash) {
  const r = await server.getTransaction(hash);
  const raw = r.diagnosticEventsXdr ?? r.events?.diagnosticEventsXdr ?? [];
  const codes = [];
  const messages = [];
  for (const e of raw.map(toEvent)) {
    const body = G(G(e, 'event'), 'body');
    const v0 = G(body, 'v0') ?? G(body, 'value');
    for (const tpc of G(v0, 'topics') ?? []) walk(tpc, codes, messages);
    walk(G(v0, 'data'), codes, messages);
  }
  const contractCodes = [...new Set(codes.filter((c) => c.type === 'contract').map((c) => c.code))];
  // Missing footprint entries surface either as that message or as Error(Storage, ExceededLimit):
  // both mean the forced tx was malformed, so neither counts as evidence of an Ancla check.
  const footprintError = messages.some((m) => /outside of the footprint/i.test(m))
    || codes.some((c) => c.type === 'storage' && /exceededlimit/i.test(String(c.code)));
  return { status: r.status, contractCodes, codes, messages, footprintError };
}
