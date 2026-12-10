# reference/poc — Prototipo de Ancla v2 probado en testnet (NO es código final)

Este directorio contiene el **código de prueba que funcionó** en Stellar **testnet** el 10-dic-2026 y los informes de esas pruebas. Es un **prototipo de referencia**, no el código final del proyecto. Sirve para entender qué se probó, con qué contratos y scripts, y para copiar patrones al construir el repo real (https://github.com/Psybre/Ancla.git).

## Qué hay aquí
- `contracts/ancla/`: los 5 contratos Rust del prototipo (vivían dentro del workspace de OpenZeppelin `stellar-contracts` 0.8.0, commit `1f88887`, en `examples/ancla/`):
  - `revocation-registry` — registro append-only de hashes revocados (v0, admin único).
  - `code-pin-policy` — política OZ `code_pin` para reglas `CallContract(target)` (errores 1–8).
  - `pinned-account` — cuenta OZ + pins a nivel de cuenta (errores 101–103).
  - `code-guard-account` — + guardia por lista de hashes para funciones de Trustless Work (104–106).
  - `receiver-pin-account` — + `pin_receiver` para el receptor de un escrow de TW (107–112).
- `contracts/mainspring/`: código de Mainspring (commit `e16cbf9`) usado como dueño de flota: `contracts/spring`, `contracts/factory`, `crates/mainspring-instance`, `examples/tipjar-v1|v2`, más `ancla_probe.rs` y `ancla_archive.rs` (pruebas locales) y el `README.md` del probe.
- `scripts/`: arnés JS (`@stellar/stellar-sdk` 17.5.0) para testnet: `lib.mjs`, `twlib.mjs`, `setup.mjs`, `tests.mjs`, `diag*.mjs`, `tw10.mjs`, `tw14.mjs`, `tw16.mjs`, etc. Los scripts `tw11–tw13` y `tw15` contienen intentos de "forzado" **inválidos**; no los reutilices (los válidos son `tw14` y `tw16`).
- `upstream-cargo-files/oz/`: `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml` del workspace de OZ, `packages/accounts` y los ejemplos de verifier `ed25519-verifier` y `webauthn-verifier` (útiles para el signer passkey).
- `reports/`: `dia1-testnet.md`, `trustless-work.md`, `tw-receptor-fijado.md`, `ancla-v2-verificacion.md` (resultados, costos y enlaces de stellar.expert).

## Cómo usarlo como referencia
1. Lee primero `AGENTS.md` y `PLAN.md` (raíz): ahí está el plan, las tareas y las reglas.
2. Para entender los contratos, empieza por `contracts/ancla/receiver-pin-account/src/lib.rs` (reúne pins de cuenta, guardia y pin de receptor) y `contracts/ancla/code-pin-policy/src/lib.rs`.
3. Los contratos dependen del workspace de OZ (`edition.workspace = true`, `stellar-accounts = { workspace = true }`). Para compilarlos fuera de ese workspace hay que resolver esa dependencia (T-02b de `AGENTS.md`): usar el repo de OZ fijado en el commit `1f88887` (git/submódulo) o copiar `packages/accounts`. [NO VERIFICADO si `stellar-accounts` 0.8.0 está en crates.io.]
4. Los scripts JS tienen **rutas absolutas** de la máquina donde se probaron (p. ej. `/workspace/hackathon-db/ancla-probe/...`, incluido `XDG_CONFIG_HOME` del keystore de llaves). **Parametrízalas** antes de usarlos en otra máquina. Instala dependencias con `npm install` dentro de `scripts/` (usa `package.json`).
5. Las llaves **no** están incluidas. **Todo lo de llaves, secretos, identidades de stellar, fondeo y variables de entorno es de Cursor** (confirmación de Esteban): genera llaves **nuevas** de testnet con `stellar keys generate <nombre> --network testnet` (fondeo Friendbot) y **nunca imprimas secretos**.

## Advertencias
- Prototipo de hackathon, **sin auditar**; depende de OZ 0.8.0 y de Mainspring v0.1.
- Algunas txs forzadas de los primeros intentos fallaron por footprint incompleto y **no son evidencia**; solo cuentan los hashes listados en los informes.
- Límites conocidos: PLAN §11.
