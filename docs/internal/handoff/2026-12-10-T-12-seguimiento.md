# Handoff T-12 (seguimiento) — pruebas de la revisión adversarial
- Responsable (IA): Claude Code. Local: sin despliegues, llaves ni push. Contratos sin cambios de comportamiento (solo se corrigió un comentario de doc en el registro, ver §Discrepancias).
## Comandos ejecutados (WSL Ubuntu-22.04; en Windows msvc no enlaza, ver T-02b)
```bash
export CARGO_TARGET_DIR=~/ancla-target SOROBAN_SDK_BUILD_SYSTEM_SUPPORTS_SPEC_SHAKING_V2=1
cargo fmt --all --check            # OK
cargo clippy --workspace --all-targets -- -D warnings   # limpio
cargo test --workspace             # cuenta 58, política 21, registro 21: todo OK, 0 fallos
cargo test -p ancla-account followup -- --nocapture      # imprime las líneas COST
```
## Qué se agregó (informe T-12, pruebas 1–4)
1. **Borde de suspensión U−1 / U / U+1** (suspensión hasta U inclusive; vuelve a autorizar en U+1 si no hay revocación permanente):
   - cuenta (`ancla-account/src/test_followup.rs`): pin de cuenta (102), guard (106), pin de receptor (110), con publicador confiado configurado, y revocación permanente que sobrevive al vencimiento (U−1, U, U+1, U+1000);
   - política (`code-pin-policy/src/test.rs`, final): mismo borde (#4), con publicador, y permanente.
2. **Falla de la consulta al registro** → autorización rechazada y sin efectos persistentes: contrato que se cae (`PanicRegistry`), dirección que no es contrato, y con publicador; en la cuenta (pin, guard, receptor) y en la política. Se compara una instantánea (pins de cuenta, claves de pins de receptor, guard, publicadores, `is_revoked`; en la política `get_pin`) antes y después.
3. **Archivado/restauración — [NO VERIFICADO]**. Hallazgo local: testutils **no modela el archivado**. Una entrada persistente leída 3 000 010 ledgers después (TTL 3 000 000) sigue devolviéndose (`revocation-registry/src/test.rs`, `testutils_does_not_model_archival_…`). Esa prueba solo demuestra que la revocación permanente es estado persistente y se conserva; **no** prueba el comportamiento con entradas archivadas ni su restauración. Falta una prueba con un host/RPC que modele el archivado (p. ej. preview/testnet real); no se corrió nada de red.
4. **Costos** — **mediciones locales** (testutils nativo, cota inferior, **no** cifras de red; filas "Medición local" en `evidence/EVIDENCIA.md`):
   | caso | sin publicador | con publicador | delta |
   |---|---|---|---|
   | cuenta, pin de cuenta, 1 contexto | 308 336 | 352 154 | +43 818 |
   | 3 contextos | 559 728 | 646 890 | +87 162 |
   | 5 contextos | 811 128 | 941 634 | +130 506 |
   | política `enforce` | 146 406 | 177 031 | +30 625 |
   La cuenta consulta el registro una vez **por contexto**, así que el publicador suma ≈43,8 k instr. por contexto.
   Registro v1, 50 hashes guardados, consejo N=1/5/10: propuesta 362 557 / 481 303 / 679 043; aprobación final (N=5/10) 449 951 / 624 556; `is_revoked` acierto 43 227 / 49 815 / 58 356, fallo 115 298 / 173 458 / 244 997; `is_revoked_by` 71 741 / 104 204 / 142 808. El tamaño del consejo no afecta la consulta del consumidor de forma relevante en el acierto; el fallo crece con el estado acumulado del entorno de prueba (no se investigó la causa; no extrapolar a la red).
## Discrepancias con el plan / el código
- `contracts/revocation-registry/src/lib.rs` líneas 8–9 (antes): "no indefinite single-member freeze" prometía más de lo que garantiza el código. Confirmado: un miembro puede volver a suspender el mismo hash al vencer la suspensión (el registro solo impide extender una suspensión **activa**; `suspend` líneas 181–203, test de T-10). Corregí solo el comentario; **el comportamiento no cambia** hasta que Esteban decida (período de espera o levantamiento por quórum). PLAN §4.8/§11.1: la garantía documentable es la duración máxima de cada suspensión.
## Archivos tocados
`contracts/ancla-account/src/lib.rs` (solo `mod test_followup`), `contracts/ancla-account/src/test_followup.rs` (nuevo), `contracts/code-pin-policy/src/test.rs`, `contracts/revocation-registry/src/test.rs`, `contracts/revocation-registry/src/lib.rs` (solo comentario), `evidence/EVIDENCIA.md` (3 filas "Medición local"), esta nota.
## Pendientes
- Decisión de Esteban: poder recurrente de suspensión (D-4/gobernanza).
- Archivado y restauración de entradas en un host que lo modele [NO VERIFICADO]; mantenimiento operativo de TTL (el pin de política no se extiende al autorizar).
- Escala de la votación con N grande (construcción cuadrática en N) y costos de red: sin medir.
