Pruebas locales (10-dic-2026), hechas con soroban-sdk 28.0.0 y su host de testutils sobre mainspring-contracts@e16cbf9.
Para reproducir:
1. git clone https://github.com/mainspring-labs/mainspring-contracts
2. Copiá ancla_probe.rs a contracts/spring/src/ y agregá `#[cfg(test)] mod ancla_probe;` en lib.rs.
3. Exportá SOROBAN_SDK_BUILD_SYSTEM_SUPPORTS_SPEC_SHAKING_V2=1.
4. Compilá: cargo build --target wasm32v1-none --release -p tipjar-v1 -p tipjar-v2
5. Corré: cargo test -p mainspring-spring ancla_probe -- --nocapture
No es testnet. Driver, Guard y Spring son contratos nativos; solo tipjar corre como Wasm.
