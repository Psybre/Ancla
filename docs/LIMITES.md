# Limits

Ancla checks the Wasm hash of the contract it is about to call. That is the whole guarantee.

## What it does not cover

- It checks the direct target of each authorization context. Nested `require_auth` calls are not covered. Whether they can be covered was not tested.
- A hash does not cover the contracts that target calls, or that target's stored state.
- Archival was not tested on testnet. A local test showed that Soroban testutils do not model archived entries. The revocation record is persistent state. Restoring an archived entry on a real network was not run.
- The account stores pins in its instance storage. A large map makes every `__check_auth` heavier. That growth was not measured on the network.
- There is a window after an escrow is funded and before `pin_receiver`. Release is blocked with code 107 in that window. It is not open. Someone still has to pin.
- A Mainspring rollback changes the hash too. The account blocks until the owner pins the new hash on purpose.
- The official Trustless Work fee address was not confirmed. The act 3 script pays the fee to the `ancla-guardian` identity.

## The registry

Accepted design, 10 December 2026:

- The publisher can revoke their own hash.
- Any council member can suspend a hash until that suspension expires.
- A permanent revocation takes M of N.
- A member can suspend the same hash again after the previous suspension expires. The registry only refuses to extend a suspension that is still active.
- What holds is the maximum length of each suspension. In this demo that length is 17,280 ledgers.
- There is no waiting period and no quorum to lift a suspension.
- This demo uses a 1-of-1 council, so it only shows that setup.

The demo does not show a decentralized council. It does not show that one member is unable to keep suspending the same hash.

An alternate context rule with no policy can still call a revoked target. That bypass is real. It is closed only when the account itself pins the hash (`set_account_pin`). On the rehearsal fleet that closure was on-chain code 102.

## What this prototype is not

- It is not an audit.
- It is not mainnet.
- It is not a claim that Stellar, Mainspring, or Trustless Work has a vulnerability. Mutable code behind a tag is a documented design, discussed in CAP-85 and in stellar-protocol discussion 1969.
- Trustless Work's factory already rejects a Wasm hash it has not approved. Ancla does not say the factory is open to fake escrows.
- The browser passkey is not yet the signer of `repin` or `pin-receiver`. Those buttons are signed by the software test passkey on the local server.
- No LatAm impact number is claimed.

## Límites, en español

Ancla mira el hash del contrato que está a punto de llamar. Esa es toda la garantía. No cubre subllamadas, ni el estado del destino, ni los contratos que ese destino llama. El archivado no se probó en testnet.

El registro acepta autorrevocación del publicador, suspensión de un miembro hasta que vence, y revocación permanente M de N. Un miembro puede volver a suspender el mismo hash cuando vence la suspensión anterior. Lo que se sostiene es la duración máxima de cada suspensión: 17.280 ledgers en esta demo. No hay período de espera ni quórum para levantarla. La demo usa un consejo 1-de-1 y solo muestra esa configuración.

No está auditado y no está en mainnet.
