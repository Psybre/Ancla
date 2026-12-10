// Usage: node scripts/diag.mjs <txhash> [expectedCode]
// Reads the contract error codes of a tx from its diagnostic events (read-only, no keys).
// With expectedCode: exit 0 only if the code was read AND it is not a footprint failure (AGENTS.md 6.4).
import { diag } from './lib/diag.mjs';

const [hash, expected] = process.argv.slice(2);
if (!hash) { console.error('usage: node scripts/diag.mjs <txhash> [expectedCode]'); process.exit(2); }
const d = await diag(hash);
console.log(JSON.stringify({ hash, link: `https://stellar.expert/explorer/testnet/tx/${hash}`, status: d.status, contractCodes: d.contractCodes, codes: d.codes, footprintError: d.footprintError }, null, 2));
if (expected != null) {
  const ok = d.contractCodes.includes(Number(expected)) && !d.footprintError;
  console.log(ok ? `CONFIRMED: contractCode ${expected}` : `NOT CONFIRMED (expected ${expected}; footprintError=${d.footprintError})`);
  process.exit(ok ? 0 : 1);
}
