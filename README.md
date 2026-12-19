# Ancla

Ancla is a Stellar smart account that checks the code of the contract it is about to call. If that code is no longer the code the owner pinned, or if the code hash was revoked, the authorization fails on chain.

A Soroban authorization proves who approved a call. It does not include the Wasm hash of the contract being called. A long-lived permission, such as an agent rule, stays valid after that contract's code changes. [CAP-85](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0085.md) lets one tag point many contract instances at a Wasm hash, so one update changes the whole fleet while the addresses stay the same. Ancla checks the hash resolved at authorization time. The idea of pinning an implementation is already in CAP-68. Ancla is an account-side implementation of that idea, not a new discovery. The design discussion is public: [stellar/stellar-protocol#1969](https://github.com/stellar/stellar-protocol/discussions/1969).

This is a hackathon prototype on Stellar **testnet**. It is not audited and it is not on mainnet.

[Español](README.es.md) · [Live demo](https://ancla-mu.vercel.app) · [Limits](docs/LIMITES.md) · [Demo script](docs/DEMO.md)

![Ancla demo on Stellar testnet: a signature does not see the code, and the account checks the pinned hash](docs/images/demo-hero.jpg)

## Why this project

The value is a check the account makes for itself, at the moment it authorizes.

- The gap is specific. The signature does not carry the code hash, so a permission can outlive the code it was meant for.
- The check is enforced on chain, inside `__check_auth`, before the call proceeds.
- The owner chooses the code. A later change does not silently inherit the old permission. The owner reviews the new hash and pins it.
- Revocation is separate from the pin. A hash can match the pin and still be rejected by the registry.
- The demo uses real Stellar testnet transactions. The blocked calls have contract error codes read from diagnostic events: 3, 4, 102, 107, and 109.
- Ancla sits beside tools that already exist. Mainspring protects the fleet operator. Trustless Work's factory already rejects a Wasm hash it has not approved. Ancla protects the account that already granted the permission, and it pins a receiver when that receiver's code can change.

The public page is the live demo: [https://ancla-mu.vercel.app](https://ancla-mu.vercel.app). The simulator and the evidence run in the browser. The live console signs real testnet transactions through a local server, because the test keys stay on the machine that runs the demo.

## What it does

The account is an OpenZeppelin smart account. On `__check_auth` it compares the hash resolved today with the hash pinned for that call. A separate revocation registry can reject a hash even when the pin matches. The code-pin policy does the same check for one context rule.

If the code changed, the call fails with code 3. If the hash was revoked, it fails with code 4. A context rule with no policy can skip that check. That gap is real. The account pin closes it with code 102.

The demo uses [Mainspring](https://github.com/theahaco/mainspring) as the operator of a small fleet (tag `tipjar`, code A then code B). Mainspring protects the operator with a timelock, a per-instance pin, and a one-step rollback. It does not keep a revocation list, and it does not stop an account that already granted a long-lived permission. Ancla is that account. In the 10 December 2026 rehearsal, the Mainspring execute that moved `tipjar` from A to B did not emit the system symbol `executable_update`. It did emit Mainspring's `upgrade_executed`. Transaction [`b804aa27…`](https://stellar.expert/explorer/testnet/tx/b804aa27b330b84f3e983f5eae6b72fd5e330dab1d620ef89d5b1a95ec41a57d).

A second act uses an official [Trustless Work](https://trustlesswork.com) escrow. The account can pin the receiver's code. Trustless Work's factory already rejects a Wasm hash it has not approved. Ancla does not replace that check. It pins who gets paid when that receiver is a contract whose code can change. A release with no receiver pin fails with code 107. After the receiver's code changes, the release fails with code 109. After the owner pins the new code, the release pays.

## How it uses Stellar

- Soroban smart contracts, including the account's `__check_auth`.
- An OpenZeppelin smart account for Stellar, with context rules and policies.
- Passkey signers, verified with WebAuthn.
- Wasm hashes resolved at authorization time, which is the code the call would actually run.
- An on-chain revocation registry stored by the contracts.
- Mainspring fleet tags, the CAP-85 case used in the demo.
- The official Trustless Work factory and escrow on testnet.
- Testnet transactions, read back with the contract error code from diagnostic events.

## Demo on testnet

![The three rehearsal acts on Stellar testnet, with passed and blocked results](docs/images/demo-evidence.jpg)

The buttons use the fleet in `deployments/testnet.json`. That file was deployed again on 16 December 2026, 3:22 p.m. Costa Rica. Account `CBXAGXVPOLL63IOT2RYTM4R6FZ4N2UZTHBHJAWASPSGGJ65AZ6JUJLXX`. The tag `tipjar` is code A, and neither hash is revoked. The agent rule is valid until ledger 6,407,452, about seven days from that deploy. One withdraw of 1 XLM already succeeded: [`9b7fb6f6…`](https://stellar.expert/explorer/testnet/tx/9b7fb6f64df86c050157eb77cf25d4e7b17d87a7da545ffc6e4fe1e71eccfc36).

The earlier fleet could not repeat the demo: hash B was revoked there, and its agent rule was close to expiry. Its account was `CBWKRE2WG74S3ECYYRKY3WZBRJPNNYNSOLYL36RBHQC3AI3C5OKFSI62`. The table below is that rehearsal, from 10 December 2026.

The walk below is the one that finished. Act 3 ran before act 2. After act 2 revokes hash B, a later release to a receiver pinned at B does not go through. The full table is `evidence/EVIDENCIA.md`. A failed simulation that was not submitted is not evidence.

| Step | Result | Transaction |
|---|---|---|
| Same authorization after A→B | On-chain code 3 | [`ee44cbd4…`](https://stellar.expert/explorer/testnet/tx/ee44cbd4cfca6f9e01cf682794164669a7bc648535d00786db3560450217d44b) |
| Withdraw after B is revoked | On-chain code 4 | [`830b9a08…`](https://stellar.expert/explorer/testnet/tx/830b9a08ca07dffca8ff9aaac4b8b8f07c06aa0f2ce606f1651a6cfdc3eb8a54) |
| Alternate rule, then account pin | The bypass works, then on-chain code 102 | [`8d4e5cdb…`](https://stellar.expert/explorer/testnet/tx/8d4e5cdb0f633f0811317f4cb609af949f8ab97c4abecf96f57b46cb89079ea5) |
| Release with no receiver pin | On-chain code 107 | [`df49da44…`](https://stellar.expert/explorer/testnet/tx/df49da446e764e03c3bee3075d0b2b5eec04b736346050f9b8e8ea6f05bc584c) |
| Release after the receiver code changes | On-chain code 109 | [`69a058f5…`](https://stellar.expert/explorer/testnet/tx/69a058f5463f9b80acbbef8a039aca691ce9b31e0bd04c1708d74568483b89b5) |
| Release after re-pinning the receiver to B | Receiver gained 498,500,000 stroops. Escrow ended at 0 | [`43bbb9a2…`](https://stellar.expert/explorer/testnet/tx/43bbb9a264a91995423d2513e5a70bd979b8b84c4d4ad788f42e7364a5666378) |

On 16 December 2026 these seven transactions were read back from Horizon testnet. The five blocked ones are recorded as unsuccessful. The tag flip and the final release are recorded as successful. The contract codes above come from the diagnostic events stored when the scripts ran (`evidence/EVIDENCIA.md`). They were not decoded again on the 16th.

The act buttons in the UI are signed by the software test passkey on the local server. A browser passkey can be created on the page and added with `add-signer` to owner rule 0, next to that software signer. The server does not yet submit `repin` or `pin-receiver` with a browser WebAuthn signature. A passkey created on `localhost` does not work on another domain.

## What we used

- OpenZeppelin `stellar-accounts`, git revision `1f88887cacd8b4788226db406dbee32527293858`, and `soroban-sdk` 28.0.0.
- A WebAuthn verifier. The software signers used by the scripts are test keys. Signatures are low-S. A high-S signature fails local verification with `Error(Crypto, InvalidInput)`.
- Mainspring for the fleet tag.
- Trustless Work's official testnet factory `CD4UZWN7MRMW7B6C74F6ES4YMKTZGGN6UBRSDCA5QKNQSRZYS6EPTZEQ`. The approved escrow hash was read from factory storage: `20acea4875ad1fa39b538e922f2561b5df7685cafe871958e87693e6d259b9c3`.
- Stellar testnet, Horizon, and the Stellar CLI identities used by the local scripts.

Which of these count as a hackathon bonus is not stated here. The official tool list was not re-checked for this file.

## Limits

Ancla checks the Wasm hash of the direct target of each authorization. That is the whole guarantee.

- Nested `require_auth` calls are not covered.
- The hash does not cover the contracts that target calls, or that target's stored state.
- This demo uses a 1-of-1 council. A member can suspend the same hash again after the previous suspension expires. The cap is the length of each suspension: 17,280 ledgers in this demo.
- The browser passkey is not yet the signer of `repin` or `pin-receiver`.
- It is not an audit, and it is not mainnet.

The full list is in [docs/LIMITES.md](docs/LIMITES.md).

## Next steps

- Cover nested authorization if the account can see those calls.
- Let the browser passkey sign `repin` and `pin-receiver`.
- Measure pin-map growth and archival on a real network.
- Run the registry with more than one council member, and keep saying only what that setup proves.
- Get an independent audit before any mainnet use.

## Run it

Requirements that this repo is pinned to: Rust stable, target `wasm32v1-none`, Node.js 24, Stellar CLI identities `ancla-admin`, `ancla-guardian`, `ancla-owner`, and `ancla-agent` in the local keystore. The scripts read those identities by name. They do not print secrets.

```bash
cargo test --workspace
cd scripts && npm install && npm test
cd app && npm install && npm test && npm run dev
```

Open the UI at `http://localhost:4177`. A passkey cannot be created on `127.0.0.1`, because WebAuthn does not accept an IP address as the site. In another terminal:

```bash
node scripts/agent-server.mjs
```

The agent server listens only on `127.0.0.1:8787`. Restart it after each act script. It reads `deployments/act-state.json` at startup.

To repeat the three acts on a new fleet, remove a stale `deployments/act-state.json` first. Otherwise act 3 skips setup and reuses the previous receiver.

```bash
rm -f deployments/act-state.json
node scripts/deploy-testnet.mjs --fresh
node scripts/act3-trustless-work.mjs
node scripts/act1-mainspring.mjs
node scripts/act2-revocation.mjs
```

`cd scripts && npm test` was run on 16 December 2026: 11 tests passed. `cd app && npm test` the same day: 11 tests passed, and `npm run build` completed. `cargo test --workspace` is what CI runs (`.github/workflows/ci.yml`). It was not re-run on the 16th.

## Hosted page

The UI is at [https://ancla-mu.vercel.app](https://ancla-mu.vercel.app). The page calls `http://127.0.0.1:8787` on the machine where the browser is. Start the agent server on that machine:

```bash
node scripts/agent-server.mjs
```

That server already allows `https://ancla-mu.vercel.app`, including Chrome's private-network preflight. Set `ANCLA_UI_ORIGIN` only for a different page origin. It rejects any other site, and it listens only on loopback.

No secret belongs in a `VITE_` variable. The page learns contract addresses from the local server.

## License

MIT. See [LICENSE](LICENSE). The Mainspring example contracts under `reference/poc/contracts/mainspring/` stay under the license in their own `Cargo.toml` (Apache-2.0).
