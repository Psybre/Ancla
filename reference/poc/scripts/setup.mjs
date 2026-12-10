import fs from 'node:fs'; import crypto from 'node:crypto';
import { scValToNative, kp, st, save, invoke, Operation, Address, addr, str, vec, map, sym, u32, bytes, signerExt, call, simulateRead, xdr, log } from './lib.mjs';
const admin = kp('admin'), guardian = kp('guardian'), agent = kp('agent'), owner = kp('owner');
const W = {
  tipA: '../src/mainspring/target/wasm32v1-none/release/tipjar_v1.wasm',
  tipB: '../src/mainspring/target/wasm32v1-none/release/tipjar_v2.wasm',
  spring: '../src/mainspring/target/wasm32v1-none/release/mainspring_spring.wasm',
  registry: '../src/oz/target/wasm32v1-none/release/ancla_revocation_registry.wasm',
  policy: '../src/oz/target/wasm32v1-none/release/ancla_code_pin_policy.wasm',
  verifier: '../src/oz/target/wasm32v1-none/release/multisig_ed25519_verifier_example.wasm',
  account: '../src/oz/target/wasm32v1-none/release/ancla_pinned_account.wasm',
};
st.hash ??= {}; st.c ??= {};
for (const [k, p] of Object.entries(W)) {
  if (st.hash[k]) continue;
  const r = await invoke('upload ' + k, admin, Operation.uploadContractWasm({ wasm: fs.readFileSync(p) }), {});
  if (!r.ok) { console.log('upload fail', k, r); process.exit(1); }
  st.hash[k] = Buffer.from(scValToNative(r.r.returnValue)).toString('hex'); save(); console.log('uploaded', k, st.hash[k], r.hash);
}
async function deploy(name, wasmKey, args, externalRef) {
  if (st.c[name]) return st.c[name];
  const salt = crypto.randomBytes(32);
  const o = externalRef
    ? Operation.createCustomContract({ address: new Address(admin.publicKey()), externalRef, salt, constructorArgs: args })
    : Operation.createCustomContract({ address: new Address(admin.publicKey()), wasmHash: Buffer.from(st.hash[wasmKey], 'hex'), salt, constructorArgs: args });
  const r = await invoke('deploy ' + name, admin, o, { [admin.publicKey()]: admin });
  if (!r.ok) { console.log('deploy fail', name, r.error ?? r); process.exit(1); }
  st.c[name] = Address.fromScVal(r.r.returnValue).toString(); save(); console.log('deployed', name, st.c[name], r.hash); return st.c[name];
}
st.c.xlm ??= (await import('node:child_process')).execSync('stellar contract id asset --asset native --network testnet').toString().trim(); save();
await deploy('spring', 'spring', [addr(admin.publicKey()), addr(guardian.publicKey())]);
await deploy('registry', 'registry', [addr(admin.publicKey())]);
await deploy('verifier', 'verifier', []);
await deploy('policy', 'policy', []);
await deploy('account', 'account', [str('admin'), vec([signerExt(st.c.verifier, owner.rawPublicKey())]), map([]), addr(st.c.registry)]);
if (!st.tagCreated) {
  const r = await invoke('spring.create_tag(tipjar, A, delay=0)', admin, call(st.c.spring, 'create_tag', str('tipjar'), bytes(Buffer.from(st.hash.tipA, 'hex')), xdr.ScVal.scvU64(0n)), { [admin.publicKey()]: admin });
  if (!r.ok) { console.log('create_tag fail', r.error ?? r); process.exit(1); }
  st.tagCreated = r.hash; save(); console.log('tag created', r.hash);
}
for (const j of ['jar1', 'jar2'])
  await deploy(j, null, [addr(st.c.account), addr(st.c.xlm)], { owner: st.c.spring, tag: 'tipjar' });
console.log(JSON.stringify(st, null, 1));
