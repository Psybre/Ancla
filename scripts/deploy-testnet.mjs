// Ancla v2: idempotent testnet deployment (T-08). Written by Claude Code; EXECUTED by Cursor.
//
//   node scripts/deploy-testnet.mjs --dry-run   # checks wasm files and prints the plan; no keys, no network writes
//   node scripts/deploy-testnet.mjs --fresh     # discards deployments/testnet.json and deploys everything again
//   node scripts/deploy-testnet.mjs             # resumes/skips whatever deployments/testnet.json already records
//
// Keys: identities are read by NAME from the stellar keystore (scripts/lib/core.mjs); no secret is printed.
// The account owner and the agent are SOFTWARE passkeys (T-07, deterministic TEST-ONLY P-256 keys, seeds
// below), so the whole flow runs without a browser. The owner of the real demo (browser passkey, T-13) is
// added later with `add_signer` on the account. Every tx appends a line to evidence/txlog.jsonl.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  ROOT, IDENTITY, kp, invoke, simulateRead, loadDeployments, saveDeployments, server, DEPLOYMENTS,
  Operation, Address, scValToNative, xdr, nativeToScVal,
  addr, str, vec, map, sym, u32, bytes, signerExt, call, sha256,
} from './lib/core.mjs';
import { passkeySigner, testPasskey } from './lib/passkey-signer.mjs';
import { keyData } from './lib/webauthn-vectors.mjs';

const args = new Set(process.argv.slice(2));
const DRY = args.has('--dry-run');
const FRESH = args.has('--fresh');

// ---- configuration -------------------------------------------------------------------------------
const OWNER_SEED = 5; // software passkey that owns the account (rule 0)
const AGENT_SEED = 7; // software passkey used by the agent rule
const SUSPEND_MAX_LEDGERS = 17_280; // registry: longest suspension (~1 day at 5 s/ledger)
const AGENT_RULE_LEDGERS = 120_960; // agent rule valid_until = now + ~7 days
const JAR_FUND_STROOPS = 1_000_000_000n; // 100 XLM tipped to jar1 so the agent can withdraw
const WITHDRAW_STROOPS = 10_000_000n; // 1 XLM

const WASM_DIR = process.env.ANCLA_WASM_DIR ?? path.join(ROOT, 'target/wasm32v1-none/release');
const MS_DIR = process.env.MAINSPRING_WASM_DIR ?? path.join(ROOT, 'reference/poc/contracts/mainspring/target/wasm32v1-none/release');
const TIP_FALLBACK = path.join(ROOT, 'contracts/ancla-account/testdata');
const first = (...c) => c.find((p) => fs.existsSync(p));
const WASM = {
  account: path.join(WASM_DIR, 'ancla_account.wasm'),
  policy: path.join(WASM_DIR, 'ancla_code_pin_policy.wasm'),
  registry: path.join(WASM_DIR, 'ancla_revocation_registry.wasm'),
  verifier: path.join(WASM_DIR, 'ancla_webauthn_verifier.wasm'),
  spring: path.join(MS_DIR, 'mainspring_spring.wasm'),
  tipA: first(path.join(MS_DIR, 'tipjar_v1.wasm'), path.join(TIP_FALLBACK, 'tipjar_v1.wasm')),
  tipB: first(path.join(MS_DIR, 'tipjar_v2.wasm'), path.join(TIP_FALLBACK, 'tipjar_v2.wasm')),
};

const missing = Object.entries(WASM).filter(([, p]) => !p || !fs.existsSync(p));
if (missing.length) {
  console.error('Missing wasm files:\n' + missing.map(([k, p]) => `  ${k}: ${p ?? '(not found)'}`).join('\n'));
  console.error(`
Build them first (SOROBAN_SDK_BUILD_SYSTEM_SUPPORTS_SPEC_SHAKING_V2=1 if stellar-cli < 25.2):
  cargo build --workspace --target wasm32v1-none --release          # ancla_* wasm (repo root)
  cd reference/poc/contracts/mainspring && cargo build --target wasm32v1-none --release \\
      -p mainspring-spring -p tipjar-v1 -p tipjar-v2                  # spring (+ tipjars)
Override locations with ANCLA_WASM_DIR / MAINSPRING_WASM_DIR.`);
  process.exit(1);
}
const hashOf = (p) => sha256(fs.readFileSync(p)).toString('hex');

