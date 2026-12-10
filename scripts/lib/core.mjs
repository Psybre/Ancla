// Shared helpers for Ancla testnet scripts (T-07). Ported from the PoC `lib.mjs` with:
//  - no absolute paths (everything is relative to the repo root),
//  - network config from env (.env.example names), defaulting to public testnet values,
//  - identities read from the stellar keystore IN MEMORY by name; the secret is never printed,
//  - state in deployments/testnet.json and one JSON line per tx in evidence/txlog.jsonl.
// The proven transaction logic of `invoke` (sim -> sign auth -> sim -> send -> wait, plus the
// "forced failure" path) is unchanged.
import * as S from '@stellar/stellar-sdk';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const { xdr, Address, Keypair, Operation, TransactionBuilder, Networks, rpc, authorizeEntry, nativeToScVal, scValToNative } = S;

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const RPC_URL = process.env.STELLAR_RPC_URL ?? 'https://soroban-testnet.stellar.org';
export const PASS = process.env.STELLAR_NETWORK_PASSPHRASE ?? Networks.TESTNET;
export const server = new rpc.Server(RPC_URL);

export const LOG = path.join(ROOT, 'evidence', 'txlog.jsonl');
export const DEPLOYMENTS = path.join(ROOT, 'deployments', 'testnet.json');

/** Identity NAMES come from env (see .env.example); secrets stay in the stellar keystore. */
export const IDENTITY = {
  admin: process.env.ANCLA_ADMIN_IDENTITY ?? 'ancla-admin',
  guardian: process.env.ANCLA_GUARDIAN_IDENTITY ?? 'ancla-guardian',
  owner: process.env.ANCLA_OWNER_IDENTITY ?? 'ancla-owner',
  agent: process.env.ANCLA_AGENT_IDENTITY ?? 'ancla-agent',
};

