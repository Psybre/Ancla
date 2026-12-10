# Evidencia

Tabla humana de pruebas. Una fila por transacción que cuente como evidencia. Sin filas inventadas.

| fecha y hora CR | acto/paso | qué se probó | esperado | real | tx (enlace completo) | quién |
|---|---|---|---|---|---|---|
| 2026-12-10 5:15 p. m. CR | T-05 / costo local | `__check_auth` de `ancla-account` con firma WebAuthn (passkey por software) | medir instrucciones | **Medición local**: 3 276 703 instr. (solo passkey, regla Default); 3 400 458 instr. con pin de cuenta + guard (testutils, contratos nativos; cota inferior, NO es un número de red) | — (no es una tx) | Claude Code |
| 2026-12-10 5:15 p. m. CR | T-05 / low-S | firma ECDSA high-S contra el verifier WebAuthn | falla | **Medición local**: `Error(Crypto, InvalidInput)`; el cliente debe enviar low-S | — | Claude Code |

Estados permitidos: `Pasa`, `Falla esperada (código leído)`, `Falla esperada (código NO confirmado)`, `Falla inesperada`, `Medición local`.

`evidence/txlog.jsonl` empieza con la primera transacción de testnet (T-08). Hoy no hay filas.