if (DRY) {
  console.log('DRY RUN: nothing is sent. Plan:');
  for (const [k, p] of Object.entries(WASM)) console.log(`  upload ${k.padEnd(8)} ${hashOf(p)}  (${fs.statSync(p).size} B)  ${path.relative(ROOT, p)}`);
  console.log('  deploy spring, registry, verifier, policy, account; create_tag(tipjar -> A); jar1, jar2 by external ref;');
  console.log('  add agent rule (CallContract(jar1), code_pin A, valid_until); tip jar1; agent withdraws once with A.');
  console.log(`  identities (names only): ${Object.values(IDENTITY).join(', ')}`);
  process.exit(0);
}

// ---- state ---------------------------------------------------------------------------------------
if (FRESH && fs.existsSync(DEPLOYMENTS)) {
  const bak = DEPLOYMENTS.replace(/\.json$/, `.${Date.now()}.bak.json`);
  fs.renameSync(DEPLOYMENTS, bak);
  const stale = path.join(ROOT, 'deployments/act-state.json');
  if (fs.existsSync(stale)) fs.rmSync(stale);
  console.log('--fresh: previous deployments saved as', path.relative(ROOT, bak), '(ignored by git? check .gitignore)');
}
const D = loadDeployments();
D.network ??= 'testnet';
D.hashes ??= {};
D.contracts ??= {};
D.steps ??= {};
const save = () => { D.updatedAt = new Date().toISOString(); saveDeployments(D); };

const admin = kp(IDENTITY.admin);
const guardian = kp(IDENTITY.guardian);
const owner = kp(IDENTITY.owner); // fee payer for owner-initiated txs
const agent = kp(IDENTITY.agent); // fee payer for agent txs
const ownerPk = testPasskey(OWNER_SEED);
const agentPk = testPasskey(AGENT_SEED);
const adminSigs = { [admin.publicKey()]: admin };
const fail = (what, r) => { console.error(`FAILED: ${what}`, r.stage ?? '', String(r.error ?? '').slice(0, 600)); process.exit(1); };

// ---- steps ---------------------------------------------------------------------------------------
async function upload(key) {
  if (D.hashes[key]) return;
  const r = await invoke(`upload ${key}`, admin, Operation.uploadContractWasm({ wasm: fs.readFileSync(WASM[key]) }), {});
  if (!r.ok) fail('upload ' + key, r);
  D.hashes[key] = Buffer.from(scValToNative(r.r.returnValue)).toString('hex');
  if (D.hashes[key] !== hashOf(WASM[key])) fail(`hash mismatch for ${key}`, { error: 'uploaded hash differs from local sha256' });
  save(); console.log('uploaded', key, D.hashes[key]);
}

async function deploy(name, wasmKey, ctorArgs, externalRef) {
  if (D.contracts[name]) return D.contracts[name];
  const salt = crypto.randomBytes(32);
  const base = { address: new Address(admin.publicKey()), salt, constructorArgs: ctorArgs };
  const op = externalRef
    ? Operation.createCustomContract({ ...base, externalRef })
    : Operation.createCustomContract({ ...base, wasmHash: Buffer.from(D.hashes[wasmKey], 'hex') });
  const r = await invoke('deploy ' + name, admin, op, adminSigs);
  if (!r.ok) fail('deploy ' + name, r);
  D.contracts[name] = Address.fromScVal(r.r.returnValue).toString();
  D.steps['deploy ' + name] = r.hash; save();
  console.log('deployed', name, D.contracts[name], r.hash);
  return D.contracts[name];
}

async function once(step, fn) {
  if (D.steps[step]) return;
  const r = await fn();
  if (!r.ok) fail(step, r);
  D.steps[step] = r.hash; save(); console.log('ok', step, r.hash);
  return r;
}

const i128 = (n) => nativeToScVal(BigInt(n), { type: 'i128' });
const ownerSign = () => ({ [D.contracts.account]: passkeySigner(D.contracts.account, ownerPk, D.contracts.verifier, [0]) });
const agentSign = (rid) => ({ [D.contracts.account]: passkeySigner(D.contracts.account, agentPk, D.contracts.verifier, [rid]) });

for (const k of Object.keys(WASM)) await upload(k);