/** Loads a keypair from the stellar keystore by identity name. The secret is never printed or logged. */
export function kp(name) {
  let secret;
  try {
    secret = execFileSync('stellar', ['keys', 'secret', name], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    throw new Error(`stellar identity "${name}" not found in the keystore`);
  }
  return Keypair.fromSecret(secret);
}

export const loadDeployments = () => (fs.existsSync(DEPLOYMENTS) ? JSON.parse(fs.readFileSync(DEPLOYMENTS, 'utf8')) : {});
export function saveDeployments(d) {
  fs.mkdirSync(path.dirname(DEPLOYMENTS), { recursive: true });
  fs.writeFileSync(DEPLOYMENTS, JSON.stringify(d, null, 2) + '\n');
}

export const G = (o, n) => (o == null ? undefined : typeof o[n] === 'function' ? o[n]() : o[n]);
export const sym = (s) => xdr.ScVal.scvSymbol(s);
export const u32 = (n) => xdr.ScVal.scvU32(n);
export const bytes = (b) => xdr.ScVal.scvBytes(Buffer.from(b));
export const addr = (a) => new Address(a).toScVal();
export const str = (s) => xdr.ScVal.scvString(s);
export const vec = (a) => xdr.ScVal.scvVec(a);
export const map = (entries) => xdr.ScVal.scvMap(entries.map(([k, v]) => new xdr.ScMapEntry({ key: k, val: v })));
export const sha256 = (b) => Buffer.from(S.hash(Buffer.from(b)));
/** `Signer::External(verifier, key_data)` as OZ encodes the contracttype enum. */
export const signerExt = (verifier, keyData) => vec([sym('External'), addr(verifier), bytes(keyData)]);

/**
 * Builds the AuthPayload ScVal and the authorizeEntry callback result for an OZ smart account.
 * `sign(digest)` returns the `sig_data` bytes for the External signer; ids = one rule id per context.
 */
function authPayloadScVal(verifier, keyData, ruleIds, sigData) {
  const ids = vec(ruleIds.map(u32));
  return map([
    [sym('context_rule_ids'), ids],
    [sym('signers'), map([[signerExt(verifier, keyData), bytes(sigData)]])],
  ]);
}

/** Preimage the External signers commit to: sha256(XDR{account, context_rule_ids, signature_payload}). */
export function authDigest(account, ruleIds, payload) {
  const pre = map([
    [sym('account'), addr(account)],
    [sym('context_rule_ids'), vec(ruleIds.map(u32))],
    [sym('signature_payload'), bytes(payload)],
  ]);
  return sha256(pre.toXDR());
}

/** ed25519 External signer (OZ ed25519 verifier), one rule id per context. */
export function smartSigner(account, signerKp, verifier, ruleIds) {
  const ids = Array.isArray(ruleIds) ? ruleIds : [ruleIds];
  return async (_preimage, payload) => {
    const sig = signerKp.sign(authDigest(account, ids, payload));
    return { signatureScVal: authPayloadScVal(verifier, signerKp.rawPublicKey(), ids, sig), address: account };
  };
}
export { authPayloadScVal };

export function log(rec) {
  fs.mkdirSync(path.dirname(LOG), { recursive: true });
  fs.appendFileSync(LOG, JSON.stringify({ t: new Date().toISOString(), ...rec }) + '\n');
}

export async function waitTx(hash) {
  for (let i = 0; i < 40; i++) {
    const r = await server.getTransaction(hash);
    if (r.status !== 'NOT_FOUND') return r;
    await new Promise((res) => setTimeout(res, 1500));
  }
  throw new Error('timeout ' + hash);
}

export function sorobanDataOf(tx) {
  const env = tx.toEnvelope();
  const v1 = G(env, 'v1') ?? G(env, 'value');
  const t = G(v1, 'tx');
  const ext = G(t, 'ext');
  return G(ext, 'sorobanData') ?? G(ext, 'value');
}
function resOf(tx) {
  try {
    const sd = sorobanDataOf(tx);
    const r = G(sd, 'resources');
    const fp = G(r, 'footprint');
    return {
      instructions: Number(G(r, 'instructions')),
      diskReadBytes: Number(G(r, 'diskReadBytes') ?? 0),
      writeBytes: Number(G(r, 'writeBytes')),
      resourceFee: String(G(sd, 'resourceFee')),
      ro: G(fp, 'readOnly').length,
      rw: G(fp, 'readWrite').length,
    };
  } catch (e) {
    return { err: String(e) };
  }
}

// signers: { [addressString]: Keypair | callback }
// opts.reuseAuth: pre-signed auth entries (skip signing); opts.forceData: SorobanTransactionData to use if simulation fails
export async function invoke(label, sourceKp, op, signers = {}, opts = {}) {
  const acct0 = await server.getAccount(sourceKp.publicKey());
  const seq0 = acct0.sequenceNumber();
  const fresh = () => new S.Account(sourceKp.publicKey(), seq0);
  const mk = (o) => new TransactionBuilder(fresh(), { fee: '1000000', networkPassphrase: PASS }).addOperation(o).setTimeout(120).build();
  const tx = mk(op);
  let auth;
  let sim1;
  if (opts.reuseAuth) auth = opts.reuseAuth;
  else {
    const sim = await server.simulateTransaction(tx);
    sim1 = sim;
    if (rpc.Api.isSimulationError(sim)) {
      log({ label, phase: 'sim1', error: sim.error });
      return { ok: false, stage: 'sim1', error: sim.error };
    }
    const latest = (await server.getLatestLedger()).sequence;
    const exp = opts.expiration ?? latest + 100;
    auth = [];
    for (const entry of sim.result?.auth ?? []) {
      const c = G(entry, 'credentials');
      const ac = G(c, 'address') ?? G(c, 'addressV2') ?? G(c, 'addressWithDelegates');
      if (!ac) {
        auth.push(entry);
        continue;
      }
      const a = Address.fromScAddress(G(ac, 'address')).toString();
      const s = signers[a];
      if (!s) throw new Error('no signer for ' + a);
      auth.push(await authorizeEntry(entry, s, exp, PASS));
    }
  }
  if (opts.signOnly) return { ok: true, auth };
  const op2 = Operation.invokeHostFunction({ func: G(G(G(op, 'body'), 'invokeHostFunctionOp'), 'hostFunction'), auth });
  const tx2 = mk(op2);
  const sim2 = await server.simulateTransaction(tx2);
  let final;
  if (rpc.Api.isSimulationError(sim2)) {
    log({ label, phase: 'sim2', error: sim2.error.slice(0, 2000) });
    if (!opts.forceData) return { ok: false, stage: 'sim2', error: sim2.error, auth, data1: sim1 && sim1.transactionData ? sim1.transactionData.build() : undefined };
    const fd = opts.forceData === 'sim1' ? new S.SorobanDataBuilder(sim1.transactionData.build()).setResourceFee(50_000_000n).build() : opts.forceData;
    final = new TransactionBuilder(fresh(), { fee: '90000000', networkPassphrase: PASS }).addOperation(op2).setTimeout(120).setSorobanData(fd).build();
  } else {
    final = rpc.assembleTransaction(tx2, sim2).build();
  }
  final.sign(sourceKp);
  const sent = await server.sendTransaction(final);
  if (sent.status === 'ERROR') {
    log({ label, phase: 'send', status: sent.status, err: sent.errorResult?.toXDR('base64') });
    return { ok: false, stage: 'send', hash: sent.hash };
  }
  const r = await waitTx(sent.hash);
  const fee = r.resultXdr ? String(G(r.resultXdr, 'feeCharged')) : null;
  let ret = null;
  try {
    ret = r.returnValue ? scValToNative(r.returnValue) : null;
  } catch {
    /* non-native return value */
  }
  const rec = {
    label,
    hash: sent.hash,
    status: r.status,
    ledger: r.ledger,
    feeCharged: fee,
    resources: resOf(final),
    ret: typeof ret === 'bigint' ? ret.toString() : ret && ret.toString ? ret.toString() : ret,
  };
  log(rec);
  return { ok: r.status === 'SUCCESS', ...rec, r, data: sorobanDataOf(final), auth };
}

export async function simulateRead(sourceKp, op) {
  const acct = await server.getAccount(sourceKp.publicKey());
  const tx = new TransactionBuilder(acct, { fee: '100', networkPassphrase: PASS }).addOperation(op).setTimeout(60).build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) return { error: sim.error };
  return { value: scValToNative(sim.result.retval) };
}
export const call = (c, fn, ...args) => new S.Contract(c).call(fn, ...args);
