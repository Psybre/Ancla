import { kp, simulateRead, call } from './twlib.mjs';
import fs from 'fs';
const meta = JSON.parse(fs.readFileSync('../tw-escrow-meta.json')); const a = kp('admin');
for (const [id] of meta) { const r = await simulateRead(a, call(id, 'get_escrow')); if (r.error) { console.log('err'); continue; } const ro = r.value.roles; const rc = ro.receiver ?? ro.service_provider; console.log(id.slice(0,8), 'sp', [].concat(ro.service_providers).map(x=>String(x)[0]).join(''), 'rs', [].concat(ro.release_signers).map(x=>String(x)[0]).join(''), 'ap', [].concat(ro.approvers).map(x=>String(x)[0]).join('')); }