D.contracts.xlm ??= execFileSync('stellar', ['contract', 'id', 'asset', '--asset', 'native', '--network', 'testnet'], { encoding: 'utf8' }).trim();
save();

await deploy('spring', 'spring', [addr(admin.publicKey()), addr(guardian.publicKey())]);
// Registry v1 (T-10): members = [admin], threshold 1, longest suspension SUSPEND_MAX_LEDGERS.
await deploy('registry', 'registry', [vec([addr(admin.publicKey())]), u32(1), u32(SUSPEND_MAX_LEDGERS)]);
await deploy('verifier', 'verifier', []);
await deploy('policy', 'policy', []);
// Account: rule 0 (Default) owned by the software owner passkey; no policies on rule 0.
await deploy('account', 'account', [
  str('ancla-demo'),
  vec([signerExt(D.contracts.verifier, keyData(ownerPk.pub65, ownerPk.credentialId))]),
  map([]),
  addr(D.contracts.registry),
]);

await once('create_tag tipjar -> A', () =>
  invoke('spring.create_tag(tipjar, A, delay=0)', admin,
    call(D.contracts.spring, 'create_tag', str('tipjar'), bytes(Buffer.from(D.hashes.tipA, 'hex')), xdr.ScVal.scvU64(0n)), adminSigs));

// Two jars by external reference (CAP-85): their code follows the Spring tag.
for (const j of ['jar1', 'jar2'])
  await deploy(j, null, [addr(D.contracts.account), addr(D.contracts.xlm)], { owner: D.contracts.spring, tag: 'tipjar' });

// Agent rule: CallContract(jar1) + code_pin policy pinned to A. valid_until = current ledger + AGENT_RULE_LEDGERS.
if (!D.steps['add agent rule']) {
  const latest = (await server.getLatestLedger()).sequence;
  const validUntil = latest + AGENT_RULE_LEDGERS;
  // CodePinParams contracttype => map with symbol keys in sorted order.
  const params = map([
    [sym('pinned'), bytes(Buffer.from(D.hashes.tipA, 'hex'))],
    [sym('registry'), addr(D.contracts.registry)],
    [sym('target'), addr(D.contracts.jar1)],
    [sym('trusted_publisher'), xdr.ScVal.scvVoid()],
  ]);
  const r = await invoke('account.add_context_rule(agent, CallContract(jar1), code_pin=A)', owner,
    call(D.contracts.account, 'add_context_rule',
      vec([sym('CallContract'), addr(D.contracts.jar1)]), str('agent'), u32(validUntil),
      vec([signerExt(D.contracts.verifier, keyData(agentPk.pub65, agentPk.credentialId))]),
      map([[addr(D.contracts.policy), params]])),
    ownerSign());
  if (!r.ok) fail('add agent rule', r);
  D.agentRule = { id: Number(scValToNative(r.r.returnValue).id), validUntil, tx: r.hash };
  D.steps['add agent rule'] = r.hash; save(); console.log('agent rule id', D.agentRule.id, 'valid until ledger', validUntil, r.hash);
}

// Fund jar1 so the agent has something to withdraw, then the acceptance check: agent withdraws once with code A.
await once('tip jar1', () =>
  invoke('jar1.tip 100 XLM', admin, call(D.contracts.jar1, 'tip', addr(admin.publicKey()), i128(JAR_FUND_STROOPS)), adminSigs));
await once('agent withdraw (code A)', () =>
  invoke('agent withdraws 1 XLM via rule agent (code A)', agent,
    call(D.contracts.jar1, 'withdraw', i128(WITHDRAW_STROOPS)), agentSign(D.agentRule.id)));

// Final public summary (no secrets).
D.accounts = {
  admin: admin.publicKey(), guardian: guardian.publicKey(), owner: owner.publicKey(), agent: agent.publicKey(),
};
D.passkeys = {
  note: 'TEST-ONLY software passkeys (public keys only). Real browser passkey is added with add_signer (T-13).',
  owner: ownerPk.pub65.toString('hex'), agent: agentPk.pub65.toString('hex'),
};
D.completedAt = new Date().toISOString();
save();
console.log('\nDONE. deployments/testnet.json:');
console.log(JSON.stringify({ contracts: D.contracts, hashes: D.hashes, agentRule: D.agentRule }, null, 2));
