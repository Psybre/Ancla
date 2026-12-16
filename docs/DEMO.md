# Demo script

About four minutes. Open [https://ancla-mu.vercel.app](https://ancla-mu.vercel.app) and, on the same machine, `node scripts/agent-server.mjs`. The buttons drive the fleet in `deployments/testnet.json`. On 16 December 2026 that fleet starts at code A with nothing revoked. The links in this script are the 10 December rehearsal. Say testnet out loud. Do not say the registry makes a suspension impossible to repeat, and do not say the council is decentralized. Click withdraw once before presign. Run act 3 before revoking hash B.

## 0:00 — The problem (40 seconds)

A Soroban authorization does not include the Wasm hash of the contract it calls. CAP-85 lets one tag move a whole fleet to new code in one transaction. A long-lived agent permission survives that change. Pinning an implementation was already described in CAP-68. This account is that check, on the caller's side.

## 0:40 — What Ancla does (30 seconds)

On `__check_auth` the account compares the hash resolved today with the pinned hash, and it asks a revocation registry. Mainspring still owns the fleet. Ancla does not replace it. Trustless Work still approves its own escrow Wasm. Ancla only pins the receiver when that receiver's code can change.

## 1:10 — Act 1 (50 seconds)

Show the account `CBWKRE2…`. The agent withdraws while the tag is code A. Mainspring moves `tipjar` from A to B. The same authorization is submitted again and fails on chain with code 3.

Link: https://stellar.expert/explorer/testnet/tx/ee44cbd4cfca6f9e01cf682794164669a7bc648535d00786db3560450217d44b

The owner pins B and the agent withdraws again.

## 2:00 — Act 2 (50 seconds)

Revoke hash B. The policy blocks the withdrawal with code 4.

Link: https://stellar.expert/explorer/testnet/tx/830b9a08ca07dffca8ff9aaac4b8b8f07c06aa0f2ce606f1651a6cfdc3eb8a54

Add a rule with no policy. That withdrawal succeeds. That is a real bypass. Set the account pin. The same withdrawal now fails on chain with code 102.

Link: https://stellar.expert/explorer/testnet/tx/8d4e5cdb0f633f0811317f4cb609af949f8ab97c4abecf96f57b46cb89079ea5

## 2:50 — Act 3 (50 seconds)

This act was recorded before the revocation, on the same fleet. An official Trustless Work escrow pays a Mainspring receiver. Release with no pin fails with code 107. After the receiver's code changes, release fails with code 109. The owner pins B and the release pays the receiver 49.85 XLM net of the 0.3 percent fee. The escrow ends at 0.

Final release: https://stellar.expert/explorer/testnet/tx/43bbb9a264a91995423d2513e5a70bd979b8b84c4d4ad788f42e7364a5666378

## 3:40 — Limits (20 seconds)

It checks the direct target only. It is a 1-of-1 council in this demo. A member can suspend the same hash again after the previous suspension expires. The cap is the length of each suspension: 17,280 ledgers here. It is not audited and it is not on mainnet.

If the UI fails while recording, the same three commands are the backup:

```bash
node scripts/act3-trustless-work.mjs
node scripts/act1-mainspring.mjs
node scripts/act2-revocation.mjs
```

Run act 3 on a fleet where B is not already revoked.
