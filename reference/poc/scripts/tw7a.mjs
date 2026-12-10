import crypto from 'node:crypto'; import fs from 'node:fs';
import { kp, st, save, tw, twsave, invoke, Operation, Address, addr, vec, sym, bytes, call, scValToNative, simulateRead, escrowScVal, TWF, OFFICIAL, i128, xdr } from './twlib.mjs';
const admin = kp('admin'), owner = kp('owner'), guardian = kp('guardian'), agent = kp('agent');
tw.c ??= {}; tw.h ??= {}; tw.tx ??= {};
const rec = (k, r) => { tw.tx[k] = r.hash; twsave(); console.log(k, r.ok, r.hash, r.error ? JSON.stringify(r.error).slice(0, 300) : ''); };
// 1) upload look-alike + guard-account wasm
for (const [k, p] of [['lookalike', '../tw-src/lookalike.wasm'], ['guardAccount', '../src/oz/target/wasm32v1-none/release/ancla_code_guard_account.wasm']]) {
  if (tw.h[k]) continue;
  const r = await invoke('upload ' + k, admin, Operation.uploadContractWasm({ wasm: fs.readFileSync(p) }), {});
  if (!r.ok) { console.log('fail', k, r.error); process.exit(1) }
  tw.h[k] = Buffer.from(scValToNative(r.r.returnValue)).toString('hex'); rec('upload_' + k, r); twsave();
}
console.log('hashes', JSON.stringify(tw.h));
